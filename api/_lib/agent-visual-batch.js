/** Atomic, owner-scoped visual edits with a private undo snapshot per project. */
import { createHash } from 'node:crypto';
import { getPostgresConnection } from './postgres-connection.js';
import { assertAccountProjectUpdateFits, getAccountProject, listAccountProjects } from './library-sync-postgres.js';
import { applyVisualPatchToEntry, projectDesignView } from './visual-patch.js';
import { applyContentPatchToEntry } from './content-patch.js';

const PROJECT_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;
const REQUEST_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;
const OWNER_ID = /^[A-Za-z0-9_.-]{1,80}$/;
const MAX_AGENT_VISUAL_JOBS_PER_OWNER = 500;

function fail(status, code, message, extra = {}) {
  throw Object.assign(new Error(message), { status, code, ...extra });
}

function ownerId(value) {
  if (typeof value !== 'string' || !OWNER_ID.test(value)) fail(401, 'agent_account_invalid', 'Conta inválida.');
  return value;
}

function projectId(value) {
  if (typeof value !== 'string' || !PROJECT_ID.test(value) || !value.trim()) {
    fail(400, 'visual_project_id_invalid', 'ID de projeto inválido.');
  }
  return value;
}

export function requestId(value) {
  if (typeof value !== 'string' || !REQUEST_ID.test(value)) {
    fail(400, 'visual_request_id_invalid', 'requestId deve ter entre 8 e 128 caracteres seguros.');
  }
  return value;
}

function version(value) {
  if (!Number.isSafeInteger(value) || value < 1) fail(400, 'visual_version_invalid', 'Versão base inválida.');
  return value;
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  }
  return value;
}

function requestHash(input) {
  return createHash('sha256').update(JSON.stringify(stable(input))).digest('hex');
}

/** Colunas devolvidas ao agente. `before_entry`, `token_id` e `request_hash` ficam privados. */
const JOB_COLUMNS = `request_id, project_id, status, before_version, after_version,
         changed_slide_count, changed_brand_fields, created_at, undone_at,
         undo_request_id, undo_version, slides, meta, error_code, finished_at`;
export const IMAGE_JOB_POLL_MS = 30_000;

function publicSlideState(slide) {
  if (!slide || typeof slide !== 'object') return null;
  return {
    slideId: slide.slideId,
    status: slide.status,
    ...(slide.errorCode ? { errorCode: slide.errorCode } : {}),
    ...(slide.assetId ? { assetId: slide.assetId } : {}),
    // Imagem gerada que o card recusou: fica na biblioteca e o crédito foi usado.
    ...(slide.status === 'failed' && slide.assetId ? { creditUsed: true } : {}),
  };
}

function safeJob(row) {
  if (!row) return null;
  const slides = Array.isArray(row.slides) ? row.slides.map(publicSlideState).filter(Boolean) : [];
  const pending = row.status === 'pending';
  return {
    requestId: row.request_id,
    projectId: row.project_id,
    status: row.status,
    beforeVersion: Number(row.before_version),
    afterVersion: pending ? null : Number(row.after_version),
    changedSlideCount: Number(row.changed_slide_count),
    changedBrandFields: row.changed_brand_fields || [],
    createdAt: row.created_at,
    undoneAt: row.undone_at || null,
    undoRequestId: row.undo_request_id || null,
    undoVersion: row.undo_version == null ? null : Number(row.undo_version),
    ...(row.meta?.kind ? { kind: row.meta.kind } : {}),
    ...(slides.length ? { slides } : {}),
    ...(row.error_code ? { errorCode: row.error_code } : {}),
    ...(row.finished_at ? { finishedAt: row.finished_at } : {}),
    ...(pending ? { pollAfterMs: IMAGE_JOB_POLL_MS } : {}),
  };
}

/** Estado interno do job, com os identificadores de crédito que o agente não vê. */
function internalJob(row) {
  return {
    job: safeJob(row),
    slides: Array.isArray(row.slides) ? row.slides : [],
    meta: row.meta && typeof row.meta === 'object' ? row.meta : {},
  };
}

function safeLabel(value) {
  return typeof value === 'string'
    ? value.replace(/data:[^\s"']+/gi, '[mídia]').slice(0, 200) : '';
}

export async function listAgentProjects(ownerValue, { cursor, limit = 25 } = {}) {
  const owner = ownerId(ownerValue);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) fail(400, 'visual_limit_invalid', 'Limite inválido.');
  const result = await listAccountProjects(owner, { cursor, limit });
  return {
    projects: (result.projects || []).map(project => ({
      id: project.id,
      version: project.version,
      updatedAt: project.updatedAt,
      name: safeLabel(project.entry?.name || project.entry?.title),
      slideCount: project.slideCount ?? null,
    })),
    nextCursor: result.nextCursor || null,
    total: result.total ?? null,
  };
}

export async function getAgentProject(ownerValue, idValue, { includeText = false, includeShare = false } = {}) {
  const project = await getAccountProject(ownerId(ownerValue), projectId(idValue));
  if (!project || project.deleted) fail(404, 'visual_project_not_found', 'Projeto não encontrado.');
  return projectDesignView(project, { includeText, includeShare });
}

function snapshotForUndo(entry) {
  const clone = structuredClone(entry);
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === 'string' && (value.startsWith('data:') || value.startsWith('blob:'))) node[key] = null;
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(clone);
  return clone;
}

function restoreRuntimeMedia(before, current, { preserveRuntimeMedia = true } = {}) {
  if (!preserveRuntimeMedia) return before;
  if (before === null && typeof current === 'string'
    && (current.startsWith('data:') || current.startsWith('blob:'))) return current;
  if (Array.isArray(before)) {
    return before.map((value, index) => restoreRuntimeMedia(value, current?.[index], { preserveRuntimeMedia }));
  }
  if (!before || typeof before !== 'object') return before;
  const currentObject = current && typeof current === 'object' ? current : {};
  return Object.fromEntries(Object.entries(before).map(([key, value]) => [
    key, restoreRuntimeMedia(value, currentObject[key], { preserveRuntimeMedia }),
  ]));
}

async function forgetExpiredVisualJobs(tx, owner) {
  await tx.unsafe(
    `DELETE FROM moont.agent_visual_jobs
     WHERE owner_id = $1 AND status <> 'pending'
       AND created_at < now() - interval '30 days'`,
    [owner],
  );
}

async function prepareAgentVisualJobInsert(tx, owner) {
  await forgetExpiredVisualJobs(tx, owner);
  const counts = await tx.unsafe(
    `SELECT count(*)::integer AS pending_count
     FROM moont.agent_visual_jobs
     WHERE owner_id = $1 AND status = 'pending'`,
    [owner],
  );
  const pendingCount = Number(counts[0]?.pending_count || 0);
  if (pendingCount >= MAX_AGENT_VISUAL_JOBS_PER_OWNER) {
    fail(429, 'visual_job_limit',
      'Há muitas gerações em andamento nesta conta. Aguarde a conclusão antes de criar outra.');
  }
  // Retenha no máximo 499 linhas antes do próximo INSERT. Jobs pending nunca
  // são podados: eles ainda possuem geração/crédito em andamento e precisam
  // chegar a um estado terminal pelo worker ou pelo reconciliador.
  const terminalToKeep = MAX_AGENT_VISUAL_JOBS_PER_OWNER - 1 - pendingCount;
  await tx.unsafe(
    `DELETE FROM moont.agent_visual_jobs
     WHERE owner_id = $1 AND request_id IN (
       SELECT request_id FROM moont.agent_visual_jobs
       WHERE owner_id = $1 AND status <> 'pending'
       ORDER BY created_at DESC, request_id DESC
       OFFSET $2
     )`,
    [owner, terminalToKeep],
  );
}

export async function previewAgentVisualBatch(ownerValue, input) {
  const project = await getAccountProject(ownerId(ownerValue), projectId(input?.projectId));
  if (!project || project.deleted) fail(404, 'visual_project_not_found', 'Projeto não encontrado.');
  const base = version(input?.baseVersion);
  if (project.version !== base) {
    fail(409, 'project_conflict', 'O projeto mudou na nuvem.', { cloudVersion: project.version });
  }
  const result = applyVisualPatchToEntry(project.entry, input.patch, input.slideIds, { brandScope: input.brandScope });
  return {
    projectId: project.id,
    baseVersion: base,
    slideCount: result.selectedSlideCount,
    selectedSlideCount: result.selectedSlideCount,
    changedSlideCount: result.changes.length,
    brandChanges: result.brandChanges,
    changes: result.changes,
    ...(result.lockedOverrides ? { lockedOverrides: result.lockedOverrides } : {}),
  };
}

export async function previewAgentTextEdit(ownerValue, input) {
  const project = await getAccountProject(ownerId(ownerValue), projectId(input?.projectId));
  if (!project || project.deleted) fail(404, 'content_project_not_found', 'Projeto não encontrado.');
  const base = version(input?.baseVersion);
  if (project.version !== base) {
    fail(409, 'project_conflict', 'O projeto mudou na nuvem.', { cloudVersion: project.version });
  }
  const result = applyContentPatchToEntry(project.entry, input.patch);
  return {
    projectId: project.id,
    baseVersion: base,
    changedSlideCount: result.changedSlideCount,
    changes: result.changes,
    projectChanges: result.projectChanges,
  };
}

export async function getAgentVisualJob(ownerValue, idValue) {
  const owner = ownerId(ownerValue);
  const id = requestId(idValue);
  const rows = await getPostgresConnection().unsafe(
    `SELECT ${JOB_COLUMNS}
     FROM moont.agent_visual_jobs WHERE owner_id = $1 AND request_id = $2`,
    [owner, id],
  );
  if (!rows[0]) fail(404, 'visual_job_not_found', 'Alteração não encontrada.');
  return safeJob(rows[0]);
}

/** Estado privado para rotinas de idempotência e liquidação de quota. */
export async function getAgentVisualJobInternal(ownerValue, idValue) {
  const owner = ownerId(ownerValue);
  const id = requestId(idValue);
  const rows = await getPostgresConnection().unsafe(
    `SELECT request_hash, ${JOB_COLUMNS}
     FROM moont.agent_visual_jobs WHERE owner_id = $1 AND request_id = $2`,
    [owner, id],
  );
  if (!rows[0]) fail(404, 'visual_job_not_found', 'Alteração não encontrada.');
  return { ...internalJob(rows[0]), requestHash:rows[0].request_hash };
}

/**
 * Jobs de imagem cuja quota ainda precisa ser confirmada ou devolvida.
 * Inclui pendentes antigos para que o cron consiga expirá-los sem depender de
 * um novo polling do cliente.
 */
export async function listAgentImageJobsForSettlement({ limit = 50 } = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200) {
    fail(400, 'visual_limit_invalid', 'Limite inválido.');
  }
  const rows = await getPostgresConnection().unsafe(
    `SELECT owner_id, request_hash, ${JOB_COLUMNS}
     FROM moont.agent_visual_jobs
     WHERE meta->>'kind' = 'image'
       AND (meta->>'creditsSettled') IS DISTINCT FROM 'true'
       AND (
         status IN ('applied', 'failed', 'undone')
         OR (status = 'pending' AND created_at < now() - interval '12 minutes')
       )
     ORDER BY COALESCE(finished_at, created_at) ASC
     LIMIT $1`,
    [limit],
  );
  return rows.map(row => ({
    ownerId:row.owner_id,
    ...internalJob(row),
    requestHash:row.request_hash,
  }));
}

/** Marca a liquidação somente depois de todas as operações idempotentes concluírem. */
export async function markAgentImageJobCreditsSettled(ownerValue, idValue) {
  const owner = ownerId(ownerValue);
  const id = requestId(idValue);
  const rows = await getPostgresConnection().unsafe(
    `UPDATE moont.agent_visual_jobs
     SET meta = jsonb_set(meta, '{creditsSettled}', 'true'::jsonb, true)
     WHERE owner_id = $1 AND request_id = $2
       AND meta->>'kind' = 'image' AND status IN ('applied', 'failed', 'undone')
     RETURNING request_id`,
    [owner, id],
  );
  return Boolean(rows[0]);
}

async function lockAccountAndProject(tx, owner, id) {
  const states = await tx.unsafe(
    `SELECT owner_id FROM moont.account_libraries WHERE owner_id = $1 FOR UPDATE`, [owner],
  );
  if (!states[0]) fail(404, 'visual_project_not_found', 'Projeto não encontrado.');
  const rows = await tx.unsafe(
    `SELECT project_id, entry, version, deleted_at FROM moont.account_projects
     WHERE owner_id = $1 AND project_id = $2 FOR UPDATE`, [owner, id],
  );
  const row = rows[0];
  if (!row || row.deleted_at != null || !row.entry) fail(404, 'visual_project_not_found', 'Projeto não encontrado.');
  return row;
}

async function updateProject(tx, owner, id, entry, baseVersion, timestamp, previousEntry) {
  await assertAccountProjectUpdateFits(tx, owner, id, { ...entry, updatedAt: timestamp }, { previousEntry });
  const rows = await tx.unsafe(
    `UPDATE moont.account_projects
     SET entry = $3::jsonb, version = version + 1, updated_at = $4
     WHERE owner_id = $1 AND project_id = $2 AND version = $5 AND deleted_at IS NULL
     RETURNING version`,
    [owner, id, JSON.stringify({ ...entry, updatedAt: timestamp }), timestamp, baseVersion],
  );
  if (!rows[0]) fail(409, 'project_conflict', 'O projeto mudou na nuvem.');
  await tx.unsafe(
    `UPDATE moont.account_libraries SET revision = revision + 1, updated_at = $2
     WHERE owner_id = $1`, [owner, timestamp],
  );
  return Number(rows[0].version);
}

function validateApplyInput(input) {
  const id = projectId(input?.projectId);
  const base = version(input?.baseVersion);
  const rid = requestId(input?.requestId);
  if (!input?.patch || typeof input.patch !== 'object' || Array.isArray(input.patch)) {
    fail(400, 'visual_patch_invalid', 'Patch visual inválido.');
  }
  return { id, base, rid };
}

export async function applyAgentVisualBatch(ownerValue, tokenId, input) {
  const owner = ownerId(ownerValue);
  const { id, base, rid } = validateApplyInput(input);
  if (typeof tokenId !== 'string' || !tokenId) fail(401, 'agent_token_invalid', 'Credencial inválida.');
  // Do not trust a client preview. Compute again under the project lock.
  const hash = requestHash({ projectId: id, baseVersion: base, slideIds: input.slideIds ?? null,
    brandScope: input.brandScope ?? null, patch: input.patch });
  // Ensure legacy libraries are migrated before taking our own transaction.
  await getAccountProject(owner, id);
  return getPostgresConnection().begin(async tx => {
    const row = await lockAccountAndProject(tx, owner, id);
    const existing = await tx.unsafe(
      `SELECT * FROM moont.agent_visual_jobs WHERE owner_id = $1 AND request_id = $2`, [owner, rid],
    );
    if (existing[0]) {
      if (existing[0].request_hash !== hash || existing[0].project_id !== id) {
        fail(409, 'visual_request_reused', 'requestId já usado para outra alteração.');
      }
      return safeJob(existing[0]);
    }
    // lockAccountAndProject trava primeiro a linha da conta. Assim a contagem,
    // a poda e o INSERT ficam serializados para todas as ferramentas do dono.
    await prepareAgentVisualJobInsert(tx, owner);
    const currentVersion = Number(row.version);
    if (currentVersion !== base) {
      fail(409, 'project_conflict', 'O projeto mudou na nuvem.', { cloudVersion: currentVersion });
    }
    const result = applyVisualPatchToEntry(row.entry, input.patch, input.slideIds, { brandScope: input.brandScope });
    const changed = result.changes.length > 0 || result.brandChanges.length > 0;
    const afterVersion = changed
      ? await updateProject(tx, owner, id, result.entry, currentVersion, Date.now(), row.entry)
      : currentVersion;
    const jobs = await tx.unsafe(
      `INSERT INTO moont.agent_visual_jobs
       (owner_id, request_id, project_id, token_id, request_hash, before_version,
        after_version, changed_slide_count, changed_brand_fields, before_entry)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
       RETURNING ${JOB_COLUMNS}`,
      [owner, rid, id, tokenId, hash, currentVersion, afterVersion,
        result.changes.length, JSON.stringify(result.brandChanges), JSON.stringify(snapshotForUndo(row.entry))],
    );
    return safeJob(jobs[0]);
  });
}

export async function applyAgentTextEdit(ownerValue, tokenId, input) {
  const owner = ownerId(ownerValue);
  const { id, base, rid } = validateApplyInput(input);
  if (typeof tokenId !== 'string' || !tokenId) fail(401, 'agent_token_invalid', 'Credencial inválida.');
  const hash = requestHash({ kind: 'content', projectId: id, baseVersion: base, patch: input.patch });
  await getAccountProject(owner, id);
  return getPostgresConnection().begin(async tx => {
    const row = await lockAccountAndProject(tx, owner, id);
    const existing = await tx.unsafe(
      `SELECT * FROM moont.agent_visual_jobs WHERE owner_id = $1 AND request_id = $2`, [owner, rid],
    );
    if (existing[0]) {
      if (existing[0].request_hash !== hash || existing[0].project_id !== id) {
        fail(409, 'content_request_reused', 'requestId já usado para outra alteração.');
      }
      return safeJob(existing[0]);
    }
    await prepareAgentVisualJobInsert(tx, owner);
    const currentVersion = Number(row.version);
    if (currentVersion !== base) {
      fail(409, 'project_conflict', 'O projeto mudou na nuvem.', { cloudVersion: currentVersion });
    }
    const result = applyContentPatchToEntry(row.entry, input.patch);
    const changed = result.changedSlideCount > 0 || Object.keys(result.projectChanges).length > 0;
    const afterVersion = changed
      ? await updateProject(tx, owner, id, result.entry, currentVersion, Date.now(), row.entry)
      : currentVersion;
    const changedFields = [
      ...Object.keys(result.projectChanges),
      ...new Set(result.changes.flatMap(change => Object.keys(change.fields))),
    ];
    const jobs = await tx.unsafe(
      `INSERT INTO moont.agent_visual_jobs
       (owner_id, request_id, project_id, token_id, request_hash, before_version,
        after_version, changed_slide_count, changed_brand_fields, before_entry)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
       RETURNING ${JOB_COLUMNS}`,
      [owner, rid, id, tokenId, hash, currentVersion, afterVersion,
        result.changedSlideCount, JSON.stringify(changedFields), JSON.stringify(snapshotForUndo(row.entry))],
    );
    return safeJob(jobs[0]);
  });
}

const MAX_IMAGE_SLIDES = 8;
const IMAGE_JOB_STALE_MS = 12 * 60_000;

export function slideHasPhoto(slide) {
  return Boolean(slide?.bgImageAssetId || slide?.bgImageId || slide?.bgImage);
}

/** Mesmo conjunto de campos que o editor grava após gerar uma imagem. */
function withGeneratedImage(slide, assetId) {
  const next = {
    ...slide, bgImageAssetId: assetId, bgImageSource: 'ai', bgImageFailed: false, bgImageError: null,
    imgMode: 'dalle', bgFit: 'cover', bgX: 50, bgY: 50, bgZoom: 100,
  };
  delete next.bgImage;
  delete next.bgImageId;
  return next;
}

const GENERATED_IMAGE_FIELDS = [
  'bgImageAssetId', 'bgImageSource', 'bgImageFailed', 'bgImageError',
  'imgMode', 'bgFit', 'bgX', 'bgY', 'bgZoom', 'bgImage', 'bgImageId',
];

/**
 * Desfaz apenas as fotos que este job aplicou. Um job pode terminar depois de
 * outra edição legítima no projeto; restaurar o snapshot inteiro apagaria essa
 * edição concorrente.
 */
function undoGeneratedImages(currentEntry, beforeEntry, jobSlides) {
  const beforeById = new Map((beforeEntry?.doc?.slides || [])
    .filter(slide => slide?.id).map(slide => [slide.id, slide]));
  const generated = new Map((jobSlides || [])
    .filter(slide => slide?.status === 'done' && slide?.assetId)
    .map(slide => [slide.slideId, slide.assetId]));
  const slides = (currentEntry?.doc?.slides || []).map((slide) => {
    const assetId = generated.get(slide?.id);
    if (!assetId || slide.bgImageAssetId !== assetId) return slide;
    const restored = { ...slide };
    const before = beforeById.get(slide.id) || {};
    for (const field of GENERATED_IMAGE_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(before, field)) restored[field] = before[field];
      else delete restored[field];
    }
    return restored;
  });
  return { ...currentEntry, doc: { ...currentEntry.doc, slides } };
}

function imageSlideIds(value) {
  if (value == null) return null;
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string' || !item.trim() || item.length > 200)) {
    fail(400, 'image_slide_ids_invalid', 'slideIds deve ser uma lista de IDs de card.');
  }
  const ids = [...new Set(value.map(item => item.trim()))];
  if (!ids.length) fail(400, 'image_slide_ids_invalid', 'slideIds não pode ser vazio.');
  return ids;
}

/**
 * Escolhe os cards que vão receber imagem. Sem `slideIds`, todos os cards sem
 * foto. Recusa cards inexistentes, com foto, ou sem `imageQuery` utilizável.
 */
export function selectImageSlides(entry, slideIdsValue) {
  const requested = imageSlideIds(slideIdsValue);
  const slides = Array.isArray(entry?.doc?.slides) ? entry.doc.slides : [];
  let chosen;
  if (requested) {
    const byId = new Map(slides.filter(slide => slide?.id).map(slide => [slide.id, slide]));
    const missing = requested.filter(id => !byId.has(id));
    if (missing.length) fail(404, 'image_slide_missing', 'Card não encontrado neste projeto.', { slideIds: missing });
    chosen = requested.map(id => byId.get(id));
  } else {
    chosen = slides.filter(slide => slide?.id && !slideHasPhoto(slide));
  }
  const withPhoto = chosen.filter(slideHasPhoto).map(slide => slide.id);
  if (withPhoto.length) {
    fail(409, 'image_already_present', 'Estes cards já possuem imagem.', { slideIds: withPhoto });
  }
  const withoutQuery = chosen.filter(slide => String(slide.imageQuery || '').trim().length < 8).map(slide => slide.id);
  if (withoutQuery.length) {
    fail(422, 'image_query_missing', 'Estes cards não têm imageQuery utilizável. Edite a imageQuery com apply_text_edit antes de gerar.',
      { slideIds: withoutQuery });
  }
  if (!chosen.length) fail(409, 'image_nothing_to_generate', 'Nenhum card sem imagem neste projeto.');
  if (chosen.length > MAX_IMAGE_SLIDES) {
    fail(400, 'image_too_many_slides', `No máximo ${MAX_IMAGE_SLIDES} cards por chamada. Repita com outro requestId para os demais.`,
      { max: MAX_IMAGE_SLIDES, slideIds: chosen.map(slide => slide.id) });
  }
  return chosen.map(slide => ({ slideId: slide.id, imageQuery: String(slide.imageQuery).trim().slice(0, 4000) }));
}

export function imageJobHash({ projectId: id, baseVersion: base, slideIds }) {
  return requestHash({ kind: 'image', projectId: id, baseVersion: base, slideIds: slideIds ?? null });
}

/**
 * Identidade dos dados que orientam a imagem. O job pode ser rebaseado quando
 * outro card muda, mas nunca quando o prompt ou as referências do próprio
 * card foram editados durante a geração.
 */
function imageInputFields(slide) {
  return {
    imageQuery:String(slide?.imageQuery || '').trim().slice(0, 4000),
    refImage:slide?.refImage ?? null,
    refImageId:slide?.refImageId ?? null,
    refImageAssetId:slide?.refImageAssetId ?? null,
    refImageMention:slide?.refImageMention ?? null,
    refImageName:slide?.refImageName ?? null,
    refImageFailed:slide?.refImageFailed === true,
    imageReferences:Array.isArray(slide?.imageReferences) ? slide.imageReferences : [],
  };
}

/**
 * Auditoria 23/11 (IA-08): a direção escrita do card (`imgExtraPrompt`) entra
 * no pedido da imagem (agent-image-generation.js) e ficava fora daqui; mudar a
 * direção durante o job aplicava a imagem feita com a direção antiga.
 */
export function imageInputFingerprint(slide) {
  return requestHash({
    ...imageInputFields(slide),
    imgExtraPrompt:String(slide?.imgExtraPrompt || '').trim().slice(0, 1200),
  });
}

/**
 * Formato de antes da mudança acima. Um job criado antes do deploy guarda este
 * valor e fecha depois; recusá-lo descartaria uma imagem já paga. Pode sair
 * quando não houver mais job pendente daquela versão (prazo em `isImageJobStale`).
 */
export function legacyImageInputFingerprint(slide) {
  return requestHash(imageInputFields(slide));
}

/**
 * Registra um placeholder `pending` com CAS na versão do projeto. O chamador
 * cria esta linha única antes de reservar créditos; assim só o vencedor de uma
 * corrida por requestId toca na quota. Repetições devolvem o job existente.
 */
export async function createAgentImageJob(ownerValue, tokenId, input) {
  const owner = ownerId(ownerValue);
  const id = projectId(input?.projectId);
  const base = version(input?.baseVersion);
  const rid = requestId(input?.requestId);
  if (typeof tokenId !== 'string' || !tokenId) fail(401, 'agent_token_invalid', 'Credencial inválida.');
  const slides = Array.isArray(input?.slides) ? input.slides : [];
  if (!slides.length || slides.some(slide => !slide?.slideId || !slide?.operationId)) {
    fail(400, 'image_slide_ids_invalid', 'Cards do job inválidos.');
  }
  const hash = imageJobHash({ projectId: id, baseVersion: base, slideIds: input?.slideIds });
  const meta = { kind: 'image', creditsSettled:false, ...(input?.meta || {}) };
  await getAccountProject(owner, id);
  return getPostgresConnection().begin(async tx => {
    const row = await lockAccountAndProject(tx, owner, id);
    const existing = await tx.unsafe(
      `SELECT * FROM moont.agent_visual_jobs WHERE owner_id = $1 AND request_id = $2`, [owner, rid],
    );
    if (existing[0]) {
      if (existing[0].request_hash !== hash || existing[0].project_id !== id) {
        fail(409, 'image_request_reused', 'requestId já usado para outra alteração.');
      }
      return { ...internalJob(existing[0]), existing: true };
    }
    await prepareAgentVisualJobInsert(tx, owner);
    const currentVersion = Number(row.version);
    if (currentVersion !== base) fail(409, 'project_conflict', 'O projeto mudou na nuvem.', { cloudVersion: currentVersion });
    const current = new Map((row.entry?.doc?.slides || []).filter(slide => slide?.id).map(slide => [slide.id, slide]));
    const missing = slides.filter(slide => !current.has(slide.slideId)).map(slide => slide.slideId);
    if (missing.length) fail(404, 'image_slide_missing', 'Card não encontrado neste projeto.', { slideIds: missing });
    const withPhoto = slides.filter(slide => slideHasPhoto(current.get(slide.slideId))).map(slide => slide.slideId);
    if (withPhoto.length) fail(409, 'image_already_present', 'Estes cards já possuem imagem.', { slideIds: withPhoto });
    const state = slides.map(slide => ({
      slideId:slide.slideId,
      status:'pending',
      operationId:slide.operationId,
      inputFingerprint:imageInputFingerprint(current.get(slide.slideId)),
    }));
    const jobs = await tx.unsafe(
      `INSERT INTO moont.agent_visual_jobs
       (owner_id, request_id, project_id, token_id, request_hash, before_version,
        after_version, changed_slide_count, changed_brand_fields, before_entry, status, slides, meta)
       VALUES ($1, $2, $3, $4, $5, $6, $6, 0, '[]'::jsonb, $7::jsonb, 'pending', $8::jsonb, $9::jsonb)
       RETURNING ${JOB_COLUMNS}`,
      [owner, rid, id, tokenId, hash, currentVersion, JSON.stringify(snapshotForUndo(row.entry)),
        JSON.stringify(state), JSON.stringify(meta)],
    );
    return { ...internalJob(jobs[0]), existing: false };
  });
}

function mergeOutcomes(slides, outcomes, fallbackError) {
  const byId = new Map((outcomes || []).map(item => [item.slideId, item]));
  return slides.map(slide => {
    if (slide.status !== 'pending') return slide;
    const outcome = byId.get(slide.slideId);
    const creditState = typeof outcome?.creditReserved === 'boolean'
      ? { creditReserved:outcome.creditReserved }
      : {};
    if (outcome?.assetId) return { ...slide, ...creditState, status: 'done', assetId: outcome.assetId };
    return { ...slide, ...creditState, status: 'failed', errorCode: outcome?.errorCode || fallbackError };
  });
}

async function settleImageJob(tx, owner, rid, { status, afterVersion, slides, errorCode }) {
  const done = slides.filter(slide => slide.status === 'done');
  const updated = await tx.unsafe(
    `UPDATE moont.agent_visual_jobs
     SET status = $3, after_version = $4, changed_slide_count = $5, changed_brand_fields = $6::jsonb,
         slides = $7::jsonb, error_code = $8, finished_at = now()
     WHERE owner_id = $1 AND request_id = $2
     RETURNING ${JOB_COLUMNS}`,
    [owner, rid, status, afterVersion, done.length, JSON.stringify(done.map(slide => `image:${slide.slideId}`)),
      JSON.stringify(slides), errorCode || null],
  );
  return internalJob(updated[0]);
}

/**
 * Fecha o job com os resultados por card. Se o projeto mudou durante a
 * geração, reaplica na versão atual apenas os cards que ainda existem, seguem
 * sem foto e mantêm o mesmo prompt/referências. Assim uma edição em outro card
 * não perde assets, mas uma direção antiga nunca vence a edição do próprio alvo.
 */
export async function finishAgentImageJob(ownerValue, requestIdValue, outcomes) {
  const owner = ownerId(ownerValue);
  const rid = requestId(requestIdValue);
  const found = await getAgentVisualJob(owner, rid);
  await getAccountProject(owner, found.projectId);
  return getPostgresConnection().begin(async tx => {
    const row = await lockAccountAndProject(tx, owner, found.projectId);
    const jobs = await tx.unsafe(
      `SELECT * FROM moont.agent_visual_jobs WHERE owner_id = $1 AND request_id = $2 FOR UPDATE`, [owner, rid],
    );
    const job = jobs[0];
    if (!job) fail(404, 'visual_job_not_found', 'Alteração não encontrada.');
    if (job.status !== 'pending') return { ...internalJob(job), finished: false };
    const currentVersion = Number(row.version);
    const slides = Array.isArray(job.slides) ? job.slides : [];
    const merged = mergeOutcomes(slides, outcomes, 'image_generation_failed');
    const currentSlides = new Map((row.entry?.doc?.slides || [])
      .filter(slide => slide?.id).map(slide => [slide.id, slide]));
    const beforeSlides = new Map((job.before_entry?.doc?.slides || [])
      .filter(slide => slide?.id).map(slide => [slide.id, slide]));
    const applicable = merged.map((slide) => {
      if (slide.status !== 'done') return slide;
      const current = currentSlides.get(slide.slideId);
      if (!current) return { ...slide, status: 'failed', errorCode: 'image_slide_missing' };
      if (slideHasPhoto(current)) return { ...slide, status: 'failed', errorCode: 'image_already_present' };
      const expectedFingerprint = slide.inputFingerprint
        || (beforeSlides.has(slide.slideId) ? imageInputFingerprint(beforeSlides.get(slide.slideId)) : null);
      if (!expectedFingerprint || (expectedFingerprint !== imageInputFingerprint(current)
        && expectedFingerprint !== legacyImageInputFingerprint(current))) {
        return { ...slide, status: 'failed', errorCode: 'image_input_changed' };
      }
      return slide;
    });
    const assets = new Map(applicable.filter(slide => slide.status === 'done')
      .map(slide => [slide.slideId, slide.assetId]));
    let afterVersion = currentVersion;
    if (assets.size) {
      const nextSlides = (row.entry?.doc?.slides || []).map(slide => (assets.has(slide?.id)
        ? withGeneratedImage(slide, assets.get(slide.id)) : slide));
      const nextEntry = { ...row.entry, doc: { ...row.entry.doc, slides: nextSlides } };
      afterVersion = await updateProject(tx, owner, found.projectId, nextEntry, currentVersion, Date.now(), row.entry);
    }
    return { ...await settleImageJob(tx, owner, rid, {
      status: assets.size ? 'applied' : 'failed', afterVersion, slides: applicable,
      errorCode: assets.size ? null : 'image_generation_failed',
    }), finished: true };
  });
}

/**
 * MOO-29: fecha um job de imagem cujo projeto foi apagado durante a geração.
 * Nada é aplicado; o card com imagem gravada fica `failed` COM o assetId, e
 * a liquidação consome o crédito dele (a imagem foi paga ao provedor e está
 * na biblioteca da conta). Card sem imagem é estornado como antes.
 */
export async function closeAgentImageJobWithoutProject(ownerValue, requestIdValue, outcomes) {
  const owner = ownerId(ownerValue);
  const rid = requestId(requestIdValue);
  return getPostgresConnection().begin(async tx => {
    const jobs = await tx.unsafe(
      `SELECT * FROM moont.agent_visual_jobs WHERE owner_id = $1 AND request_id = $2 FOR UPDATE`, [owner, rid],
    );
    const job = jobs[0];
    if (!job) fail(404, 'visual_job_not_found', 'Alteração não encontrada.');
    if (job.status !== 'pending') return { ...internalJob(job), finished: false };
    const projects = await tx.unsafe(
      `SELECT deleted_at, entry FROM moont.account_projects WHERE owner_id = $1 AND project_id = $2`,
      [owner, job.project_id],
    );
    if (projects[0] && projects[0].deleted_at == null && projects[0].entry) {
      fail(409, 'visual_project_exists', 'O projeto ainda existe; feche o job pelo caminho normal.');
    }
    const slides = mergeOutcomes(Array.isArray(job.slides) ? job.slides : [], outcomes, 'image_generation_failed')
      .map(slide => (slide.status === 'done'
        ? { ...slide, status: 'failed', errorCode: 'visual_project_not_found' } : slide));
    return { ...await settleImageJob(tx, owner, rid, {
      status: 'failed', afterVersion: Number(job.before_version), slides, errorCode: 'visual_project_not_found',
    }), finished: true };
  });
}

export function isImageJobStale(job, now = Date.now()) {
  if (job?.status !== 'pending') return false;
  const createdAt = new Date(job.createdAt).getTime();
  return Number.isFinite(createdAt) && now - createdAt > IMAGE_JOB_STALE_MS;
}

/** Marca como `failed` um job `pending` que a função não conseguiu concluir. */
export async function expireAgentImageJob(ownerValue, requestIdValue) {
  const owner = ownerId(ownerValue);
  const rid = requestId(requestIdValue);
  return getPostgresConnection().begin(async tx => {
    const jobs = await tx.unsafe(
      `SELECT * FROM moont.agent_visual_jobs WHERE owner_id = $1 AND request_id = $2 FOR UPDATE`, [owner, rid],
    );
    const job = jobs[0];
    if (!job) fail(404, 'visual_job_not_found', 'Alteração não encontrada.');
    if (!isImageJobStale(safeJob(job))) return { ...internalJob(job), expired: false };
    const slides = mergeOutcomes(Array.isArray(job.slides) ? job.slides : [], [], 'image_job_timeout');
    return { ...await settleImageJob(tx, owner, rid, { status: 'failed', afterVersion: Number(job.before_version),
      slides, errorCode: 'image_job_timeout' }), expired: true };
  });
}

export async function undoAgentVisualBatch(ownerValue, input) {
  const owner = ownerId(ownerValue);
  const rid = requestId(input?.requestId);
  const undoId = requestId(input?.undoRequestId);
  if (rid === undoId) fail(400, 'visual_undo_id_invalid', 'Use outro ID para desfazer.');
  const found = await getAgentVisualJob(owner, rid);
  await getAccountProject(owner, found.projectId); // ensure account migration
  return getPostgresConnection().begin(async tx => {
    await forgetExpiredVisualJobs(tx, owner);
    const row = await lockAccountAndProject(tx, owner, found.projectId);
    const priorUndo = await tx.unsafe(
      `SELECT request_id FROM moont.agent_visual_jobs
       WHERE owner_id = $1 AND undo_request_id = $2`, [owner, undoId],
    );
    if (priorUndo[0] && priorUndo[0].request_id !== rid) {
      fail(409, 'visual_undo_request_reused', 'undoRequestId já usado para outra alteração.');
    }
    const jobs = await tx.unsafe(
      `SELECT * FROM moont.agent_visual_jobs WHERE owner_id = $1 AND request_id = $2 FOR UPDATE`,
      [owner, rid],
    );
    const job = jobs[0];
    if (!job) fail(410, 'visual_undo_expired', 'O prazo de 30 dias para desfazer esta alteração acabou.');
    if (job.status === 'undone') {
      if (job.undo_request_id !== undoId) fail(409, 'visual_already_undone', 'Esta alteração já foi desfeita.');
      return safeJob(job);
    }
    if (job.status === 'pending') fail(409, 'visual_job_pending', 'Esta geração ainda está em andamento; aguarde a conclusão.');
    if (job.status === 'failed') fail(409, 'visual_undo_not_applicable', 'Esta alteração falhou e não mudou o projeto.');
    const currentVersion = Number(row.version);
    if (currentVersion !== Number(job.after_version)) {
      fail(409, 'project_conflict', 'O projeto foi editado depois dessa alteração; não é seguro desfazê-la automaticamente.',
        { cloudVersion: currentVersion });
    }
    const changed = Number(job.after_version) !== Number(job.before_version);
    const beforeEntry = job.meta?.kind === 'image'
      ? undoGeneratedImages(row.entry, job.before_entry, job.slides)
      : restoreRuntimeMedia(job.before_entry, row.entry, { preserveRuntimeMedia: true });
    const undoVersion = changed
      ? await updateProject(tx, owner, found.projectId, beforeEntry, currentVersion, Date.now(), row.entry)
      : currentVersion;
    const updated = await tx.unsafe(
      `UPDATE moont.agent_visual_jobs SET status = 'undone', undone_at = now(),
         undo_request_id = $3, undo_version = $4
       WHERE owner_id = $1 AND request_id = $2
       RETURNING ${JOB_COLUMNS}`,
      [owner, rid, undoId, undoVersion],
    );
    return safeJob(updated[0]);
  });
}

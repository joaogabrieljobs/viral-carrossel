/**
 * Geração de imagens para cards via MCP, como job assíncrono.
 *
 * Reaproveita o pipeline do editor: mesma fila SJinn (GPT Image 2, 1K), mesma
 * quota do plano (reserva → confirma no sucesso, devolve na falha) e o mesmo
 * armazenamento de originais que o navegador usa para sincronizar fotos.
 *
 * A chamada registra um placeholder único por requestId, reserva um crédito
 * por card e devolve na hora. A geração segue em `waitUntil`;
 * `get_change_status(requestId)` mostra o
 * estado por card e a versão nova ao concluir.
 */
import { createHash } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { resolveAccountEntitlement } from './account-entitlements.js';
import { imageLimitForEntitlement } from './plans.js';
import { consumeImageCredit, refundImageCredit, settleImageCredit, getQuotaUsage } from './image-quota.js';
import {
  isSjinnConfigured, createGptImage2Task, waitForSjinnTask, downloadImageAsBase64,
  extractSjinnOutputUrl, SJINN_DEADLINE_MS,
} from './sjinn.js';
import { putLibraryAsset, putLibraryAssetChunk, ASSET_CHUNK_CHARS } from './library-sync-store.js';
import { getAccountProject } from './library-sync-postgres.js';
import { imageFramingDirection } from '../../shared/image-aspect.js';
import { buildImagePrompt, isAestheticDirection } from '../../shared/image-prompt.js';
import { composeSubjectsDirection, familyDirectionEnglish, planPersonAnchor } from '../../src/utils/visual-bible.js';
import { composeImgExtraPrompt } from '../../src/utils/style-kit.js';
import {
  closeAgentImageJobWithoutProject, createAgentImageJob, expireAgentImageJob, finishAgentImageJob, getAgentVisualJobInternal,
  imageJobHash, isImageJobStale, listAgentImageJobsForSettlement,
  markAgentImageJobCreditsSettled, selectImageSlides,
} from './agent-visual-batch.js';

/** Abaixo do `maxDuration` de 300 s com folga para gravar o resultado. */
export const IMAGE_JOB_DEADLINE_MS = 265_000;
const IMAGE_CONCURRENCY = 4;

function fail(status, code, message, extra = {}) {
  throw Object.assign(new Error(message), { status, code, ...extra });
}

/** Formato do projeto no vocabulário do editor (mesma leitura de `imageAspectRatio`). */
function agentFormat(doc) {
  const format = String(doc?.format || doc?.formatId || '').toLowerCase();
  if (format.includes('apresent') || format === '16:9') return 'apresentacao';
  if (format.includes('storie') || format === '9:16') return 'stories';
  if (format.includes('quadr') || format === '1:1') return 'quadrado';
  return 'carrossel';
}

/**
 * Contexto textual do projeto para a imagem de um card, com os mesmos blocos
 * do editor (catálogo final, 22/11/2026): estilo escrito do projeto e do
 * slide, ficha visual, família em inglês e enquadramento quando o painel
 * corta a imagem. A rota não envia anexos, então não há mapa de referências
 * nem âncora de identidade.
 */
export function agentImageContext(doc, slide) {
  if (!doc || typeof doc !== 'object' || !slide || typeof slide !== 'object') return {};
  const fmt = agentFormat(doc);
  const direcao = String(slide.imgExtraPrompt || '').trim().slice(0, 1200);
  const estetica = isAestheticDirection(direcao);
  // O enquadramento-base já está nas regras fixas da rota; só a variante do
  // painel (coluna estreita, faixa baixa, texto sobre a foto) acrescenta algo.
  const enquadramento = imageFramingDirection(slide, fmt);
  // Cena sem pessoa tira a pessoa da ficha deste pedido, como no editor.
  const semPessoa = fmt === 'apresentacao' ? [] : planPersonAnchor({ visualBible: doc.visualBible, imageQuery: slide.imageQuery }).excludeEntityIds;
  return {
    format: fmt === 'apresentacao' ? 'presentation' : 'carousel',
    framing: enquadramento !== imageFramingDirection({}, fmt) ? `FRAMING: ${enquadramento}` : '',
    subjects: fmt === 'apresentacao' ? '' : composeSubjectsDirection(doc.visualBible, { excludeEntityIds: semPessoa }),
    styleBody: [composeImgExtraPrompt(doc.styleKit, ''), estetica ? composeImgExtraPrompt(null, direcao) : ''].filter(Boolean),
    slideAction: !estetica && direcao ? composeImgExtraPrompt(null, direcao) : '',
    familyEnglish: familyDirectionEnglish({ slide, fmt }),
  };
}

/**
 * Pedido da rota do agente: cena + regras fixas (I31) na parte reservada de
 * 3.600 caracteres e, quando há contexto e ele cabe, os blocos do projeto até
 * 4.000 no pedido final. Blocos que não cabem saem inteiros; as regras fixas
 * nunca saem.
 */
export function agentImagePrompt(imageQuery, context = {}) {
  return buildImagePrompt({ ...context, scene: imageQuery, referenceCount: 0 }, { route: 'mcp' }).prompt;
}

/** Mesma regra do editor; o SJinn não aceita 4:5, então feed cai em 2:3. */
export function imageAspectRatio(doc) {
  const format = String(doc?.format || doc?.formatId || '').toLowerCase();
  if (format.includes('apresent') || format === '16:9') return '16:9';
  if (format.includes('storie') || format === '9:16') return '9:16';
  if (format.includes('quadr') || format === '1:1') return '1:1';
  return '2:3';
}

/** Chave válida nos dois backends de quota (Postgres aceita `:`; o legado não). */
export function imageOperationId(requestId, slideId) {
  const digest = createHash('sha256').update(`${requestId}\n${slideId}`).digest('hex');
  return `mcp_${digest.slice(0, 56)}`;
}

/** Mesmo identificador e mesmo protocolo de partes que o navegador usa ao sincronizar. */
export async function storeGeneratedAsset(ownerId, dataUrl) {
  const hash = createHash('sha256').update(dataUrl, 'utf8').digest('hex');
  if (dataUrl.length <= ASSET_CHUNK_CHARS) {
    const assetId = `original_${hash}`;
    await putLibraryAsset(ownerId, assetId, { dataUrl });
    return assetId;
  }
  const assetId = `original_chunks_${hash}`;
  const total = Math.ceil(dataUrl.length / ASSET_CHUNK_CHARS);
  for (let index = 0; index < total; index += 1) {
    const saved = await putLibraryAssetChunk(ownerId, assetId, {
      index, total, totalChars: dataUrl.length,
      data: dataUrl.slice(index * ASSET_CHUNK_CHARS, (index + 1) * ASSET_CHUNK_CHARS),
    });
    if (index === total - 1 && saved?.complete !== true) {
      throw Object.assign(new Error('A nuvem não confirmou o envio completo da imagem.'), { code: 'image_asset_incomplete' });
    }
  }
  return assetId;
}

async function quotaContext(ownerId) {
  const entitlement = await resolveAccountEntitlement(ownerId)
    .catch(() => fail(503, 'entitlement_unavailable', 'Não foi possível verificar o acesso agora.'));
  if (!entitlement.active) fail(402, 'subscription_inactive', 'Assinatura inativa.');
  const tier = entitlement.tier;
  const limit = imageLimitForEntitlement(entitlement);
  if (limit <= 0) fail(402, 'plan_no_images', 'Seu plano não inclui geração de imagens.');
  const { quotaPeriodStartSec: periodStartSec, quotaPeriodEndSec: periodEndSec } = entitlement;
  if (!periodStartSec || !periodEndSec) {
    fail(503, 'quota_period_unavailable', 'Não foi possível confirmar o período da assinatura. Nenhum crédito foi usado.');
  }
  return { tier, limit, periodStartSec, periodEndSec, unlimited: entitlement.unlimitedImages === true };
}

async function refundAll(ownerId, periodStartSec, operationIds) {
  const results = await Promise.all(operationIds.map(async operationId => {
    try {
      await refundImageCredit({ customerId: ownerId, periodStartSec, operationId });
      return null;
    } catch (error) {
      console.error('[agent-image] refund', operationId, error?.message || error);
      return operationId;
    }
  }));
  return results.filter(Boolean);
}

async function reserveCredits(ownerId, quota, slides, projectContext = {}) {
  const reserved = [];
  const ownedReservations = [];
  let last = null;
  for (const slide of slides) {
    let consumed;
    try {
      consumed = await consumeImageCredit({
        customerId: ownerId, periodStartSec: quota.periodStartSec, periodEndSec: quota.periodEndSec,
        limit: quota.limit, operationId: slide.operationId,
        metadata: {
          projectId: projectContext.projectId,
          projectName: projectContext.projectName,
          cardId: slide.slideId,
          cardNumber: slide.cardNumber,
        },
      });
    } catch (error) {
      // A conexão pode cair depois de o backend confirmar a reserva. Inclua a
      // operação corrente na compensação: refund por operationId ausente é
      // no-op, e por operationId confirmado é idempotente.
      const uncertainReservations = [...new Set([...ownedReservations, slide.operationId])];
      await refundAll(ownerId, quota.periodStartSec, uncertainReservations);
      fail(503, 'quota_store_error', 'Não foi possível reservar o crédito de imagem. Nenhum crédito foi usado.',
        { cause: error?.code, ownedReservations:uncertainReservations });
    }
    // O placeholder único é criado antes da quota: uma chamada concorrente do
    // mesmo requestId retorna em `created.existing` sem chegar aqui. Portanto,
    // qualquer operação já existente — inclusive `already_reserved` — veio de
    // outro fluxo ou de um job encerrado e nunca pode financiar outra imagem.
    if (consumed.replayed) {
      await refundAll(ownerId, quota.periodStartSec, ownedReservations);
      fail(409, 'image_request_closed',
        'Este requestId já foi encerrado. Gere um novo requestId para tentar novamente.',
        { ownedReservations:[...ownedReservations] });
    }
    if (consumed.reason === 'billing_review') {
      await refundAll(ownerId, quota.periodStartSec, ownedReservations);
      fail(403, 'billing_review', 'A geração de imagens está pausada enquanto revisamos um reembolso ou contestação desta conta. Nenhum crédito foi usado.',
        { ownedReservations:[...ownedReservations] });
    }
    if (!consumed.allowed && !consumed.replayed) {
      await refundAll(ownerId, quota.periodStartSec, ownedReservations);
      fail(402, 'quota_exhausted', 'Quota de imagens insuficiente para este job. Nenhum crédito foi usado.',
        { needed: slides.length, remaining: consumed.remaining ?? 0, limit: quota.limit,
          ownedReservations:[...ownedReservations] });
    }
    reserved.push(slide.operationId);
    if (consumed.allowed === true && consumed.replayed !== true) {
      ownedReservations.push(slide.operationId);
    }
    last = consumed;
  }
  return {
    reserved,
    ownedReservations,
    quota: { used: last?.used ?? null, limit: quota.limit, remaining: last?.remaining ?? null, tier: quota.tier, ...(quota.unlimited ? { unlimited: true } : {}) },
  };
}

async function generateOne(ownerId, slide, aspectRatio, deadlineAt, prompt = '') {
  const remaining = deadlineAt - Date.now();
  if (remaining < 5_000) return { slideId: slide.slideId, errorCode: 'image_job_timeout' };
  try {
    const taskId = await createGptImage2Task({ prompt: prompt || agentImagePrompt(slide.imageQuery), aspectRatio, resolution: '1K', imageList: [] });
    const data = await waitForSjinnTask(taskId, { deadlineMs: Math.min(SJINN_DEADLINE_MS, deadlineAt - Date.now()) });
    const url = extractSjinnOutputUrl(data);
    if (!url) return { slideId: slide.slideId, errorCode: 'image_result_missing' };
    const { b64_json, mime = 'image/png' } = await downloadImageAsBase64(url);
    const assetId = await storeGeneratedAsset(ownerId, `data:${mime};base64,${b64_json}`);
    return { slideId: slide.slideId, assetId, taskId };
  } catch (error) {
    console.error('[agent-image] slide', slide.slideId, error?.code || '', error?.message || error);
    return { slideId: slide.slideId, errorCode: typeof error?.code === 'string' ? error.code : 'image_generation_failed' };
  }
}

async function mapWithConcurrency(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await work(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Liquida os créditos conforme o estado final de cada card.
 *
 * Quem decide a cobrança é a imagem, não o card: se ela chegou a ser gravada
 * (`assetId`), foi paga ao provedor e está na biblioteca da conta — o crédito é
 * consumido mesmo quando o fechamento recusou aplicá-la (`image_input_changed`,
 * `image_already_present`, `image_slide_missing`). Estornar esse caso dava
 * imagem grátis, repetível, a quem editasse o card durante a geração (M1,
 * 2026-11-18). Só o card que falhou SEM imagem devolve o crédito.
 */
async function settleCredits(ownerId, periodStartSec, slides) {
  const results = await Promise.all(slides.map(async slide => {
    if (!slide.operationId || slide.creditReserved === false) return true;
    try {
      const imageStored = typeof slide.assetId === 'string' && slide.assetId.length > 0;
      if (slide.status === 'done' || (slide.status === 'failed' && imageStored)) await settleImageCredit({
        customerId: ownerId,
        periodStartSec,
        operationId: slide.operationId,
        metadata: {
          assetId: slide.assetId,
          ...(slide.status === 'failed' ? { rejected: slide.errorCode || 'image_not_applied' } : {}),
        },
      });
      else if (slide.status === 'failed') await refundImageCredit({ customerId: ownerId, periodStartSec, operationId: slide.operationId });
      return true;
    } catch (error) {
      console.error('[agent-image] settle', slide.operationId, error?.message || error);
      return false;
    }
  }));
  return results.every(Boolean);
}

async function settleTerminalState(ownerId, requestId, state, fallbackPeriodStartSec = 0) {
  if (state?.job?.status === 'pending') return false;
  if (state?.meta?.creditsSettled === true || state?.meta?.creditsSettled === 'true') return true;
  const periodStartSec = Number(state?.meta?.periodStartSec || fallbackPeriodStartSec);
  if (!(periodStartSec > 0)) return false;
  if (!await settleCredits(ownerId, periodStartSec, state?.slides || [])) return false;
  try {
    return await markAgentImageJobCreditsSettled(ownerId, requestId);
  } catch (error) {
    // A quota já foi liquidada, mas o marcador não. A próxima passagem
    // repete operações idempotentes e tenta persistir o marcador novamente.
    console.error('[agent-image] settlement marker', requestId, error?.message || error);
    return false;
  }
}

const settlementDelay = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Reconsulta o estado terminal e repete operações idempotentes de quota. */
async function retryTerminalSettlement(ownerId, requestId, attempts = 4, finishOutcomes = null) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      let state = await getAgentVisualJobInternal(ownerId, requestId);
      if (state.job?.status === 'pending') {
        if (!Array.isArray(finishOutcomes)) return false;
        const closed = await finishAgentImageJob(ownerId, requestId, finishOutcomes);
        state = closed?.job?.status && closed.job.status !== 'pending'
          ? closed
          : await getAgentVisualJobInternal(ownerId, requestId);
      }
      if (state.job?.status === 'pending') throw new Error('job ainda pendente');
      if (await settleTerminalState(ownerId, requestId, state)) return true;
    } catch (error) {
      console.error('[agent-image] settlement retry', requestId, error?.message || error);
    }
    if (attempt < attempts - 1) await settlementDelay(250 * (2 ** attempt));
  }
  return false;
}

export async function runAgentImageJob({ ownerId, requestId, slides, aspectRatio, periodStartSec, deadlineAt, prompts = null }) {
  const deadline = deadlineAt || Date.now() + IMAGE_JOB_DEADLINE_MS;
  const outcomes = await mapWithConcurrency(slides, IMAGE_CONCURRENCY,
    slide => generateOne(ownerId, slide, aspectRatio, deadline, prompts?.[slide.slideId]));
  let finished;
  try {
    finished = await finishAgentImageJob(ownerId, requestId, outcomes);
  } catch (error) {
    console.error('[agent-image] finish', requestId, error?.code || '', error?.message || error);
    // MOO-29: projeto apagado durante a geração. As imagens gravadas já foram
    // pagas ao provedor; fecha o job registrando-as para consumir o crédito.
    if (error?.code !== 'visual_project_not_found') {
      // O job fica `pending` até o leitor marcá-lo expirado e devolver os créditos.
      return null;
    }
    try {
      finished = await closeAgentImageJobWithoutProject(ownerId, requestId, outcomes);
    } catch (closeError) {
      console.error('[agent-image] close orphan', requestId, closeError?.code || '', closeError?.message || closeError);
      return null;
    }
  }
  if (finished.finished) {
    const settled = await settleTerminalState(ownerId, requestId, finished, periodStartSec);
    if (!settled) await retryTerminalSettlement(ownerId, requestId);
  }
  return finished.job;
}

function defaultSchedule(promise) {
  // Fora da Vercel não há contexto de requisição; a promessa segue no processo.
  waitUntil(promise.catch(error => console.error('[agent-image] job', error?.message || error)));
}

/**
 * Entrada da ferramenta `generate_slide_image`. Valida, registra o placeholder,
 * reserva créditos e agenda a geração. Repetir o requestId devolve o job atual
 * sem reservar nem gerar de novo.
 */
export async function startAgentImageJob(ownerId, tokenId, input, { schedule = defaultSchedule } = {}) {
  const requestId = String(input?.requestId || '');
  let existing = null;
  try { existing = await getAgentVisualJobInternal(ownerId, requestId); }
  catch (error) { if (error?.code !== 'visual_job_not_found') throw error; }
  if (existing) {
    const expectedHash = imageJobHash({
      projectId:input?.projectId,
      baseVersion:input?.baseVersion,
      slideIds:input?.slideIds,
    });
    if (existing.job?.kind !== 'image' || existing.job?.projectId !== input?.projectId
      || existing.requestHash !== expectedHash) {
      fail(409, 'image_request_reused', 'requestId já usado para outra alteração.');
    }
    return getAgentChangeStatus(ownerId, requestId);
  }

  if (!isSjinnConfigured()) fail(503, 'sjinn_unconfigured', 'Geração de imagem indisponível no momento.');
  const project = await getAccountProject(ownerId, String(input?.projectId || ''));
  if (!project || project.deleted) fail(404, 'visual_project_not_found', 'Projeto não encontrado.');
  if (project.version !== input?.baseVersion) {
    fail(409, 'project_conflict', 'O projeto mudou na nuvem.', { cloudVersion: project.version });
  }
  const selected = selectImageSlides(project.entry, input?.slideIds);
  const cardNumberById = new Map((project.entry?.doc?.slides || [])
    .map((slide, index) => [slide?.id, index + 1]));
  const slides = selected.map(slide => ({
    ...slide,
    cardNumber: cardNumberById.get(slide.slideId),
    operationId: imageOperationId(requestId, slide.slideId),
  }));
  // Pedido de cada card com o contexto textual do projeto. Fica só em memória:
  // o job gravado continua guardando apenas a imageQuery.
  const docSlides = new Map((project.entry?.doc?.slides || []).map(slide => [slide?.id, slide]));
  const prompts = Object.fromEntries(slides.map(slide => [
    slide.slideId,
    agentImagePrompt(slide.imageQuery, agentImageContext(project.entry?.doc, docSlides.get(slide.slideId))),
  ]));
  const projectContext = {
    projectId: project.id,
    projectName: project.entry?.name || project.entry?.doc?.name || '',
  };

  const quota = await quotaContext(ownerId);
  const usage = await getQuotaUsage({ customerId: ownerId, periodStartSec: quota.periodStartSec,
    periodEndSec: quota.periodEndSec, limit: quota.limit })
    .catch(() => fail(503, 'quota_store_error', 'Não foi possível consultar a quota de imagens. Nenhum crédito foi usado.'));
  if (usage.remaining < slides.length) {
    fail(402, 'quota_exhausted', 'Quota de imagens insuficiente para este job. Nenhum crédito foi usado.',
      { needed: slides.length, remaining: usage.remaining, limit: usage.limit });
  }
  const aspectRatio = imageAspectRatio(project.entry?.doc);
  let created;
  try {
    created = await createAgentImageJob(ownerId, tokenId, {
      projectId: project.id, baseVersion: project.version, requestId, slideIds: input?.slideIds,
      slides, meta: { aspectRatio, periodStartSec: quota.periodStartSec, tier: quota.tier },
    });
  } catch (error) { throw error; }
  if (created.existing) {
    // O placeholder único por requestId é criado antes de qualquer reserva.
    // Só a chamada vencedora chega à quota; concorrentes apenas acompanham.
    return getAgentChangeStatus(ownerId, requestId);
  }

  let reservation;
  try {
    reservation = await reserveCredits(ownerId, quota, slides, projectContext);
  } catch (error) {
    // Fecha o placeholder imediatamente. Assim o mesmo requestId não fica
    // pendente por 12 minutos quando a reserva falha.
    const owned = new Set(Array.isArray(error?.ownedReservations) ? error.ownedReservations : []);
    const failureOutcomes = slides.map(slide => ({
      slideId:slide.slideId,
      errorCode:error?.code || 'quota_reservation_failed',
      creditReserved:owned.has(slide.operationId),
    }));
    const closed = await finishAgentImageJob(ownerId, requestId, failureOutcomes).catch(finishError => {
      console.error('[agent-image] close unreserved job', finishError?.message || finishError);
      return null;
    });
    const cleanupOk = closed?.finished
      ? await settleCredits(ownerId, quota.periodStartSec, closed.slides)
      : false;
    if (!cleanupOk) schedule(retryTerminalSettlement(ownerId, requestId, 4, failureOutcomes));
    throw error;
  }
  const { reserved, quota: balance } = reservation;
  schedule(runAgentImageJob({
    ownerId, requestId, slides, aspectRatio, periodStartSec: quota.periodStartSec,
    deadlineAt: Date.now() + IMAGE_JOB_DEADLINE_MS, prompts,
  }));
  return { ...created.job, creditsReserved: reserved.length, quota: balance,
    note: 'Geração em andamento. Consulte get_change_status com este requestId até status deixar de ser pending.' };
}

/** `get_change_status`: igual ao job normal, mas expira um job de imagem travado. */
export async function getAgentChangeStatus(ownerId, requestId) {
  const state = await getAgentVisualJobInternal(ownerId, requestId);
  const job = state.job;
  if (!isImageJobStale(job)) {
    if (job.status !== 'pending') {
      await settleTerminalState(ownerId, requestId, state);
    }
    return job;
  }
  const expired = await expireAgentImageJob(ownerId, requestId);
  if (expired.expired) {
    await settleTerminalState(ownerId, requestId, expired);
  }
  return expired.job;
}

/**
 * Reconciliador durável: liquida jobs terminais e expira pendentes abandonados.
 * Repetições são seguras porque cada operação de quota é idempotente e o
 * marcador persistente só é gravado depois de todas concluírem.
 */
export async function reconcileAgentImageCredits({ limit = 50 } = {}) {
  const candidates = await listAgentImageJobsForSettlement({ limit });
  const result = { scanned:candidates.length, settled:0, pending:0, failed:0 };
  for (const candidate of candidates) {
    const ownerId = candidate.ownerId;
    const requestId = candidate.job?.requestId;
    try {
      let state = candidate;
      if (state.job?.status === 'pending') {
        if (!isImageJobStale(state.job)) {
          result.pending += 1;
          continue;
        }
        state = await expireAgentImageJob(ownerId, requestId);
      }
      if (await settleTerminalState(ownerId, requestId, state)) result.settled += 1;
      else result.pending += 1;
    } catch (error) {
      result.failed += 1;
      console.error('[agent-image] reconciliation', requestId, error?.message || error);
    }
  }
  return result;
}

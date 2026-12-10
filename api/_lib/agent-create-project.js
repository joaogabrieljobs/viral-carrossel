/**
 * create_project do MCP: grava na biblioteca da conta um projeto vazio com as
 * escolhas do assistente de criação (shared/agent-create-project.js). Não
 * gera texto nem imagem e não consome crédito: a geração roda no app, quando
 * a pessoa abre o projeto e clica em Gerar na Revisão do assistente.
 *
 * Idempotente por requestId: o ID do projeto sai do dono + requestId, e a
 * repetição devolve o mesmo projeto em vez de criar outro.
 */
import { createHash } from 'node:crypto';
import { buildAgentProject } from '../../shared/agent-create-project.js';
import { getAccountLibraryMeta, getAccountProject, putAccountProject } from './library-sync-postgres.js';
import { requestId as checkRequestId } from './agent-visual-batch.js';

const OWNER_ID = /^[A-Za-z0-9_.-]{1,80}$/;

function fail(status, code, message, extra = {}) {
  throw Object.assign(new Error(message), { status, code, ...extra });
}

/** ID estável por conta e requestId; mesmo alfabeto dos IDs do app. */
export function agentProjectId(owner, rid) {
  return `mcp${createHash('sha256').update(`${owner}\u0000${rid}`).digest('hex').slice(0, 16)}`;
}

export const CREATE_PROJECT_NEXT_STEP = 'Projeto criado vazio, com as escolhas do assistente. Nada foi gerado e nenhum crédito foi usado: a geração (roteiro, textos, composição e imagens) roda no app Moont. Abra o projeto em https://moont.ai: o assistente abre na etapa Revisão com tudo preenchido; confira e clique em Gerar.';

function result(project, pendingCreation, { existing = false, script = null } = {}) {
  return {
    projectId: project.id,
    version: project.version,
    status: 'awaiting_generation',
    existing,
    productKind: pendingCreation.productKind,
    format: pendingCreation.formatId,
    narrative: pendingCreation.narrative,
    count: pendingCreation.count,
    density: pendingCreation.density,
    brandId: pendingCreation.brandId,
    withImages: pendingCreation.withImages,
    ...(script ? { ownScript: script } : {}),
    generated: false,
    creditsUsed: 0,
    nextStep: CREATE_PROJECT_NEXT_STEP,
  };
}

export async function createAgentProject(ownerValue, input, deps = {}) {
  const store = {
    getMeta: deps.getAccountLibraryMeta || getAccountLibraryMeta,
    get: deps.getAccountProject || getAccountProject,
    put: deps.putAccountProject || putAccountProject,
    now: deps.now || Date.now,
  };
  if (typeof ownerValue !== 'string' || !OWNER_ID.test(ownerValue)) fail(401, 'agent_account_invalid', 'Conta inválida.');
  const rid = checkRequestId(input?.requestId);
  const { requestId: _rid, ...fields } = input || {};
  const id = agentProjectId(ownerValue, rid);
  const brands = fields.brandId != null ? ((await store.getMeta(ownerValue))?.metadata?.brands || []) : [];
  const built = buildAgentProject(fields, { brands, id, now: store.now() });
  const pendingCreation = { ...built.pendingCreation, requestId: rid };
  const entry = { ...built.entry, doc: { ...built.entry.doc, pendingCreation } };
  try {
    const project = await store.put(ownerValue, entry, { baseVersion: 0 });
    return result(project, pendingCreation, { script: built.script });
  } catch (cause) {
    if (cause?.code !== 'project_conflict' && cause?.code !== 'project_deleted') {
      if (cause?.code === 'project_account_limit' || cause?.code === 'project_account_too_large') {
        fail(409, cause.code, cause.message, cause.limit ? { limit: cause.limit } : {});
      }
      throw cause;
    }
    // Repetição do mesmo pedido: devolve o projeto já criado.
    const current = await store.get(ownerValue, id);
    const saved = current && !current.deleted ? current.entry?.doc?.pendingCreation : null;
    if (saved?.requestId === rid) return result(current, saved, { existing: true, script: built.script });
    fail(409, 'create_request_reused', 'Este requestId já criou um projeto que mudou ou foi excluído. Use outro requestId para criar um novo.',
      current && !current.deleted ? { projectId: id } : {});
  }
}

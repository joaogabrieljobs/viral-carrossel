/** Bearer-only, visual-only batch operations for the local Moont MCP plugin. */
import { applyCors } from './_lib/cors.js';
import { consumeRateLimit, rateLimitResponse } from './_lib/rate-limit.js';
import { authenticateAgentRequest } from './_lib/agent-token-store.js';
import {
  applyAgentTextEdit, applyAgentVisualBatch, getAgentProject,
  listAgentProjects, previewAgentTextEdit, previewAgentVisualBatch, undoAgentVisualBatch,
} from './_lib/agent-visual-batch.js';
import { VISUAL_PATCH_SCHEMA } from './_lib/visual-patch.js';
import { CONTENT_PATCH_SCHEMA } from './_lib/content-patch.js';
import { getAgentChangeStatus, startAgentImageJob } from './_lib/agent-image-generation.js';
import { createAgentProject } from './_lib/agent-create-project.js';
import { SCOPE_IMAGES, SCOPE_READ, SCOPE_WRITE } from '../shared/agent-scopes.js';

export const config = { maxDuration: 300 };
export const MAX_BODY_BYTES = 2 * 1024 * 1024;

/**
 * Permissão exigida por ação. Gerar imagem consome crédito do plano e exige
 * `images:generate` além da escrita (MOONT-MCP-01).
 */
export function agentScopeFor(method, action) {
  if (method !== 'POST' || action === 'preview' || action === 'preview_text') return SCOPE_READ;
  if (action === 'generate_image') return [SCOPE_WRITE, SCOPE_IMAGES];
  return SCOPE_WRITE;
}

function parseBody(req) {
  const raw = req.body;
  if (typeof raw === 'string') {
    if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
      throw Object.assign(new Error('Pedido demasiado grande.'), { status: 413, code: 'visual_body_too_large' });
    }
    try { return JSON.parse(raw); } catch { return null; }
  }
  if (raw && Buffer.byteLength(JSON.stringify(raw), 'utf8') > MAX_BODY_BYTES) {
    throw Object.assign(new Error('Pedido demasiado grande.'), { status: 413, code: 'visual_body_too_large' });
  }
  return raw;
}

function errorResponse(res, cause) {
  const validationErrors = new Set(['project_bad_cursor', 'project_bad_limit', 'project_bad_id']);
  const status = Number.isInteger(cause?.status) && cause.status >= 400 && cause.status < 600
    ? cause.status : validationErrors.has(cause?.code) ? 400
      : cause?.code === 'library_storage_unconfigured'
      || cause?.code === 'library_storage_unavailable' ? 503 : 500;
  const code = cause?.code || 'visual_batch_error';
  if (status >= 500) console.error('[agent-visual-batch]', code);
  const safeMessage = status >= 500
    ? 'Não foi possível acessar seus projetos agora.'
    : cause.message || 'Não foi possível concluir a alteração.';
  return res.status(status).json({ error: safeMessage, code,
    ...(Number.isSafeInteger(cause?.cloudVersion) ? { cloudVersion: cause.cloudVersion } : {}),
    ...(Array.isArray(cause?.slideIds) ? { slideIds: cause.slideIds } : {}),
    ...(Number.isSafeInteger(cause?.needed) ? { needed: cause.needed, remaining: cause.remaining ?? null } : {}),
    ...(status === 400 && cause?.path ? { path: cause.path } : {}),
    ...(Array.isArray(cause?.brands) ? { brands: cause.brands } : {}),
    ...(typeof cause?.projectId === 'string' ? { projectId: cause.projectId } : {}),
    ...(Array.isArray(cause?.lockedHits) ? { lockedHits: cause.lockedHits } : {}),
  });
}

export default async function handler(req, res) {
  applyCors(req, res);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ error: 'Use GET ou POST.', code: 'visual_method_invalid' });
  }
  if (process.env.LIBRARY_SYNC_BACKEND !== 'postgres') {
    return res.status(503).json({ error: 'Biblioteca na nuvem indisponível.', code: 'project_backend_disabled' });
  }

  try {
    const limited = await consumeRateLimit(req, {
      limit: 120, windowMs: 60_000, keyPrefix: 'agent-visual-batch',
    });
    if (limited) return rateLimitResponse(res, limited.retryAfterSec);

    const body = req.method === 'POST' ? parseBody(req) : null;
    if (req.method === 'POST' && (!body || typeof body !== 'object' || Array.isArray(body))) {
      return res.status(400).json({ error: 'JSON inválido.', code: 'visual_body_invalid' });
    }
    const scope = agentScopeFor(req.method, body?.action);
    const agent = await authenticateAgentRequest(req, { scope });
    const byKey = await consumeRateLimit(req, {
      limit: 120, windowMs: 60_000, keyPrefix: 'agent-visual-account', subject: agent.tokenId,
    });
    if (byKey) return rateLimitResponse(res, byKey.retryAfterSec);
    // MOONT-MCP-06: o limite "por conta" era por chave; várias chaves da mesma
    // conta somavam vários baldes. Este balde é da conta inteira.
    const byOwner = await consumeRateLimit(req, {
      limit: 120, windowMs: 60_000, keyPrefix: 'agent-owner', subject: agent.ownerId,
    });
    if (byOwner) return rateLimitResponse(res, byOwner.retryAfterSec);

    if (req.method === 'GET') {
      const op = req.query?.op || 'projects';
      if (op === 'schema') return res.status(200).json({ ok: true, schema: VISUAL_PATCH_SCHEMA });
      if (op === 'content_schema') return res.status(200).json({ ok: true, schema: CONTENT_PATCH_SCHEMA });
      if (op === 'projects') {
        const rawLimit = req.query?.limit;
        const limit = rawLimit == null ? 25 : Number(rawLimit);
        const result = await listAgentProjects(agent.ownerId, { cursor: req.query?.cursor, limit });
        return res.status(200).json({ ok: true, ...result });
      }
      if (op === 'project') {
        const includeText = req.query?.includeText === '1' || req.query?.includeText === 'true';
        const project = await getAgentProject(agent.ownerId, req.query?.id, {
          includeText, includeShare: agent.scopes.includes(SCOPE_WRITE),
        });
        return res.status(200).json({ ok: true, project });
      }
      if (op === 'job') {
        const job = await getAgentChangeStatus(agent.ownerId, req.query?.requestId);
        return res.status(200).json({ ok: true, job });
      }
      return res.status(400).json({ error: 'Operação inválida.', code: 'visual_operation_invalid' });
    }

    if (body.action === 'preview') {
      const result = await previewAgentVisualBatch(agent.ownerId, body);
      return res.status(200).json({ ok: true, ...result });
    }
    if (body.action === 'apply') {
      const job = await applyAgentVisualBatch(agent.ownerId, agent.tokenId, body);
      return res.status(200).json({ ok: true, job });
    }
    if (body.action === 'preview_text') {
      const result = await previewAgentTextEdit(agent.ownerId, body);
      return res.status(200).json({ ok: true, ...result });
    }
    if (body.action === 'apply_text') {
      const job = await applyAgentTextEdit(agent.ownerId, agent.tokenId, body);
      return res.status(200).json({ ok: true, job });
    }
    if (body.action === 'generate_image') {
      const job = await startAgentImageJob(agent.ownerId, agent.tokenId, body);
      return res.status(200).json({ ok: true, job });
    }
    if (body.action === 'create_project') {
      const { action: _action, ...input } = body;
      const project = await createAgentProject(agent.ownerId, input);
      return res.status(200).json({ ok: true, project });
    }
    if (body.action === 'undo') {
      const job = await undoAgentVisualBatch(agent.ownerId, body);
      return res.status(200).json({ ok: true, job });
    }
    return res.status(400).json({ error: 'Ação inválida.', code: 'visual_action_invalid' });
  } catch (cause) {
    return errorResponse(res, cause);
  }
}

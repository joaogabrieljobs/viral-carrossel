/**
 * POST /api/feedback: "Enviar feedback" dentro do app. SÓ com sessão: sem
 * cookie verificado a resposta é 401 e nada é gravado. O dono do feedback é o
 * da sessão, nunca o do corpo (`user_id` enviado é ignorado).
 *
 * Limite: 10 por hora por conta. A chave é a conta (`subject`), não o IP:
 * trocar de rede não zera o limite.
 */
import { waitUntil } from '@vercel/functions';
import { applyCors, rejectCrossSiteRequest } from './_lib/cors.js';
import { readCurrentAccessCookie } from './_lib/access.js';
import { resolveLibraryOwnerId } from './_lib/library-sync-store.js';
import { consumeRateLimit, rateLimitResponse } from './_lib/rate-limit.js';
import { readJsonBody } from './_lib/inbox-http.js';
import { createCreatorsFeedbackStore } from './_lib/creators-feedback-store.js';
import { sendOwnerNotice } from './_lib/team-alert.js';
import { FEEDBACK_LIMITES, FEEDBACK_TIPO_LABELS, validarFeedback } from '../shared/feedback.js';

export const config = { maxDuration: 15 };

export const FEEDBACK_RATE = { limit: 10, windowMs: 60 * 60_000, keyPrefix: 'feedback', failClosed: true };

export function createFeedbackHandler({
  store = createCreatorsFeedbackStore(),
  readAccess = readCurrentAccessCookie,
  notify = sendOwnerNotice,
  wait = waitUntil,
  consume = consumeRateLimit,
} = {}) {
  return async function handler(req, res) {
    applyCors(req, res, { credentials: true });
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método não permitido.' });
    if (rejectCrossSiteRequest(req, res)) return;

    let access;
    try { access = await readAccess(req); }
    catch { return res.status(503).json({ ok: false, error: 'Não foi possível verificar sua sessão. Tente de novo.' }); }
    const owner = access?.customerId ? resolveLibraryOwnerId(access) : '';
    if (!owner) return res.status(401).json({ ok: false, error: 'Entre na sua conta para enviar feedback.' });

    const limited = await consume(req, { ...FEEDBACK_RATE, subject: owner });
    if (limited) return rateLimitResponse(res, limited.retryAfterSec);

    const parsed = readJsonBody(req, FEEDBACK_LIMITES.corpo);
    if (parsed.error === 'too_large') return res.status(413).json({ ok: false, error: 'Pedido grande demais.' });
    if (parsed.error) return res.status(400).json({ ok: false, error: 'Pedido inválido.' });

    const v = validarFeedback(parsed.body);
    if (!v.ok) return res.status(400).json({ ok: false, error: 'Confira os campos.', campos: v.campos });

    let id;
    try {
      ({ id } = await store.insertFeedback(v.dados, owner));
    } catch (error) {
      console.error('[api/feedback] gravação falhou:', error?.message || error);
      return res.status(500).json({ ok: false, error: 'Não conseguimos enviar agora. Tente de novo em instantes.' });
    }

    try {
      const d = v.dados;
      const trecho = [...d.message].slice(0, 140).join('').replace(/\s+/g, ' ');
      const aviso = Promise.resolve(notify({
        key: `feedback/${id}`,
        subject: `[Moont · Feedback] ${FEEDBACK_TIPO_LABELS[d.type]}`,
        text: `${FEEDBACK_TIPO_LABELS[d.type]} de ${owner}${d.page ? ` em ${d.page}` : ''}: ${trecho}\nAbra o console admin (moont.ai/admin) para ver.`,
      })).catch((error) => console.warn('[api/feedback] aviso falhou:', error?.message || error));
      wait(aviso);
    } catch (error) {
      console.warn('[api/feedback] aviso falhou:', error?.message || error);
    }

    return res.status(200).json({ ok: true });
  };
}

export default createFeedbackHandler();

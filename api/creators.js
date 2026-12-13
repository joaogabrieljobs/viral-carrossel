/**
 * POST /api/creators: candidatura "Seja um Moont Creator". PÚBLICA: quem não
 * tem conta também se candidata.
 *
 * Ordem, do mais barato ao mais caro:
 *  1. método e pedido vindo de outro site;
 *  2. limite de 5 por hora por IP. A chave é o IP (x-real-ip da Vercel, que o
 *     cliente não escolhe) e NUNCA o cookie: cookie é texto livre numa rota
 *     pública, e um novo a cada tentativa zeraria o limite;
 *  3. tamanho do corpo;
 *  4. campo-isca: preenchido = robô, responde sucesso e não grava nem avisa;
 *  5. validação (`shared/creators.js`);
 *  6. `user_id` só do cookie VERIFICADO (assinatura, validade e revogação),
 *     jamais do corpo; sem sessão válida a candidatura fica sem dono;
 *  7. grava; depois avisa o dono. Falha no aviso NÃO falha o pedido.
 */
import { waitUntil } from '@vercel/functions';
import { applyCors, rejectCrossSiteRequest } from './_lib/cors.js';
import { readCurrentAccessCookie } from './_lib/access.js';
import { resolveLibraryOwnerId } from './_lib/library-sync-store.js';
import { consumeRateLimit, rateLimitResponse } from './_lib/rate-limit.js';
import { readJsonBody } from './_lib/inbox-http.js';
import { createCreatorsFeedbackStore } from './_lib/creators-feedback-store.js';
import { sendOwnerNotice } from './_lib/team-alert.js';
import { AREA_LABELS, CAMPO_ISCA, LIMITES, validarCandidatura } from '../shared/creators.js';

export const config = { maxDuration: 15 };

export const CREATORS_RATE = { limit: 5, windowMs: 60 * 60_000, keyPrefix: 'creators', failClosed: true };

export function createCreatorsHandler({
  store = createCreatorsFeedbackStore(),
  readAccess = readCurrentAccessCookie,
  notify = sendOwnerNotice,
  wait = waitUntil,
  consume = consumeRateLimit,
} = {}) {
  return async function handler(req, res) {
    applyCors(req, res);
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método não permitido.' });
    if (rejectCrossSiteRequest(req, res)) return;

    // Sem `subject` de propósito: a chave é o IP.
    const limited = await consume(req, CREATORS_RATE);
    if (limited) return rateLimitResponse(res, limited.retryAfterSec);

    const parsed = readJsonBody(req, LIMITES.corpo);
    if (parsed.error === 'too_large') return res.status(413).json({ ok: false, error: 'Pedido grande demais.' });
    if (parsed.error) return res.status(400).json({ ok: false, error: 'Pedido inválido.' });

    // Robô: o campo-isca existe só no HTML, escondido. Finge sucesso e não guarda nada.
    const isca = parsed.body[CAMPO_ISCA];
    if (isca !== undefined && isca !== null && String(isca).trim() !== '') {
      return res.status(200).json({ ok: true });
    }

    const v = validarCandidatura(parsed.body);
    if (!v.ok) return res.status(400).json({ ok: false, error: 'Confira os campos.', campos: v.campos });

    // Dono da candidatura = sessão verificada, ou ninguém. Nunca o corpo.
    let userId = null;
    try {
      const access = await readAccess(req);
      userId = access?.customerId ? (resolveLibraryOwnerId(access) || null) : null;
    } catch { userId = null; }

    let id;
    try {
      ({ id } = await store.insertCreator(v.dados, userId));
    } catch (error) {
      console.error('[api/creators] gravação falhou:', error?.message || error);
      // Texto fixo: nunca devolve a mensagem do banco ao visitante.
      return res.status(500).json({ ok: false, error: 'Não conseguimos salvar agora. Tente de novo em instantes.' });
    }

    try {
      const d = v.dados;
      // Texto puro: o que a pessoa escreveu não vira formatação.
      const aviso = Promise.resolve(notify({
        key: `creator/${id}`,
        subject: '[Moont · Creator] Nova candidatura',
        text: `Nova candidatura de creator: ${d.name.slice(0, 80)} (${AREA_LABELS[d.area] || d.area}) · ${d.email}\nAbra o console admin (moont.ai/admin) para ler e responder.`,
      })).catch((error) => console.warn('[api/creators] aviso falhou:', error?.message || error));
      wait(aviso);
    } catch (error) {
      console.warn('[api/creators] aviso falhou:', error?.message || error);
    }

    return res.status(200).json({ ok: true });
  };
}

export default createCreatorsHandler();

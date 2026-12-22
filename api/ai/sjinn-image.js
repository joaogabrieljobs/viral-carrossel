/**
 * POST /api/ai/sjinn-image
 * Gera 1 imagem GPT Image 2 via SJinn (chave só no servidor) e consome quota do plano.
 *
 * Body: { prompt: string, aspectRatio?: '2:3'|'1:1'|..., imageList?: (HTTPS | data URL)[] }
 * Resposta: { b64_json, mime, quota: { used, limit, remaining, tier } }
 */
import { publicErrorBody } from '../_lib/public-error.js';
import { waitUntil } from '@vercel/functions';
import { randomUUID } from 'node:crypto';
import { applyCors } from '../_lib/cors.js';
import { requireActiveSubscription } from '../_lib/require-access.js';
import { resolveAccountEntitlement } from '../_lib/account-entitlements.js';
import { billingDisabled } from '../_lib/access.js';
import { imageLimitForEntitlement } from '../_lib/plans.js';
import {
  consumeImageCredit,
  refundImageCredit,
  settleImageCredit,
  getQuotaUsage,
  rememberImageResult,
  recallImageResult,
  rememberImageTask,
  recallImageTask,
} from '../_lib/image-quota.js';
import { consumeRateLimit, rateLimitResponse } from '../_lib/rate-limit.js';
import { parseImageReferences, assertReferenceStorageConfigured, stageImageReferences } from '../_lib/image-references.js';
import { SJINN_PROMPT_LIMIT } from '../../shared/image-prompt.js';
import {
  isSjinnConfigured,
  createGptImage2Task,
  waitForSjinnTask,
  checkSjinnTask,
  downloadImageAsBase64,
  extractSjinnOutputUrl,
  SJINN_DEADLINE_MS,
} from '../_lib/sjinn.js';

export const config = {
  // Plano Pro permite 300 s. Geração típica ~82 s, com cauda bem acima disso.
  maxDuration: 300,
};

function readBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return req.body;
}

export default async function handler(req, res) {
  const startedAt = Date.now();
  applyCors(req, res, { credentials: true });
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const limited = await consumeRateLimit(req, { limit: 12, windowMs: 60_000, keyPrefix: 'sjinn-img' });
  if (limited) return rateLimitResponse(res, limited.retryAfterSec);

  if (!isSjinnConfigured()) {
    return res.status(503).json({
      error: 'Geração de imagem indisponível no momento. Tente de novo ou use a sua chave em Configurar IA.',
      code: 'sjinn_unconfigured',
    });
  }

  const access = await requireActiveSubscription(req, res);
  if (!access) return;

  const body = readBody(req);
  const prompt = String(body.prompt || '').trim();
  if (prompt.length < 8) {
    return res.status(400).json({ error: 'O pedido de imagem está curto demais. Escreva pelo menos 8 caracteres.', code: 'prompt_too_short' });
  }
  // O navegador monta o pedido completo dentro deste mesmo limite (blocos
  // opcionais saem inteiros). Acima dele o pedido é recusado antes de reservar
  // crédito, em vez de seguir cortado para o gerador.
  if (prompt.length > SJINN_PROMPT_LIMIT) {
    return res.status(400).json({
      error: `O pedido de imagem passou do limite de ${SJINN_PROMPT_LIMIT} caracteres. Encurte a direção da imagem e tente de novo. Nenhum crédito foi usado.`,
      code: 'prompt_too_long',
      limit: SJINN_PROMPT_LIMIT,
    });
  }

  const suppliedOperationId = body.operationId ?? req.headers?.['x-idempotency-key'];
  if (suppliedOperationId != null
    && (typeof suppliedOperationId !== 'string'
      || suppliedOperationId.length > 160
      || !/^[A-Za-z0-9._:-]+$/.test(suppliedOperationId))) {
    return res.status(400).json({ error: 'Identificador da geração inválido.', code: 'invalid_operation_id' });
  }
  // `mcp_` é um namespace interno derivado de requestId + slideId. Permitir
  // que o editor reserve esses IDs deixa duas gerações reutilizarem o mesmo
  // débito. O cliente escolhe IDs próprios, mas nunca os reservados do agente.
  if (typeof suppliedOperationId === 'string' && /^mcp_/i.test(suppliedOperationId)) {
    return res.status(400).json({
      error: 'Identificador reservado para integrações. Inicie uma nova geração.',
      code: 'reserved_operation_id',
    });
  }
  // Browsers antigos continuam utilizáveis, mas novos clientes enviam o mesmo
  // ID em cada tentativa de rede para não descontar duas vezes.
  const operationId = suppliedOperationId || randomUUID();
  // Contexto opcional para explicar a cobrança na conta. A persistência
  // sanitiza e limita os campos; clientes antigos podem continuar omitindo-o.
  const usageContext = body.usageContext && typeof body.usageContext === 'object'
    && !Array.isArray(body.usageContext)
    ? body.usageContext
    : undefined;

  let references;
  try {
    references = parseImageReferences(body.imageList ?? []);
    assertReferenceStorageConfigured(references);
  } catch (e) {
    return res.status(e.code === 'reference_storage_unconfigured' ? 503 : 400).json({ error: `${e.message} Nenhum crédito foi usado.`, code: e.code });
  }

  const aspectRatio = ['1:1', '16:9', '9:16', '3:2', '2:3', 'auto'].includes(body.aspectRatio)
    ? body.aspectRatio
    : '2:3';
  // Modo plano é sempre 1K — custo por resolução não está no preço do plano (auditoria L3).
  const resolution = '1K';
  void body.resolution;

  let tier = 'creator';
  let periodStartSec = null;
  let periodEndSec = null;
  let customerId = access.customerId || 'billing-disabled';
  let limit = 50;
  let unlimited = false;

  try {
    if (billingDisabled() || access.billingDisabled) {
      tier = 'max';
      limit = 300;
      customerId = `dev:${access.email || 'local'}`;
      const now = new Date();
      periodStartSec = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000;
      periodEndSec = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) / 1000;
    } else {
      const entitlement = await resolveAccountEntitlement(access.customerId);
      if (!entitlement.active) {
        return res.status(402).json({ error: 'Assinatura inativa.' });
      }
      tier = entitlement.tier;
      periodStartSec = entitlement.quotaPeriodStartSec;
      periodEndSec = entitlement.quotaPeriodEndSec;
      limit = imageLimitForEntitlement(entitlement);
      unlimited = entitlement.unlimitedImages === true;
      customerId = access.customerId;
    }
  } catch (e) {
    console.error('[sjinn-image] plan resolve', e?.message || e);
    return res.status(503).json({ error: 'Não foi possível verificar o plano.' });
  }

  if (limit <= 0) {
    return res.status(402).json({
      error: 'O plano Essencial não inclui geração de imagem. Faça upgrade para o Criador ou ative sua chave em Configurações → Avançado.',
      code: 'plan_no_images',
      tier,
      quota: { used: 0, limit: 0, remaining: 0, tier, status: 'available', available: true, allowed: false },
    });
  }

  if (!periodStartSec || !periodEndSec) {
    return res.status(503).json({
      error: 'Não foi possível confirmar o período da assinatura. Nenhum crédito foi usado.',
      code: 'quota_period_unavailable',
      quota: { used: null, limit, remaining: null, tier, status: 'unavailable', available: false, allowed: false, code: 'quota_period_unavailable' },
    });
  }

  let consumed;
  try {
    consumed = await consumeImageCredit({
      customerId,
      periodStartSec,
      periodEndSec,
      limit,
      operationId,
      metadata: usageContext,
    });
  } catch (e) {
    console.error('[sjinn-image] quota', e?.message || e);
    return res.status(503).json({
      error: 'Não foi possível reservar crédito de imagem. Tente de novo.',
      code: 'quota_store_error',
      quota: { used: null, limit, remaining: null, tier, status: 'unavailable', available: false, allowed: false, code: 'quota_store_unavailable' },
    });
  }

  if (!consumed.allowed) {
    if (consumed.reason === 'billing_review') {
      return res.status(403).json({
        error: 'A geração de imagens está pausada enquanto revisamos um reembolso ou contestação desta conta. Fale com o suporte.',
        code: 'billing_review',
      });
    }
    if (consumed.replayed) {
      // Mesma operação já paga (resposta perdida): devolve a mesma imagem,
      // sem gerar nem cobrar de novo (MOO-10).
      let previousUrl = await recallImageResult({ customerId, periodStartSec, operationId }).catch(() => null);
      if (!previousUrl) {
        // BE-02: a espera anterior estourou o prazo com a task já paga. Recolhe
        // o resultado dela em vez de gerar (e pagar) outra imagem.
        const paidTaskId = await recallImageTask({ customerId, periodStartSec, operationId }).catch(() => null);
        if (paidTaskId) {
          const check = await checkSjinnTask(paidTaskId).catch((error) => {
            console.error('[sjinn-image] replay check', error?.message || error);
            return null;
          });
          if (check?.state === 'done') {
            const doneUrl = extractSjinnOutputUrl(check.data);
            if (doneUrl) {
              await rememberImageResult({ customerId, periodStartSec, operationId, url: doneUrl, undelivered: true })
                .catch((error) => console.error('[sjinn-image] remember', error?.message || error));
              previousUrl = doneUrl;
            }
          } else if (check?.state === 'failed') {
            await refundImageCredit({ customerId, periodStartSec, operationId, metadata: usageContext })
              .catch((error) => console.error('[sjinn-image] refund', error?.message || error));
            const usage = await getQuotaUsage({ customerId, periodStartSec, limit }).catch(() => null);
            return res.status(502).json({
              error: 'Não foi possível gerar a imagem agora. O crédito foi devolvido; tente novamente em instantes.',
              code: 'sjinn_error',
              tier,
              quota: usage
                ? { used: usage.used, limit: usage.limit, remaining: usage.remaining, tier, status: 'available', available: true, allowed: usage.allowed }
                : { used: null, limit, remaining: null, tier, status: 'unavailable', available: false, allowed: false, code: 'quota_store_unavailable' },
            });
          }
        }
      }
      if (previousUrl) {
        try {
          const { b64_json, mime } = await downloadImageAsBase64(previousUrl);
          // BE-02: entregue agora; sem confirmar, o reconciliador devolveria o crédito.
          const settled = consumed.reason === 'already_reserved'
            ? await settleImageCredit({ customerId, periodStartSec, operationId, metadata: usageContext })
              .catch((error) => { console.error('[sjinn-image] replay settle', error?.message || error); return null; })
            : null;
          // O reconciliador devolveu o crédito durante o download: a operação acabou.
          if (settled?.status === 'refunded') {
            const remaining = Math.max(0, consumed.limit - settled.used);
            return res.status(409).json({
              error: 'O crédito desta imagem já foi devolvido. Gere de novo para criar outra.',
              code: 'image_operation_replayed',
              pending: false,
              operationId,
              quota: { used: settled.used, limit: consumed.limit, remaining,
                tier, status: 'available', available: true, allowed: remaining > 0 },
            });
          }
          return res.status(200).json({
            b64_json, mime, operationId, tier, replayed: true,
            quota: { used: consumed.used, limit: consumed.limit, remaining: consumed.remaining,
              tier, status: 'available', available: true, allowed: consumed.remaining > 0 },
          });
        } catch (error) {
          console.error('[sjinn-image] replay download', error?.message || error);
        }
      }
      return res.status(409).json({
        error: consumed.reason === 'already_reserved'
          ? 'Esta imagem já está sendo gerada. Aguarde o resultado da primeira tentativa.'
          : 'Esta tentativa de geração já foi concluída. Inicie uma nova geração para outra imagem.',
        code: 'image_operation_replayed',
        // BE-02: só uma reserva aberta ainda pode entregar a imagem.
        pending: consumed.reason === 'already_reserved',
        operationId,
        quota: { used: consumed.used, limit: consumed.limit, remaining: consumed.remaining,
          tier, status: 'available', available: true, allowed: consumed.remaining > 0 },
      });
    }
    return res.status(402).json({
      error: 'Quota de imagens esgotada neste ciclo. Faça upgrade ou aguarde a renovação.',
      code: 'quota_exhausted',
      tier,
      quota: {
        used: consumed.used,
        limit: consumed.limit,
        remaining: 0,
        tier,
        status: 'available',
        available: true,
        allowed: false,
      },
    });
  }

  let cleanupReferences;
  // BE-02: com a task paga, só falha definitiva do provedor devolve o crédito.
  let taskSaved = false;
  let resultSaved = false;
  let resultUrl = null;
  try {
    const staged = await stageImageReferences(references);
    cleanupReferences = staged.cleanup;
    const imageList = staged.imageList;
    const taskId = await createGptImage2Task({ prompt, aspectRatio, resolution, imageList });
    // MOO-29: registra a tarefa paga na operação antes do polling. Falha aqui
    // não interrompe a geração.
    taskSaved = await Promise.resolve()
      .then(() => rememberImageTask({ customerId, periodStartSec, operationId, taskId }))
      .then((saved) => saved === true)
      .catch((error) => { console.error('[sjinn-image] remember task', error?.message || error); return false; });
    // Upload e autenticação usam o mesmo orçamento; sobram download, reembolso e limpeza.
    const data = await waitForSjinnTask(taskId, { deadlineMs: Math.max(1, SJINN_DEADLINE_MS - (Date.now() - startedAt)) });
    const url = extractSjinnOutputUrl(data);
    if (!url) throw new Error('A geração de imagem não devolveu resultado.');
    // Guarda o endereço antes de baixar: se o download falhar, a repetição
    // com o mesmo operationId baixa de novo em vez de pagar outra task.
    resultSaved = await rememberImageResult({ customerId, periodStartSec, operationId, url })
      .then((saved) => saved === true)
      .catch((error) => { console.error('[sjinn-image] remember', error?.message || error); return false; });
    resultUrl = url;
    const { b64_json, mime } = await downloadImageAsBase64(url);

    // A reserva já descontou o crédito. Se apenas esta anotação falhar, a
    // imagem e o débito permanecem válidos; não refazer a geração nem devolver.
    try {
      await settleImageCredit({
        customerId,
        periodStartSec,
        operationId,
        metadata: { ...usageContext, imageId: taskId },
      });
    } catch (settleError) {
      console.error('[sjinn-image] settle', settleError?.message || settleError);
    }

    return res.status(200).json({
      b64_json,
      mime,
      taskId,
      operationId,
      tier,
      quota: {
        used: consumed.used,
        limit: consumed.limit,
        remaining: consumed.remaining,
        tier,
        status: 'available',
        available: true,
        allowed: consumed.remaining > 0,
        ...(unlimited ? { unlimited: true } : {}),
      },
      ...(consumed.degraded ? { quotaDegraded: true } : {}),
    });
  } catch (e) {
    console.error('[sjinn-image]', e?.message || e);
    const keepForRetry = resultSaved ? 'download' : (taskSaved && e?.code === 'sjinn_timeout' ? 'timeout' : null);
    if (keepForRetry) {
      // A reserva fica: a repetição recolhe a mesma imagem. Se ninguém voltar,
      // o reconciliador decide em 15 min (imagem não entregue volta como crédito).
      if (keepForRetry === 'download') {
        await rememberImageResult({ customerId, periodStartSec, operationId, url: resultUrl, undelivered: true })
          .catch((error) => console.error('[sjinn-image] undelivered', error?.message || error));
      }
      const usage = await getQuotaUsage({ customerId, periodStartSec, limit }).catch(() => null);
      const pending = keepForRetry === 'timeout';
      return res.status(pending ? 504 : 502).json({
        error: pending
          ? 'A imagem ainda está sendo finalizada. Tente de novo em instantes: se ela terminar, você a recebe sem gastar outro crédito; se não terminar, o crédito volta.'
          : 'A imagem foi gerada, mas não conseguimos baixá-la agora. Tente novamente: você a recebe sem gastar outro crédito.',
        code: pending ? 'sjinn_pending' : 'sjinn_download_failed',
        operationId,
        tier,
        quota: usage
          ? { used: usage.used, limit: usage.limit, remaining: usage.remaining, tier, status: 'available', available: true, allowed: usage.allowed }
          : { used: null, limit, remaining: null, tier, status: 'unavailable', available: false, allowed: false, code: 'quota_store_unavailable' },
      });
    }
    try {
      await refundImageCredit({ customerId, periodStartSec, operationId, metadata: usageContext });
    } catch (refundErr) {
      console.error('[sjinn-image] refund', refundErr?.message || refundErr);
    }
    const usage = await getQuotaUsage({ customerId, periodStartSec, limit }).catch(() => null);
    // MOONT-0912-12: a mensagem do provedor fica no log; o código do app segue.
    const publicBody = publicErrorBody(e, 'sjinn_error',
      'Não foi possível gerar a imagem agora. O crédito foi devolvido; tente novamente em instantes.');
    return res.status(502).json({
      error: publicBody.error,
      code: /^[a-z]+(?:_[a-z]+)+$/.test(String(e?.code || '')) ? e.code : publicBody.code,
      tier,
      quota: usage
        ? { used: usage.used, limit: usage.limit, remaining: usage.remaining, tier, status: 'available', available: true, allowed: usage.allowed }
        : { used: null, limit, remaining: null, tier, status: 'unavailable', available: false, allowed: false, code: 'quota_store_unavailable' },
    });
  } finally {
    // A resposta já saiu. Na Vercel, o que roda depois dela só é garantido
    // quando entregue ao `waitUntil` (IA-06): sem isso a instância podia ser
    // suspensa e a foto de referência ficava no Blob até a limpeza diária.
    const cleanup = cleanupReferences?.();
    if (cleanup) waitUntil(cleanup);
  }
}

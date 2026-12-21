/**
 * Quota mensal de imagens SJinn por customerId + período de facturação.
 *
 * Três caminhos, por ordem de preferência:
 *   1. Upstash Redis REST — incremento atómico, é o melhor quando existe.
 *   2. Metadados do cliente Stripe — sem serviço extra, sobrevive a cold starts.
 *      É o que segura a quota desde que a base Upstash deste projeto foi apagada.
 *   3. Map em memória — só testes e dev (nunca em produção Vercel — BE-005).
 *
 * O caminho 2 existe porque o 3 não é quota nenhuma: reiniciava a cada instância,
 * logo um assinante gerava sem limite e a plataforma pagava (auditoria H5).
 */
import { stripeQuotaGet, stripeQuotaConsume, stripeQuotaRefund } from './quota-stripe-store.js';
import { isUpstashDisabled } from './upstash-config.js';

const memory = new Map();
const imageOps = new Map();
const imageResults = new Map();
const imageTasks = new Map();

/** Tecto por instância no último recurso (não-prod / testes). Em prod falha fechado. */
export const DEGRADED_FALLBACK_CAP = 25;
let _warnedNoUpstash = false;

function hasUpstash() {
  // Unitários usam só memória (Upstash de prod/local pode estar offline e estourar timeout).
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return false;
  if (isUpstashDisabled()) return false;
  return !!(
    process.env.UPSTASH_REDIS_REST_URL?.trim()
    && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );
}

function isProductionQuotaStrict() {
  return process.env.VERCEL_ENV === 'production';
}

function quotaKey(customerId, periodStartSec) {
  return `vc:imgquota:${customerId}:${periodStartSec || 'nop'}`;
}

function usesPostgresQuota() {
  return process.env.IMAGE_QUOTA_BACKEND === 'postgres';
}

async function upstash(command) {
  const base = process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4_000);
  try {
    const res = await fetch(`${base}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Upstash ${res.status}: ${text.slice(0, 200)}`);
    }
    const json = await res.json();
    if (json?.error) throw new Error('Upstash devolveu erro ao consultar o contador.');
    return json?.result;
  } finally {
    clearTimeout(timer);
  }
}

/** Só há Stripe utilizável com um customerId real (dev com BILLING_DISABLED não tem). */
function podeUsarStripe(customerId) {
  // Nos testes o Stripe está mockado; o caminho só é exercitado quando o próprio
  // teste o pede (VC_QUOTA_ALLOW_STRIPE), para os outros ficarem determinísticos.
  const emTeste = process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
  if (emTeste && process.env.VC_QUOTA_ALLOW_STRIPE !== '1') return false;
  const id = String(customerId || '');
  return id.startsWith('cus_') && !!String(process.env.STRIPE_SECRET_KEY || '').trim();
}

/**
 * Executa no primeiro armazenamento disponível: Upstash, senão Stripe, senão
 * memória. Em produção, se Stripe falhar (sem Upstash), falha fechado — não
 * concede 25 créditos por instância (auditoria BE-005).
 * `memoryFn` recebe `degraded: true` quando a contagem deixou de ser
 * partilhada entre instâncias — é o sinal para aplicar o tecto de último recurso.
 */
async function withQuotaStore(upstashFn, memoryFn, stripeFn, customerId) {
  if (hasUpstash()) {
    try {
      return await upstashFn();
    } catch (e) {
      console.warn('[image-quota] Upstash falhou:', e?.message || e);
    }
  } else if (!_warnedNoUpstash && process.env.VERCEL_ENV === 'production') {
    _warnedNoUpstash = true;
    console.warn('[image-quota] sem Upstash — a contagem vai pelos metadados do cliente Stripe.');
  }
  if (stripeFn && podeUsarStripe(customerId)) {
    try {
      return await stripeFn();
    } catch (e) {
      console.error('[image-quota] contador no Stripe falhou:', e?.message || e);
      if (isProductionQuotaStrict()) {
        const err = new Error('quota_store_unavailable');
        err.code = 'quota_store_unavailable';
        throw err;
      }
    }
  }
  if (isProductionQuotaStrict()) {
    // Sem contador persistente, nem uma configuração incompleta pode conceder
    // créditos por instância ou apresentar saldo fictício em produção.
    const err = new Error('quota_store_unavailable');
    err.code = 'quota_store_unavailable';
    throw err;
  }
  return memoryFn({ degraded: true });
}

function ttlSeconds(periodEndSec) {
  if (!periodEndSec) return 60 * 60 * 24 * 40; // ~40 dias
  const sec = Math.max(60, periodEndSec - Math.floor(Date.now() / 1000) + 3600);
  return sec;
}

async function memoryGet(key) {
  return memory.get(key) || 0;
}

async function memoryIncr(key) {
  // Sem TTL: a chave inclui periodStart, roda sozinha a cada período; a instância é efémera.
  const next = (memory.get(key) || 0) + 1;
  memory.set(key, next);
  return next;
}

async function memoryDecr(key) {
  const cur = memory.get(key) || 0;
  const next = Math.max(0, cur - 1);
  memory.set(key, next);
  return next;
}

function imageOperationKey(customerId, periodStartSec, operationId) {
  const id = String(operationId || '');
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(id)) return '';
  return `vc:imgop:${customerId}:${periodStartSec || 'nop'}:${id}`;
}

function replayResult(status, used) {
  return {
    replayed: true,
    reason: `already_${status || 'reserved'}`,
    used: Number(used) || 0,
  };
}

/**
 * Leitura de migração: toma o maior contador persistente entre Upstash e Stripe.
 * Se qualquer fonte configurada não responder, não presume que o saldo é zero.
 * Não passa pelo router Postgres para evitar recursão durante a importação.
 */
export async function getLegacyQuotaUsage({ customerId, periodStartSec }) {
  const key = quotaKey(customerId, periodStartSec);
  const counts = [];
  try {
    if (hasUpstash()) {
      const value = await upstash(['GET', key]);
      if (value == null) counts.push(0);
      else if (/^\d+$/.test(String(value))) counts.push(Number(value));
      else throw new Error('Contador Upstash inválido.');
    }
    if (podeUsarStripe(customerId)) counts.push(await stripeQuotaGet({ customerId, periodStartSec }));
    if (counts.length === 0) {
      if (isProductionQuotaStrict()) throw new Error('Nenhum contador persistente disponível.');
      counts.push(await memoryGet(key));
    }
    const used = Math.max(...counts);
    if (!Number.isSafeInteger(used) || used < 0) throw new Error('Contador legado inválido.');
    return { used };
  } catch (error) {
    console.error('[image-quota] migração do contador falhou:', error?.message || error);
    throw Object.assign(new Error('quota_store_unavailable'), { code: 'quota_store_unavailable' });
  }
}

/**
 * @returns {{ used: number, remaining: number, limit: number, allowed: boolean }}
 */
export async function getQuotaUsage({ customerId, periodStartSec, periodEndSec, limit }) {
  if (usesPostgresQuota()) {
    const { getQuotaUsagePostgres } = await import('./image-quota-postgres.js');
    return getQuotaUsagePostgres({ customerId, periodStartSec, periodEndSec, limit });
  }
  const key = quotaKey(customerId, periodStartSec);
  const used = Number(await withQuotaStore(
    async () => upstash(['GET', key]),
    async () => memoryGet(key),
    async () => stripeQuotaGet({ customerId, periodStartSec }),
    customerId,
  )) || 0;
  const cap = Math.max(0, Number(limit) || 0);
  return {
    used,
    limit: cap,
    remaining: Math.max(0, cap - used),
    allowed: cap > 0 && used < cap,
  };
}

/** Histórico explicável do ciclo. O backend legado só guarda o total. */
export async function getImageQuotaActivity({ customerId, periodStartSec, limit = 50 }) {
  if (!usesPostgresQuota()) return [];
  const { getImageQuotaActivityPostgres } = await import('./image-quota-postgres.js');
  return getImageQuotaActivityPostgres({ customerId, periodStartSec, limit });
}

/**
 * Consome 1 crédito. Se ultrapassar o limite, reverte e devolve allowed:false.
 */
export async function consumeImageCredit({ customerId, periodStartSec, periodEndSec, limit, operationId, metadata }) {
  if (usesPostgresQuota()) {
    // MOONT-0912-05: conta em revisão por reembolso total ou contestação.
    const { billingHolds } = await import('./billing-holds.js');
    if (await billingHolds().hasOpenHold(customerId)) {
      return { allowed: false, used: 0, limit: Math.max(0, Number(limit) || 0), remaining: 0, reason: 'billing_review' };
    }
    const { consumeImageCreditPostgres } = await import('./image-quota-postgres.js');
    return consumeImageCreditPostgres({ customerId, periodStartSec, periodEndSec, limit, operationId, metadata });
  }
  const cap = Math.max(0, Number(limit) || 0);
  if (cap <= 0) {
    return { allowed: false, used: 0, limit: 0, remaining: 0, reason: 'no_quota' };
  }
  const key = quotaKey(customerId, periodStartSec);
  const ttl = ttlSeconds(periodEndSec);
  const opKey = imageOperationKey(customerId, periodStartSec, operationId);

  let degraded = false;
  const raw = await withQuotaStore(
    async () => {
      if (opKey) {
        const reserved = await upstash(['SET', opKey, 'reserved', 'NX', 'EX', String(ttl)]);
        if (reserved !== 'OK') {
          const status = await upstash(['GET', opKey]);
          const usedNow = Number(await upstash(['GET', key])) || 0;
          return replayResult(status, usedNow);
        }
      }
      const next = Number(await upstash(['INCR', key])) || 0;
      if (next === 1) await upstash(['EXPIRE', key, ttl]);
      if (next > cap) {
        await upstash(['DECR', key]);
        if (opKey) await upstash(['DEL', opKey]);
        return next; // caller vê > cap
      }
      return next;
    },
    async ({ degraded: isDegraded } = {}) => {
      degraded = !!isDegraded;
      if (opKey && imageOps.has(opKey)) {
        return replayResult(imageOps.get(opKey), memory.get(key) || 0);
      }
      const effectiveCap = isDegraded ? Math.min(cap, DEGRADED_FALLBACK_CAP) : cap;
      const next = await memoryIncr(key);
      if (next > effectiveCap) {
        await memoryDecr(key);
        return cap + 1;
      }
      if (opKey) imageOps.set(opKey, 'reserved');
      return next;
    },
    async () => stripeQuotaConsume({ customerId, periodStartSec, cap, operationId: opKey ? operationId : undefined }),
    customerId,
  );
  if (raw && typeof raw === 'object' && raw.replayed) {
    return {
      allowed: false,
      replayed: true,
      reason: raw.reason,
      used: raw.used,
      limit: cap,
      remaining: Math.max(0, cap - raw.used),
    };
  }
  const used = Number(raw) || 0;

  if (used > cap) {
    return {
      allowed: false,
      used: cap,
      limit: cap,
      remaining: 0,
      reason: 'exhausted',
    };
  }

  return {
    allowed: true,
    used,
    limit: cap,
    remaining: Math.max(0, cap - used),
    reason: null,
    degraded,
  };
}

/** Reembolsa 1 crédito (falha SJinn após consumo). */
export async function refundImageCredit({ customerId, periodStartSec, operationId, metadata }) {
  if (usesPostgresQuota()) {
    const { refundImageCreditPostgres } = await import('./image-quota-postgres.js');
    return refundImageCreditPostgres({ customerId, periodStartSec, operationId, metadata });
  }
  const key = quotaKey(customerId, periodStartSec);
  const opKey = imageOperationKey(customerId, periodStartSec, operationId);
  return withQuotaStore(
    async () => {
      if (opKey) {
        // GET -> DECR -> SET permitiria dois reconciliadores devolverem o
        // mesmo crédito. Lua torna a verificação e a mudança uma operação
        // atómica; operationId ausente é no-op para commits ambíguos.
        const script = `
          local status = redis.call('GET', KEYS[2])
          local used = tonumber(redis.call('GET', KEYS[1]) or '0')
          if not status or status == 'refunded' then return used end
          if used > 0 then used = tonumber(redis.call('DECR', KEYS[1]) or '0') end
          if used < 0 then redis.call('SET', KEYS[1], '0'); used = 0 end
          redis.call('SET', KEYS[2], 'refunded', 'EX', ARGV[1])
          return used
        `;
        return Number(await upstash(['EVAL', script, '2', key, opKey, String(ttlSeconds(0))])) || 0;
      }
      const n = Number(await upstash(['DECR', key])) || 0;
      if (n < 0) await upstash(['SET', key, '0']);
      return Math.max(0, n);
    },
    async () => {
      if (opKey && !imageOps.has(opKey)) return memory.get(key) || 0;
      if (opKey && imageOps.get(opKey) === 'refunded') return memory.get(key) || 0;
      const next = await memoryDecr(key);
      if (opKey && imageOps.has(opKey)) imageOps.set(opKey, 'refunded');
      return next;
    },
    async () => stripeQuotaRefund({ customerId, periodStartSec, operationId: opKey ? operationId : undefined }),
    customerId,
  );
}

/** Regista o sucesso; o backend legado já considera a reserva consumida. */
export async function settleImageCredit({ customerId, periodStartSec, operationId, metadata }) {
  if (!usesPostgresQuota()) return { status: 'consumed' };
  const { settleImageCreditPostgres } = await import('./image-quota-postgres.js');
  return settleImageCreditPostgres({ customerId, periodStartSec, operationId, metadata });
}

/** Guarda o endereço da imagem gerada por operação (MOO-10). */
export async function rememberImageResult({ customerId, periodStartSec, operationId, url, undelivered = false }) {
  if (usesPostgresQuota()) {
    const { rememberImageResultPostgres } = await import('./image-quota-postgres.js');
    return rememberImageResultPostgres({ customerId, periodStartSec, operationId, url, undelivered });
  }
  const opKey = imageOperationKey(customerId, periodStartSec, operationId);
  if (!opKey || !/^https:\/\/\S{1,2000}$/.test(String(url || ''))) return false;
  imageResults.set(opKey, url);
  return true;
}

/** Tarefa SJinn criada para a operação (MOO-29). Só Postgres guarda. */
export async function rememberImageTask({ customerId, periodStartSec, operationId, taskId }) {
  if (!usesPostgresQuota()) {
    const opKey = imageOperationKey(customerId, periodStartSec, operationId);
    if (!opKey || !/^[A-Za-z0-9._:-]{1,200}$/.test(String(taskId || ''))) return false;
    imageTasks.set(opKey, String(taskId));
    return true;
  }
  const { rememberImageTaskPostgres } = await import('./image-quota-postgres.js');
  return rememberImageTaskPostgres({ customerId, periodStartSec, operationId, taskId });
}

/**
 * Task SJinn já paga de uma operação ainda reservada (BE-02). Operação
 * devolvida ou liquidada não tem task a recolher.
 */
export async function recallImageTask({ customerId, periodStartSec, operationId }) {
  if (usesPostgresQuota()) {
    const { recallImageTaskPostgres } = await import('./image-quota-postgres.js');
    return recallImageTaskPostgres({ customerId, periodStartSec, operationId });
  }
  const opKey = imageOperationKey(customerId, periodStartSec, operationId);
  return (opKey && imageOps.get(opKey) === 'reserved' && imageTasks.get(opKey)) || null;
}

/** Endereço da imagem já paga desta operação, se houver (MOO-10). */
export async function recallImageResult({ customerId, periodStartSec, operationId }) {
  if (usesPostgresQuota()) {
    const { recallImageResultPostgres } = await import('./image-quota-postgres.js');
    return recallImageResultPostgres({ customerId, periodStartSec, operationId });
  }
  const opKey = imageOperationKey(customerId, periodStartSec, operationId);
  return (opKey && imageOps.get(opKey) !== 'refunded' && imageResults.get(opKey)) || null;
}

/**
 * MOO-28: liquida reservas do editor abandonadas (sem job MCP). Só o backend
 * Postgres guarda a data da reserva; Upstash/Stripe/memória não têm como
 * saber a idade de uma operação, então ali é um no-op explícito.
 */
export async function reconcileStaleImageReservations({ limit = 100, olderThanMinutes = 15 } = {}) {
  if (!usesPostgresQuota()) {
    return { scanned: 0, refunded: 0, consumed: 0, skipped: 0, failed: 0, backend: 'legacy' };
  }
  const { reconcileStaleEditorReservationsPostgres } = await import('./image-quota-postgres.js');
  return reconcileStaleEditorReservationsPostgres({ limit, olderThanMinutes });
}

/** Só testes. */
export function resetMemoryQuotas() {
  memory.clear();
  imageOps.clear();
  imageResults.clear();
  imageTasks.clear();
}

export function isUpstashConfigured() {
  return hasUpstash();
}

/**
 * Registo transacional da quota de imagens. Um período importa o contador
 * anterior antes de aceitar qualquer geração; se a origem falhar, não começa
 * em zero. Cada operação só pode reservar, confirmar ou devolver um crédito.
 */

import { getPostgresConnection } from './postgres-connection.js';

const SQL = {
  period: `/* moont_image_quota_period */
    SELECT owner_id, period_start_sec, period_end_sec, used, legacy_used
    FROM moont.image_quota_periods
    WHERE owner_id = $1 AND period_start_sec = $2`,
  insertPeriod: `/* moont_image_quota_insert_period */
    INSERT INTO moont.image_quota_periods
      (owner_id, period_start_sec, period_end_sec, used, legacy_used)
    VALUES ($1, $2, $3, $4, $4)
    ON CONFLICT (owner_id, period_start_sec) DO NOTHING`,
  lockedPeriod: `/* moont_image_quota_locked_period */
    SELECT owner_id, period_start_sec, period_end_sec, used, legacy_used
    FROM moont.image_quota_periods
    WHERE owner_id = $1 AND period_start_sec = $2 FOR UPDATE`,
  operation: `/* moont_image_quota_operation */
    SELECT status, metadata FROM moont.image_quota_operations
    WHERE owner_id = $1 AND period_start_sec = $2 AND operation_id = $3`,
  activity: `/* moont_image_quota_activity */
    SELECT operation_id, status, metadata, created_at, updated_at
    FROM moont.image_quota_operations
    WHERE owner_id = $1 AND period_start_sec = $2
    ORDER BY created_at DESC
    LIMIT $3`,
  insertOperation: `/* moont_image_quota_insert_operation */
    INSERT INTO moont.image_quota_operations
      (owner_id, period_start_sec, operation_id, status, metadata)
    VALUES ($1, $2, $3, 'reserved', $4::jsonb)`,
  updateOperation: `/* moont_image_quota_update_operation */
    UPDATE moont.image_quota_operations
    SET status = $4, metadata = metadata || $5::jsonb, updated_at = now()
    WHERE owner_id = $1 AND period_start_sec = $2 AND operation_id = $3`,
  mergeOperationMetadata: `/* moont_image_quota_merge_operation_metadata */
    UPDATE moont.image_quota_operations
    SET metadata = metadata || $4::jsonb, updated_at = now()
    WHERE owner_id = $1 AND period_start_sec = $2 AND operation_id = $3`,
  // MOO-28: reservas do editor que nenhum processo liquidou. O prefixo
  // `mcp_` pertence aos jobs do agente, liquidados pelo reconciliador deles.
  // Usa o índice parcial image_quota_operations_pending_idx (status reserved).
  staleReservations: `/* moont_image_quota_stale_reservations */
    SELECT owner_id, period_start_sec, operation_id, metadata, created_at
    FROM moont.image_quota_operations
    WHERE status = 'reserved'
      AND created_at < now() - ($1::integer * interval '1 minute')
      AND lower(left(operation_id, 4)) <> 'mcp_'
    ORDER BY created_at ASC
    LIMIT $2`,
  changeUsed: `/* moont_image_quota_change_used */
    UPDATE moont.image_quota_periods
    SET used = used + $3, updated_at = now()
    WHERE owner_id = $1 AND period_start_sec = $2
    RETURNING used`,
};

function fail(message, code) {
  return Object.assign(new Error(message), { code });
}

function ownerId(value) {
  const owner = String(value || '').trim();
  if (!owner || owner.length > 255 || owner.includes('\0')) {
    throw fail('Conta inválida para a quota de imagens.', 'quota_bad_owner');
  }
  return owner;
}

function period(value) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw fail('Período da assinatura inválido.', 'quota_period_unavailable');
  }
  return parsed;
}

function periodEnd(value, start) {
  if (value == null) return null;
  const parsed = period(value);
  if (parsed <= start) throw fail('Fim do período inválido.', 'quota_period_unavailable');
  return parsed;
}

function operationId(value) {
  const id = String(value || '').trim();
  if (!id || id.length > 160 || !/^[A-Za-z0-9._:-]+$/.test(id)) {
    throw fail('Identificador da geração inválido.', 'quota_bad_operation');
  }
  return id;
}

function capValue(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

function count(value) {
  const parsed = typeof value === 'number' ? value
    : (typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 1_000_000_000) {
    throw fail('Contador anterior de imagens indisponível.', 'quota_store_unavailable');
  }
  return parsed;
}

function usage(used, cap) {
  return {
    used,
    limit: cap,
    remaining: Math.max(0, cap - used),
    allowed: cap > 0 && used < cap,
  };
}

function activityTimestamp(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const METADATA_TEXT_LIMITS = Object.freeze({
  projectId: 255,
  projectName: 200,
  cardId: 255,
  assetId: 500,
  imageId: 255,
});

function metadataText(value, limit) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
}

/**
 * Apenas contexto explicativo, nunca necessário para cobrar a geração. Campos
 * ausentes ou inválidos são ignorados para manter clientes antigos funcionais.
 */
export function normalizeImageOperationMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const normalized = {};
  for (const [field, limit] of Object.entries(METADATA_TEXT_LIMITS)) {
    const clean = metadataText(value[field], limit);
    if (clean) normalized[field] = clean;
  }
  const cardNumber = Number(value.cardNumber);
  if (Number.isSafeInteger(cardNumber) && cardNumber > 0 && cardNumber <= 100_000) {
    normalized.cardNumber = cardNumber;
  }
  return normalized;
}

function serializedMetadata(value) {
  return JSON.stringify(normalizeImageOperationMetadata(value));
}

async function run(sql, key, params) {
  return sql.unsafe(SQL[key], params);
}

async function defaultSql() {
  return getPostgresConnection();
}

async function defaultLegacyUsage(args) {
  const module = await import('./image-quota.js');
  if (typeof module.getLegacyQuotaUsage !== 'function') {
    throw fail('Leitura do contador anterior indisponível.', 'quota_store_unavailable');
  }
  return module.getLegacyQuotaUsage(args);
}

async function guardStorage(work) {
  try { return await work(); } catch (error) {
    if (typeof error?.code === 'string' && error.code.startsWith('quota_')) throw error;
    throw fail('Banco da quota de imagens indisponível.', 'quota_store_unavailable');
  }
}

/**
 * Factory injetável para testes. `readLegacyUsage` deve ler Upstash/Stripe sem
 * chamar este adapter. Um erro nesse leitor impede a criação do período.
 */
export function createImageQuotaPostgres({ sql: injectedSql, readLegacyUsage = defaultLegacyUsage } = {}) {
  async function connection() { return injectedSql || defaultSql(); }

  async function ensurePeriod(sql, owner, start, end) {
    const existing = (await run(sql, 'period', [owner, start]))[0];
    if (existing) return existing;
    const legacy = await readLegacyUsage({ customerId: owner, periodStartSec: start });
    if (legacy && typeof legacy === 'object'
      && (legacy.available === false || legacy.status === 'unavailable')) {
      throw fail('Contador anterior de imagens indisponível.', 'quota_store_unavailable');
    }
    const oldUsed = count(typeof legacy === 'object' && legacy !== null ? legacy.used : legacy);
    // Uma criação concorrente já pode ter importado e consumido créditos.
    // ON CONFLICT não altera a linha vencedora nem repõe o contador anterior.
    await run(sql, 'insertPeriod', [owner, start, end, oldUsed]);
    const created = (await run(sql, 'period', [owner, start]))[0];
    if (!created) throw fail('Não foi possível iniciar o período da quota.', 'quota_store_unavailable');
    return created;
  }

  async function locked(sql, owner, start) {
    const row = (await run(sql, 'lockedPeriod', [owner, start]))[0];
    if (!row) throw fail('Período da quota não encontrado.', 'quota_store_unavailable');
    return row;
  }

  async function getQuotaUsage({ customerId, periodStartSec, periodEndSec, limit }) {
    const owner = ownerId(customerId);
    const start = period(periodStartSec);
    const end = periodEnd(periodEndSec, start);
    const cap = capValue(limit);
    return guardStorage(async () => {
      const sql = await connection();
      const row = await ensurePeriod(sql, owner, start, end);
      return usage(count(row.used), cap);
    });
  }

  async function getImageQuotaActivity({ customerId, periodStartSec, limit = 50 }) {
    const owner = ownerId(customerId);
    const start = period(periodStartSec);
    const requested = Number(limit);
    const rowLimit = Number.isSafeInteger(requested) ? Math.min(100, Math.max(1, requested)) : 50;
    return guardStorage(async () => {
      const sql = await connection();
      const rows = await run(sql, 'activity', [owner, start, rowLimit]);
      return rows.map((row) => {
        const metadata = normalizeImageOperationMetadata(row.metadata);
        return {
          source: String(row.operation_id || '').startsWith('mcp_') ? 'mcp' : 'editor',
          status: ['reserved', 'consumed', 'refunded'].includes(row.status) ? row.status : 'reserved',
          createdAt: activityTimestamp(row.created_at),
          updatedAt: activityTimestamp(row.updated_at),
          ...metadata,
        };
      });
    });
  }

  // Endereço do resultado guardado por operação (MOO-10): a repetição com o
  // mesmo operationId recebe a mesma imagem em vez de 409 sem imagem.
  // `undelivered` (BE-02): pronta, mas o download falhou e a pessoa não a recebeu.
  async function rememberImageResult({ customerId, periodStartSec, operationId: rawId, url, undelivered = false }) {
    const owner = ownerId(customerId);
    const start = period(periodStartSec);
    const id = operationId(rawId);
    if (!/^https:\/\/\S{1,2000}$/.test(String(url || ''))) return false;
    return guardStorage(async () => {
      const sql = await connection();
      await run(sql, 'mergeOperationMetadata', [owner, start, id, JSON.stringify({ resultUrl: url, ...(undelivered ? { undelivered: true } : {}) })]);
      return true;
    });
  }

  // MOO-29: a tarefa criada no SJinn fica na operação (suporte e auditoria de
  // custo). Não muda cobrança nem estorno; a atividade não expõe o campo.
  async function rememberImageTask({ customerId, periodStartSec, operationId: rawId, taskId }) {
    const owner = ownerId(customerId);
    const start = period(periodStartSec);
    const id = operationId(rawId);
    if (!/^[A-Za-z0-9._:-]{1,200}$/.test(String(taskId || ''))) return false;
    return guardStorage(async () => {
      const sql = await connection();
      await run(sql, 'mergeOperationMetadata', [owner, start, id, JSON.stringify({ sjinnTaskId: String(taskId) })]);
      return true;
    });
  }

  // BE-02: task paga de uma reserva ainda aberta, para a repetição recolher o
  // resultado em vez de pagar outra. Só vale com a operação em `reserved`.
  async function recallImageTask({ customerId, periodStartSec, operationId: rawId }) {
    const owner = ownerId(customerId);
    const start = period(periodStartSec);
    const id = operationId(rawId);
    return guardStorage(async () => {
      const sql = await connection();
      const op = (await run(sql, 'operation', [owner, start, id]))[0];
      const taskId = op?.status === 'reserved' ? op?.metadata?.sjinnTaskId : null;
      return typeof taskId === 'string' && /^[A-Za-z0-9._:-]{1,200}$/.test(taskId) ? taskId : null;
    });
  }

  async function recallImageResult({ customerId, periodStartSec, operationId: rawId }) {
    const owner = ownerId(customerId);
    const start = period(periodStartSec);
    const id = operationId(rawId);
    return guardStorage(async () => {
      const sql = await connection();
      const op = (await run(sql, 'operation', [owner, start, id]))[0];
      const url = op?.status === 'consumed' || op?.status === 'reserved' ? op?.metadata?.resultUrl : null;
      return typeof url === 'string' && url.startsWith('https://') ? url : null;
    });
  }

  async function consumeImageCredit({ customerId, periodStartSec, periodEndSec, limit, operationId: rawId, metadata }) {
    const cap = capValue(limit);
    if (cap <= 0) {
      return { ...usage(0, 0), reason: 'no_quota' };
    }
    const owner = ownerId(customerId);
    const start = period(periodStartSec);
    const end = periodEnd(periodEndSec, start);
    const id = operationId(rawId);
    return guardStorage(async () => {
      const sql = await connection();
      await ensurePeriod(sql, owner, start, end);
      return sql.begin(async (tx) => {
        const row = await locked(tx, owner, start);
        const used = count(row.used);
        const existing = (await run(tx, 'operation', [owner, start, id]))[0];
        if (existing) {
          const nextMetadata = normalizeImageOperationMetadata(metadata);
          if (Object.keys(nextMetadata).length) {
            await run(tx, 'mergeOperationMetadata', [owner, start, id, JSON.stringify(nextMetadata)]);
          }
          return { ...usage(used, cap), allowed: false,
            reason: `already_${existing.status}`, replayed: true };
        }
        if (used >= cap) {
          return { ...usage(used, cap), allowed: false, reason: 'exhausted' };
        }
        await run(tx, 'insertOperation', [owner, start, id, serializedMetadata(metadata)]);
        const updated = (await run(tx, 'changeUsed', [owner, start, 1]))[0];
        return { ...usage(count(updated.used), cap), allowed: true,
          reason: null, operationId: id, status: 'reserved' };
      });
    });
  }

  async function settleImageCredit({ customerId, periodStartSec, operationId: rawId, metadata }) {
    const owner = ownerId(customerId);
    const start = period(periodStartSec);
    const id = operationId(rawId);
    return guardStorage(async () => {
      const sql = await connection();
      return sql.begin(async (tx) => {
        const row = await locked(tx, owner, start);
        const op = (await run(tx, 'operation', [owner, start, id]))[0];
        if (!op) throw fail('Reserva de imagem não encontrada.', 'quota_operation_not_found');
        if (op.status === 'reserved') {
          await run(tx, 'updateOperation', [owner, start, id, 'consumed', serializedMetadata(metadata)]);
        } else {
          const nextMetadata = normalizeImageOperationMetadata(metadata);
          if (Object.keys(nextMetadata).length) {
            await run(tx, 'mergeOperationMetadata', [owner, start, id, JSON.stringify(nextMetadata)]);
          }
        }
        return { used: count(row.used), status: op.status === 'reserved' ? 'consumed' : op.status };
      });
    });
  }

  async function refundImageCredit({ customerId, periodStartSec, operationId: rawId, metadata }) {
    const owner = ownerId(customerId);
    const start = period(periodStartSec);
    const id = operationId(rawId);
    return guardStorage(async () => {
      const sql = await connection();
      return sql.begin(async (tx) => {
        const row = await locked(tx, owner, start);
        const op = (await run(tx, 'operation', [owner, start, id]))[0];
        // Uma reserva com resultado de commit ambíguo precisa poder ser
        // compensada mesmo quando o INSERT afinal não ocorreu.
        if (!op) return { used: count(row.used), refunded: false, reason: 'not_found' };
        if (op.status === 'refunded') return { used: count(row.used), refunded: false };
        // MOONT-0912-11: imagem já entregue (consumed) não volta a ser crédito.
        if (op.status !== 'reserved') {
          return { used: count(row.used), refunded: false, reason: `already_${op.status}` };
        }
        await run(tx, 'updateOperation', [owner, start, id, 'refunded', serializedMetadata(metadata)]);
        const updated = (await run(tx, 'changeUsed', [owner, start, -1]))[0];
        return { used: count(updated.used), refunded: true };
      });
    });
  }

  /**
   * MOO-28: liquida reservas do editor abandonadas (função morta entre a
   * reserva e o settle/refund). A função da imagem tem teto de 300 s; 15 min
   * garante que nenhuma requisição viva ainda é dona da reserva.
   * Com `resultUrl` guardado (MOO-10) a imagem foi gerada e pode ser
   * reentregue na repetição: confirma. Sem ele, ou marcada como não entregue
   * (BE-02), devolve o crédito.
   * Cada linha é revista sob o lock do período, igual a settle/refund, então
   * rodar em paralelo ou repetir não devolve o mesmo crédito duas vezes.
   */
  async function reconcileStaleEditorReservations({ limit = 100, olderThanMinutes = 15 } = {}) {
    const rowLimit = Number.isSafeInteger(limit) ? Math.min(500, Math.max(1, limit)) : 100;
    const minutes = Number.isSafeInteger(olderThanMinutes) && olderThanMinutes >= 15 ? olderThanMinutes : 15;
    const candidates = await guardStorage(async () => {
      const sql = await connection();
      return run(sql, 'staleReservations', [minutes, rowLimit]);
    });
    const result = { scanned: candidates.length, refunded: 0, consumed: 0, skipped: 0, failed: 0 };
    for (const candidate of candidates) {
      try {
        const owner = ownerId(candidate.owner_id);
        const start = period(candidate.period_start_sec);
        const id = operationId(candidate.operation_id);
        // eslint-disable-next-line no-await-in-loop
        const outcome = await guardStorage(async () => {
          const sql = await connection();
          return sql.begin(async (tx) => {
            await locked(tx, owner, start);
            const op = (await run(tx, 'operation', [owner, start, id]))[0];
            if (op?.status !== 'reserved') return 'skipped';
            const url = op.metadata?.resultUrl;
            // BE-02: imagem que não chegou à pessoa e que ninguém buscou volta como crédito.
            if (typeof url === 'string' && url.startsWith('https://') && op.metadata?.undelivered !== true) {
              await run(tx, 'updateOperation', [owner, start, id, 'consumed', '{}']);
              return 'consumed';
            }
            await run(tx, 'updateOperation', [owner, start, id, 'refunded', '{}']);
            await run(tx, 'changeUsed', [owner, start, -1]);
            return 'refunded';
          });
        });
        result[outcome] += 1;
      } catch (error) {
        result.failed += 1;
        console.error('[image-quota] editor_reconciliation', error?.code || error?.message || error);
      }
    }
    return result;
  }

  return { getQuotaUsage, getImageQuotaActivity, consumeImageCredit, settleImageCredit, refundImageCredit,
    rememberImageResult, recallImageResult, rememberImageTask, recallImageTask, reconcileStaleEditorReservations };
}

const production = createImageQuotaPostgres();
export const getQuotaUsagePostgres = production.getQuotaUsage;
export const getImageQuotaActivityPostgres = production.getImageQuotaActivity;
export const consumeImageCreditPostgres = production.consumeImageCredit;
export const settleImageCreditPostgres = production.settleImageCredit;
export const refundImageCreditPostgres = production.refundImageCredit;
export const rememberImageResultPostgres = production.rememberImageResult;
export const recallImageResultPostgres = production.recallImageResult;
export const rememberImageTaskPostgres = production.rememberImageTask;
export const recallImageTaskPostgres = production.recallImageTask;
export const reconcileStaleEditorReservationsPostgres = production.reconcileStaleEditorReservations;

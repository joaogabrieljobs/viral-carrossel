import { getPostgresConnection } from './postgres-connection.js';
import { ocrQuotaDay } from './ocr-quota.js';

// Cota diária do texto incluso no plano, por conta (MOO-11). Uma geração
// completa faz dezenas de pedidos; o objetivo é limitar abuso da chave da
// plataforma, não o uso normal. O teto acompanha o plano (auditoria Ingrid
// 23/11, D-3): 800 por dia valiam até no Essencial. Ajustável por plano com
// TEXT_DAILY_LIMIT_ESSENTIAL, _CREATOR, _PRO e _MAX.
export const DEFAULT_TEXT_DAILY_LIMITS = Object.freeze({
  essential: 150,
  creator: 400,
  pro: 800,
  max: 800,
});

const TEXT_LIMIT_ENV = Object.freeze({
  essential: 'TEXT_DAILY_LIMIT_ESSENTIAL',
  creator: 'TEXT_DAILY_LIMIT_CREATOR',
  pro: 'TEXT_DAILY_LIMIT_PRO',
  max: 'TEXT_DAILY_LIMIT_MAX',
});

/** Plano desconhecido ou ausente recebe o menor teto, nunca o maior. */
export function textDailyLimit(tier, env = process.env) {
  const plan = Object.hasOwn(DEFAULT_TEXT_DAILY_LIMITS, tier) ? tier : 'essential';
  const value = Number(env[TEXT_LIMIT_ENV[plan]]);
  return Number.isSafeInteger(value) && value > 0 ? value : DEFAULT_TEXT_DAILY_LIMITS[plan];
}

export function createTextQuota({ sql: injectedSql } = {}) {
  const connection = () => injectedSql || getPostgresConnection();
  // units: quantos pedidos este conta. Pedido acima do teto comum de saída
  // (roteiro longo, até 16384 tokens) conta 2 (reteste 01/12, teto de tokens).
  async function consume({ customerId, limit = textDailyLimit(), now = Date.now(), units = 1 }) {
    const owner = String(customerId || '').slice(0, 255);
    const weight = Number.isSafeInteger(units) && units > 0 ? units : 1;
    if (!owner || weight > limit) return { allowed: false, used: owner ? limit : 0, limit };
    const day = ocrQuotaDay(now);
    const rows = await connection().unsafe(
      `INSERT INTO moont.text_daily_usage (owner_id, quota_day, used) VALUES ($1, $2::date, $4)
       ON CONFLICT (owner_id, quota_day) DO UPDATE
         SET used = moont.text_daily_usage.used + $4, updated_at = now()
         WHERE moont.text_daily_usage.used + $4 <= $3
       RETURNING used`, [owner, day, limit, weight]);
    if (rows.length) return { allowed: true, used: Number(rows[0].used), limit };
    return { allowed: false, used: limit, limit };
  }
  // Auditoria 09/12 (B03): falha do provedor (5xx, 429, saldo, tempo
  // esgotado) devolve o que o pedido contou, no mesmo dia em que contou. A
  // troca de modelo na cascata do app passa a custar só o pedido que respondeu.
  async function refund({ customerId, units = 1, now = Date.now() }) {
    const owner = String(customerId || '').slice(0, 255);
    const weight = Number.isSafeInteger(units) && units > 0 ? units : 1;
    if (!owner) return { refunded: false };
    const rows = await connection().unsafe(
      `UPDATE moont.text_daily_usage SET used = GREATEST(0, used - $3), updated_at = now()
       WHERE owner_id = $1 AND quota_day = $2::date AND used > 0
       RETURNING used`, [owner, ocrQuotaDay(now), weight]);
    return rows.length ? { refunded: true, used: Number(rows[0].used) } : { refunded: false };
  }
  return { consume, refund };
}

const production = createTextQuota();
export const consumeTextCredit = (input) => production.consume(input);
export const refundTextCredit = (input) => production.refund(input);

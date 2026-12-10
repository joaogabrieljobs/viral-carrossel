/**
 * Marca de revisão por reembolso total ou contestação (MOONT-0912-05).
 * Tabela moont.billing_holds (migração 025). Não cancela assinatura: só pausa
 * a geração de imagens paga até alguém revisar.
 */
import { getPostgresConnection } from './postgres-connection.js';

const CUSTOMER = /^cus_[A-Za-z0-9_]{1,251}$/;
const idOf = (value) => (value && typeof value === 'object' ? value.id : value);

/** Reembolso total: o valor devolvido cobre o valor capturado. */
export function isFullRefund(charge) {
  if (!charge || typeof charge !== 'object') return false;
  const amount = Number(charge.amount_captured ?? charge.amount);
  const refunded = Number(charge.amount_refunded);
  return charge.refunded === true || (amount > 0 && refunded >= amount);
}

/** A contestação não traz o cliente; ele vem da cobrança contestada. */
export async function resolveDisputeCustomer(stripe, dispute) {
  if (typeof dispute?.customer === 'string') return dispute.customer;
  if (dispute?.charge && typeof dispute.charge === 'object' && typeof dispute.charge.customer === 'string') {
    return dispute.charge.customer;
  }
  const chargeId = idOf(dispute?.charge);
  if (!chargeId) return null;
  const charge = await stripe.charges.retrieve(chargeId);
  return typeof idOf(charge?.customer) === 'string' ? idOf(charge.customer) : null;
}

export function createBillingHoldStore({ sql: injectedSql } = {}) {
  const connection = () => injectedSql || getPostgresConnection();

  async function openHold({ customerId, reason, objectId, eventId }) {
    if (!CUSTOMER.test(String(customerId || ''))) return { opened: false, reason: 'no_customer' };
    const rows = await connection().unsafe(`/* billing_hold_open */
      INSERT INTO moont.billing_holds (customer_id, reason, object_id, event_id)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (reason, object_id) DO NOTHING
      RETURNING id`, [customerId, reason, String(objectId), eventId]);
    return { opened: Boolean(rows[0]) };
  }

  async function releaseHold({ reason, objectId, releasedBy }) {
    const rows = await connection().unsafe(`/* billing_hold_release */
      UPDATE moont.billing_holds SET released_at = now(), released_by = $3
      WHERE reason = $1 AND object_id = $2 AND released_at IS NULL
      RETURNING id`, [reason, String(objectId), releasedBy]);
    return { released: rows.length };
  }

  async function hasOpenHold(customerId) {
    try {
      const rows = await connection().unsafe(`/* billing_hold_check */
        SELECT 1 FROM moont.billing_holds WHERE customer_id = $1 AND released_at IS NULL LIMIT 1`, [customerId]);
      return rows.length > 0;
    } catch (error) {
      // Migração 025 ainda não aplicada: segue sem pausar, com aviso no log.
      if (error?.code === '42P01') {
        console.warn('[billing-holds] tabela ausente; aplicar db/migrations/025_billing_holds.sql');
        return false;
      }
      throw error;
    }
  }

  return { openHold, releaseHold, hasOpenHold };
}

let defaultStore = null;
export function billingHolds() {
  if (!defaultStore) defaultStore = createBillingHoldStore();
  return defaultStore;
}

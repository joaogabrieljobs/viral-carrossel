// MOONT-0912-05: reembolso total e contestação marcam a conta para revisão e
// pausam imagens pagas, sem cancelar assinatura. Webhook com assinatura real
// (secret sintético) e a migração 025 rodando em PGlite.
import { readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, record: vi.fn(), disputeCustomer: vi.fn() }));
vi.mock('../../api/_lib/billing-event-store.js', () => ({ recordBillingEvent: h.record }));
vi.mock('../../api/_lib/billing-holds.js', async (original) => ({
  ...await original(),
  billingHolds: () => h.store,
  resolveDisputeCustomer: h.disputeCustomer,
}));
import { createBillingHoldStore, isFullRefund } from '../../api/_lib/billing-holds.js';
import webhookHandler from '../../api/stripe/webhook.js';
import { consumeImageCredit } from '../../api/_lib/image-quota.js';

const SECRET = process.env.STRIPE_WEBHOOK_SECRET;
let db;
let n = 0;

function assinado(type, object) {
  n += 1;
  const body = JSON.stringify({ id: `evt_hold_${n}`, type, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', SECRET).update(`${t}.${body}`).digest('hex');
  return webhookHandler(new Request('https://moont.ai/api/stripe/webhook', {
    method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${sig}` },
  }));
}
const abertas = async (customer) => (await db.query(
  'SELECT reason, object_id FROM moont.billing_holds WHERE customer_id = $1 AND released_at IS NULL ORDER BY id', [customer],
)).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec('CREATE SCHEMA moont;');
  await db.exec(readFileSync(new URL('../../db/migrations/025_billing_holds.sql', import.meta.url), 'utf8'));
  h.store = createBillingHoldStore({ sql: { unsafe: (q, p = []) => db.query(q, p).then((r) => r.rows) } });
});
beforeEach(async () => {
  await db.exec('TRUNCATE moont.billing_holds');
  h.record.mockReset().mockResolvedValue({ inserted: true });
  h.disputeCustomer.mockReset().mockResolvedValue('cus_contesta');
});

describe('MOONT-0912-05 reembolso e contestação', () => {
  it('reembolso total marca a conta; parcial não marca', async () => {
    expect((await assinado('charge.refunded', { id: 'ch_total', customer: 'cus_reemb', amount: 4900, amount_captured: 4900, amount_refunded: 4900, refunded: true })).status).toBe(200);
    expect((await assinado('charge.refunded', { id: 'ch_parcial', customer: 'cus_parcial', amount: 4900, amount_captured: 4900, amount_refunded: 1000, refunded: false })).status).toBe(200);
    expect(await abertas('cus_reemb')).toEqual([{ reason: 'refund', object_id: 'ch_total' }]);
    expect(await abertas('cus_parcial')).toEqual([]);
  });

  it('contestação aberta marca a conta pelo cliente da cobrança; ganha libera, perdida não', async () => {
    await assinado('charge.dispute.created', { id: 'dp_1', charge: 'ch_contestada', status: 'needs_response' });
    expect(await abertas('cus_contesta')).toEqual([{ reason: 'dispute', object_id: 'ch_contestada' }]);
    await assinado('charge.dispute.closed', { id: 'dp_1', charge: 'ch_contestada', status: 'lost' });
    expect(await abertas('cus_contesta')).toHaveLength(1);
    await assinado('charge.dispute.closed', { id: 'dp_1', charge: 'ch_contestada', status: 'won' });
    expect(await abertas('cus_contesta')).toEqual([]);
  });

  it('reentrega do mesmo evento não duplica a marca', async () => {
    const charge = { id: 'ch_dup', customer: 'cus_dup', amount: 100, amount_refunded: 100, refunded: true };
    await assinado('charge.refunded', charge);
    await assinado('charge.refunded', charge);
    expect(await abertas('cus_dup')).toHaveLength(1);
  });

  it('conta marcada não reserva crédito de imagem (quota no Postgres)', async () => {
    vi.stubEnv('IMAGE_QUOTA_BACKEND', 'postgres');
    await assinado('charge.refunded', { id: 'ch_img', customer: 'cus_img', amount: 100, amount_refunded: 100, refunded: true });
    const r = await consumeImageCredit({ customerId: 'cus_img', periodStartSec: 1_800_000_000, periodEndSec: 1_802_000_000, limit: 50, operationId: 'op_1' });
    expect(r).toMatchObject({ allowed: false, reason: 'billing_review' });
    vi.unstubAllEnvs();
  });

  it('falha ao marcar responde 503 e o reenvio marca mesmo com o evento já na trilha', async () => {
    const charge = { id: 'ch_retry', customer: 'cus_retry', amount: 100, amount_refunded: 100, refunded: true };
    const real = h.store;
    h.store = { ...real, openHold: vi.fn().mockRejectedValueOnce(new Error('pg caiu')) };
    const body = JSON.stringify({ id: 'evt_retry', type: 'charge.refunded', data: { object: charge } });
    const envia = () => {
      const t = Math.floor(Date.now() / 1000);
      const sig = crypto.createHmac('sha256', SECRET).update(`${t}.${body}`).digest('hex');
      return webhookHandler(new Request('https://moont.ai/api/stripe/webhook', {
        method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${sig}` },
      }));
    };
    expect((await envia()).status).toBe(503);
    expect(h.record).not.toHaveBeenCalled();
    h.store = real;
    h.record.mockResolvedValue({ inserted: false });
    expect((await envia()).status).toBe(200);
    expect(await abertas('cus_retry')).toEqual([{ reason: 'refund', object_id: 'ch_retry' }]);
  });

  it('isFullRefund reconhece reembolso total sem a flag', () => {
    expect(isFullRefund({ amount: 500, amount_refunded: 500 })).toBe(true);
    expect(isFullRefund({ amount: 500, amount_refunded: 499 })).toBe(false);
  });
});

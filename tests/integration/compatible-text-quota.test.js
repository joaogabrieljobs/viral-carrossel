// MOO-11 (auditoria 20/11): o proxy de texto incluso passa a contar pedidos por
// conta quando a biblioteca usa Postgres; chave própria não conta.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { stripeMock, resetStripeMock, subAtiva } from '../helpers/stripe-mock.js';

vi.mock('stripe', () => ({ default: class { constructor() { return stripeMock; } } }));
const textQuota = vi.hoisted(() => ({ consume: vi.fn(), refund: vi.fn() }));
vi.mock('../../api/_lib/text-quota.js', async (importOriginal) => ({
  ...(await importOriginal()),
  consumeTextCredit: textQuota.consume,
  refundTextCredit: textQuota.refund,
}));

import { makeReq, makeRes } from '../helpers/http.js';
import { createAccessToken, COOKIE_NAME } from '../../api/_lib/access.js';
import compatibleHandler from '../../api/ai/compatible.js';
import { resetActiveAccessCacheForTests } from '../../api/_lib/require-access.js';

const cookie = `${COOKIE_NAME}=${encodeURIComponent(createAccessToken({ customerId: 'cus_ok', email: 'x@teste.exemplo' }))}`;
const body = (extra = {}) => ({ provider: 'zai', operation: 'chat', payload: { model: 'glm-4.7', messages: [{ role: 'user', content: 'oi' }] }, ...extra });
async function call(b, sub = subAtiva('cus_ok')) {
  stripeMock.subscriptions.list.mockResolvedValue({ data: [sub] });
  const res = makeRes();
  await compatibleHandler(makeReq({ method: 'POST', headers: { origin: 'https://moont.ai', 'x-real-ip': '10.1.1.1' }, cookie, body: b }), res);
  return res;
}

beforeEach(() => {
  resetStripeMock();
  resetActiveAccessCacheForTests();
  process.env.ZAI_API_KEY = 'zai-plataforma-fake';
  vi.stubEnv('LIBRARY_SYNC_BACKEND', 'postgres');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' },
    text: async () => JSON.stringify({ choices: [{ message: { content: 'ok' } }] }) })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); delete process.env.ZAI_API_KEY; textQuota.consume.mockReset(); textQuota.refund.mockReset(); });

describe('MOO-11 — texto incluso com cota por conta', () => {
  it('cota esgotada responde 429 sem chamar o provedor', async () => {
    textQuota.consume.mockResolvedValue({ allowed: false, used: 800, limit: 800 });
    const res = await call(body());
    expect(res.statusCode).toBe(429);
    expect(res.body.error.message).toMatch(/limite diário/);
    // IA-01 (auditoria 23/11): código próprio, para o app não tratar como sobrecarga.
    expect(res.body.error.code).toBe('text_quota_exhausted');
    expect(fetch).not.toHaveBeenCalled();
    expect(textQuota.consume).toHaveBeenCalledWith(expect.objectContaining({ customerId: 'cus_ok' }));
  });

  it('com saldo, segue para o provedor', async () => {
    textQuota.consume.mockResolvedValue({ allowed: true, used: 1, limit: 800 });
    expect((await call(body())).statusCode).toBe(200);
  });

  // Reteste 01/12: o teto de 16384 tokens (roteiro longo) valia para qualquer
  // pedido pelo preço de um. Acima de 8192 conta 2; o resto, 1.
  it('pedido acima de 8192 tokens consome 2 da cota; até 8192, 1', async () => {
    textQuota.consume.mockResolvedValue({ allowed: true, used: 2, limit: 800 });
    await call(body({ payload: { model: 'glm-4.7', max_tokens: 16384, messages: [{ role: 'user', content: 'oi' }] } }));
    expect(textQuota.consume).toHaveBeenLastCalledWith(expect.objectContaining({ units: 2 }));
    await call(body({ payload: { model: 'glm-4.7', max_tokens: 8192, messages: [{ role: 'user', content: 'oi' }] } }));
    expect(textQuota.consume).toHaveBeenLastCalledWith(expect.objectContaining({ units: 1 }));
    await call(body({ payload: { model: 'glm-4.7', max_tokens: 99999, messages: [{ role: 'user', content: 'oi' }] } }));
    expect(textQuota.consume).toHaveBeenLastCalledWith(expect.objectContaining({ units: 2 }));
    expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).max_tokens).toBe(16384);
  });

  it('chave própria não consome a cota do plano', async () => {
    await call(body({ apiKey: 'chave-do-usuario' }));
    expect(textQuota.consume).not.toHaveBeenCalled();
  });

  // Auditoria Ingrid 23/11 (D-3): sem contador não há teto, então o banco fora
  // do ar recusa como já acontece na imagem e no OCR.
  it('falha do banco recusa com 503 sem chamar o provedor', async () => {
    textQuota.consume.mockRejectedValue(new Error('db offline'));
    const res = await call(body());
    expect(res.statusCode).toBe(503);
    expect(res.body.error.message).toMatch(/limite diário/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('Essencial consome com teto de 150 pedidos por dia', async () => {
    textQuota.consume.mockResolvedValue({ allowed: true, used: 1, limit: 150 });
    await call(body());
    expect(textQuota.consume).toHaveBeenCalledWith(expect.objectContaining({ customerId: 'cus_ok', limit: 150 }));
  });

  it('Max consome com teto de 800 pedidos por dia', async () => {
    textQuota.consume.mockResolvedValue({ allowed: true, used: 1, limit: 800 });
    const sub = { ...subAtiva('cus_ok'), metadata: { product: 'viral-carrossel', tier: 'max' } };
    await call(body(), sub);
    expect(textQuota.consume).toHaveBeenCalledWith(expect.objectContaining({ limit: 800 }));
  });

  // Auditoria 09/12 (B03): cada troca de modelo na cascata do app era um
  // pedido novo e custava mais uma unidade, mesmo quando o provedor falhava.
  it('provedor em 5xx, 429 ou tempo esgotado devolve a unidade; resposta boa não devolve', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    textQuota.consume.mockResolvedValue({ allowed: true, used: 3, limit: 800 });
    textQuota.refund.mockResolvedValue({ refunded: true, used: 2 });
    const upstream = (status) => vi.fn(async () => ({ ok: false, status, headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ error: { message: 'falhou', code: String(status) } }) }));
    for (const status of [500, 503, 429]) {
      vi.stubGlobal('fetch', upstream(status));
      const pending = call(body());
      await vi.runAllTimersAsync();
      expect((await pending).statusCode).toBe(status);
      expect(textQuota.refund).toHaveBeenLastCalledWith(expect.objectContaining({ customerId: 'cus_ok', units: 1 }));
    }
    vi.useRealTimers();
    vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); }));
    expect((await call(body({ payload: { model: 'glm-4.7', max_tokens: 16384, messages: [{ role: 'user', content: 'oi' }] } }))).statusCode).toBe(504);
    expect(textQuota.refund).toHaveBeenLastCalledWith(expect.objectContaining({ units: 2 }));
    const refunds = textQuota.refund.mock.calls.length;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 400, headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ error: { message: 'pedido inválido' } }) })));
    await call(body());
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ choices: [{ message: { content: 'ok' } }] }) })));
    await call(body());
    expect(textQuota.refund.mock.calls.length).toBe(refunds);
  });

  it('chave própria com provedor fora não mexe na cota', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, headers: { get: () => 'application/json' }, text: async () => '{}' })));
    await call(body({ apiKey: 'chave-do-usuario' }));
    expect(textQuota.refund).not.toHaveBeenCalled();
  });
});

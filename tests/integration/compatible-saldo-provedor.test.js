// Teste real 03/12: a Z.ai respondeu "Insufficient balance" e a frase chegou
// crua ao app. O proxy troca pela mensagem própria, não repete o pedido e
// deixa o alerta para a equipe nos logs quando a chave é a da plataforma.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { stripeMock, resetStripeMock, subAtiva } from '../helpers/stripe-mock.js';

vi.mock('stripe', () => ({ default: class { constructor() { return stripeMock; } } }));

import { makeReq, makeRes } from '../helpers/http.js';
import { createAccessToken, COOKIE_NAME } from '../../api/_lib/access.js';
import compatibleHandler from '../../api/ai/compatible.js';
import { resetActiveAccessCacheForTests } from '../../api/_lib/require-access.js';
import { PROVIDER_UNAVAILABLE_MESSAGE } from '../../shared/ai-provider-errors.js';

const cookie = `${COOKIE_NAME}=${encodeURIComponent(createAccessToken({ customerId: 'cus_ok', email: 'x@teste.exemplo' }))}`;
const body = (extra = {}) => ({ provider: 'zai', operation: 'chat', payload: { model: 'glm-4.7', messages: [{ role: 'user', content: 'oi' }] }, ...extra });
const zaiSemSaldo = JSON.stringify({ error: { code: '1113', message: 'Insufficient balance or no resource package. Please recharge.' } });

async function call(b) {
  stripeMock.subscriptions.list.mockResolvedValue({ data: [subAtiva('cus_ok')] });
  const res = makeRes();
  await compatibleHandler(makeReq({ method: 'POST', headers: { origin: 'https://moont.ai', 'x-real-ip': '10.1.1.9' }, cookie, body: b }), res);
  return res;
}
const upstream = (status, raw) => vi.fn(async () => ({ ok: status < 400, status, headers: { get: () => 'application/json' }, text: async () => raw }));

let errorLog;
beforeEach(() => {
  resetStripeMock();
  resetActiveAccessCacheForTests();
  process.env.ZAI_API_KEY = 'zai-plataforma-fake';
  errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); delete process.env.ZAI_API_KEY; errorLog.mockRestore(); });

describe('saldo do provedor de IA (teste real 03/12)', () => {
  it('chave da plataforma: 503 com mensagem própria, sem retry e com alerta para a equipe', async () => {
    vi.stubGlobal('fetch', upstream(429, zaiSemSaldo));
    const res = await call(body());
    expect(res.statusCode).toBe(503);
    expect(res.body.error).toEqual({ message: PROVIDER_UNAVAILABLE_MESSAGE, code: 'ai_provider_unavailable' });
    expect(JSON.stringify(res.body)).not.toMatch(/Insufficient|recharge/i);
    // 429 por saldo não é sobrecarga: uma chamada só.
    expect(fetch).toHaveBeenCalledTimes(1);
    const alert = errorLog.mock.calls.find(([tag]) => tag === '[ALERTA_EQUIPE]');
    expect(alert).toBeTruthy();
    expect(JSON.parse(alert[1])).toMatchObject({ event: 'ai_provider_balance', provider: 'zai', upstreamStatus: 429, upstreamCode: '1113' });
  });

  it('reconhece o saldo pela mensagem mesmo sem o código e com outro status', async () => {
    vi.stubGlobal('fetch', upstream(400, JSON.stringify({ error: { message: 'Insufficient balance or no resource package. Please recharge.' } })));
    const res = await call(body());
    expect(res.statusCode).toBe(503);
    expect(res.body.error.code).toBe('ai_provider_unavailable');
  });

  it('chave própria sem saldo: 402 com orientação para a conta da pessoa, sem alerta', async () => {
    vi.stubGlobal('fetch', upstream(429, zaiSemSaldo));
    const res = await call(body({ apiKey: 'chave-do-usuario' }));
    expect(res.statusCode).toBe(402);
    expect(res.body.error.code).toBe('ai_own_key_no_balance');
    expect(res.body.error.message).toMatch(/sua chave/i);
    expect(errorLog.mock.calls.some(([tag]) => tag === '[ALERTA_EQUIPE]')).toBe(false);
  });

  it('sobrecarga (1305) continua com uma nova tentativa e sem alerta', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.stubGlobal('fetch', upstream(429, JSON.stringify({ error: { code: '1305', message: 'overloaded' } })));
      const res = await call(body());
      expect(res.statusCode).toBe(429);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(errorLog.mock.calls.some(([tag]) => tag === '[ALERTA_EQUIPE]')).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('04/12: chave da plataforma também manda e-mail para a equipe; chave própria não', async () => {
    const { resetTeamAlertThrottleForTests } = await import('../../api/_lib/team-alert.js');
    resetTeamAlertThrottleForTests();
    process.env.RESEND_API_KEY = 're_fake';
    process.env.AUTH_EMAIL_FROM = 'Moont <nao-responda@moont.ai>';
    try {
      vi.stubGlobal('fetch', upstream(429, zaiSemSaldo));
      await call(body({ apiKey: 'chave-do-usuario' }));
      expect(fetch.mock.calls.some(([url]) => String(url).includes('api.resend.com'))).toBe(false);
      await call(body());
      await vi.waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).includes('api.resend.com'))).toBe(true));
    } finally {
      delete process.env.RESEND_API_KEY; delete process.env.AUTH_EMAIL_FROM;
    }
  });
});

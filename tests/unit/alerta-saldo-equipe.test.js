import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendProviderBalanceAlertEmail, resetTeamAlertThrottleForTests } from '../../api/_lib/team-alert.js';

// Alerta de saldo do provedor por e-mail (docs/engineering/alerta-saldo-ia.md).
const ok = () => vi.fn(async () => ({ ok: true, status: 200 }));
const HOUR = Date.UTC(2026, 11, 4, 14, 5);

beforeEach(() => {
  resetTeamAlertThrottleForTests();
  process.env.RESEND_API_KEY = 're_fake';
  process.env.AUTH_EMAIL_FROM = 'Moont <nao-responda@moont.ai>';
  delete process.env.TEAM_ALERT_EMAIL;
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.RESEND_API_KEY; delete process.env.AUTH_EMAIL_FROM; delete process.env.TEAM_ALERT_EMAIL;
});

describe('e-mail de alerta de saldo para a equipe', () => {
  it('envia para o contato padrão com chave de idempotência da hora', async () => {
    vi.stubGlobal('fetch', ok());
    expect(await sendProviderBalanceAlertEmail({ provider: 'zai', upstreamCode: '1113', now: HOUR })).toBe('sent');
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers['Idempotency-Key']).toBe('ai-provider-balance/zai/2026-12-04T14');
    const body = JSON.parse(init.body);
    expect(body.to).toEqual(['contato@elevessytech.com.br']);
    expect(body.subject).toMatch(/saldo/i);
    expect(body.text).toMatch(/zai/);
  });

  it('no máximo um por provedor por hora na mesma instância', async () => {
    vi.stubGlobal('fetch', ok());
    await sendProviderBalanceAlertEmail({ provider: 'zai', now: HOUR });
    expect(await sendProviderBalanceAlertEmail({ provider: 'zai', now: HOUR + 20 * 60_000 })).toBe('throttled');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await sendProviderBalanceAlertEmail({ provider: 'zai', now: HOUR + 61 * 60_000 })).toBe('sent');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('mesmo corpo dentro da hora, para o Resend não reenviar entre instâncias', async () => {
    vi.stubGlobal('fetch', ok());
    await sendProviderBalanceAlertEmail({ provider: 'zai', upstreamCode: '1113', now: HOUR });
    resetTeamAlertThrottleForTests();
    await sendProviderBalanceAlertEmail({ provider: 'zai', upstreamCode: '1113', now: HOUR + 30 * 60_000 });
    expect(fetch.mock.calls[0][1].body).toBe(fetch.mock.calls[1][1].body);
    expect(fetch.mock.calls[0][1].headers['Idempotency-Key']).toBe(fetch.mock.calls[1][1].headers['Idempotency-Key']);
  });

  it('respeita TEAM_ALERT_EMAIL', async () => {
    process.env.TEAM_ALERT_EMAIL = 'alertas@exemplo.test';
    vi.stubGlobal('fetch', ok());
    await sendProviderBalanceAlertEmail({ provider: 'zai', now: HOUR });
    expect(JSON.parse(fetch.mock.calls[0][1].body).to).toEqual(['alertas@exemplo.test']);
  });

  it('sem Resend configurado não chama nada', async () => {
    delete process.env.RESEND_API_KEY;
    vi.stubGlobal('fetch', ok());
    expect(await sendProviderBalanceAlertEmail({ provider: 'zai', now: HOUR })).toBe('not_configured');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('409 do Resend é repetição, não erro', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 409 })));
    expect(await sendProviderBalanceAlertEmail({ provider: 'zai', now: HOUR })).toBe('duplicate');
  });
});

// MOONT-0912-12: erro de biblioteca externa não chega cru ao usuário, e a
// frase padrão é em português do Brasil.
import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeReq, makeRes } from '../helpers/http.js';

const h = vi.hoisted(() => ({ meta: vi.fn(), share: vi.fn() }));
vi.mock('../../api/_lib/require-access.js', () => ({
  requireActiveSubscription: async () => ({ customerId: 'cus_erro', email: 'x@teste.exemplo' }),
}));
vi.mock('../../api/_lib/rate-limit.js', () => ({ consumeRateLimit: async () => null, rateLimitResponse: vi.fn() }));
vi.mock('../../api/_lib/library-sync-store.js', async (original) => ({ ...await original(), getLibrarySyncMeta: h.meta }));
vi.mock('../../api/_lib/project-share-store.js', async (original) => ({ ...await original(), getSharedProject: h.share }));
vi.mock('../../api/_lib/billing-event-store.js', () => ({ recordBillingEvent: vi.fn() }));

import librarySync from '../../api/library-sync.js';
import projectShare from '../../api/project-share.js';
import webhook from '../../api/stripe/webhook.js';

const CRU = 'connect ECONNREFUSED 10.0.0.5:5432 password authentication failed for user "postgres"';

beforeEach(() => {
  h.meta.mockReset().mockRejectedValue(new Error(CRU));
  h.share.mockReset().mockRejectedValue(new Error(CRU));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('MOONT-0912-12 erros crus', () => {
  it('library-sync: falha do banco vira frase padrão com código', async () => {
    const res = makeRes();
    await librarySync(makeReq({ method: 'POST', body: { action: 'status' } }), res);
    expect(res.statusCode).toBe(500);
    expect(res.body.error).not.toContain('ECONNREFUSED');
    expect(res.body).toMatchObject({ code: 'library_sync_error' });
    expect(res.body.error).toMatch(/Não foi possível sincronizar a biblioteca/);
  });

  it('project-share: falha de armazenamento vira frase padrão com código', async () => {
    const req = makeReq({ method: 'GET' });
    req.query = { code: 'ABCDEFGH' };
    const res = makeRes();
    await projectShare(req, res);
    expect(res.statusCode).toBe(500);
    expect(res.body.error).not.toContain('ECONNREFUSED');
    expect(res.body).toMatchObject({ code: 'share_error' });
    expect(res.body.error).toMatch(/compartilhamento/);
  });

  it('webhook: assinatura inválida não ecoa a mensagem do SDK', async () => {
    const body = JSON.stringify({ id: 'evt_x', type: 'checkout.session.completed', data: { object: {} } });
    const t = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac('sha256', 'whsec_outro').update(`${t}.${body}`).digest('hex');
    const res = await webhook(new Request('https://moont.ai/api/stripe/webhook', {
      method: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${sig}` },
    }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json).toEqual({ error: 'Assinatura do webhook inválida.', code: 'webhook_signature_invalid' });
  });
});

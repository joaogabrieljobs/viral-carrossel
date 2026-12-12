/** Auditoria 12/12, BE-02: a task do SJinn já está paga quando a espera estoura
 *  o prazo ou o download da imagem falha. O servidor devolvia o crédito na hora
 *  e jogava o resultado fora; a nova tentativa criava outra task paga. Agora a
 *  reserva fica, a repetição com o mesmo operationId recolhe a MESMA task, e só
 *  falha definitiva do provedor (ou prazo vencido do reconciliador) devolve. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { stripeMock, resetStripeMock, subAtiva } from '../helpers/stripe-mock.js';

vi.mock('stripe', () => ({ default: class { constructor() { return stripeMock; } } }));
vi.mock('../../api/_lib/sjinn.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    waitForSjinnTask: vi.fn(original.waitForSjinnTask),
    checkSjinnTask: vi.fn(original.checkSjinnTask),
  };
});

import { makeReq, makeRes } from '../helpers/http.js';
import { createAccessToken, COOKIE_NAME } from '../../api/_lib/access.js';
import sjinnHandler from '../../api/ai/sjinn-image.js';
import { resetMemoryQuotas } from '../../api/_lib/image-quota.js';
import * as sjinn from '../../api/_lib/sjinn.js';

const APP = 'https://moont.ai';
const CUSTOMER = 'cus_be02';
const PNG = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(16, 1)]);
const cookie = `${COOKIE_NAME}=${encodeURIComponent(createAccessToken({ customerId: CUSTOMER, email: 'x@teste.exemplo' }))}`;
const URL_IMG = 'https://cdn.exemplo/final.png';

const json = (payload) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => payload });
const image = () => ({ ok: true, status: 200, headers: { get: () => 'image/png' }, arrayBuffer: async () => PNG });
const imageFails = () => ({ ok: false, status: 503, headers: { get: () => 'text/plain' }, arrayBuffer: async () => new ArrayBuffer(0) });
const timeout = () => Object.assign(new Error('A geração de imagem demorou muito.'), { code: 'sjinn_timeout' });

async function gerar(operationId) {
  const res = makeRes();
  await sjinnHandler(makeReq({
    method: 'POST', headers: { origin: APP }, cookie,
    body: { prompt: 'uma foto editorial de consultório', operationId },
  }), res);
  return res;
}

const createCalls = () => fetch.mock.calls.filter(([url]) => String(url).includes('create_tool_task')).length;

beforeEach(() => {
  resetStripeMock();
  resetMemoryQuotas();
  vi.stubEnv('SJINN_API_KEY', 'sjinn-fake-key-123');
  stripeMock.subscriptions.list.mockResolvedValue({ data: [{ ...subAtiva(CUSTOMER), metadata: { product: 'viral-carrossel', tier: 'creator' } }] });
  vi.mocked(sjinn.waitForSjinnTask).mockClear();
  vi.mocked(sjinn.checkSjinnTask).mockReset();
});

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('BE-02: download falha depois de a task ficar pronta', () => {
  it('não devolve o crédito; repetir o mesmo operationId entrega a imagem sem pagar outra task', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(json({ success: true, data: { task_id: 't-dl' } }))
      .mockResolvedValueOnce(json({ success: true, data: { status: 1, output_urls: [URL_IMG] } }))
      .mockResolvedValueOnce(imageFails()));
    const first = await gerar('op-download');
    expect(first.statusCode).toBeGreaterThanOrEqual(500);
    expect(first.body.code).toBe('sjinn_download_failed');
    expect(first.body.quota.used).toBe(1);

    fetch.mockResolvedValueOnce(image());
    const retry = await gerar('op-download');
    expect(retry.statusCode).toBe(200);
    expect(retry.body.b64_json).toBe(PNG.toString('base64'));
    expect(retry.body.quota.used).toBe(1);
    expect(createCalls()).toBe(1);
  });
});

describe('BE-02: espera estoura o prazo com a task já criada', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({ success: true, data: { task_id: 't-lenta' } })));
    vi.mocked(sjinn.waitForSjinnTask).mockRejectedValueOnce(timeout());
  });

  it('não devolve o crédito na hora e responde que a imagem ainda está sendo feita', async () => {
    const first = await gerar('op-timeout');
    expect(first.statusCode).toBe(504);
    expect(first.body.code).toBe('sjinn_pending');
    expect(first.body.quota.used).toBe(1);
  });

  it('a repetição recolhe a mesma task quando ela terminou depois do prazo', async () => {
    await gerar('op-timeout-ok');
    vi.mocked(sjinn.checkSjinnTask).mockResolvedValue({ state: 'done', data: { status: 1, output_urls: [URL_IMG] } });
    fetch.mockResolvedValueOnce(image());
    const retry = await gerar('op-timeout-ok');
    expect(retry.statusCode).toBe(200);
    expect(retry.body.b64_json).toBe(PNG.toString('base64'));
    expect(retry.body.quota.used).toBe(1);
    expect(createCalls()).toBe(1);
    expect(sjinn.checkSjinnTask).toHaveBeenCalledWith('t-lenta');
  });

  it('a repetição com a task ainda pendente não cria outra task nem cobra de novo', async () => {
    await gerar('op-timeout-pendente');
    vi.mocked(sjinn.checkSjinnTask).mockResolvedValue({ state: 'pending' });
    const retry = await gerar('op-timeout-pendente');
    expect(retry.statusCode).toBe(409);
    expect(retry.body.code).toBe('image_operation_replayed');
    expect(retry.body.quota.used).toBe(1);
    expect(createCalls()).toBe(1);
  });

  it('a repetição com a task falha no provedor devolve o crédito', async () => {
    await gerar('op-timeout-falhou');
    vi.mocked(sjinn.checkSjinnTask).mockResolvedValue({ state: 'failed', error: 'sem conteúdo' });
    const retry = await gerar('op-timeout-falhou');
    expect(retry.statusCode).toBe(502);
    expect(retry.body.quota.used).toBe(0);
  });
});

describe('BE-02: falha definitiva continua devolvendo na hora', () => {
  it('task que o provedor marca como falha devolve o crédito', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({ success: true, data: { task_id: 't-falha' } })));
    vi.mocked(sjinn.waitForSjinnTask).mockRejectedValueOnce(Object.assign(new Error('falhou'), { code: 'sjinn_failed' }));
    const res = await gerar('op-falha-definitiva');
    expect(res.statusCode).toBe(502);
    expect(res.body.quota.used).toBe(0);
  });
});

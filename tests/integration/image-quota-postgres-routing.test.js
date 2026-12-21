import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { stripeMock, resetStripeMock, subAtiva } from '../helpers/stripe-mock.js';

const quota = vi.hoisted(() => ({
  getQuotaUsagePostgres: vi.fn(),
  getImageQuotaActivityPostgres: vi.fn(),
  consumeImageCreditPostgres: vi.fn(),
  settleImageCreditPostgres: vi.fn(),
  refundImageCreditPostgres: vi.fn(),
  // MOO-29: a tarefa SJinn criada é registrada na operação.
  rememberImageTaskPostgres: vi.fn(async () => true),
  rememberImageResultPostgres: vi.fn(),
  recallImageResultPostgres: vi.fn(),
  recallImageTaskPostgres: vi.fn(),
}));
const sjinn = vi.hoisted(() => ({
  createGptImage2Task: vi.fn(), waitForSjinnTask: vi.fn(),
  downloadImageAsBase64: vi.fn(),
}));
vi.mock('stripe', () => ({ default: class { constructor() { return stripeMock; } } }));
vi.mock('../../api/_lib/image-quota-postgres.js', () => quota);
// MOONT-0912-05: a rota consulta a marca de revisão antes da quota; aqui não há marca.
vi.mock('../../api/_lib/billing-holds.js', () => ({ billingHolds: () => ({ hasOpenHold: async () => false }) }));
vi.mock('../../api/_lib/sjinn.js', () => ({
  isSjinnConfigured: () => true,
  SJINN_DEADLINE_MS: 240_000,
  createGptImage2Task: sjinn.createGptImage2Task,
  waitForSjinnTask: sjinn.waitForSjinnTask,
  extractSjinnOutputUrl: () => 'https://example.com/generated.png',
  downloadImageAsBase64: sjinn.downloadImageAsBase64,
}));

import handler from '../../api/ai/sjinn-image.js';
import { createAccessToken, COOKIE_NAME } from '../../api/_lib/access.js';
import { makeReq, makeRes } from '../helpers/http.js';

const customerId = 'cus_pg_img';
const periodStartSec = 1_790_000_000;
const periodEndSec = periodStartSec + 30 * 86400;

async function generate(operationId = 'stable-generation-1', usageContext) {
  const response = makeRes();
  await handler(makeReq({
    method: 'POST',
    headers: { origin: 'https://viralcarrossel.com.br' },
    cookie: `${COOKIE_NAME}=${encodeURIComponent(createAccessToken({ customerId, email: 'x@teste.exemplo' }))}`,
    body: { prompt: 'Imagem editorial para um card da clínica', operationId, usageContext },
  }), response);
  return response;
}

beforeEach(() => {
  vi.resetAllMocks();
  resetStripeMock();
  vi.stubEnv('IMAGE_QUOTA_BACKEND', 'postgres');
  stripeMock.subscriptions.list.mockResolvedValue({ data: [{
    ...subAtiva(customerId),
    metadata: { product:'viral-carrossel', tier: 'creator' },
    items: { data: [{ current_period_start: periodStartSec, current_period_end: periodEndSec }] },
  }] });
  quota.consumeImageCreditPostgres.mockResolvedValue({ allowed: true, used: 1, limit: 50, remaining: 49 });
  quota.getQuotaUsagePostgres.mockResolvedValue({ used: 0, limit: 50, remaining: 50, allowed: true });
  quota.getImageQuotaActivityPostgres.mockResolvedValue([]);
  quota.settleImageCreditPostgres.mockResolvedValue({ used: 1, status: 'consumed' });
  quota.refundImageCreditPostgres.mockResolvedValue({ used: 0, refunded: true });
  sjinn.createGptImage2Task.mockResolvedValue('task-1');
  sjinn.waitForSjinnTask.mockResolvedValue({});
  sjinn.downloadImageAsBase64.mockResolvedValue({ b64_json: 'image', mime: 'image/png' });
});

afterEach(() => vi.unstubAllEnvs());

describe('geração com quota Postgres', () => {
  it('recusa o namespace mcp_ antes de reservar ou iniciar tarefa', async () => {
    const result = await generate(`mcp_${'a'.repeat(56)}`);
    expect(result.statusCode).toBe(400);
    expect(result.body.code).toBe('reserved_operation_id');
    expect(quota.consumeImageCreditPostgres).not.toHaveBeenCalled();
    expect(sjinn.createGptImage2Task).not.toHaveBeenCalled();
  });

  it('reserva e confirma uma vez usando o ID do cliente', async () => {
    const usageContext = {
      projectId: 'clinica-01', projectName: 'Clínica Janine', cardId: 'card-2', cardNumber: 2,
    };
    const result = await generate('stable-generation-1', usageContext);
    expect(result.statusCode).toBe(200);
    expect(result.body.operationId).toBe('stable-generation-1');
    expect(quota.consumeImageCreditPostgres).toHaveBeenCalledWith(expect.objectContaining({
      customerId, periodStartSec, periodEndSec, operationId: 'stable-generation-1', limit: 50,
      metadata: usageContext,
    }));
    expect(quota.settleImageCreditPostgres).toHaveBeenCalledWith({
      customerId, periodStartSec, operationId: 'stable-generation-1',
      metadata: { ...usageContext, imageId: 'task-1' },
    });
    expect(quota.refundImageCreditPostgres).not.toHaveBeenCalled();
  });

  it('uma repetição do mesmo ID não inicia outra tarefa paga nem acusa quota esgotada', async () => {
    quota.consumeImageCreditPostgres
      .mockResolvedValueOnce({ allowed: true, used: 1, limit: 50, remaining: 49 })
      .mockResolvedValueOnce({ allowed: false, used: 1, limit: 50, remaining: 49,
        replayed: true, reason: 'already_consumed' });
    expect((await generate()).statusCode).toBe(200);
    const repeat = await generate();
    expect(repeat.statusCode).toBe(409);
    expect(repeat.body.code).toBe('image_operation_replayed');
    expect(sjinn.createGptImage2Task).toHaveBeenCalledTimes(1);
    expect(quota.refundImageCreditPostgres).not.toHaveBeenCalled();
  });

  it('BE-02: download que falha marca a imagem como não entregue; a repetição entrega e confirma o crédito', async () => {
    quota.rememberImageResultPostgres.mockResolvedValue(true);
    sjinn.downloadImageAsBase64.mockRejectedValueOnce(new Error('503'));
    const first = await generate('download-1');
    expect(first.body.code).toBe('sjinn_download_failed');
    expect(quota.rememberImageResultPostgres).toHaveBeenLastCalledWith(expect.objectContaining({ operationId: 'download-1', undelivered: true }));
    expect(quota.settleImageCreditPostgres).not.toHaveBeenCalled();

    quota.consumeImageCreditPostgres.mockResolvedValueOnce({ allowed: false, used: 1, limit: 50, remaining: 49, replayed: true, reason: 'already_reserved' });
    quota.recallImageResultPostgres.mockResolvedValueOnce('https://cdn.example/final.png');
    const retry = await generate('download-1');
    expect(retry.statusCode).toBe(200);
    expect(quota.settleImageCreditPostgres).toHaveBeenCalledWith(expect.objectContaining({ operationId: 'download-1' }));
    expect(sjinn.createGptImage2Task).toHaveBeenCalledTimes(1);
  });

  it('BE-02: crédito devolvido durante a reentrega não entrega a imagem de graça', async () => {
    quota.consumeImageCreditPostgres.mockResolvedValueOnce({ allowed: false, used: 1, limit: 50, remaining: 49, replayed: true, reason: 'already_reserved' });
    quota.recallImageResultPostgres.mockResolvedValueOnce('https://cdn.example/final.png');
    quota.settleImageCreditPostgres.mockResolvedValueOnce({ used: 0, status: 'refunded' });
    const result = await generate('corrida-1');
    expect(result.statusCode).toBe(409);
    expect(result.body).toMatchObject({ code: 'image_operation_replayed', pending: false, quota: { used: 0, remaining: 50 } });
    expect(result.body.b64_json).toBeUndefined();
  });

  it.each([['already_reserved', true], ['already_refunded', false]])('BE-02: repetição sem imagem (%s) diz se ainda há o que esperar', async (reason, pending) => {
    quota.consumeImageCreditPostgres.mockResolvedValueOnce({ allowed: false, used: 1, limit: 50, remaining: 49, replayed: true, reason });
    const result = await generate('repetida-1');
    expect(result.statusCode).toBe(409);
    expect(result.body.pending).toBe(pending);
  });

  it('falha de geração reembolsa precisamente a reserva da tentativa', async () => {
    // BE-02: timeout com task paga mantém a reserva (ver auditoria-1212-be02); aqui a falha é definitiva.
    sjinn.waitForSjinnTask.mockRejectedValueOnce(Object.assign(new Error('Falha do provedor'), { code: 'sjinn_failed' }));
    const result = await generate('failed-generation-1');
    expect(result.statusCode).toBe(502);
    expect(quota.refundImageCreditPostgres).toHaveBeenCalledWith({
      customerId, periodStartSec, operationId: 'failed-generation-1',
      metadata: undefined,
    });
    expect(quota.settleImageCreditPostgres).not.toHaveBeenCalled();
    // MOO-29: a tarefa criada no SJinn fica registrada na operação.
    expect(quota.rememberImageTaskPostgres).toHaveBeenCalledWith({
      customerId, periodStartSec, operationId: 'failed-generation-1', taskId: 'task-1',
    });
  });

  it('MOONT-0912-12: erro cru do provedor não chega ao usuário; o código do app segue', async () => {
    sjinn.waitForSjinnTask.mockRejectedValueOnce(Object.assign(
      new Error('upstream 500: {"trace":"sjinn-internal-xyz","host":"10.2.3.4"}'), { code: 'sjinn_failed' },
    ));
    const result = await generate('failed-generation-2');
    expect(result.statusCode).toBe(502);
    expect(result.body.error).not.toMatch(/upstream|10\.2\.3\.4|trace/);
    expect(result.body.error).toMatch(/Não foi possível gerar a imagem agora/);
    expect(result.body.code).toBe('sjinn_failed');
  });

  it('MOONT-0912-12: prompt curto responde em português do Brasil', async () => {
    const response = makeRes();
    await handler(makeReq({
      method: 'POST',
      headers: { origin: 'https://viralcarrossel.com.br' },
      cookie: `${COOKIE_NAME}=${encodeURIComponent(createAccessToken({ customerId, email: 'x@teste.exemplo' }))}`,
      body: { prompt: 'curto', operationId: 'short-1' },
    }), response);
    expect(response.statusCode).toBe(400);
    expect(response.body.error).not.toMatch(/demasiado/);
    expect(response.body).toMatchObject({ code: 'prompt_too_short' });
  });
});

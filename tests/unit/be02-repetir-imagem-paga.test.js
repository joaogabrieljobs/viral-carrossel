/** BE-02, parte do app: imagem já paga que não chegou é recolhida com o mesmo
 *  operationId, na mesma chamada e no clique seguinte. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateDALLEWithRetry, setAIRuntimeSettings } from '../../src/utils/ai-client.js';
import { imageGenerationAccess, slideImageGenerationState } from '../../src/utils/image-generation-readiness.js';
import { resetPendingImageOperations } from '../../src/utils/pending-image-operations.js';

const ok = { ok: true, status: 200, json: async () => ({ b64_json: 'imagem' }) };
const falha = (status, code, extra = {}) => ({ ok: false, status, json: async () => ({ error: 'falhou', code, ...extra }) });
const baixou = () => falha(502, 'sjinn_download_failed');
const demorou = () => falha(504, 'sjinn_pending');
const aindaGerando = () => falha(409, 'image_operation_replayed', { pending: true });
const encerrada = () => falha(409, 'image_operation_replayed', { pending: false });

let respostas;
const ids = () => fetch.mock.calls.map(([, init]) => JSON.parse(init.body).operationId);
const gerar = (extra = {}, recoveryDelaysMs = []) => generateDALLEWithRetry('oficina de cerâmica', '', null, {
  aspectRatio: '4:5', usageContext: { projectId: 'p1', cardId: 'c1' }, ...extra,
}, { retries: 1, backoffMs: 0, recoveryDelaysMs });

beforeEach(() => {
  resetPendingImageOperations();
  setAIRuntimeSettings({ useOwnImageKey: false });
  respostas = [];
  vi.stubGlobal('fetch', vi.fn(async () => respostas.shift() || ok));
});
afterEach(() => { vi.unstubAllGlobals(); setAIRuntimeSettings({}); });

describe('na mesma chamada', () => {
  it.each([['download falhou', baixou], ['tempo esgotado', demorou]])('%s: recolhe sozinho com o mesmo operationId', async (_nome, erro) => {
    respostas = [erro(), aindaGerando(), ok];
    await expect(gerar({}, [0, 0])).resolves.toContain('imagem');
    expect(ids()).toHaveLength(3);
    expect(new Set(ids()).size).toBe(1);
  });

  it('falha com crédito devolvido não é repetida', async () => {
    respostas = [falha(502, 'sjinn_error')];
    await expect(gerar({}, [0, 0])).rejects.toMatchObject({ code: 'sjinn_error' });
    expect(ids()).toHaveLength(1);
  });

  it('cancelar interrompe a espera da recuperação', async () => {
    const controle = new AbortController();
    respostas = [demorou()];
    const pedido = gerar({ signal: controle.signal }, [60_000]);
    await vi.waitFor(() => expect(ids()).toHaveLength(1));
    controle.abort();
    await expect(pedido).rejects.toBeTruthy();
    expect(ids()).toHaveLength(1);
  });
});

describe('no clique seguinte', () => {
  it('o mesmo pedido reaproveita o operationId; depois de entregue, o próximo é novo', async () => {
    respostas = [baixou()];
    await expect(gerar()).rejects.toMatchObject({ code: 'sjinn_download_failed' });
    await gerar();
    await gerar();
    const [a, b, c] = ids();
    expect(b).toBe(a);
    expect(c).not.toBe(a);
  });

  it('operação já encerrada no servidor é esquecida: o clique seguinte começa outra', async () => {
    respostas = [demorou(), encerrada()];
    await expect(gerar()).rejects.toMatchObject({ code: 'sjinn_pending' });
    await expect(gerar()).rejects.toMatchObject({ code: 'image_operation_replayed' });
    await gerar();
    const [a, b, c] = ids();
    expect(b).toBe(a);
    expect(c).not.toBe(a);
  });

  it.each([
    ['outro card', { usageContext: { projectId: 'p1', cardId: 'c2' } }],
    ['outro projeto', { usageContext: { projectId: 'p2', cardId: 'c1' } }],
    ['outra proporção', { aspectRatio: '1:1' }],
    ['outra referência', { refImages: ['data:image/png;base64,YQ=='] }],
  ])('%s não recebe a imagem pendente', async (_nome, extra) => {
    respostas = [baixou()];
    await expect(gerar()).rejects.toBeTruthy();
    await gerar(extra);
    const [a, b] = ids();
    expect(b).not.toBe(a);
  });
});

describe('último crédito do ciclo', () => {
  const semSaldo = imageGenerationAccess({ access: { active: true, tier: 'creator', imageQuota: { limit: 50, remaining: 0 } } });
  const estado = (id, acesso = semSaldo) => slideImageGenerationState({ id, imageQuery: 'oficina' }, acesso);

  it('o card com imagem paga a receber continua clicável; os outros seguem bloqueados', async () => {
    expect(estado('c1').reason).toBe('quota_exhausted');
    respostas = [baixou()];
    await expect(gerar()).rejects.toBeTruthy();
    expect(estado('c1')).toMatchObject({ canGenerate: true, query: 'oficina' });
    expect(estado('c2').reason).toBe('quota_exhausted');
    await gerar();
    expect(estado('c1').reason).toBe('quota_exhausted');
  });

  it('imagem a receber não libera conta sem plano', async () => {
    respostas = [baixou()];
    await expect(gerar()).rejects.toBeTruthy();
    expect(estado('c1', imageGenerationAccess({ access: { active: false } })).canGenerate).toBe(false);
  });
});

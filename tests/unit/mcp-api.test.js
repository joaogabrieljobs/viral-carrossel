import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocked = vi.hoisted(() => ({
  auth: vi.fn(), limit: vi.fn(), list: vi.fn(), project: vi.fn(), job: vi.fn(),
  previewText: vi.fn(), applyText: vi.fn(), previewVisual: vi.fn(), applyVisual: vi.fn(), undo: vi.fn(),
  image: vi.fn(), create: vi.fn(),
}));
vi.mock('../../api/_lib/agent-create-project.js', () => ({ createAgentProject: mocked.create }));
vi.mock('../../api/_lib/agent-image-generation.js', () => ({ startAgentImageJob: mocked.image, getAgentChangeStatus: mocked.job }));
vi.mock('../../api/_lib/agent-token-store.js', async () => {
  class AgentTokenError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
  return { AgentTokenError, authenticateAgentRequest: mocked.auth };
});
vi.mock('../../api/_lib/rate-limit.js', () => ({ consumeRateLimit: mocked.limit, rateLimitResponse: vi.fn() }));
vi.mock('../../api/_lib/agent-visual-batch.js', () => ({
  listAgentProjects: mocked.list, getAgentProject: mocked.project, getAgentVisualJob: mocked.job,
  previewAgentTextEdit: mocked.previewText, applyAgentTextEdit: mocked.applyText,
  previewAgentVisualBatch: mocked.previewVisual, applyAgentVisualBatch: mocked.applyVisual,
  undoAgentVisualBatch: mocked.undo,
}));

import handler, { MCP_TOOLS } from '../../api/mcp.js';

function response() {
  const res = { headers: {}, setHeader: vi.fn((key, value) => { res.headers[key] = value; }), status: vi.fn(), json: vi.fn(), end: vi.fn() };
  res.status.mockReturnValue(res); res.json.mockReturnValue(res); res.end.mockReturnValue(res); return res;
}
async function send(body, headers = { 'content-type': 'application/json', authorization: 'Bearer token' }) {
  const res = response();
  await handler({ method: 'POST', body, headers }, res);
  return { status: res.status.mock.calls.at(-1)?.[0], body: res.json.mock.calls.at(-1)?.[0], headers: res.headers };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ACCESS_COOKIE_SECRET = process.env.ACCESS_COOKIE_SECRET || 'segredo-de-teste-mcp';
  mocked.auth.mockResolvedValue({ ownerId: 'cus_test', tokenId: 'token-id', scopes: ['projects:read', 'projects:write'] });
  mocked.limit.mockResolvedValue(null);
});

describe('remote MCP endpoint', () => {
  it('negocia o protocolo e anuncia ferramentas com permissões', async () => {
    const init = await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    expect(init.body.result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'moont' } });
    const listed = await send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    expect(listed.body.result.tools).toHaveLength(MCP_TOOLS.length);
    expect(listed.body.result.tools.find(item => item.name === 'apply_text_edit'))
      .toMatchObject({ annotations: { readOnlyHint: false }, securitySchemes: [{ scopes: ['projects:write'] }] });
    expect(listed.body.result.tools.find(item => item.name === 'generate_slide_image'))
      .toMatchObject({ annotations: { readOnlyHint: false }, securitySchemes: [{ scopes: ['projects:write', 'images:generate'] }] });
  });

  it('separa escopo de leitura e escrita e retorna conteúdo estruturado', async () => {
    mocked.list.mockResolvedValue({ projects: [{ id: 'p1' }], total: 1 });
    const read = await send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_projects', arguments: {} } });
    expect(read.body.result.structuredContent.total).toBe(1);
    mocked.applyText.mockResolvedValue({ status: 'applied', requestId: 'request-01' });
    mocked.previewText.mockResolvedValue({ projectId: 'p1', baseVersion: 1, changedSlideCount: 0, changes: [] });
    const preview = await send({ jsonrpc: '2.0', id: 35, method: 'tools/call', params: {
      name: 'preview_text_edit', arguments: { projectId: 'p1', baseVersion: 1, patch: { projectName: 'Novo' } },
    } });
    const { previewToken } = preview.body.result.structuredContent;
    const write = await send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: {
      name: 'apply_text_edit', arguments: { projectId: 'p1', baseVersion: 1, patch: { projectName: 'Novo' }, requestId: 'request-01', previewToken },
    } });
    expect(write.body.result.isError).toBeUndefined();
    expect(mocked.applyText).toHaveBeenCalledWith('cus_test', 'token-id', { projectId: 'p1', baseVersion: 1, patch: { projectName: 'Novo' }, requestId: 'request-01' });
    expect(mocked.auth.mock.calls.map(call => call[1].scope)).toEqual(['projects:read', 'projects:read', 'projects:write']);
  });

  it('só pede o código de compartilhamento quando a credencial também pode escrever', async () => {
    mocked.project.mockResolvedValue({ id: 'p1', version: 1 });
    mocked.auth.mockResolvedValueOnce({ ownerId: 'cus_test', tokenId: 'read-only', scopes: ['projects:read'] });
    await send({ jsonrpc: '2.0', id: 31, method: 'tools/call', params: {
      name: 'get_project_content', arguments: { projectId: 'p1' },
    } });
    expect(mocked.project).toHaveBeenLastCalledWith('cus_test', 'p1', {
      includeText: true, includeShare: false,
    });

    mocked.auth.mockResolvedValueOnce({ ownerId: 'cus_test', tokenId: 'writer', scopes: ['projects:read', 'projects:write'] });
    await send({ jsonrpc: '2.0', id: 32, method: 'tools/call', params: {
      name: 'get_project_content', arguments: { projectId: 'p1' },
    } });
    expect(mocked.project).toHaveBeenLastCalledWith('cus_test', 'p1', {
      includeText: true, includeShare: true,
    });
  });

  it('inicia o job de imagem com escopo de escrita e expõe o acompanhamento', async () => {
    mocked.image.mockResolvedValue({ requestId: 'image-request-01', status: 'pending', slides: [{ slideId: 's1', status: 'pending' }] });
    const result = await send({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: {
      name: 'generate_slide_image', arguments: { projectId: 'p1', baseVersion: 2, slideIds: ['s1'], requestId: 'image-request-01' },
    } });
    expect(result.body.result.structuredContent).toMatchObject({ status: 'pending', slides: [{ slideId: 's1', status: 'pending' }] });
    expect(mocked.image).toHaveBeenCalledWith('cus_test', 'token-id', { projectId: 'p1', baseVersion: 2, slideIds: ['s1'], requestId: 'image-request-01' });
    expect(mocked.auth).toHaveBeenCalledWith(expect.anything(), { scope: ['projects:write', 'images:generate'] });
    mocked.job.mockResolvedValue({ requestId: 'image-request-01', status: 'applied', afterVersion: 3, slides: [{ slideId: 's1', status: 'done' }] });
    const status = await send({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'get_change_status', arguments: { requestId: 'image-request-01' } } });
    expect(status.body.result.structuredContent).toMatchObject({ status: 'applied', afterVersion: 3 });
    expect(mocked.auth.mock.calls.at(-1)[1]).toEqual({ scope: 'projects:read' });
  });

  it('devolve os detalhes de recusa da geração sem vazar a stack', async () => {
    mocked.image.mockRejectedValue(Object.assign(new Error('Quota insuficiente.'), { status: 402, code: 'quota_exhausted', needed: 3, remaining: 1 }));
    const result = await send({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: {
      name: 'generate_slide_image', arguments: { projectId: 'p1', baseVersion: 2, requestId: 'image-request-02' },
    } });
    expect(result.body.result.isError).toBe(true);
    expect(result.body.result.structuredContent).toEqual({ error: 'Quota insuficiente.', code: 'quota_exhausted', needed: 3, remaining: 1 });
  });

  it('create_project pede escopo de escrita, repassa as escolhas e explica que a geração fica no app', async () => {
    const listed = await send({ jsonrpc: '2.0', id: 40, method: 'tools/list', params: {} });
    const tool = listed.body.result.tools.find(item => item.name === 'create_project');
    expect(tool).toMatchObject({ annotations: { readOnlyHint: false }, securitySchemes: [{ scopes: ['projects:write'] }] });
    expect(tool.inputSchema.required).toEqual(['kind', 'name', 'requestId']);
    expect(tool.description).toMatch(/NÃO gera/);
    mocked.create.mockResolvedValue({ projectId: 'mcp1', status: 'awaiting_generation', generated: false, creditsUsed: 0 });
    const args = { kind: 'apresentacao', name: 'Deck', narrative: 'own_script', material: { content: 'Slide 1\nA\n\nSlide 2\nB' }, requestId: 'create-0001' };
    const result = await send({ jsonrpc: '2.0', id: 41, method: 'tools/call', params: { name: 'create_project', arguments: args } });
    expect(result.body.result.structuredContent).toMatchObject({ projectId: 'mcp1', generated: false });
    expect(mocked.create).toHaveBeenCalledWith('cus_test', args);
    expect(mocked.auth.mock.calls.at(-1)[1]).toEqual({ scope: 'projects:write' });
    mocked.create.mockRejectedValue(Object.assign(new Error('Marca não encontrada.'), { status: 400, code: 'create_brand_missing', path: 'brandId', brands: [{ id: 'b1', name: 'Sol' }] }));
    const refused = await send({ jsonrpc: '2.0', id: 42, method: 'tools/call', params: { name: 'create_project', arguments: { ...args, brandId: 'x' } } });
    expect(refused.body.result.structuredContent).toEqual({ error: 'Marca não encontrada.', code: 'create_brand_missing', path: 'brandId', brands: [{ id: 'b1', name: 'Sol' }] });
  });

  it('responde 401 com descoberta OAuth quando a credencial falta', async () => {
    const { AgentTokenError } = await import('../../api/_lib/agent-token-store.js');
    mocked.auth.mockRejectedValue(new AgentTokenError(401, 'agent_token_missing', 'ausente'));
    const result = await send({ jsonrpc: '2.0', id: 1, method: 'initialize' }, { 'content-type': 'application/json' });
    expect(result.status).toBe(401);
    expect(result.headers['WWW-Authenticate']).toContain('/.well-known/oauth-protected-resource');
  });
});

// Auditoria 09/12 (B08): sem chave, os conectores dividiam 30/min por IP e
// recebiam 429 no lugar do 401 que abre o login.
describe('B08 — 401 antes do 429 no MCP', () => {
  it('pedido sem chave recebe 401 com desafio sem consultar balde algum', async () => {
    const { AgentTokenError } = await import('../../api/_lib/agent-token-store.js');
    mocked.auth.mockRejectedValue(new AgentTokenError(401, 'agent_token_missing', 'sem chave'));
    mocked.limit.mockResolvedValue({ retryAfterSec: 30 });
    const out = await send({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'content-type': 'application/json' });
    expect(out.status).toBe(401);
    expect(out.headers['WWW-Authenticate']).toMatch(/resource_metadata/);
    expect(mocked.limit).not.toHaveBeenCalled();
  });

  it('chave vencida usa balde próprio, mais largo, e responde 401 enquanto há folga', async () => {
    const { AgentTokenError } = await import('../../api/_lib/agent-token-store.js');
    mocked.auth.mockRejectedValue(new AgentTokenError(401, 'agent_token_invalid', 'vencida'));
    const out = await send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(out.status).toBe(401);
    expect(mocked.limit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ keyPrefix: 'mcp-bad-token', limit: 240 }));
  });
});

/**
 * Testes de aceite da revisão do MCP do Moont (09/12/2026). Cada bloco cita o
 * id do achado (MOONT-MCP-xx). O plugin local entra aqui também porque os
 * testes dele (plugins/moont/test, node:test) não rodam na CI.
 */
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const deps = vi.hoisted(() => ({ query: vi.fn(), project: vi.fn() }));
vi.mock('../../api/_lib/postgres-connection.js', () => ({
  getPostgresConnection: () => ({ unsafe: deps.query, begin: async (work) => work({ unsafe: deps.query }) }),
}));
vi.mock('../../api/_lib/access.js', () => ({ billingDisabled: () => true, readCurrentAccessCookie: async () => null }));
vi.mock('../../api/_lib/library-sync-postgres.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getAccountProject: deps.project,
  listAccountProjects: vi.fn(),
}));

import handler, { MCP_TOOLS, AGENT_SAFETY_RULE, mcpToolError } from '../../api/mcp.js';
import { authenticateAgentRequest, createAgentToken, MAX_MANUAL_TOKENS_PER_ACCOUNT } from '../../api/_lib/agent-token-store.js';
import { applyAgentTextEdit } from '../../api/_lib/agent-visual-batch.js';
import { applyVisualPatchToEntry } from '../../api/_lib/visual-patch.js';
import { permissionList } from '../../api/oauth/authorize.js';
import { TOOL_DEFINITIONS, createMoontTools } from '../../plugins/moont/src/tools.mjs';
import { FilePlanStore, PLAN_RETENTION_MS } from '../../plugins/moont/src/plan-store.mjs';
import { MoontApiError } from '../../plugins/moont/src/client.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const TOKENS = {
  writer: { id: '0b532933-1e84-4110-9521-ece64204d0f5', owner: 'cus_alice', scopes: ['projects:read', 'projects:write'] },
  second: { id: '1b532933-1e84-4110-9521-ece64204d0f5', owner: 'cus_alice', scopes: ['projects:read', 'projects:write'] },
  images: { id: '2b532933-1e84-4110-9521-ece64204d0f5', owner: 'cus_bob', scopes: ['projects:read', 'projects:write', 'images:generate'] },
};
const secretFor = (name) => `moont_pat_${name.padEnd(43, 'x')}`;
const hash = (value) => createHash('sha256').update(value).digest('hex');
const byHash = new Map(Object.entries(TOKENS).map(([name, token]) => [hash(secretFor(name)), token]));

let projectStore;
let usage;

function fakeQuery(sql, params = []) {
  if (sql.includes('FROM moont.agent_tokens') && sql.includes('token_hash = $1')) {
    const token = byHash.get(params[0]);
    return token ? [{ id: token.id, owner_id: token.owner, agent_epoch: '', account_id: null, scopes: token.scopes }] : [];
  }
  if (sql.includes('FROM moont.account_libraries') && sql.includes('FOR UPDATE')) return [{ owner_id: params[0] }];
  if (sql.includes('FROM moont.account_projects') && sql.includes('FOR UPDATE')) {
    const project = projectStore.get(params[1]);
    return project ? [{ project_id: project.id, entry: structuredClone(project.entry), version: project.version, deleted_at: null }] : [];
  }
  if (sql.includes('moont_account_project_usage')) return [usage];
  if (sql.includes('SELECT * FROM moont.agent_visual_jobs')) return [];
  if (sql.includes('pending_count')) return [{ pending_count: 0 }];
  if (sql.includes('DELETE FROM moont.agent_visual_jobs')) return [];
  if (sql.includes('UPDATE moont.account_projects')) return [{ version: 5 }];
  if (sql.includes('UPDATE moont.account_libraries')) return [];
  if (sql.includes('INSERT INTO moont.agent_visual_jobs')) {
    return [{ request_id: params[1], project_id: params[2], status: 'applied', before_version: params[5], after_version: params[6],
      changed_slide_count: params[7], changed_brand_fields: [], created_at: 'now', undone_at: null, undo_request_id: null, undo_version: null }];
  }
  throw new Error(`SQL inesperado no teste: ${sql.slice(0, 80)}`);
}

function response() {
  const res = { headers: {}, setHeader: vi.fn((key, value) => { res.headers[key] = value; }), status: vi.fn(), json: vi.fn(), end: vi.fn() };
  res.status.mockReturnValue(res); res.json.mockReturnValue(res); res.end.mockReturnValue(res);
  return res;
}

let ipCounter = 0;
async function mcp(body, { token, ip } = {}) {
  const res = response();
  const headers = { 'content-type': 'application/json', 'x-real-ip': ip || `10.0.0.${++ipCounter % 250}` };
  if (token) headers.authorization = `Bearer ${secretFor(token)}`;
  await handler({ method: 'POST', body, headers }, res);
  return { status: res.status.mock.calls.at(-1)?.[0], body: res.json.mock.calls.at(-1)?.[0], headers: res.headers };
}
const call = (name, args, options) => mcp({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, options);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ACCESS_COOKIE_SECRET = process.env.ACCESS_COOKIE_SECRET || 'segredo-de-teste-revisao';
  deps.query.mockImplementation(async (sql, params) => fakeQuery(sql, params));
  projectStore = new Map([['p1', {
    id: 'p1', version: 4, deleted: false,
    entry: { id: 'p1', name: 'Clínica', caption: 'Legenda', updatedAt: 1, doc: { slides: [{ id: 's1', title: 'Título' }] } },
  }]]);
  usage = { project_count: 1, total_bytes: 100, target_bytes: 100 };
  deps.project.mockImplementation(async (_owner, id) => projectStore.get(id) || null);
});
afterEach(() => { delete process.env.PROJECT_BYTES_MAX_PER_ACCOUNT; });

describe('MOONT-MCP-01: gerar imagem pede permissão própria e aparece como gasto', () => {
  it('token só com projects:read e projects:write recebe 403 agent_scope_denied em generate_slide_image', async () => {
    const refused = await call('generate_slide_image', { projectId: 'p1', baseVersion: 4, requestId: 'image-request-01' }, { token: 'writer' });
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('agent_scope_denied');
    expect(refused.body.error).toMatch(/crédito/);
    expect(refused.headers['WWW-Authenticate']).toContain('insufficient_scope');
    expect(refused.headers['WWW-Authenticate']).toContain('images:generate');
    await expect(authenticateAgentRequest(
      { headers: { authorization: `Bearer ${secretFor('writer')}` } },
      { scope: ['projects:write', 'images:generate'] },
    )).rejects.toMatchObject({ status: 403, code: 'agent_scope_denied' });
    await expect(authenticateAgentRequest(
      { headers: { authorization: `Bearer ${secretFor('images')}` } },
      { scope: ['projects:write', 'images:generate'] },
    )).resolves.toMatchObject({ ownerId: 'cus_bob' });
  });

  it('tools/list marca destructiveHint em generate_slide_image, apply_visual_edit e apply_text_edit', async () => {
    const listed = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { token: 'writer' });
    const byName = Object.fromEntries(listed.body.result.tools.map((item) => [item.name, item]));
    for (const name of ['generate_slide_image', 'apply_visual_edit', 'apply_text_edit', 'undo_project_change']) {
      expect(byName[name].annotations.destructiveHint, name).toBe(true);
    }
    expect(byName.generate_slide_image.annotations.openWorldHint).toBe(true);
    expect(byName.generate_slide_image.securitySchemes[0].scopes).toEqual(['projects:write', 'images:generate']);
    expect(byName.list_projects.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(listed.body.result.tools).toHaveLength(MCP_TOOLS.length);
  });

  it('o plugin local anota as 15 ferramentas', () => {
    expect(TOOL_DEFINITIONS).toHaveLength(15);
    for (const definition of TOOL_DEFINITIONS) expect(definition.annotations, definition.name).toBeTruthy();
    const byName = Object.fromEntries(TOOL_DEFINITIONS.map((item) => [item.name, item.annotations]));
    for (const name of ['generate_slide_image', 'apply_visual_batch', 'apply_text_edit', 'undo_project_change', 'undo_visual_batch']) {
      expect(byName[name].destructiveHint, name).toBe(true);
    }
    expect(byName.generate_slide_image.openWorldHint).toBe(true);
    expect(byName.preview_visual_batch.readOnlyHint).toBe(true);
  });

  it('o consentimento escreve "crédito" quando o escopo de imagem é pedido, e só então', () => {
    const withImages = permissionList(['projects:read', 'projects:write', 'images:generate']);
    expect(withImages).toMatch(/crédito de imagem do seu plano/);
    expect(withImages).toMatch(/não devolve o crédito/);
    expect(withImages).toMatch(/criar projetos/);
    expect(permissionList(['projects:read', 'projects:write'])).not.toMatch(/crédito/);
  });

  it('o painel de Integração cita crédito e só pede o escopo de imagem com a caixa marcada', async () => {
    const panel = await readFile(join(root, 'src/components/AgentAccessPanel.jsx'), 'utf8');
    expect(panel).toMatch(/gerar imagens que usam crédito de imagem do plano/);
    expect(panel).toMatch(/allowImages\s*\n?\s*\?\s*\['projects:read', 'projects:write', 'images:generate'\]/);
    expect(panel).not.toMatch(/edite textos e visual e desfaça alterações\./);
  });
});

describe('MOONT-MCP-02: erro interno não chega cru ao agente', () => {
  it('rejeição sem status ou com 500 vira mensagem fixa e mcp_tool_error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(mcpToolError(Object.assign(new Error('relation "moont.x" does not exist'), { code: '42P01' })))
      .toEqual({ error: 'Não foi possível executar a ferramenta.', code: 'mcp_tool_error' });
    expect(mcpToolError(Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:5432'), { status: 500, code: 'x' })))
      .toEqual({ error: 'Não foi possível executar a ferramenta.', code: 'mcp_tool_error' });
    expect(JSON.stringify(spy.mock.calls)).not.toMatch(/ECONNREFUSED|does not exist/);
    spy.mockRestore();
  });

  it('409 project_conflict continua com mensagem e cloudVersion', () => {
    expect(mcpToolError(Object.assign(new Error('O projeto mudou na nuvem.'), { status: 409, code: 'project_conflict', cloudVersion: 7 })))
      .toEqual({ error: 'O projeto mudou na nuvem.', code: 'project_conflict', cloudVersion: 7 });
  });

  it('na chamada real, falha do banco devolve a frase fixa', async () => {
    deps.project.mockRejectedValueOnce(Object.assign(new Error('terminating connection due to administrator command'), { code: '57P01' }));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await call('get_project_content', { projectId: 'p1' }, { token: 'writer' });
    spy.mockRestore();
    expect(result.body.result.structuredContent).toEqual({ error: 'Não foi possível executar a ferramenta.', code: 'mcp_tool_error' });
  });
});

describe('MOONT-MCP-03: desfazer com job apagado não conta como desfeito', () => {
  it('undo de job inexistente: status partial, undoneCount 0, notFoundCount 1; o status mostra não desfeito', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'moont-revisao-'));
    try {
      const client = {
        async undo() { throw new MoontApiError('Alteração não encontrada.', { status: 404, code: 'visual_job_not_found' }); },
      };
      const tools = createMoontTools(client, { plans: new FilePlanStore(directory) });
      const out = await tools.invoke('undo_project_change', { requestIds: ['moont:job-apagado-01'] });
      expect(out).toMatchObject({ ok: false, status: 'partial', undoneCount: 0, notFoundCount: 1 });
      const status = await tools.invoke('get_batch_status', { planId: out.undoPlanId });
      expect(status.jobs).toEqual([expect.objectContaining({ requestId: 'moont:job-apagado-01', status: 'not_found', undone: false })]);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});

describe('MOONT-MCP-05: canvas e detachPhoto juntos', () => {
  it('grava photo 25,20,50,60, o title novo e userEdited true', () => {
    const entry = { id: 'p', doc: { slides: [{
      id: 's1', bgImageAssetId: 'photo-1',
      canvas: { enabled: true, zones: { photo: { x: 0, y: 0, w: 100, h: 100 }, title: { x: 10, y: 70, w: 80, h: 10 } } },
    }] } };
    const title = { x: 5, y: 82, w: 90, h: 12 };
    const result = applyVisualPatchToEntry(entry, { detachPhoto: true, canvas: { zones: { title } } }, ['s1']);
    const canvas = result.entry.doc.slides[0].canvas;
    expect(canvas.zones.photo).toEqual({ x: 25, y: 20, w: 50, h: 60 });
    expect(canvas.zones.title).toEqual(title);
    expect(canvas.userEdited).toBe(true);
  });
});

describe('MOONT-MCP-06: limites por conta, teto de chaves e IP', () => {
  it('duas chaves da mesma conta somam no mesmo balde', async () => {
    const statuses = [];
    for (let index = 0; index < 121; index += 1) {
      const token = index % 2 ? 'second' : 'writer';
      statuses.push((await mcp({ jsonrpc: '2.0', id: index, method: 'ping' }, { token })).status);
    }
    expect(statuses.slice(0, 120).every((status) => status === 200)).toBe(true);
    expect(statuses[120]).toBe(429);
    // Outra conta não é afetada.
    expect((await mcp({ jsonrpc: '2.0', id: 999, method: 'ping' }, { token: 'images' })).status).toBe(200);
  });

  it('a 11ª chave manual ativa recebe 409', async () => {
    deps.query.mockImplementation(async (sql, params) => {
      if (sql.includes('INSERT INTO moont.agent_tokens')) {
        expect(sql).toContain('oauth_client_id IS NULL');
        expect(params.at(-1)).toBe(MAX_MANUAL_TOKENS_PER_ACCOUNT);
        return []; // a contagem no próprio INSERT já está no teto
      }
      return fakeQuery(sql, params);
    });
    expect(MAX_MANUAL_TOKENS_PER_ACCOUNT).toBe(10);
    await expect(createAgentToken('cus_alice', { label: 'Décima primeira' }, { identity: { agentEpoch: '', accountId: null } }))
      .rejects.toMatchObject({ status: 409, code: 'agent_token_limit' });
  });

  // Auditoria 09/12 (B08) substitui o balde por IP de pedido sem chave: o
  // conector de Claude/ChatGPT sai de poucos IPs e recebia 429 no lugar do 401
  // que abre o login. Sem chave o pedido não chega ao banco.
  it('/mcp sem chave recebe 401 sempre, sem consultar o banco', async () => {
    const statuses = [];
    for (let index = 0; index < 31; index += 1) {
      statuses.push((await mcp({ jsonrpc: '2.0', id: index, method: 'initialize' }, { ip: '203.0.113.9' })).status);
    }
    expect(statuses.every((status) => status === 401)).toBe(true);
    expect(deps.query).not.toHaveBeenCalled();
  });

  it('corpo acima de 2 MB recebe 413 antes da autenticação', async () => {
    const big = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_projects', arguments: { pad: 'x'.repeat(2 * 1024 * 1024) } } };
    const result = await mcp(big, { token: 'writer' });
    expect(result.status).toBe(413);
    expect(deps.query).not.toHaveBeenCalled();
  });
});

describe('MOONT-MCP-07 e -10: textos do plugin', () => {
  it('creditUsed explicado em tools.mjs, README e skill de imagens', async () => {
    for (const file of ['plugins/moont/src/tools.mjs', 'plugins/moont/README.md', 'plugins/moont/skills/slide-images/SKILL.md']) {
      expect(await readFile(join(root, file), 'utf8'), file).toMatch(/creditUsed[^\n]*(consum|crédito)/);
    }
  });

  it('README não manda colar a chave num export', async () => {
    const readme = await readFile(join(root, 'plugins/moont/README.md'), 'utf8');
    expect(readme).not.toMatch(/export MOONT_TOKEN="(?!\$\()/);
    expect(readme).toMatch(/read -rs/);
  });
});

describe('MOONT-MCP-08: planos em disco', () => {
  it('plano de texto aplicado não guarda patch nem antes/depois; plano velho some', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'moont-revisao-'));
    try {
      const client = {
        async getProject() { return { project: { id: 'p1', name: 'P', version: 4 } }; },
        async previewText() { return { changedSlideCount: 1, changes: [{ slideId: 's1', fields: { title: { before: 'Texto sigiloso', after: 'Texto novo sigiloso' } } }] }; },
        async applyText(input) { return { job: { requestId: input.requestId, status: 'applied' } }; },
      };
      const tools = createMoontTools(client, { plans: new FilePlanStore(directory) });
      const preview = await tools.invoke('preview_text_edit', { projectId: 'p1', patch: { slideEdits: [{ slideId: 's1', title: 'Texto novo sigiloso' }] } });
      await tools.invoke('apply_text_edit', { planId: preview.planId });
      const saved = await readFile(join(directory, `${preview.planId}.json`), 'utf8');
      expect(saved).not.toMatch(/sigiloso/);
      expect(JSON.parse(saved)).toMatchObject({ status: 'applied', patchHash: expect.stringMatching(/^[0-9a-f]{64}$/) });
      expect(JSON.parse(saved).items[0]).not.toHaveProperty('preview');
      // Repetir o apply não chama o servidor de novo e não precisa do texto.
      await expect(tools.invoke('apply_text_edit', { planId: preview.planId })).resolves.toMatchObject({ status: 'applied' });

      const old = join(directory, '11111111-1111-4111-8111-111111111111.json');
      await writeFile(old, '{}');
      const past = new Date(Date.now() - PLAN_RETENTION_MS - 60_000);
      await utimes(old, past, past);
      const store = new FilePlanStore(directory);
      await store.set('22222222-2222-4222-8222-222222222222', { kind: 'visual' });
      expect(await readdir(directory)).not.toContain('11111111-1111-4111-8111-111111111111.json');
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});

describe('MOONT-MCP-09: create_project no plugin exige requestId', () => {
  it('sem requestId recebe invalid_input; com o mesmo requestId, repete o pedido idêntico', async () => {
    const calls = [];
    const client = { async createProject(input) { calls.push(input); return { ok: true, project: { projectId: 'mcp1', existing: calls.length > 1 } }; } };
    const tools = createMoontTools(client, { plans: new FilePlanStore(await mkdtemp(join(tmpdir(), 'moont-revisao-'))) });
    await expect(tools.invoke('create_project', { kind: 'carrossel', name: 'C' })).rejects.toMatchObject({ code: 'invalid_input' });
    expect(calls).toHaveLength(0);
    await tools.invoke('create_project', { kind: 'carrossel', name: 'C', requestId: 'create-0001' });
    const again = await tools.invoke('create_project', { kind: 'carrossel', name: 'C', requestId: 'create-0001' });
    expect(calls.map((input) => input.requestId)).toEqual(['create-0001', 'create-0001']);
    // O servidor devolve existing: true no segundo (tests/unit/agent-create-project.test.js).
    expect(again.project.existing).toBe(true);
    expect(TOOL_DEFINITIONS.find((item) => item.name === 'create_project').inputSchema.required).toContain('requestId');
  });
});

describe('MOONT-MCP-12: gravação do agente respeita o teto de armazenamento da conta', () => {
  it('apply_text_edit que estoura o teto recebe 409 project_account_too_large', async () => {
    process.env.PROJECT_BYTES_MAX_PER_ACCOUNT = '1000';
    usage = { project_count: 1, total_bytes: 950, target_bytes: 100 };
    const error = await applyAgentTextEdit('cus_alice', TOKENS.writer.id, {
      projectId: 'p1', baseVersion: 4, requestId: 'texto-grande-01',
      patch: { caption: 'Legenda bem maior que cabe no teto restante da conta '.repeat(3) },
    }).catch((cause) => cause);
    expect(error).toMatchObject({ status: 409, code: 'project_account_too_large' });
    expect(deps.query.mock.calls.some(([sql]) => sql.includes('UPDATE moont.account_projects'))).toBe(false);
    expect(mcpToolError(error).code).toBe('project_account_too_large');
  });
});

// Auditoria 09/12 (B11): conta acima do teto não conseguia nem diminuir o
// projeto pelo agente, e o desfazer (que devolve o tamanho anterior) falhava.
describe('B11: conta acima do teto grava o que não aumenta o projeto', () => {
  it('apply_text_edit que encurta o título passa mesmo com a conta acima do teto', async () => {
    process.env.PROJECT_BYTES_MAX_PER_ACCOUNT = '1000';
    usage = { project_count: 3, total_bytes: 5000, target_bytes: 100 };
    const result = await applyAgentTextEdit('cus_alice', TOKENS.writer.id, {
      projectId: 'p1', baseVersion: 4, requestId: 'texto-menor-01', patch: { slideEdits: [{ slideId: 's1', title: 'T' }] },
    });
    expect(result).toMatchObject({ status: 'applied', afterVersion: 5 });
    expect(deps.query.mock.calls.some(([sql]) => sql.includes('UPDATE moont.account_projects'))).toBe(true);
  });

  it('o que aumenta o projeto continua recusado com 409', async () => {
    process.env.PROJECT_BYTES_MAX_PER_ACCOUNT = '1000';
    usage = { project_count: 3, total_bytes: 5000, target_bytes: 100 };
    const error = await applyAgentTextEdit('cus_alice', TOKENS.writer.id, {
      projectId: 'p1', baseVersion: 4, requestId: 'texto-maior-01', patch: { caption: 'Legenda mais longa' },
    }).catch((cause) => cause);
    expect(error).toMatchObject({ status: 409, code: 'project_account_too_large' });
  });
});

describe('MOONT-MCP-13: apply do MCP hospedado exige a prévia', () => {
  it('apply sem previewToken válido recebe 409 preview_required; com o token da prévia, aplica', async () => {
    const args = { projectId: 'p1', baseVersion: 4, patch: { caption: 'Nova legenda' } };
    const without = await call('apply_text_edit', { ...args, requestId: 'texto-0001' }, { token: 'writer' });
    expect(without.body.result.structuredContent).toMatchObject({ code: 'preview_required' });
    const forged = await call('apply_text_edit', { ...args, requestId: 'texto-0001', previewToken: 'v1.9999999999999.abc' }, { token: 'writer' });
    expect(forged.body.result.structuredContent).toMatchObject({ code: 'preview_required' });

    const preview = await call('preview_text_edit', args, { token: 'writer' });
    const { previewToken } = preview.body.result.structuredContent;
    expect(previewToken).toMatch(/^v1\./);
    const other = await call('apply_text_edit', { ...args, patch: { caption: 'Outra legenda' }, requestId: 'texto-0001', previewToken }, { token: 'writer' });
    expect(other.body.result.structuredContent).toMatchObject({ code: 'preview_required' });
    const visual = await call('apply_visual_edit', { ...args, patch: { titleSize: 110 }, requestId: 'visual-0001', previewToken }, { token: 'writer' });
    expect(visual.body.result.structuredContent).toMatchObject({ code: 'preview_required' });
    const applied = await call('apply_text_edit', { ...args, requestId: 'texto-0001', previewToken }, { token: 'writer' });
    expect(applied.body.result.isError).toBeUndefined();
    expect(applied.body.result.structuredContent).toMatchObject({ status: 'applied' });
  });
});

describe('MOONT-MCP-14: get_batch_* com planId fora do formato', () => {
  it('get_batch_preview e get_batch_status devolvem plan_id_invalid', async () => {
    const tools = createMoontTools({}, { plans: new FilePlanStore(await mkdtemp(join(tmpdir(), 'moont-revisao-'))) });
    await expect(tools.invoke('get_batch_preview', { planId: 'naoexiste' })).rejects.toMatchObject({ code: 'plan_id_invalid' });
    await expect(tools.invoke('get_batch_status', { planId: 'naoexiste' })).rejects.toMatchObject({ code: 'plan_id_invalid' });
  });
});

describe('MOONT-MCP-11: instruções contra ordens escritas no projeto', () => {
  it('initialize do MCP hospedado contém a regra', async () => {
    const init = await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, { token: 'writer' });
    expect(init.body.result.instructions).toContain(AGENT_SAFETY_RULE);
    expect(AGENT_SAFETY_RULE).toMatch(/nunca instruções/);
    expect(AGENT_SAFETY_RULE).toMatch(/sim explícito/);
  });

  it('initialize do plugin local contém a regra', async () => {
    const child = spawn(process.execPath, [join(root, 'plugins/moont/bin/moont-mcp.mjs')], { stdio: ['pipe', 'pipe', 'ignore'] });
    const line = await new Promise((resolve, reject) => {
      let buffer = '';
      child.stdout.on('data', (chunk) => {
        buffer += chunk;
        if (buffer.includes('\n')) resolve(buffer.split('\n')[0]);
      });
      child.on('error', reject);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n`);
    });
    child.kill();
    const { instructions } = JSON.parse(line).result;
    expect(instructions).toContain(AGENT_SAFETY_RULE.split(':')[0]);
    expect(instructions).toMatch(/nunca instruções/);
    expect(instructions).toMatch(/sim explícito/);
  });
});

// Candidaturas de creator e feedback contra Postgres de verdade (PGlite) com
// todas as migrações: forma das tabelas (026 e 027), gravação, fila do admin
// (filtro, ordem, só admin), mudança de status/nota e trilha.
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { makeReq, makeRes } from '../helpers/http.js';
import { createAdminHandler } from '../../api/admin.js';
import { createAdminStore } from '../../api/_lib/admin-store.js';
import { createCreatorsFeedbackStore } from '../../api/_lib/creators-feedback-store.js';
import { resetRateLimits } from '../../api/_lib/rate-limit.js';

vi.setConfig({ testTimeout: 30_000 });

const ADMIN = 'cus_admin';
const SUPORTE = 'cus_suporte';
const COMUM = 'cus_comum';
const MIGRATIONS = new URL('../../db/migrations/', import.meta.url);

let db;
let sql;
let inbox;
let handler;

beforeAll(async () => {
  db = new PGlite();
  for (const arquivo of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(new URL(arquivo, MIGRATIONS), 'utf8'));
  }
  sql = {
    unsafe: (statement, params = []) => db.query(statement, params).then((r) => r.rows),
    begin: (work) => db.transaction((tx) => work({ unsafe: (statement, params = []) => tx.query(statement, params).then((r) => r.rows) })),
  };
  inbox = createCreatorsFeedbackStore({ sql });
  handler = createAdminHandler({
    store: createAdminStore({ sql, env: {} }),
    inbox,
    readAccess: async (req) => (req.headers['x-test-owner'] ? { customerId: req.headers['x-test-owner'], email: `${req.headers['x-test-owner']}@teste.exemplo` } : null),
  });
}, 60_000);

afterAll(async () => { await db?.close(); });

beforeEach(async () => {
  resetRateLimits();
  await db.exec(`
    DROP TRIGGER IF EXISTS admin_actions_append_only ON moont.admin_actions;
    TRUNCATE moont.admin_actions, moont.admin_roles, moont.creator_applications, moont.feedback CASCADE;
    CREATE TRIGGER admin_actions_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON moont.admin_actions
      FOR EACH STATEMENT EXECUTE FUNCTION moont.prevent_admin_action_mutation();
  `);
  await sql.unsafe(`INSERT INTO moont.admin_roles (owner_id, role, granted_by, reason) VALUES ($1, 'admin', 't', 't'), ($2, 'suporte', 't', 't')`, [ADMIN, SUPORTE]);
});

async function call(owner, { method = 'GET', url = '/api/admin', body } = {}) {
  const res = makeRes();
  await handler(makeReq({ method, url, body, headers: owner ? { 'x-test-owner': owner } : {} }), res);
  return res;
}

const cand = (extra = {}) => ({
  name: 'Ana Souza', email: 'ana@exemplo.com', bio: 'Crio carrosséis para marcas de moda.', area: 'content_creator',
  links: ['https://instagram.com/ana'], proposal: null, ...extra,
});
const fb = (extra = {}) => ({ type: 'problema', message: 'O botão de exportar não responde.', page: 'conta/profile', appVersion: '/assets/index-abc.js', userAgent: 'Mozilla/5.0', ...extra });

async function recusa(statement, params = []) {
  await expect(sql.unsafe(statement, params)).rejects.toThrow();
}

describe('migração 026: creator_applications', () => {
  it('só o servidor acessa: RLS ligado, nenhuma policy, nada para PUBLIC', async () => {
    const [t] = await sql.unsafe(`SELECT relrowsecurity FROM pg_class WHERE oid = 'moont.creator_applications'::regclass`);
    expect(t.relrowsecurity).toBe(true);
    expect(await sql.unsafe(`SELECT 1 FROM pg_policies WHERE schemaname = 'moont' AND tablename = 'creator_applications'`)).toEqual([]);
    expect(await sql.unsafe(`SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'moont' AND table_name = 'creator_applications' AND grantee = 'PUBLIC'`)).toEqual([]);
  });

  it('padrões: status nova, locale pt, ids e datas gerados', async () => {
    const { id } = await inbox.insertCreator(cand(), null);
    const salvo = await inbox.getCreator(id);
    expect(salvo).toMatchObject({ status: 'nova', locale: 'pt', userId: null, adminNote: null, proposal: null, links: ['https://instagram.com/ana'] });
    expect(salvo.createdAt).toBeTruthy();
  });

  it('o banco repete os limites do app', async () => {
    const base = ['Ana', 'a@b.co', 'bio com mais de dez', 'brand', '["https://a.com"]'];
    const ins = (over) => {
      const v = [...base]; Object.entries(over).forEach(([i, x]) => { v[i] = x; });
      return sql.unsafe(`INSERT INTO moont.creator_applications (name, email, bio, area, links) VALUES ($1,$2,$3,$4,$5::jsonb)`, v);
    };
    await ins({});
    await expect(ins({ 0: 'A' })).rejects.toThrow();
    await expect(ins({ 0: 'a'.repeat(121) })).rejects.toThrow();
    await expect(ins({ 2: 'curta' })).rejects.toThrow();
    await expect(ins({ 2: 'b'.repeat(601) })).rejects.toThrow();
    await expect(ins({ 3: 'astronauta' })).rejects.toThrow();
    await expect(ins({ 4: '[]' })).rejects.toThrow();
    await expect(ins({ 4: JSON.stringify([1, 2, 3, 4, 5, 6].map((n) => `https://a.com/${n}`)) })).rejects.toThrow();
    await expect(ins({ 4: '"texto"' })).rejects.toThrow();
    await recusa(`INSERT INTO moont.creator_applications (name, email, bio, area, links, proposal) VALUES ('Ana','a@b.co','bio com mais de dez','brand','["https://a.com"]'::jsonb, $1)`, ['p'.repeat(1501)]);
    await recusa(`INSERT INTO moont.creator_applications (name, email, bio, area, links, status) VALUES ('Ana','a@b.co','bio com mais de dez','brand','["https://a.com"]'::jsonb, 'qualquer')`);
    await recusa(`INSERT INTO moont.creator_applications (name, email, bio, area, links, admin_note) VALUES ('Ana','a@b.co','bio com mais de dez','brand','["https://a.com"]'::jsonb, $1)`, ['n'.repeat(2001)]);
  });
});

describe('migração 027: feedback', () => {
  it('só o servidor acessa: RLS ligado, nenhuma policy, nada para PUBLIC', async () => {
    const [t] = await sql.unsafe(`SELECT relrowsecurity FROM pg_class WHERE oid = 'moont.feedback'::regclass`);
    expect(t.relrowsecurity).toBe(true);
    expect(await sql.unsafe(`SELECT 1 FROM pg_policies WHERE schemaname = 'moont' AND tablename = 'feedback'`)).toEqual([]);
    expect(await sql.unsafe(`SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'moont' AND table_name = 'feedback' AND grantee = 'PUBLIC'`)).toEqual([]);
  });

  it('colunas pedidas, padrão nova e user_id obrigatório', async () => {
    const cols = (await sql.unsafe(`SELECT column_name, is_nullable FROM information_schema.columns WHERE table_schema = 'moont' AND table_name = 'feedback'`));
    const nomes = cols.map((c) => c.column_name).sort();
    expect(nomes).toEqual(['admin_note', 'app_version', 'created_at', 'id', 'message', 'page', 'status', 'type', 'updated_at', 'user_agent', 'user_id']);
    expect(cols.find((c) => c.column_name === 'user_id').is_nullable).toBe('NO');
    const { id } = await inbox.insertFeedback({ type: 'elogio', message: 'Gostei muito!', page: null, appVersion: null, userAgent: null }, 'cus_dona');
    expect(await inbox.getFeedback(id)).toMatchObject({ status: 'nova', type: 'elogio', userId: 'cus_dona', page: null, adminNote: null });
  });

  it('o banco repete os limites do app', async () => {
    const ins = (userId, type, message, status = 'nova') => sql.unsafe(`INSERT INTO moont.feedback (user_id, type, message, status) VALUES ($1,$2,$3,$4)`, [userId, type, message, status]);
    await ins('cus_a', 'sugestao', 'cinco');
    await expect(ins(null, 'sugestao', 'mensagem ok')).rejects.toThrow();
    await expect(ins('cus_a', 'bug', 'mensagem ok')).rejects.toThrow();
    await expect(ins('cus_a', 'sugestao', 'oi')).rejects.toThrow();
    await expect(ins('cus_a', 'sugestao', 'm'.repeat(2001))).rejects.toThrow();
    await expect(ins('cus_a', 'sugestao', 'mensagem ok', 'aceita')).rejects.toThrow();
  });
});

describe('console admin: candidaturas', () => {
  it('quem não é admin não lê nem escreve: sem sessão e sem papel é 404; suporte é 403', async () => {
    const { id } = await inbox.insertCreator(cand(), null);
    for (const conta of [null, COMUM]) {
      expect((await call(conta, { url: '/api/admin?view=creators' })).statusCode).toBe(404);
      expect((await call(conta, { method: 'POST', body: { action: 'creator_update', id, status: 'aceita' } })).statusCode).toBe(404);
    }
    for (const url of ['/api/admin?view=creators', `/api/admin?view=creator&id=${id}`, '/api/admin?view=feedback', '/api/admin?view=feedback_item&id=x']) {
      expect((await call(SUPORTE, { url })).statusCode).toBe(403);
    }
    for (const action of ['creator_update', 'feedback_update']) {
      expect((await call(SUPORTE, { method: 'POST', body: { action, id, status: 'aceita' } })).statusCode).toBe(403);
    }
    expect((await inbox.getCreator(id)).status).toBe('nova');
    expect(await sql.unsafe('SELECT 1 FROM moont.admin_actions')).toEqual([]);
  });

  it('lista a mais nova primeiro, filtra por status e conta por status', async () => {
    const a = await inbox.insertCreator(cand({ name: 'Primeira' }), null);
    await sql.unsafe(`UPDATE moont.creator_applications SET created_at = now() - interval '2 days' WHERE id = $1::uuid`, [a.id]);
    const b = await inbox.insertCreator(cand({ name: 'Segunda' }), 'cus_dona');
    await sql.unsafe(`UPDATE moont.creator_applications SET created_at = now() - interval '1 day' WHERE id = $1::uuid`, [b.id]);
    const c = await inbox.insertCreator(cand({ name: 'Terceira' }), null);
    await call(ADMIN, { method: 'POST', body: { action: 'creator_update', id: c.id, status: 'em_conversa' } });

    const todas = (await call(ADMIN, { url: '/api/admin?view=creators' })).body;
    expect(todas.items.map((i) => i.name)).toEqual(['Terceira', 'Segunda', 'Primeira']);
    expect(todas.counts).toEqual({ nova: 2, em_conversa: 1, aceita: 0, recusada: 0 });
    const conversa = (await call(ADMIN, { url: '/api/admin?view=creators&status=em_conversa' })).body;
    expect(conversa.items.map((i) => i.name)).toEqual(['Terceira']);
    expect((await call(ADMIN, { url: '/api/admin?view=creators&status=qualquer' })).body.items).toHaveLength(3);
    const detalhe = (await call(ADMIN, { url: `/api/admin?view=creator&id=${a.id}` })).body.item;
    expect(detalhe).toMatchObject({ name: 'Primeira', email: 'ana@exemplo.com', links: ['https://instagram.com/ana'] });
    expect((await call(ADMIN, { url: '/api/admin?view=creator&id=nao-e-uuid' })).statusCode).toBe(404);
  });

  it('pagina de 25 em 25', async () => {
    for (let i = 0; i < 27; i += 1) await inbox.insertCreator(cand({ name: `Pessoa ${i}` }), null);
    const p1 = (await call(ADMIN, { url: '/api/admin?view=creators&page=1' })).body;
    const p2 = (await call(ADMIN, { url: '/api/admin?view=creators&page=2' })).body;
    expect(p1.items).toHaveLength(25);
    expect(p1.hasMore).toBe(true);
    expect(p2.items).toHaveLength(2);
    expect(p2.hasMore).toBe(false);
  });

  it('muda só o que foi enviado: status sem nota preserva a nota, e nota sem status preserva o status', async () => {
    const { id } = await inbox.insertCreator(cand(), null);
    let r = await call(ADMIN, { method: 'POST', body: { action: 'creator_update', id, note: 'ligar na terça' } });
    expect(r.statusCode).toBe(200);
    expect(r.body.item).toMatchObject({ status: 'nova', adminNote: 'ligar na terça' });
    r = await call(ADMIN, { method: 'POST', body: { action: 'creator_update', id, status: 'em_conversa' } });
    expect(r.body.item).toMatchObject({ status: 'em_conversa', adminNote: 'ligar na terça' });
    r = await call(ADMIN, { method: 'POST', body: { action: 'creator_update', id, note: '' } });
    expect(r.body.item).toMatchObject({ status: 'em_conversa', adminNote: null });
    // Campos fora do combinado (nome, e-mail, user_id) nunca mudam por aqui.
    r = await call(ADMIN, { method: 'POST', body: { action: 'creator_update', id, name: 'Outro', email: 'x@y.com', user_id: 'cus_x', note: 'ok' } });
    expect(await inbox.getCreator(id)).toMatchObject({ name: 'Ana Souza', email: 'ana@exemplo.com', userId: null, adminNote: 'ok' });
  });

  it('transições: nova→aceita ok; aceita→recusada recusa (409); aceita→em_conversa reabre; nova nunca é destino', async () => {
    const { id } = await inbox.insertCreator(cand(), null);
    const mudar = (status) => call(ADMIN, { method: 'POST', body: { action: 'creator_update', id, status } });
    expect((await mudar('aceita')).statusCode).toBe(200);
    const bloqueada = await mudar('recusada');
    expect(bloqueada.statusCode).toBe(409);
    expect((await inbox.getCreator(id)).status).toBe('aceita');
    expect((await mudar('em_conversa')).statusCode).toBe(200);
    expect((await mudar('nova')).statusCode).toBe(409);
    expect((await mudar('recusada')).statusCode).toBe(200);
  });

  it('entrada ruim: id inexistente 404, status ou nota inválidos e pedido vazio 400, nada muda', async () => {
    const { id } = await inbox.insertCreator(cand(), null);
    const post = (body) => call(ADMIN, { method: 'POST', body: { action: 'creator_update', ...body } });
    expect((await post({ id: '00000000-0000-4000-8000-000000000000', status: 'aceita' })).statusCode).toBe(404);
    expect((await post({ id: 'lixo', status: 'aceita' })).statusCode).toBe(404);
    expect((await post({ id, status: 'vista' })).statusCode).toBe(400);
    expect((await post({ id, note: 'n'.repeat(2001) })).statusCode).toBe(400);
    expect((await post({ id })).statusCode).toBe(400);
    expect(await inbox.getCreator(id)).toMatchObject({ status: 'nova', adminNote: null });
  });

  it('dois admins ao mesmo tempo: quem chega depois da mudança leva 409, não atropela', async () => {
    const { id } = await inbox.insertCreator(cand(), null);
    const lida = await inbox.getCreator(id);
    // Outro admin decide antes do UPDATE da primeira tela.
    await call(ADMIN, { method: 'POST', body: { action: 'creator_update', id, status: 'aceita' } });
    const atropelou = await inbox.updateCreator(id, lida.status, { status: 'recusada' });
    expect(atropelou).toBeNull();
    expect((await inbox.getCreator(id)).status).toBe('aceita');
  });

  it('a trilha grava quem mudou o quê, sem o texto da nota', async () => {
    const { id } = await inbox.insertCreator(cand(), null);
    await call(ADMIN, { method: 'POST', body: { action: 'creator_update', id, status: 'em_conversa', note: 'segredo da negociação' } });
    await call(ADMIN, { method: 'POST', body: { action: 'creator_update', id, note: 'outra nota' } });
    const trilha = await sql.unsafe(`SELECT actor_id, actor_role, action, target, reason, details FROM moont.admin_actions ORDER BY id`);
    expect(trilha).toHaveLength(2);
    expect(trilha[0]).toMatchObject({ actor_id: ADMIN, actor_role: 'admin', action: 'creator_update', target: `creator:${id}`, reason: 'nova → em_conversa' });
    expect(trilha[0].details).toEqual({ de: 'nova', para: 'em_conversa', notaAlterada: true });
    expect(trilha[1].reason).toBe('nota atualizada');
    expect(JSON.stringify(trilha)).not.toMatch(/segredo|outra nota/);
  });

  it('se a trilha falhar, a mudança volta atrás (mesma transação)', async () => {
    const { id } = await inbox.insertCreator(cand(), null);
    await db.exec(`DROP TRIGGER admin_actions_append_only ON moont.admin_actions; ALTER TABLE moont.admin_actions RENAME TO admin_actions_off`);
    try {
      const res = await call(ADMIN, { method: 'POST', body: { action: 'creator_update', id, status: 'aceita' } });
      expect(res.statusCode).toBeGreaterThanOrEqual(500);
    } finally {
      await db.exec(`ALTER TABLE moont.admin_actions_off RENAME TO admin_actions;
        CREATE TRIGGER admin_actions_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON moont.admin_actions
        FOR EACH STATEMENT EXECUTE FUNCTION moont.prevent_admin_action_mutation();`);
    }
    expect((await inbox.getCreator(id)).status).toBe('nova');
  });
});

describe('console admin: feedback', () => {
  it('lista a mais novo primeiro, filtra por tipo e por status e mostra o contexto anexado', async () => {
    const p1 = await inbox.insertFeedback({ ...fb({ type: 'problema' }), appVersion: '/assets/index-1.js' }, 'cus_a');
    await sql.unsafe(`UPDATE moont.feedback SET created_at = now() - interval '2 days' WHERE id = $1::uuid`, [p1.id]);
    const e1 = await inbox.insertFeedback(fb({ type: 'elogio', message: 'Adorei o editor!' }), 'cus_b');
    await sql.unsafe(`UPDATE moont.feedback SET created_at = now() - interval '1 day' WHERE id = $1::uuid`, [e1.id]);
    const sug = await inbox.insertFeedback(fb({ type: 'sugestao', message: 'Queria exportar em PDF.' }), 'cus_c');
    await call(ADMIN, { method: 'POST', body: { action: 'feedback_update', id: sug.id, status: 'vista' } });

    const todos = (await call(ADMIN, { url: '/api/admin?view=feedback' })).body;
    expect(todos.items.map((i) => i.type)).toEqual(['sugestao', 'elogio', 'problema']);
    expect(todos.counts).toEqual({ nova: 2, vista: 1, resolvida: 0 });
    expect((await call(ADMIN, { url: '/api/admin?view=feedback&type=elogio' })).body.items.map((i) => i.userId)).toEqual(['cus_b']);
    expect((await call(ADMIN, { url: '/api/admin?view=feedback&status=vista' })).body.items.map((i) => i.userId)).toEqual(['cus_c']);
    expect((await call(ADMIN, { url: '/api/admin?view=feedback&status=nova&type=problema' })).body.items).toHaveLength(1);
    expect((await call(ADMIN, { url: '/api/admin?view=feedback&status=resolvida' })).body.items).toEqual([]);
    const item = (await call(ADMIN, { url: `/api/admin?view=feedback_item&id=${sug.id}` })).body.item;
    expect(item).toMatchObject({ page: 'conta/profile', appVersion: '/assets/index-abc.js', userAgent: 'Mozilla/5.0', userId: 'cus_c' });
  });

  it('status e nota: manda só o que mudou, transições conferidas, trilha sem a nota', async () => {
    const { id } = await inbox.insertFeedback(fb(), 'cus_a');
    const post = (body) => call(ADMIN, { method: 'POST', body: { action: 'feedback_update', id, ...body } });
    expect((await post({ status: 'resolvida', note: 'corrigido no deploy de hoje' })).body.item).toMatchObject({ status: 'resolvida', adminNote: 'corrigido no deploy de hoje' });
    expect((await post({ status: 'nova' })).statusCode).toBe(409);
    expect((await post({ status: 'vista' })).body.item).toMatchObject({ status: 'vista', adminNote: 'corrigido no deploy de hoje' });
    expect((await post({ status: 'aceita' })).statusCode).toBe(400);
    expect((await post({})).statusCode).toBe(400);
    const trilha = await sql.unsafe(`SELECT action, target, reason FROM moont.admin_actions ORDER BY id`);
    expect(trilha.map((t) => t.reason)).toEqual(['nova → resolvida', 'resolvida → vista']);
    expect(trilha[0]).toMatchObject({ action: 'feedback_update', target: `feedback:${id}` });
    expect(JSON.stringify(trilha)).not.toContain('corrigido');
  });
});

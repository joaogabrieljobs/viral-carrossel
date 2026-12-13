// POST /api/creators (pública) e POST /api/feedback (só com sessão): limite,
// isca, tamanho, origem, dono vindo só da sessão e aviso que nunca falha o pedido.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeReq, makeRes } from '../helpers/http.js';
import { createCreatorsHandler } from '../../api/creators.js';
import { createFeedbackHandler } from '../../api/feedback.js';
import { resetRateLimits } from '../../api/_lib/rate-limit.js';
import { sendOwnerNotice } from '../../api/_lib/team-alert.js';

const candidatura = (extra = {}) => ({
  name: 'Ana Souza', email: 'ana@exemplo.com', bio: 'Crio carrosséis para marcas de moda.', area: 'content_creator',
  links: ['https://instagram.com/ana'], proposal: 'Parceria de conteúdo.', ...extra,
});
const feedback = (extra = {}) => ({ type: 'problema', message: 'O botão de exportar não responde.', page: 'conta/profile', appVersion: '/assets/index-abc.js', userAgent: 'Mozilla/5.0 teste', ...extra });

function setup({ access = null, insertCreator, insertFeedback, notify } = {}) {
  const calls = { creators: [], feedback: [], notices: [], waited: [] };
  const store = {
    insertCreator: insertCreator || (async (dados, userId) => { calls.creators.push({ dados, userId }); return { id: 'id-1' }; }),
    insertFeedback: insertFeedback || (async (dados, userId) => { calls.feedback.push({ dados, userId }); return { id: 'fb-1' }; }),
  };
  const common = {
    store,
    readAccess: async () => access,
    notify: notify || (async (n) => { calls.notices.push(n); return 'sent'; }),
    wait: (p) => { calls.waited.push(p); },
  };
  return { calls, creators: createCreatorsHandler(common), feedback: createFeedbackHandler(common) };
}

async function post(handler, body, { ip = '203.0.113.7', headers = {}, cookie } = {}) {
  const res = makeRes();
  await handler(makeReq({ method: 'POST', url: '/api/x', headers: { 'x-real-ip': ip, 'content-type': 'application/json', ...headers }, body, cookie }), res);
  return res;
}

beforeEach(() => resetRateLimits());

describe('/api/creators: pública', () => {
  it('aceita sem sessão, grava sem dono e avisa o dono em texto puro', async () => {
    const { creators, calls } = setup();
    const res = await post(creators, candidatura());
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(calls.creators).toHaveLength(1);
    expect(calls.creators[0].userId).toBeNull();
    expect(calls.creators[0].dados.email).toBe('ana@exemplo.com');
    expect(calls.notices).toHaveLength(1);
    expect(calls.notices[0]).toMatchObject({ key: 'creator/id-1', subject: expect.stringContaining('Creator') });
    expect(calls.notices[0].text).toContain('Ana Souza');
    expect(calls.notices[0]).not.toHaveProperty('html');
    expect(calls.waited).toHaveLength(1);
  });

  it('com sessão verificada, o dono é o da sessão', async () => {
    const { creators, calls } = setup({ access: { customerId: 'cus_dona', email: 'dona@x.com' } });
    await post(creators, candidatura());
    expect(calls.creators[0].userId).toBe('cus_dona');
  });

  it('user_id/userId/owner do corpo nunca viram o dono (deslogado e logado)', async () => {
    const anon = setup();
    await post(anon.creators, candidatura({ user_id: 'cus_vitima', userId: 'cus_vitima', owner_id: 'cus_vitima', customerId: 'cus_vitima' }));
    expect(anon.calls.creators[0].userId).toBeNull();
    const logado = setup({ access: { customerId: 'cus_dona' } });
    await post(logado.creators, candidatura({ user_id: 'cus_vitima', userId: 'cus_vitima' }));
    expect(logado.calls.creators[0].userId).toBe('cus_dona');
    expect(JSON.stringify(logado.calls.creators[0].dados)).not.toContain('cus_vitima');
  });

  it('sessão que não pôde ser lida não derruba a candidatura: segue sem dono', async () => {
    const calls = [];
    const h = createCreatorsHandler({
      store: { insertCreator: async (d, u) => { calls.push(u); return { id: 'x' }; } },
      readAccess: async () => { throw new Error('stripe fora'); }, notify: async () => 'sent', wait: () => {},
    });
    const res = await post(h, candidatura());
    expect(res.statusCode).toBe(200);
    expect(calls).toEqual([null]);
  });

  it('campo-isca preenchido: sucesso fingido, nada gravado, nada avisado', async () => {
    const { creators, calls } = setup();
    const res = await post(creators, candidatura({ promo_code: 'GANHE10' }));
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(calls.creators).toHaveLength(0);
    expect(calls.notices).toHaveLength(0);
  });

  it('campo-isca vazio não bloqueia gente de verdade', async () => {
    const { creators, calls } = setup();
    expect((await post(creators, candidatura({ promo_code: '' }))).statusCode).toBe(200);
    expect(calls.creators).toHaveLength(1);
  });

  it('validação no servidor: 400 com código por campo e nada gravado', async () => {
    const { creators, calls } = setup();
    const res = await post(creators, candidatura({ email: 'x', links: ['javascript:alert(1)'], bio: 'curta' }));
    expect(res.statusCode).toBe(400);
    expect(res.body.campos).toEqual({ email: 'invalid', bio: 'too_short', links: 'invalid_url' });
    expect(calls.creators).toHaveLength(0);
  });

  it('5 por hora por IP: a sexta é 429 com Retry-After; outro IP segue livre', async () => {
    const { creators } = setup();
    for (let i = 0; i < 5; i += 1) expect((await post(creators, candidatura())).statusCode).toBe(200);
    const sexta = await post(creators, candidatura());
    expect(sexta.statusCode).toBe(429);
    expect(Number(sexta.headers['retry-after'])).toBeGreaterThan(0);
    expect((await post(creators, candidatura(), { ip: '203.0.113.99' })).statusCode).toBe(200);
  });

  it('cookie novo a cada tentativa não zera o limite (a chave é o IP)', async () => {
    const { creators } = setup({ access: null });
    for (let i = 0; i < 5; i += 1) await post(creators, candidatura(), { cookie: `vc_access=falso-${i}` });
    const res = await post(creators, candidatura(), { cookie: 'vc_access=outro-novo' });
    expect(res.statusCode).toBe(429);
  });

  it('x-forwarded-for escolhido pelo cliente não ganha de x-real-ip', async () => {
    const { creators } = setup();
    for (let i = 0; i < 5; i += 1) await post(creators, candidatura(), { headers: { 'x-forwarded-for': `10.0.0.${i}` } });
    const res = await post(creators, candidatura(), { headers: { 'x-forwarded-for': '10.9.9.9' } });
    expect(res.statusCode).toBe(429);
  });

  it('o limite vem antes de ler o corpo: IP bloqueado nem chega à validação', async () => {
    const { creators } = setup();
    for (let i = 0; i < 5; i += 1) await post(creators, candidatura());
    const res = await post(creators, { lixo: true });
    expect(res.statusCode).toBe(429);
  });

  it('corpo grande demais: 413 pelo cabeçalho e pelo conteúdo', async () => {
    const { creators, calls } = setup();
    expect((await post(creators, candidatura(), { headers: { 'content-length': '999999' } })).statusCode).toBe(413);
    expect((await post(creators, JSON.stringify(candidatura({ proposal: 'p'.repeat(25_000) })))).statusCode).toBe(413);
    expect((await post(creators, candidatura({ extra: 'x'.repeat(25_000) }))).statusCode).toBe(413);
    expect(calls.creators).toHaveLength(0);
  });

  it('corpo inválido: 400', async () => {
    const { creators } = setup();
    expect((await post(creators, '{quebrado')).statusCode).toBe(400);
    expect((await post(creators, '[]')).statusCode).toBe(400);
    expect((await post(creators, undefined)).statusCode).toBe(400);
  });

  it('pedido de outro site: 403; método errado: 405', async () => {
    const { creators, calls } = setup();
    expect((await post(creators, candidatura(), { headers: { origin: 'https://malvado.example' } })).statusCode).toBe(403);
    expect((await post(creators, candidatura(), { headers: { 'sec-fetch-site': 'cross-site' } })).statusCode).toBe(403);
    expect((await post(creators, candidatura(), { headers: { 'content-type': 'text/plain' } })).statusCode).toBe(415);
    expect((await post(creators, candidatura(), { headers: { origin: 'https://moont.ai' } })).statusCode).toBe(200);
    const res = makeRes();
    await creators(makeReq({ method: 'GET', url: '/api/creators' }), res);
    expect(res.statusCode).toBe(405);
    expect(calls.creators).toHaveLength(1);
  });

  it('falha no aviso (rejeita ou lança) NÃO falha o pedido', async () => {
    for (const notify of [async () => { throw new Error('resend fora'); }, () => { throw new Error('síncrono'); }]) {
      resetRateLimits();
      const { creators, calls } = setup({ notify });
      const res = await post(creators, candidatura());
      expect(res.statusCode).toBe(200);
      expect(calls.creators).toHaveLength(1);
      await Promise.all(calls.waited);
    }
  });

  it('falha ao gravar: 500 com texto fixo, sem vazar o erro do banco, e sem aviso', async () => {
    const { creators, calls } = setup({ insertCreator: async () => { throw new Error('relation "moont.creator_applications" does not exist'); } });
    const res = await post(creators, candidatura());
    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/relation|moont\./);
    expect(calls.notices).toHaveLength(0);
  });
});

describe('/api/feedback: só com sessão', () => {
  it('sem sessão: 401 e nada gravado (nem o limite é gasto com anônimo)', async () => {
    const { feedback: h, calls } = setup({ access: null });
    const res = await post(h, feedback());
    expect(res.statusCode).toBe(401);
    expect(calls.feedback).toHaveLength(0);
    expect(calls.notices).toHaveLength(0);
  });

  it('sessão sem identificação de conta: 401', async () => {
    const { feedback: h } = setup({ access: { email: 'so-email@x.com' } });
    // O e-mail sozinho não identifica o dono: só vale cliente verificado no cookie.
    expect((await post(h, feedback())).statusCode).toBe(401);
  });

  it('sessão que não pôde ser verificada: 503, não 200', async () => {
    const h = createFeedbackHandler({ store: {}, readAccess: async () => { throw new Error('fora'); }, notify: async () => 'sent', wait: () => {} });
    expect((await post(h, feedback())).statusCode).toBe(503);
  });

  it('grava com o dono da sessão e o contexto automático; avisa em texto curto', async () => {
    const { feedback: h, calls } = setup({ access: { customerId: 'cus_dona' } });
    const res = await post(h, feedback());
    expect(res.statusCode).toBe(200);
    expect(calls.feedback[0].userId).toBe('cus_dona');
    expect(calls.feedback[0].dados).toEqual({
      type: 'problema', message: 'O botão de exportar não responde.', page: 'conta/profile', appVersion: '/assets/index-abc.js', userAgent: 'Mozilla/5.0 teste',
    });
    expect(calls.notices[0].subject).toContain('Problema');
    expect(calls.notices[0].text.length).toBeLessThan(400);
    expect(calls.notices[0]).not.toHaveProperty('html');
  });

  it('user_id do corpo é ignorado: o dono é o da sessão', async () => {
    const { feedback: h, calls } = setup({ access: { customerId: 'cus_dona' } });
    await post(h, feedback({ user_id: 'cus_vitima', userId: 'cus_vitima', status: 'resolvida' }));
    expect(calls.feedback[0].userId).toBe('cus_dona');
    expect(JSON.stringify(calls.feedback[0].dados)).not.toContain('cus_vitima');
    expect(calls.feedback[0].dados).not.toHaveProperty('status');
  });

  it('validação: tipo inválido e mensagem curta ou longa são 400', async () => {
    const { feedback: h, calls } = setup({ access: { customerId: 'cus_dona' } });
    expect((await post(h, feedback({ type: 'bug' }))).body.campos).toEqual({ type: 'invalid' });
    expect((await post(h, feedback({ message: 'oi' }))).body.campos).toEqual({ message: 'too_short' });
    expect((await post(h, feedback({ message: 'm'.repeat(2001) }))).body.campos).toEqual({ message: 'too_long' });
    expect(calls.feedback).toHaveLength(0);
  });

  it('10 por hora por conta: a 11ª é 429; outra conta e outro IP não herdam nem escapam', async () => {
    const dona = setup({ access: { customerId: 'cus_dona' } });
    for (let i = 0; i < 10; i += 1) expect((await post(dona.feedback, feedback(), { ip: `198.51.100.${i}` })).statusCode).toBe(200);
    // Trocar de IP não zera: o limite é da conta.
    const onze = await post(dona.feedback, feedback(), { ip: '198.51.100.200' });
    expect(onze.statusCode).toBe(429);
    expect(Number(onze.headers['retry-after'])).toBeGreaterThan(0);
    const outra = setup({ access: { customerId: 'cus_outra' } });
    expect((await post(outra.feedback, feedback())).statusCode).toBe(200);
  });

  it('tamanho, origem e corpo inválido', async () => {
    const { feedback: h, calls } = setup({ access: { customerId: 'cus_dona' } });
    expect((await post(h, feedback({ message: 'm'.repeat(25_000) }))).statusCode).toBe(413);
    expect((await post(h, feedback(), { headers: { origin: 'https://malvado.example' } })).statusCode).toBe(403);
    expect((await post(h, '{quebrado')).statusCode).toBe(400);
    expect(calls.feedback).toHaveLength(0);
  });

  it('falha no aviso não falha o envio; falha ao gravar é 500 com texto fixo', async () => {
    const a = setup({ access: { customerId: 'cus_dona' }, notify: async () => { throw new Error('resend fora'); } });
    expect((await post(a.feedback, feedback())).statusCode).toBe(200);
    const b = setup({ access: { customerId: 'cus_dona' }, insertFeedback: async () => { throw new Error('connection refused 10.0.0.5'); } });
    const res = await post(b.feedback, feedback());
    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/10\.0\.0\.5|refused/);
  });
});

describe('aviso ao dono (team-alert)', () => {
  beforeEach(() => {
    process.env.RESEND_API_KEY = 're_fake';
    process.env.AUTH_EMAIL_FROM = 'Moont <nao-responda@moont.ai>';
    delete process.env.TEAM_ALERT_EMAIL;
  });

  it('envia texto puro ao contato da equipe com chave por item; sem Resend configurado não faz nada', async () => {
    const fetchFake = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal('fetch', fetchFake);
    expect(await sendOwnerNotice({ key: 'creator/id-1', subject: 'Assunto', text: '<b>texto</b> puro' })).toBe('sent');
    const [url, init] = fetchFake.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers['Idempotency-Key']).toBe('owner-notice/creator/id-1');
    const body = JSON.parse(init.body);
    expect(body.to).toEqual(['contato@elevessytech.com.br']);
    expect(body.text).toBe('<b>texto</b> puro');
    expect(body).not.toHaveProperty('html');
    delete process.env.RESEND_API_KEY;
    expect(await sendOwnerNotice({ key: 'k', subject: 's', text: 't' })).toBe('not_configured');
    vi.unstubAllGlobals();
  });

  it('nunca lança: Resend recusando vira "failed"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })));
    await expect(sendOwnerNotice({ key: 'k', subject: 's', text: 't' })).resolves.toBe('failed');
    vi.unstubAllGlobals();
  });
});

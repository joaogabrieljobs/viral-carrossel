// "Seja um Moont Creator" e "Enviar feedback": regras de entrada puras
// (shared/creators.js e shared/feedback.js). Mesmas regras do servidor e do formulário.
import { describe, expect, it } from 'vitest';
import {
  AREAS, CAMPO_ISCA, LIMITES, linkSeguro, normalizarLink, transicaoCreatorValida, validarAtualizacaoAdmin,
  validarCandidatura, CREATOR_STATUS,
} from '../../shared/creators.js';
import { FEEDBACK_STATUS, FEEDBACK_LIMITES, transicaoFeedbackValida, validarFeedback } from '../../shared/feedback.js';

const valida = (extra = {}) => ({
  name: 'Ana Souza', email: 'Ana@Exemplo.com', bio: 'Crio carrosséis para marcas de moda.', area: 'content_creator',
  links: ['instagram.com/ana'], proposal: '', ...extra,
});

describe('candidatura: aceita', () => {
  it('normaliza nome, e-mail e link; proposta vazia vira null', () => {
    const r = validarCandidatura(valida());
    expect(r.ok).toBe(true);
    expect(r.dados).toEqual({
      name: 'Ana Souza', email: 'ana@exemplo.com', bio: 'Crio carrosséis para marcas de moda.', area: 'content_creator',
      links: ['https://instagram.com/ana'], proposal: null,
    });
  });

  it('aceita as 5 áreas, 5 links e os tetos exatos de bio (600) e proposta (1500)', () => {
    for (const area of AREAS) expect(validarCandidatura(valida({ area })).ok).toBe(true);
    const links = [1, 2, 3, 4, 5].map((n) => `https://exemplo.com/${n}`);
    const r = validarCandidatura(valida({ links, bio: 'a'.repeat(600), proposal: 'b'.repeat(1500) }));
    expect(r.ok).toBe(true);
    expect(r.dados.links).toHaveLength(5);
  });

  it('conta caracteres, não unidades UTF-16: 600 emojis cabem na bio', () => {
    expect(validarCandidatura(valida({ bio: '😀'.repeat(600) })).ok).toBe(true);
    expect(validarCandidatura(valida({ bio: '😀'.repeat(601) })).campos.bio).toBe('too_long');
  });

  it('linha de link em branco não conta e link repetido vale uma vez', () => {
    const r = validarCandidatura(valida({ links: ['', 'https://a.com/x', 'https://A.com/x', '  '] }));
    expect(r.dados.links).toEqual(['https://a.com/x']);
  });
});

describe('candidatura: recusa', () => {
  it.each([
    [{ name: '' }, 'name', 'required'],
    [{ name: 'A' }, 'name', 'too_short'],
    [{ name: 'a'.repeat(121) }, 'name', 'too_long'],
    [{ email: '' }, 'email', 'required'],
    [{ email: 'sem-arroba' }, 'email', 'invalid'],
    [{ email: 'a@b' }, 'email', 'invalid'],
    [{ bio: 'curta' }, 'bio', 'too_short'],
    [{ bio: 'x'.repeat(601) }, 'bio', 'too_long'],
    [{ area: 'astronauta' }, 'area', 'invalid'],
    [{ area: '' }, 'area', 'required'],
    [{ proposal: 'p'.repeat(1501) }, 'proposal', 'too_long'],
    [{ proposal: 42 }, 'proposal', 'invalid'],
    [{ links: [] }, 'links', 'required'],
    [{ links: ['', ' '] }, 'links', 'required'],
    [{ links: 'https://a.com' }, 'links', 'invalid'],
    [{ links: [1, 2, 3, 4, 5, 6].map((n) => `https://a.com/${n}`) }, 'links', 'too_many'],
    [{ links: ['javascript:alert(1)'] }, 'links', 'invalid_url'],
    [{ links: [42] }, 'links', 'invalid_url'],
  ])('%j', (extra, campo, codigo) => {
    const r = validarCandidatura(valida(extra));
    expect(r.ok).toBe(false);
    expect(r.campos[campo]).toBe(codigo);
  });

  it('corpo que não é objeto', () => {
    for (const x of [null, undefined, 'texto', 7, []]) expect(validarCandidatura(x)).toEqual({ ok: false, campos: { form: 'invalid' } });
  });

  it('campos que o formulário não tem (user_id, status, id, admin_note) são descartados', () => {
    const r = validarCandidatura(valida({ user_id: 'cus_outro', userId: 'cus_outro', status: 'aceita', id: 'x', admin_note: 'n', [CAMPO_ISCA]: '' }));
    expect(r.ok).toBe(true);
    expect(Object.keys(r.dados).sort()).toEqual(['area', 'bio', 'email', 'links', 'name', 'proposal']);
  });

  it('tira caracteres de controle e de direção do nome', () => {
    const r = validarCandidatura(valida({ name: `An${String.fromCharCode(0)}a${String.fromCharCode(0x202e)} Souza` }));
    expect(r.dados.name).toBe('Ana Souza');
  });
});

describe('links: só http e https', () => {
  it.each([
    'javascript:alert(1)', 'data:text/html,<b>x</b>', 'file:///etc/passwd', 'mailto:a@b.com', 'ftp://x.com/a', 'vbscript:x',
    'https://user:senha@exemplo.com', 'https://localhost', 'https://exe mplo.com', `https://exemplo.com/${'a'.repeat(500)}`, '',
  ])('recusa %s', (link) => {
    expect(normalizarLink(link)).toBeNull();
    expect(linkSeguro(link)).toBeNull();
  });

  it('aceita http, https, sem esquema e host:porta', () => {
    expect(normalizarLink('http://exemplo.com/a')).toBe('http://exemplo.com/a');
    expect(normalizarLink('https://exemplo.com')).toBe('https://exemplo.com/');
    expect(normalizarLink('exemplo.com:8080/x')).toBe('https://exemplo.com:8080/x');
    expect(normalizarLink('instagram.com/ana')).toBe('https://instagram.com/ana');
  });
});

describe('candidatura: status que o admin pode mudar', () => {
  it('nova não é destino; aceita e recusada só reabrem para em_conversa', () => {
    expect(transicaoCreatorValida('nova', 'em_conversa')).toBe(true);
    expect(transicaoCreatorValida('nova', 'aceita')).toBe(true);
    expect(transicaoCreatorValida('em_conversa', 'recusada')).toBe(true);
    expect(transicaoCreatorValida('aceita', 'em_conversa')).toBe(true);
    expect(transicaoCreatorValida('aceita', 'recusada')).toBe(false);
    expect(transicaoCreatorValida('recusada', 'aceita')).toBe(false);
    expect(transicaoCreatorValida('em_conversa', 'nova')).toBe(false);
    expect(transicaoCreatorValida('aceita', 'nova')).toBe(false);
    expect(transicaoCreatorValida('nova', 'nova')).toBe(true);
    expect(transicaoCreatorValida('nova', 'qualquer')).toBe(false);
    expect(transicaoCreatorValida('qualquer', 'nova')).toBe(false);
  });

  it('atualização: só status, só nota ou os dois; vazio e inválido falham; nota vazia apaga', () => {
    expect(validarAtualizacaoAdmin({ status: 'aceita' }, CREATOR_STATUS)).toEqual({ ok: true, dados: { status: 'aceita' } });
    expect(validarAtualizacaoAdmin({ note: ' ligar terça ' }, CREATOR_STATUS)).toEqual({ ok: true, dados: { note: 'ligar terça' } });
    expect(validarAtualizacaoAdmin({ note: '' }, CREATOR_STATUS)).toEqual({ ok: true, dados: { note: null } });
    expect(validarAtualizacaoAdmin({ status: 'aceita', note: 'x', outro: 1 }, CREATOR_STATUS).dados).toEqual({ status: 'aceita', note: 'x' });
    expect(validarAtualizacaoAdmin({}, CREATOR_STATUS).ok).toBe(false);
    expect(validarAtualizacaoAdmin({ id: 'x' }, CREATOR_STATUS).ok).toBe(false);
    expect(validarAtualizacaoAdmin({ status: 'vista' }, CREATOR_STATUS).ok).toBe(false);
    expect(validarAtualizacaoAdmin({ note: 'n'.repeat(2001) }, CREATOR_STATUS).ok).toBe(false);
    expect(validarAtualizacaoAdmin({ note: 5 }, CREATOR_STATUS).ok).toBe(false);
    expect(validarAtualizacaoAdmin(null, CREATOR_STATUS).ok).toBe(false);
  });

  it('o campo-isca tem nome que o autofill do navegador não preenche', () => {
    expect(CAMPO_ISCA).toBe('promo_code');
    expect(['website', 'url', 'email', 'name', 'phone']).not.toContain(CAMPO_ISCA);
    expect(LIMITES.bio).toBe(600);
    expect(LIMITES.proposta).toBe(1500);
  });
});

describe('feedback: validação', () => {
  const ok = (extra = {}) => ({ type: 'problema', message: 'O botão de exportar não responde.', page: 'conta/profile', appVersion: '/assets/index-abc.js', userAgent: 'Mozilla/5.0', ...extra });

  it('aceita os 3 tipos e os tetos exatos (5 e 2000 caracteres)', () => {
    for (const type of ['sugestao', 'problema', 'elogio']) expect(validarFeedback(ok({ type })).ok).toBe(true);
    expect(validarFeedback(ok({ message: 'cinco' })).ok).toBe(true);
    expect(validarFeedback(ok({ message: 'm'.repeat(2000) })).ok).toBe(true);
    expect(validarFeedback(ok({ message: '😀'.repeat(2000) })).ok).toBe(true);
  });

  it.each([
    [{ type: 'bug' }, 'type', 'invalid'],
    [{ type: '' }, 'type', 'required'],
    [{ type: undefined }, 'type', 'required'],
    [{ message: 'oi' }, 'message', 'too_short'],
    [{ message: '    ' }, 'message', 'required'],
    [{ message: undefined }, 'message', 'required'],
    [{ message: 'm'.repeat(2001) }, 'message', 'too_long'],
    [{ message: 123456 }, 'message', 'invalid'],
  ])('recusa %j', (extra, campo, codigo) => {
    const r = validarFeedback(ok(extra));
    expect(r.ok).toBe(false);
    expect(r.campos[campo]).toBe(codigo);
  });

  it('contexto automático ruim vira null e o excesso é cortado; user_id do corpo é ignorado', () => {
    const r = validarFeedback(ok({ page: 42, appVersion: null, userAgent: 'u'.repeat(900), user_id: 'cus_outro', userId: 'cus_outro', status: 'resolvida' }));
    expect(r.ok).toBe(true);
    expect(r.dados.page).toBeNull();
    expect(r.dados.appVersion).toBeNull();
    expect([...r.dados.userAgent]).toHaveLength(FEEDBACK_LIMITES.userAgent);
    expect(Object.keys(r.dados).sort()).toEqual(['appVersion', 'message', 'page', 'type', 'userAgent']);
  });

  it('transições: nova só sai; vista e resolvida vão e voltam', () => {
    expect(transicaoFeedbackValida('nova', 'vista')).toBe(true);
    expect(transicaoFeedbackValida('nova', 'resolvida')).toBe(true);
    expect(transicaoFeedbackValida('vista', 'resolvida')).toBe(true);
    expect(transicaoFeedbackValida('resolvida', 'vista')).toBe(true);
    expect(transicaoFeedbackValida('vista', 'nova')).toBe(false);
    expect(transicaoFeedbackValida('resolvida', 'nova')).toBe(false);
    expect(transicaoFeedbackValida('nova', 'nova')).toBe(true);
    expect(transicaoFeedbackValida('nova', 'aceita')).toBe(false);
    expect(validarAtualizacaoAdmin({ status: 'vista' }, FEEDBACK_STATUS).ok).toBe(true);
    expect(validarAtualizacaoAdmin({ status: 'aceita' }, FEEDBACK_STATUS).ok).toBe(false);
  });
});

// Telas de "Seja um Moont Creator" e "Enviar feedback": o que o HTML entrega
// (campos, limites, isca, privacidade) e onde cada botão está ligado.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CreatorApplicationForm from '../../src/components/CreatorApplicationForm.jsx';
import FeedbackDialog, { feedbackContext } from '../../src/components/FeedbackDialog.jsx';
import { EditItem } from '../../src/admin/InboxPanels.jsx';
import { CREATOR_STATUS, CREATOR_STATUS_LABELS, transicaoCreatorValida } from '../../shared/creators.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('formulário de candidatura', () => {
  const html = renderToStaticMarkup(React.createElement(CreatorApplicationForm, { initialEmail: 'dona@exemplo.com' }));

  it('tem os campos pedidos e os limites do servidor', () => {
    for (const nome of ['name', 'email', 'area', 'bio', 'proposal']) expect(html).toContain(`name="${nome}"`);
    expect(html).toContain('maxLength="600"');
    expect(html).toContain('maxLength="1500"');
    expect(html).toContain('Como podemos trabalhar juntos?');
    expect(html).toContain('(opcional)');
    for (const area of ['Criador de conteúdo', 'Produtora', 'Marca', 'Agência', 'Outra']) expect(html).toContain(area);
    expect(html).toContain('Link 1');
    expect(html).toContain('Adicionar link');
  });

  it('e-mail vem preenchido para quem está logado e vazio para quem não está', () => {
    expect(html).toContain('value="dona@exemplo.com"');
    const anonimo = renderToStaticMarkup(React.createElement(CreatorApplicationForm));
    expect(anonimo).not.toContain('dona@exemplo.com');
  });

  it('campo-isca existe, escondido, fora do Tab e com nome que o autofill não usa', () => {
    expect(html).toContain('name="promo_code"');
    expect(html).toMatch(/<input[^>]*name="promo_code"[^>]*tabindex="-1"/i);
    expect(html).toMatch(/aria-hidden="true"[^>]*>.*promo_code/s);
    expect(html).toMatch(/<input[^>]*name="promo_code"[^>]*autoComplete="off"/);
  });

  it('uma linha de privacidade com link para a política', () => {
    expect(html).toContain('href="/privacidade"');
    expect(html.match(/Política de privacidade/g)).toHaveLength(1);
  });

  it('o botão de envio existe e o formulário é anunciado como não ocupado', () => {
    expect(html).toContain('Enviar candidatura');
    expect(html).toContain('aria-busy="false"');
  });
});

describe('diálogo de feedback', () => {
  it('fechado não renderiza; aberto tem tipo (3), mensagem (2000) e envio', () => {
    expect(renderToStaticMarkup(React.createElement(FeedbackDialog, { open: false, onClose() {} }))).toBe('');
    const html = renderToStaticMarkup(React.createElement(FeedbackDialog, { open: true, onClose() {}, page: 'conta/profile' }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    for (const rotulo of ['Sugestão', 'Problema', 'Elogio']) expect(html).toContain(rotulo);
    expect(html).toContain('maxLength="2000"');
    expect(html).toContain('Enviar feedback');
    // A tela, a versão e o navegador não são campos para digitar.
    expect(html).not.toMatch(/name="(page|appVersion|userAgent)"/);
  });

  it('o contexto automático usa a tela recebida e nunca quebra fora do navegador', () => {
    const ctx = feedbackContext('conta/usage');
    expect(ctx.page).toBe('conta/usage');
    expect(typeof ctx.appVersion).toBe('string');
    expect(typeof ctx.userAgent).toBe('string');
  });
});

describe('edição no admin', () => {
  it('mostra status e nota, e só habilita Salvar quando algo mudou', () => {
    const item = { id: 'x', status: 'nova', adminNote: null };
    const html = renderToStaticMarkup(React.createElement(EditItem, {
      item, statusList: CREATOR_STATUS, labels: CREATOR_STATUS_LABELS, canMove: transicaoCreatorValida, save: async () => ({}), onSaved() {},
    }));
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Salvar<\/button>/);
    expect(html).toContain('Nota interna');
    // Destino que a regra proíbe aparece desabilitado: nova a partir de nova é o mesmo status e vale.
    const aceita = renderToStaticMarkup(React.createElement(EditItem, {
      item: { id: 'x', status: 'aceita', adminNote: 'n' }, statusList: CREATOR_STATUS, labels: CREATOR_STATUS_LABELS, canMove: transicaoCreatorValida, save: async () => ({}), onSaved() {},
    }));
    expect(aceita).toMatch(/<option value="recusada" disabled/);
    expect(aceita).toMatch(/<option value="em_conversa">/);
  });
});

describe('onde cada botão está ligado', () => {
  it('/creators é rota pública do app, antes da landing', () => {
    const main = read('src/main.jsx');
    expect(main).toContain("path === '/creators'");
    expect(main.indexOf("path === '/creators'")).toBeLessThan(main.indexOf('shouldShowOnboardingLanding()'));
    expect(main).toContain("import('./CreatorsPage.jsx')");
  });

  it('rodapé da landing leva a /creators', () => {
    const landing = read('src/components/OnboardingLandingProduct.jsx');
    const footer = landing.slice(landing.indexOf('<footer className="moont-lp-footer">'));
    expect(footer).toContain('<a href="/creators">Seja um Moont Creator</a>');
  });

  it('perfil da conta: parceria e feedback antes da zona de "Este aparelho"', () => {
    const perfil = read('src/components/AccountProfile.jsx');
    const parceria = perfil.indexOf('aria-label="Programa de parceria e feedback"');
    const perigo = perfil.indexOf('aria-label="Apagar dados deste aparelho"');
    expect(parceria).toBeGreaterThan(0);
    expect(perigo).toBeGreaterThan(parceria);
    expect(perfil.slice(parceria, perigo)).toContain('href="/creators"');
    expect(perfil.slice(parceria, perigo)).toContain('Enviar feedback');
  });

  it('a área logada abre o diálogo pelo cabeçalho e pelo perfil, com a tela atual', () => {
    const shell = read('src/components/AccountHomeShell.jsx');
    expect(shell).toContain("import FeedbackDialog from './FeedbackDialog.jsx'");
    expect(shell).toContain('aria-label="Enviar feedback"');
    expect(shell).toContain('onOpenFeedback={() => setFeedbackOpen(true)}');
    expect(shell).toContain('<FeedbackDialog open={feedbackOpen}');
    expect(shell).toContain('page={`conta/${accountTab}');
  });

  it('abas Creators e Feedback do console só aparecem para admin', () => {
    const consola = read('src/admin/AdminConsole.jsx');
    expect(consola).toContain("const tabs = me.role === 'admin' ? [...TABS, ...ADMIN_ONLY_TABS] : TABS");
    expect(consola).toContain("tab === 'creators' && me.role === 'admin'");
    expect(consola).toContain("tab === 'feedback' && me.role === 'admin'");
  });
});

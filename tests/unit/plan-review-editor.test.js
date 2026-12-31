import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PlanReviewEditor from '../../src/components/PlanReviewEditor.jsx';
import CreateProjectFlow from '../../src/components/CreateProjectFlow.jsx';
import { planReviewDraft, planReviewIncompleteSlide } from '../../src/utils/plan-review.js';
import { creationStateFromPlanReview } from '../../src/utils/create-project-flow.js';

const plan = count => ({
  thesis: 'Tese central do deck',
  slides: Array.from({ length: count }, (_, i) => ({ index: i + 1, question: `Pergunta ${i + 1}`, keyMessage: `Mensagem ${i + 1}` })),
});

const render = (props = {}) => renderToStaticMarkup(React.createElement(PlanReviewEditor, {
  draft: planReviewDraft(plan(6)), gaps: [], busy: false, onChange() {}, onWrite() {}, onBack() {}, ...props,
}));

const count = (html, pattern) => (html.match(pattern) || []).length;
// Atributos de um elemento identificado pelo aria-label.
const tagWith = (html, label) => html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0] || '';
const fieldFor = (html, label) => {
  const id = html.match(new RegExp(`<label for="([^"]+)">${label}</label>`))?.[1];
  return id ? html.match(new RegExp(`<(?:textarea|input)[^>]*id="${id}"[^>]*>`))?.[0] || '' : '';
};

describe('PlanReviewEditor', () => {
  it('mostra título, tese e um campo de pergunta e de mensagem por slide, todos com label visível', () => {
    const html = render();
    expect(html).toContain('Roteiro para revisar');
    expect(html).toContain('Ajuste a mensagem de cada slide, mude a ordem ou tire o que não serve. A capa e o fecho ficam no lugar.');
    expect(fieldFor(html, 'Ideia central')).toMatch(/maxlength="180"/i);
    for (let n = 1; n <= 6; n++) {
      expect(fieldFor(html, `Pergunta do slide ${n}`)).toMatch(/maxlength="180"/i);
      expect(fieldFor(html, `Mensagem do slide ${n}`)).toMatch(/maxlength="400"/i);
    }
    expect(count(html, /<label for=/g)).toBe(13);
    expect(count(html, /<textarea/g) + count(html, /<input/g)).toBe(13);
    expect(html).toContain('Mensagem 3');
  });

  it('capa não tem subir nem excluir; fecho não tem descer nem excluir; meio sobe, desce e sai', () => {
    const html = render();
    expect(tagWith(html, 'Subir slide 1')).toBe('');
    expect(tagWith(html, 'Excluir slide 1')).toBe('');
    expect(tagWith(html, 'Descer slide 6')).toBe('');
    expect(tagWith(html, 'Excluir slide 6')).toBe('');
    // A capa não desce e o fecho não sobe: não trocam de lugar com ninguém.
    expect(tagWith(html, 'Descer slide 1')).toBe('');
    expect(tagWith(html, 'Subir slide 6')).toBe('');
    expect(tagWith(html, 'Descer slide 2')).not.toContain('disabled');
    expect(tagWith(html, 'Subir slide 3')).not.toContain('disabled');
    expect(tagWith(html, 'Excluir slide 3')).not.toContain('disabled');
    // Slide 2 não sobe para o lugar da capa; slide 5 não desce para o lugar do fecho.
    expect(tagWith(html, 'Subir slide 2')).toContain('disabled');
    expect(tagWith(html, 'Descer slide 5')).toContain('disabled');
    expect(html).not.toContain('Uma apresentação precisa de pelo menos 5 slides.');
  });

  it('com exatamente 5 slides todo Excluir fica disabled e o aviso aparece', () => {
    const html = render({ draft: planReviewDraft(plan(5)) });
    for (const n of [2, 3, 4]) expect(tagWith(html, `Excluir slide ${n}`)).toContain('disabled');
    expect(html).toContain('Uma apresentação precisa de pelo menos 5 slides.');
  });

  it('rodapé conta os slides e oferece voltar às escolhas', () => {
    expect(render()).toContain('Escrever a apresentação (6 slides)');
    expect(render({ draft: planReviewDraft(plan(8)) })).toContain('Escrever a apresentação (8 slides)');
    expect(render()).toContain('Voltar às escolhas');
  });

  it('com busy todos os botões e campos ficam disabled', () => {
    const html = render({ busy: true });
    const controls = html.match(/<(?:button|textarea|input)\b[^>]*>/g);
    expect(controls.length).toBeGreaterThan(13);
    for (const tag of controls) expect(tag).toContain('disabled');
  });

  it('lista as lacunas sob "O material não traz" e some quando não há lacunas', () => {
    const html = render({ gaps: ['Números de receita', 'Nome dos clientes'] });
    expect(html).toContain('O material não traz');
    expect(html).toMatch(/<li>Números de receita<\/li>/);
    expect(html).toMatch(/<li>Nome dos clientes<\/li>/);
    expect(render({ gaps: [] })).not.toContain('O material não traz');
    expect(render({ gaps: undefined })).not.toContain('O material não traz');
  });

  it('o assistente renderiza com e sem roteiro esperando (props novas são opcionais)', () => {
    for (const planReview of [null, { status: 'awaiting', draft: planReviewDraft(plan(6)), originalPlan: plan(6) }]) {
      for (const initialProductKind of ['apresentacao', 'carrossel']) {
        const html = renderToStaticMarkup(React.createElement(CreateProjectFlow, { onCreate() {}, onCancel() {}, initialProductKind, planReview }));
        expect(html).toContain('Criar novo projeto');
      }
    }
  });

  it('campo vazio: escrever fica desabilitado e o aviso nomeia o slide, ligado ao campo', () => {
    const draft = planReviewDraft(plan(6));
    draft.slides[2].keyMessage = '   ';
    draft.slides[4].question = '';
    expect(planReviewIncompleteSlide(draft)).toBe(2);
    expect(planReviewIncompleteSlide(planReviewDraft(plan(6)))).toBe(-1);
    const html = render({ draft });
    const hint = html.match(/<p[^>]*id="([^"]+)"[^>]*>Preencha a pergunta e a mensagem do slide 3 para escrever\.<\/p>/);
    expect(hint, 'aviso com o número do primeiro slide incompleto').toBeTruthy();
    expect(count(html, /Preencha a pergunta e a mensagem do slide/g)).toBe(1);
    const field = fieldFor(html, 'Mensagem do slide 3');
    expect(field).toContain(`aria-describedby="${hint[1]}"`);
    expect(field).toMatch(/aria-invalid="true"/);
    expect(fieldFor(html, 'Pergunta do slide 3')).not.toContain('aria-describedby');
    const write = html.match(/<button[^>]*>(?:(?!<\/button>).)*Escrever a apresentação \(6 slides\)<\/button>/)[0];
    expect(write).toMatch(/disabled=""/);
    // Com tudo preenchido não há aviso e o botão volta.
    const ok = render();
    expect(ok).not.toContain('Preencha a pergunta e a mensagem');
    expect(ok.match(/<button[^>]*>(?:(?!<\/button>).)*Escrever a apresentação \(6 slides\)<\/button>/)[0]).not.toMatch(/disabled=""/);
  });

  it('passo 7 sem preferência gravada: "Gerar a apresentação completa" vem marcada e é a primeira opção', () => {
    // `resume` abre o assistente no passo 7; sem roteiro esperando, o resumo mostra a escolha.
    const resume = creationStateFromPlanReview({ name: 'Pitch', doc: { material: { content: 'Vendas de 2025.' } }, generation: { topic: 'Pitch', count: 10 } });
    const html = renderToStaticMarkup(React.createElement(CreateProjectFlow, { onCreate() {}, onCancel() {}, initialProductKind: 'apresentacao', initialName: 'Pitch', hasAnthropic: true, resume }));
    const radios = [...html.matchAll(/<label class="vc-plan-choice"><input type="radio" name="vc-plan-first"([^>]*)\/?><span><strong>([^<]+)<\/strong><span>([^<]+)<\/span>/g)].map(match => ({ checked: /checked=""/.test(match[1]), label: match[2], help: match[3] }));
    expect(radios).toEqual([
      { checked: true, label: 'Gerar a apresentação completa', help: 'Roteiro e texto de uma vez, sem gerar imagens. Você edita depois, no projeto.' },
      { checked: false, label: 'Revisar o roteiro antes', help: 'O Moont organiza a sequência e para. Você confere, ajusta e manda escrever.' },
    ]);
    // O botão principal segue a escolha marcada.
    expect(html).toContain('Criar e gerar 10 slides');
    expect(html).not.toContain('Criar roteiro de 10 slides');
  });

  it('passo 7 só promete imagens quando a pessoa escolheu gerar imagens', () => {
    const resume = { ...creationStateFromPlanReview({ name: 'Pitch', doc: { material: { content: 'Vendas de 2025.' } }, generation: { topic: 'Pitch', count: 10 } }), wantImages: true };
    const html = renderToStaticMarkup(React.createElement(CreateProjectFlow, { onCreate() {}, onCancel() {}, initialProductKind: 'apresentacao', initialName: 'Pitch', hasAnthropic: true, hasOpenAI: true, resume }));
    expect(html).toContain('Roteiro, texto e imagens de uma vez.');
    expect(html).not.toContain('sem gerar imagens');
  });
});

// Roteiro do carrossel (03/12): mesmo editor, em cards, com o papel de cada card e a ideia como único campo.
describe('PlanReviewEditor no carrossel', () => {
  const carouselPlan = n => ({ kind: 'carousel_plan', version: 1, thesis: 'Ideia do carrossel',
    slides: Array.from({ length: n }, (_, i) => ({ index: i + 1, role: i === 0 ? 'cover' : i === n - 1 ? 'closing' : i === 1 ? 'proof' : 'turn', visualRole: 'content', question: '', keyMessage: `Ideia ${i + 1}` })) });
  const renderCarousel = (draft = planReviewDraft(carouselPlan(5))) => render({ kind: 'carousel', draft });

  it('mostra papel e um campo de ideia por card, com o botão de escrever o carrossel', () => {
    const html = renderCarousel();
    expect(html).toContain('Ajuste a ideia de cada card');
    expect(html).toContain('Fatos e números que você escrever aqui valem como fonte do texto.');
    for (let n = 1; n <= 5; n++) expect(fieldFor(html, `Ideia do card ${n}`)).toMatch(/maxlength="400"/i);
    expect(count(html, /<textarea/g)).toBe(6);
    expect(html).not.toContain('Pergunta do');
    expect(html).toContain('1 · Capa');
    expect(html).toContain('2 · Prova');
    expect(html).toContain('3 · Virada');
    expect(html).toContain('5 · Fecho');
    expect(tagWith(html, 'Excluir card 2')).not.toMatch(/disabled/);
    expect(html).toContain('Escrever o carrossel (5 cards)');
  });

  it('com 3 cards avisa o mínimo e não deixa excluir', () => {
    const html = renderCarousel(planReviewDraft(carouselPlan(3)));
    expect(html).toContain('O roteiro do carrossel precisa de pelo menos 3 cards.');
    expect(tagWith(html, 'Excluir card 2')).toMatch(/disabled/);
  });

  it('ideia vazia: aviso no card e escrever espera', () => {
    const draft = planReviewDraft(carouselPlan(4));
    draft.slides[2].keyMessage = '';
    const html = renderCarousel(draft);
    expect(html).toContain('Preencha a ideia do card 3 para escrever.');
    expect(fieldFor(html, 'Ideia do card 3')).toMatch(/aria-invalid="true"/);
  });
});

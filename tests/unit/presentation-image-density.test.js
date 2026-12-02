// Quantidade de imagens da apresentação (02/12/2026, depois do ZEUS 7: 15
// slides e só 6 imagens). "Só onde ajudam" mantém o comportamento de antes;
// "Na maioria dos slides" pede imagem ao roteiro e o código garante o piso no Livre.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRESENTATION_IMAGE_DENSITY, applyCoverFullPhoto, applyPresentationImageDensity, normalizePresentationImageDensity, presentationImageDensityPrompt,
} from '../../src/utils/presentation-image-density.js';
import { attachPresentationPlan, buildPresentationPlanPrompt, presentationPlanEntryImageQuery } from '../../src/utils/presentation-plan.js';
import { creationStateFromPlanReview } from '../../src/utils/create-project-flow.js';
import { directFreeSlideDesign } from '../../src/utils/free-design.js';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/apoteose-teste7.json', import.meta.url), 'utf8'));
const planV3 = () => structuredClone(fixture.presentationPlan);
const withPhoto = plan => plan.slides.filter(entry => entry.design?.photo !== 'none' && presentationPlanEntryImageQuery(entry)).map(entry => entry.index);

describe('quantidade de imagens: escolha', () => {
  it('padrão é "só onde ajudam"; valor desconhecido volta ao padrão', () => {
    expect(DEFAULT_PRESENTATION_IMAGE_DENSITY).toBe('auto');
    expect(normalizePresentationImageDensity('most')).toBe('most');
    for (const value of [undefined, null, '', 'all', 'MOST', 3]) expect(normalizePresentationImageDensity(value)).toBe('auto');
  });

  it('retomar o roteiro devolve a escolha gravada na geração', () => {
    const doc = { material: {}, brand: {}, styleKit: {} };
    expect(creationStateFromPlanReview({ name: 'ZEUS', doc, generation: { imageDensity: 'most', fetchImagesNow: true } }).imageDensity).toBe('most');
    expect(creationStateFromPlanReview({ name: 'ZEUS', doc, generation: { fetchImagesNow: true } }).imageDensity).toBe('auto');
  });
});

describe('quantidade de imagens: pedido do roteiro', () => {
  const base = { brief: 'Pitch do ZEUS', sources: [{ id: 'request', title: 'Pedido', text: 'ZEUS é um assistente.' }], count: 12 };

  it('"só onde ajudam" deixa o pedido exatamente como era', () => {
    expect(presentationImageDensityPrompt('auto')).toBe('');
    expect(buildPresentationPlanPrompt({ ...base, freeDesign: true, imageDensity: 'auto' })).toBe(buildPresentationPlanPrompt({ ...base, freeDesign: true }));
    expect(buildPresentationPlanPrompt({ ...base, imageDensity: 'auto' })).toBe(buildPresentationPlanPrompt(base));
  });

  it('"na maioria dos slides" pede scene e foto em todas as posições, menos tabela, gráfico e arte', () => {
    const free = buildPresentationPlanPrompt({ ...base, freeDesign: true, imageDensity: 'most' });
    expect(free).toContain('QUANTIDADE DE IMAGENS (escolha da pessoa): imagem na maioria dos slides.');
    expect(free).toContain('menos a de tabela ou gráfico (block comparison) e a de ground art');
    expect(free).toContain('use photo small como apoio');
    const fixed = buildPresentationPlanPrompt({ ...base, imageDensity: 'most' });
    expect(fixed).toContain('Dê scene a todas as posições, menos as de gráfico, tabela ou dados.');
    expect(fixed).not.toContain('block comparison) e a de ground art');
  });
});

describe('quantidade de imagens: piso do Livre', () => {
  it('"só onde ajudam" devolve o mesmo roteiro', () => {
    const plan = planV3();
    expect(applyPresentationImageDensity(plan, 'auto')).toBe(plan);
    expect(applyPresentationImageDensity(plan, undefined)).toBe(plan);
  });

  it('no roteiro de teste, 7 páginas com foto viram 9: só a tabela fica sem foto', () => {
    const plan = planV3();
    expect(withPhoto(plan)).toEqual([1, 2, 4, 5, 6, 7, 9]);
    const raised = applyPresentationImageDensity(plan, 'most');
    expect(withPhoto(raised)).toEqual([1, 2, 3, 4, 5, 6, 7, 9, 10]);
    expect(raised.imageDensity).toEqual({ density: 'most', raised: 2, drafted: 2 });
    // Página sem bloco ganha meia página; com bloco (citação no fecho), foto pequena de apoio.
    expect(raised.slides[2].design.photo).toBe('half');
    expect(raised.slides[9].design).toMatchObject({ photo: 'small', block: 'quote' });
    // Tabela (block comparison) não ganha foto.
    expect(raised.slides[7]).toBe(plan.slides[7]);
    // O original não muda.
    expect(withPhoto(plan)).toEqual([1, 2, 4, 5, 6, 7, 9]);
  });

  it('página sem cena ganha uma cena de rascunho a partir da mensagem; a cena do roteiro fica', () => {
    const raised = applyPresentationImageDensity(planV3(), 'most');
    expect(raised.slides[2].scene.subject).toBe(`Conceptual editorial image that expresses: ${fixture.presentationPlan.slides[2].keyMessage}`.slice(0, 240).trim());
    expect(raised.slides[2].scene.shot).toBe('medium');
    expect(raised.slides[1].scene).toEqual(fixture.presentationPlan.slides[1].scene);
  });

  it('fundo de arte fica sem foto, e repetir o piso não muda nada', () => {
    const plan = planV3();
    plan.slides[2].design = { ...plan.slides[2].design, ground: 'art' };
    const raised = applyPresentationImageDensity(plan, 'most');
    expect(raised.slides[2]).toBe(plan.slides[2]);
    expect(applyPresentationImageDensity(raised, 'most')).toBe(raised);
  });

  it('as páginas novas com foto chegam aos slides com pedido de imagem', () => {
    const raised = applyPresentationImageDensity(planV3(), 'most');
    const draft = { slides: raised.slides.map(() => ({ title: 'Título', subtitle: 'Apoio', imageQuery: '' })) };
    const attached = attachPresentationPlan(draft, raised);
    expect(attached.slides.map(slide => !!slide.imageQuery)).toEqual([true, true, true, true, true, true, true, false, true, true]);
  });
});

// ZEUS 8 (02/12): com "na maioria dos slides" o roteiro pediu foto em 14 de 15
// páginas, mas só o Modular desenhava foto ao lado de ícones e nenhuma família
// ao lado de etapas. Agora ícones e etapas abrem a foto pequena nas famílias
// de faixa larga; sem a escolha, nada muda.
describe('quantidade de imagens: foto ao lado de ícones e etapas', () => {
  const FAMILIES = ['editorial', 'executive', 'swiss', 'cinematic', 'luxury', 'typographic', 'cultural', 'technical', 'photo', 'modular'];
  const icons = { type: 'icons', items: [
    { title: 'Esquece tudo', body: 'Cada conversa começa do zero', icon: 'message-circle' },
    { title: 'Só responde', body: 'Não executa ações reais', icon: 'clock' },
    { title: 'Paga caro', body: 'Modelo de ponta para tudo', icon: 'dollar-sign' },
  ] };
  const steps = { type: 'steps', items: [
    { title: 'Gratuito e local', body: 'Modelos que rodam no próprio computador.' },
    { title: 'Padrão', body: 'Modelos pagos de custo baixo.' },
    { title: 'Avançado', body: 'Modelos de ponta, só quando precisa.' },
  ] };
  const page = (block, family, most) => ({
    title: 'A IA de hoje conversa muito e faz pouco', subtitle: 'Ferramentas que não se falam: cada conversa começa do zero.', bodyAfterImage: '',
    imageQuery: 'small business owner at the counter', presentationBlocks: [block],
    presentationPlan: { purpose: 'solution', visualRole: 'content', ...(most ? { imageDensity: 'most' } : {}),
      design: { family, ground: 'bg', photo: 'small', block: block.type, emphasis: [], icons: [] } },
  });
  const chosen = (block, most) => FAMILIES.map(family => directFreeSlideDesign({ slide: page(block, family, most), index: 3, count: 12, previous: [] }));

  it('sem a escolha: ícones só com foto no Modular e etapas sem foto, como antes', () => {
    expect(chosen(icons, false).map(d => `${d.family}:${d.photo}`)).toEqual(FAMILIES.map(() => 'modular:small'));
    expect(chosen(steps, false).map(d => d.photo)).toEqual(FAMILIES.map(() => 'none'));
  });

  it('com a escolha: ícones e etapas sempre com foto pequena, em Executiva, Tipográfica ou Modular', () => {
    for (const block of [icons, steps]) {
      const designs = chosen(block, true);
      expect(designs.map(d => d.photo)).toEqual(FAMILIES.map(() => 'small'));
      expect(new Set(designs.map(d => d.family))).toEqual(new Set(['executive', 'typographic', 'modular']));
    }
  });

  it('o roteiro marcado leva a escolha a cada slide; roteiro já cheio também é marcado', () => {
    const raised = applyPresentationImageDensity(planV3(), 'most');
    const draft = { slides: raised.slides.map(() => ({ title: 'Título', subtitle: 'Apoio', imageQuery: '' })) };
    expect(attachPresentationPlan(draft, raised).slides.every(slide => slide.presentationPlan.imageDensity === 'most')).toBe(true);
    expect(attachPresentationPlan(draft, planV3()).slides.some(slide => 'imageDensity' in slide.presentationPlan)).toBe(false);
    const full = planV3();
    full.slides = full.slides.filter(entry => entry.design?.photo !== 'none');
    expect(applyPresentationImageDensity(full, 'most').imageDensity).toEqual({ density: 'most', raised: 0, drafted: 0 });
  });
});

// Capa (pedido do João em 02/12, com a capa do ZEUS como exemplo): no Livre
// com imagens, a primeira página é sempre foto de tela cheia com o texto por cima.
describe('capa em foto de tela cheia', () => {
  const FAMILIES = ['editorial', 'executive', 'swiss', 'cinematic', 'luxury', 'typographic', 'cultural', 'technical', 'photo', 'modular'];
  const cover = (family, coverPhoto) => ({
    title: 'ZEUS, o assistente que trabalha por você', subtitle: 'Conversa, age, lembra e trabalha sozinho.', bodyAfterImage: '',
    imageQuery: 'smiling business owner', presentationBlocks: [],
    presentationPlan: { purpose: 'introduction', visualRole: 'cover', ...(coverPhoto ? { coverPhoto: 'full' } : {}),
      design: { family, ground: coverPhoto ? 'photo' : 'bg', photo: coverPhoto ? 'full' : 'half', block: 'none', emphasis: [], icons: [] } },
  });

  it('o roteiro pede foto cheia na capa, com cena de rascunho quando falta, e marca a capa', () => {
    const plan = planV3();
    plan.slides[0] = { ...plan.slides[0], scene: null, design: { ...plan.slides[0].design, family: 'editorial', photo: 'half', ground: 'bg' } };
    const next = applyCoverFullPhoto(plan);
    expect(next.coverPhoto).toBe('full');
    expect(next.slides[0].design).toMatchObject({ family: 'editorial', photo: 'full', ground: 'photo' });
    expect(next.slides[0].scene.subject).toMatch(/^Conceptual editorial image that expresses: /);
    expect(next.slides.slice(1)).toEqual(plan.slides.slice(1));
    expect(applyCoverFullPhoto(next)).toBe(next);
    const draft = { slides: next.slides.map(() => ({ title: 'Título', subtitle: 'Apoio', imageQuery: '' })) };
    const attached = attachPresentationPlan(draft, next).slides;
    expect(attached[0].presentationPlan.coverPhoto).toBe('full');
    expect(attached.slice(1).some(slide => 'coverPhoto' in slide.presentationPlan)).toBe(false);
  });

  it('com a marca, a capa de qualquer família proposta sai em foto cheia com o texto sobre ela', () => {
    for (const family of FAMILIES) {
      const design = directFreeSlideDesign({ slide: cover(family, true), index: 0, count: 12, previous: [] });
      expect(design, family).toMatchObject({ photo: 'full', ground: 'photo' });
      expect(['cinematic', 'photo']).toContain(design.family);
    }
  });

  it('sem a marca (projetos de antes), a capa fica como era', () => {
    const before = FAMILIES.map(family => directFreeSlideDesign({ slide: cover(family, false), index: 0, count: 12, previous: [] }));
    expect(before.map(d => `${d.family}:${d.photo}`)).toEqual(['editorial:half', 'executive:half', 'swiss:small', 'cinematic:full', 'luxury:half',
      'typographic:small', 'cultural:half', 'technical:half', 'photo:full', 'modular:half']);
  });
});

// ZEUS (02/12), slide 11: 4 ícones com texto longo ao lado da foto do Modular
// partiam "Ecossistema" e passavam da faixa, cortando os círculos no alto.
describe('foto ao lado do bloco só quando o bloco cabe', () => {
  const longo = { type: 'icons', items: [
    { title: 'Sem migração', body: 'Usa arquivos, logins e conversas que já estão na máquina.', icon: 'shield' },
    { title: 'Modelos locais', body: 'Roda na própria máquina quando falta internet ou a tarefa não precisa sair.', icon: 'zap' },
    { title: 'Ecossistema aberto', body: 'Conectores padrão MCP, habilidades e plugins ampliam capacidades.', icon: 'globe' },
    { title: 'Dados sob controle', body: 'Memória e histórico ficam no computador do cliente.', icon: 'book-open' },
  ] };
  const curto = { type: 'icons', items: [
    { title: 'Esquece tudo', body: 'Cada conversa começa do zero', icon: 'message-circle' },
    { title: 'Só responde', body: 'Não executa ações reais', icon: 'clock' },
    { title: 'Paga caro', body: 'Modelo de ponta para tudo', icon: 'dollar-sign' },
    { title: 'Sem confiança', body: 'Ninguém delega dados sensíveis', icon: 'shield' },
  ] };
  const page = block => ({
    title: 'O que é difícil de copiar está na combinação', subtitle: 'Arquivos, logins e conversas já moram no computador do dono do negócio. O ZEUS usa o que existe, sem migração.',
    bodyAfterImage: '', imageQuery: 'small business owner', presentationBlocks: [block], presentationDeckDesign: { fonts: { display: 'Space Grotesk', text: 'Inter' } },
    presentationPlan: { purpose: 'solution', visualRole: 'content', design: { family: 'modular', ground: 'surface', photo: 'small', block: 'icons', emphasis: [], icons: [] } },
  });
  it('Modular: texto curto mantém a foto; texto longo fica sem foto e com o bloco largo', () => {
    expect(directFreeSlideDesign({ slide: page(curto), index: 10, count: 15, previous: [] })).toMatchObject({ family: 'modular', photo: 'small' });
    expect(directFreeSlideDesign({ slide: page(longo), index: 10, count: 15, previous: [] })).toMatchObject({ family: 'modular', photo: 'none' });
  });
});

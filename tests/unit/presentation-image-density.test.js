// Quantidade de imagens da apresentação (02/12/2026, depois do ZEUS 7: 15
// slides e só 6 imagens). "Só onde ajudam" mantém o comportamento de antes;
// "Na maioria dos slides" pede imagem ao roteiro e o código garante o piso no Livre.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRESENTATION_IMAGE_DENSITY, applyPresentationImageDensity, normalizePresentationImageDensity, presentationImageDensityPrompt,
} from '../../src/utils/presentation-image-density.js';
import { attachPresentationPlan, buildPresentationPlanPrompt, presentationPlanEntryImageQuery } from '../../src/utils/presentation-plan.js';
import { creationStateFromPlanReview } from '../../src/utils/create-project-flow.js';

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

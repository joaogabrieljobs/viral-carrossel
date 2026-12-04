import { describe, expect, it } from 'vitest';
import { buildPresentationPlanPrompt, coercePresentationPlanShape, presentationPlanBlockFits, validatePresentationPlan } from '../../src/utils/presentation-plan.js';
import { generatePresentationPlan, planningBlockFits } from '../../src/utils/presentation-planning.js';
import { remapPlanBlockFits } from '../../src/utils/plan-review.js';
import { planReviewRecord } from '../../src/utils/plan-review-state.js';
import { SRC, planoV3 } from '../helpers/plano-v3.js';

/** Roteiro v3 de 6 posições com o design de algumas trocado. */
const freePlan = patch => { const p = planoV3(6); for (const [i, v] of Object.entries(patch)) Object.assign(p.slides[i], v); return p; };
const check = raw => validatePresentationPlan(coercePresentationPlanShape(raw, { count: raw.slides.length }), { count: raw.slides.length, sources: SRC, freeDesign: true });

describe('quadro pela quantidade de itens: roteiro v3', () => {
  it('ícones com 5 itens viram passos antes da redação e o roteiro é aceito', () => {
    const raw = freePlan({ 3: { design: { family: 'modular', ground: 'bg', photo: 'none', block: 'icons', emphasis: [], icons: ['check', 'zap'], items: 5 } } });
    expect(presentationPlanBlockFits(raw)).toEqual([{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }]);
    const result = check(raw);
    expect(result.errors).toEqual([]);
    expect(result.plan.slides[3].design).toMatchObject({ block: 'steps', icons: [], items: 5 });
  });

  it('roteiro sem items continua válido e não troca nada', () => {
    const raw = freePlan({ 3: { design: { family: 'modular', ground: 'bg', photo: 'none', block: 'icons', emphasis: [], icons: ['check'] } } });
    expect(presentationPlanBlockFits(raw)).toEqual([]);
    const result = check(raw);
    expect(result.valid).toBe(true);
    expect(result.plan.slides[3].design).toMatchObject({ block: 'icons', items: 0 });
  });

  it('roteiro salvo antes (design sem items) passa na validação sem coerção', () => {
    const raw = freePlan({ 3: { design: { family: 'modular', ground: 'bg', photo: 'none', block: 'icons', emphasis: [], icons: ['check'] } } });
    expect(validatePresentationPlan(raw, { count: raw.slides.length, sources: SRC, freeDesign: true }).valid).toBe(true);
  });

  it.each([['5'], [4.5], [-2], [99], [null]])('items inválido (%j) vira 0 e não reprova', value => {
    const raw = freePlan({ 2: { design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'metrics', emphasis: [], icons: [], items: value } } });
    const result = check(raw);
    expect(result.valid).toBe(true);
    expect(result.plan.slides[2].design).toMatchObject({ block: 'metrics', items: 0 });
  });

  it('pares com 7 linhas mantêm comparison; passos com 6 itens ficam sem quadro', () => {
    const pairs = freePlan({ 4: { design: { family: 'swiss', ground: 'art', photo: 'none', block: 'comparison', emphasis: [], icons: [], items: 7 } } });
    expect(presentationPlanBlockFits(pairs)).toEqual([]);
    const six = freePlan({ 4: { design: { family: 'swiss', ground: 'bg', photo: 'none', block: 'steps', emphasis: [], icons: [], items: 6 } } });
    expect(presentationPlanBlockFits(six)).toEqual([{ slideIndex: 4, from: 'steps', to: 'none', items: 6 }]);
    expect(check(six).plan.slides[4].design).toMatchObject({ block: 'none', items: 6 });
  });

  it('o pedido do Livre explica items; o pedido fixo não muda', () => {
    const free = buildPresentationPlanPrompt({ brief: 'Festival', sources: SRC, count: 10, freeDesign: true });
    expect(free).toContain('- items: quantos itens paralelos');
    // 04/12 (M8): metrics vai até 5 itens (antes, 1 a 4).
    expect(free).toContain('metrics 1 a 5, steps 2 a 5, icons 2 a 4, comparison até 5 linhas (pares: até 7)');
    expect(free).toContain('"icons":[],"items":0');
    expect(buildPresentationPlanPrompt({ brief: 'Festival', sources: SRC, count: 10 })).not.toContain('items');
  });

  it('o roteiro aceito registra a troca no diagnóstico, sem texto gerado', async () => {
    const raw = freePlan({ 3: { design: { family: 'modular', ground: 'bg', photo: 'none', block: 'icons', emphasis: [], icons: ['check'], items: 5 } } });
    const { diagnostics } = await generatePresentationPlan({ brief: 'Festival', sources: SRC, count: raw.slides.length, freeDesign: true }, async () => raw);
    expect(diagnostics.at(-1)).toMatchObject({ outcome: 'validated', blockFits: [{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }] });
  });

  it('roteiro sem troca não ganha blockFits no diagnóstico', async () => {
    const raw = planoV3(6);
    const { diagnostics } = await generatePresentationPlan({ brief: 'Festival', sources: SRC, count: raw.slides.length, freeDesign: true }, async () => raw);
    expect(diagnostics.at(-1).outcome).toBe('validated');
    expect(diagnostics.at(-1)).not.toHaveProperty('blockFits');
  });
});

describe('quadro pela quantidade de itens: troca registrada até o projeto', () => {
  it('planningBlockFits lê a troca do roteiro aceito e ignora lixo', () => {
    expect(planningBlockFits([{ outcome: 'invalid_plan' }, { outcome: 'validated', blockFits: [{ slideIndex: 3, from: 'icons', to: 'steps', items: 5, extra: 'x' }, { slideIndex: 'a' }] }]))
      .toEqual([{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }]);
    expect(planningBlockFits(undefined)).toEqual([]);
  });

  it('o roteiro revisado leva a troca para a nova posição e descarta slide excluído', () => {
    const original = planoV3(7);
    const keys = original.slides.map(slide => String(slide.index));
    // Excluída a posição 2 (índice 1) e trocadas as posições 4 e 5.
    const draft = { slides: [keys[0], keys[2], keys[4], keys[3], keys[5], keys[6]].map(key => ({ key })) };
    const fits = [{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }, { slideIndex: 1, from: 'steps', to: 'none', items: 6 }];
    expect(remapPlanBlockFits(fits, original, draft)).toEqual([{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }]);
    expect(remapPlanBlockFits([{ slideIndex: 4, from: 'icons', to: 'steps', items: 5 }], original, draft)).toEqual([{ slideIndex: 2, from: 'icons', to: 'steps', items: 5 }]);
  });

  it('o contexto da revisão guarda a troca só quando há troca', () => {
    const base = { plan: planoV3(6), generation: {}, sources: SRC };
    expect(planReviewRecord(base).context).not.toHaveProperty('planBlockFits');
    expect(planReviewRecord({ ...base, planBlockFits: [{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }] }).context.planBlockFits)
      .toEqual([{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }]);
  });
});

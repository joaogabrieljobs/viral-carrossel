import { describe, expect, it } from 'vitest';
import { PLAN_REVIEW_LIMITS, applyPlanReview, canMovePlanSlide, canRemovePlanSlide, movePlanSlide, planReviewDraft, planReviewSource, removePlanSlide } from '../../src/utils/plan-review.js';

const plan = (n = 7) => ({ schemaVersion: 3, thesis: 'Tese original', evidence: [{ id: 'e1' }], deckDesign: { mood: 'm' },
  slides: Array.from({ length: n }, (_, i) => ({ index: i + 1, visualRole: i === 0 ? 'cover' : i === n - 1 ? 'closing' : 'content', purpose: 'solution',
    question: `Pergunta ${i + 1}?`, keyMessage: `Mensagem ${i + 1}`, evidenceIds: ['e1'], scene: { subject: `cena ${i + 1}` }, avoid: '', design: { family: 'editorial', n: i + 1 } })) });

describe('revisão do roteiro', () => {
  it('reordena o meio e leva cena e design junto, renumerando', () => {
    let draft = planReviewDraft(plan());
    draft = movePlanSlide(draft, '3', -1);
    const { plan: out, changed } = applyPlanReview(plan(), draft);
    expect(out.slides.map(s => s.index)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(out.slides[1]).toMatchObject({ question: 'Pergunta 3?', scene: { subject: 'cena 3' }, design: { n: 3 } });
    expect(out.slides[2]).toMatchObject({ question: 'Pergunta 2?', design: { n: 2 } });
    expect(changed).toBe(true);
    expect(out.evidence).toEqual(plan().evidence);
    expect(out.deckDesign).toEqual(plan().deckDesign);
  });

  it('capa e fecho não se movem nem saem; nunca menos de 5 slides', () => {
    const draft = planReviewDraft(plan(6));
    expect(canMovePlanSlide(draft, '1', 1)).toBe(false);
    expect(canMovePlanSlide(draft, '2', -1)).toBe(false);
    expect(canMovePlanSlide(draft, '5', 1)).toBe(false);
    expect(canRemovePlanSlide(draft, '1')).toBe(false);
    expect(canRemovePlanSlide(draft, '6')).toBe(false);
    const five = removePlanSlide(draft, '3');
    expect(five.slides).toHaveLength(5);
    expect(canRemovePlanSlide(five, '2')).toBe(false);
    expect(removePlanSlide(five, '2').slides).toHaveLength(PLAN_REVIEW_LIMITS.minSlides);
  });

  it('mensagem editada deixa de carregar a contagem de itens; o quadro fica', () => {
    const withItems = () => { const p = plan(); p.slides[2].design = { family: 'editorial', block: 'steps', items: 4 }; p.slides[3].design = { family: 'editorial', block: 'metrics', items: 3 }; return p; };
    const draft = planReviewDraft(withItems());
    draft.slides[2] = { ...draft.slides[2], keyMessage: 'Agora são duas frentes.' };
    const { plan: out } = applyPlanReview(withItems(), draft);
    expect(out.slides[2].design).toEqual({ family: 'editorial', block: 'steps', items: 0 });
    expect(out.slides[3].design).toEqual({ family: 'editorial', block: 'metrics', items: 3 });
    const asked = planReviewDraft(withItems());
    asked.slides[3] = { ...asked.slides[3], question: 'Qual é o número que importa?' };
    expect(applyPlanReview(withItems(), asked).plan.slides[3].design.items).toBe(0);
  });

  it('só o texto que a pessoa mudou vira fonte', () => {
    const draft = planReviewDraft(plan());
    draft.slides[2] = { ...draft.slides[2], keyMessage: 'Faturamos R$ 2 mi em 2026.' };
    const { plan: out, editedText } = applyPlanReview(plan(), draft);
    expect(out.slides[2].keyMessage).toBe('Faturamos R$ 2 mi em 2026.');
    expect(editedText).toBe('Faturamos R$ 2 mi em 2026.');
    expect(planReviewSource(editedText)).toEqual({ id: 'roteiro_revisado', title: 'Roteiro revisado pela pessoa', text: 'Faturamos R$ 2 mi em 2026.' });
    expect(planReviewSource('')).toBeNull();
    expect(applyPlanReview(plan(), planReviewDraft(plan()))).toMatchObject({ changed: false, editedText: '' });
  });

  it('recusa draft adulterado', () => {
    const base = planReviewDraft(plan());
    const bad = code => expect.objectContaining({ code });
    expect(() => applyPlanReview(plan(), { ...base, slides: [...base.slides].reverse() })).toThrow(bad('plan_review_invalid'));
    expect(() => applyPlanReview(plan(), { ...base, slides: base.slides.slice(0, 4) })).toThrow(bad('plan_review_invalid'));
    expect(() => applyPlanReview(plan(), { ...base, slides: base.slides.map((s, i) => (i === 2 ? { ...s, keyMessage: '  ' } : s)) })).toThrow(bad('plan_review_invalid'));
    expect(() => applyPlanReview(plan(), { ...base, slides: base.slides.map((s, i) => (i === 2 ? { ...s, key: '99' } : s)) })).toThrow(bad('plan_review_invalid'));
  });

  it('apara textos nos limites sem cortar palavra', () => {
    const draft = planReviewDraft(plan());
    draft.slides[1] = { ...draft.slides[1], question: 'palavra '.repeat(40) };
    expect(applyPlanReview(plan(), draft).plan.slides[1].question.length).toBeLessThanOrEqual(180);
  });
});

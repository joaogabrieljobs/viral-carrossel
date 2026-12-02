import { describe, it, expect } from 'vitest';
import {
  planReviewRecord, normalizePlanReviewRecord, planReviewInvalidatedBy, planReviewToResume, projectAwaitsPlanReview,
  withPlanReviewDraft, withPlanReviewStatus
} from '../../src/utils/plan-review-state.js';
import { planReviewDraft } from '../../src/utils/plan-review.js';
import { ensureDocShape } from '../../src/utils/doc-schema.js';

const plan = (n = 6) => ({
  thesis: 'Tese',
  slides: Array.from({ length: n }, (_, i) => ({ index: i, question: `P${i}`, keyMessage: `M${i}`, scene: { subject: 's' } }))
});
const generation = () => ({
  count: 15, presentationPath: 'auto', visualPreset: 'presentation_free', slideTextDensity: '1_1',
  preserveBrandIdentity: true, brandVisualOverrides: {}, fetchImagesNow: false, tone: 'direto'
});
const input = (extra = {}) => ({
  plan: plan(), generation: generation(),
  sources: [{ id: 's1', title: 'Fonte', text: 'abc', chunks: [{ x: 1 }] }],
  referenceVisualRecord: { a: 1 }, planningBrief: 'brief', userInstructions: 'faça',
  kitColors: ['#fff'], referenceColors: ['#000'], kitReferenceWithoutText: true, ...extra
});
const material = { content: 'a', sources: 'b', context: 'c' };

describe('planReviewRecord', () => {
  it('monta a forma gravada no projeto', () => {
    const rec = planReviewRecord(input());
    expect(rec.status).toBe('awaiting');
    expect(rec.version).toBe(1);
    expect(Number.isNaN(Date.parse(rec.createdAt))).toBe(false);
    expect(rec.originalPlan.slides).toHaveLength(6);
    expect(rec.draft).toEqual(planReviewDraft(plan()));
    expect(Object.keys(rec.context).sort()).toEqual([
      'generation', 'kitColors', 'kitReferenceWithoutText', 'planningBrief',
      'referenceColors', 'referenceVisualRecord', 'sources', 'userInstructions'
    ]);
    expect(rec.context.sources).toEqual([{ id: 's1', title: 'Fonte', text: 'abc' }]);
  });

  it('corta cada fonte em 60.000 e o total em 250.000', () => {
    const big = i => ({ id: `s${i}`, title: `T${i}`, text: 'x'.repeat(100000) });
    const rec = planReviewRecord(input({ sources: [big(1), big(2), big(3), big(4), big(5), big(6)] }));
    const lens = rec.context.sources.map(s => s.text.length);
    expect(lens).toEqual([60000, 60000, 60000, 60000, 10000]);
    expect(lens.reduce((a, b) => a + b, 0)).toBe(250000);
    expect(rec.context.sources[0]).toMatchObject({ id: 's1', title: 'T1' });
  });

  it('devolve null para roteiro com menos de 5 slides', () => {
    expect(planReviewRecord(input({ plan: plan(4) }))).toBeNull();
  });

  it('sobrevive ao JSON sem mudar de forma', () => {
    const rec = planReviewRecord(input({
      generation: { ...generation(), fn: () => 1, nothing: undefined },
      referenceVisualRecord: undefined
    }));
    const back = JSON.parse(JSON.stringify(rec));
    expect(back).toEqual(rec);
    expect(normalizePlanReviewRecord(back)).toEqual(rec);
    expect(rec.context.generation).not.toHaveProperty('fn');
    expect(rec.context.referenceVisualRecord).toBeNull();
  });
});

describe('normalizePlanReviewRecord', () => {
  const ok = () => planReviewRecord(input());
  it('mantém um registro válido', () => {
    const rec = ok();
    expect(normalizePlanReviewRecord(rec)).toEqual(rec);
  });
  it('null para forma inválida', () => {
    expect(normalizePlanReviewRecord(null)).toBeNull();
    expect(normalizePlanReviewRecord('x')).toBeNull();
    expect(normalizePlanReviewRecord([])).toBeNull();
    expect(normalizePlanReviewRecord({ ...ok(), originalPlan: null })).toBeNull();
  });
  it('null para status fora de awaiting|writing', () => {
    expect(normalizePlanReviewRecord({ ...ok(), status: 'done' })).toBeNull();
    expect(normalizePlanReviewRecord({ ...ok(), status: 'writing' })).not.toBeNull();
  });
  it('null para originalPlan com menos de 5 slides', () => {
    expect(normalizePlanReviewRecord({ ...ok(), originalPlan: plan(4) })).toBeNull();
  });
  it('refaz o draft a partir do roteiro quando ele está quebrado', () => {
    const rec = normalizePlanReviewRecord({ ...ok(), draft: 'lixo' });
    expect(rec.draft).toEqual(planReviewDraft(plan()));
  });
});

describe('withPlanReviewDraft e withPlanReviewStatus', () => {
  it('trocam só o campo pedido', () => {
    const rec = planReviewRecord(input());
    const draft = { thesis: 'Nova', slides: rec.draft.slides.slice(0, 5) };
    const next = withPlanReviewDraft(rec, draft);
    expect(next.draft.thesis).toBe('Nova');
    expect(next.draft.slides).toHaveLength(5);
    expect(next.originalPlan).toBe(rec.originalPlan);
    expect(rec.draft.thesis).toBe('Tese');
    expect(withPlanReviewStatus(rec, 'writing').status).toBe('writing');
    expect(withPlanReviewStatus(rec, 'x')).toBe(rec);
  });
});

describe('planReviewInvalidatedBy', () => {
  const rec = () => planReviewRecord(input());
  const same = () => planReviewInvalidatedBy(rec(), generation(), material, material);
  it('false quando nada muda', () => expect(same()).toBe(false));
  it('true para quantidade 15 -> 12', () => {
    expect(planReviewInvalidatedBy(rec(), { ...generation(), count: 12 }, material, material)).toBe(true);
  });
  it('true para Livre -> preset fixo, false entre dois fixos', () => {
    expect(planReviewInvalidatedBy(rec(), { ...generation(), visualPreset: 'presentation_executive_minimal' }, material, material)).toBe(true);
    const fixed = planReviewRecord(input({ generation: { ...generation(), visualPreset: 'presentation_executive_minimal' } }));
    expect(planReviewInvalidatedBy(fixed, { ...generation(), visualPreset: 'presentation_editorial_dark' }, material, material)).toBe(false);
  });
  it('true ao escolher Já tenho o roteiro: o modo não passa pela revisão do roteiro', () => {
    expect(planReviewInvalidatedBy(rec(), { ...generation(), scriptMode: 'own' }, material, material)).toBe(true);
  });
  it('true para outro caminho', () => {
    expect(planReviewInvalidatedBy(rec(), { ...generation(), presentationPath: 'investor' }, material, material)).toBe(true);
  });
  it('true para material alterado em cada campo', () => {
    for (const field of ['content', 'sources', 'context']) {
      expect(planReviewInvalidatedBy(rec(), generation(), { ...material, [field]: 'novo' }, material)).toBe(true);
    }
  });
  it('material: espaços e ausente igual a vazio não invalidam', () => {
    expect(planReviewInvalidatedBy(rec(), generation(), { content: ' a ', sources: 'b' }, { content: 'a', sources: 'b', context: '' })).toBe(false);
  });
  it('quantidade ausente dos dois lados não invalida', () => {
    const { count, ...semCount } = generation();
    const semQuantidade = planReviewRecord(input({ generation: semCount }));
    expect(planReviewInvalidatedBy(semQuantidade, semCount, material, material)).toBe(false);
    expect(planReviewInvalidatedBy(semQuantidade, { ...semCount, count: 12 }, material, material)).toBe(true);
  });
  it('true para outro tema; espaços nas pontas e tema ausente dos dois lados não invalidam', () => {
    const withTopic = planReviewRecord(input({ generation: { ...generation(), topic: 'Pitch da Aurora' } }));
    expect(planReviewInvalidatedBy(withTopic, { ...generation(), topic: 'Pitch da Aurora para sócios' }, material, material)).toBe(true);
    expect(planReviewInvalidatedBy(withTopic, { ...generation(), topic: '  Pitch da Aurora ' }, material, material)).toBe(false);
    expect(planReviewInvalidatedBy(withTopic, generation(), material, material)).toBe(true);
    expect(planReviewInvalidatedBy(rec(), generation(), material, material)).toBe(false);
  });
  it('false para tom, marca e cores', () => {
    const next = { ...generation(), tone: 'ousado', brand: { cor: 1 }, brandVisualOverrides: { accent: '#f00' } };
    expect(planReviewInvalidatedBy(rec(), next, material, material)).toBe(false);
  });
});

describe('doc.presentationPlanReview', () => {
  it('default null', () => {
    expect(ensureDocShape({}).presentationPlanReview).toBeNull();
    expect(ensureDocShape(null).presentationPlanReview).toBeNull();
  });
  it('preserva um registro válido, inclusive depois de JSON', () => {
    const rec = planReviewRecord(input());
    const doc = ensureDocShape(JSON.parse(JSON.stringify({ presentationPlanReview: rec })));
    expect(doc.presentationPlanReview).toEqual(rec);
  });
  it('zera um registro inválido', () => {
    expect(ensureDocShape({ presentationPlanReview: { status: 'awaiting' } }).presentationPlanReview).toBeNull();
    expect(ensureDocShape({ presentationPlanReview: 'x' }).presentationPlanReview).toBeNull();
  });
});

describe('planReviewToResume (abrir o projeto)', () => {
  const doc = status => ({ presentationPlanReview: { ...planReviewRecord(input()), status } });
  it('projeto sem conteúdo e com roteiro esperando: devolve o registro', () => {
    expect(planReviewToResume(doc('awaiting'))).toMatchObject({ status: 'awaiting', draft: { slides: expect.any(Array) } });
  });
  it('escrita interrompida (writing) volta a esperar', () => {
    expect(planReviewToResume(doc('writing')).status).toBe('awaiting');
  });
  it('projeto que já tem slides nunca retoma, mesmo com registro por baixo', () => {
    expect(planReviewToResume(doc('awaiting'), { hasContent: true })).toBeNull();
    expect(planReviewToResume(doc('writing'), { hasContent: true })).toBeNull();
  });
  it('sem registro ou com registro inválido: nada a retomar', () => {
    expect(planReviewToResume({})).toBeNull();
    expect(planReviewToResume(null)).toBeNull();
    expect(planReviewToResume({ presentationPlanReview: { status: 'awaiting' } })).toBeNull();
  });
});

describe('projectAwaitsPlanReview (selo da biblioteca)', () => {
  const review = status => ({ ...planReviewRecord(input()), status });
  it('projeto vazio com roteiro esperando ou em escrita: verdadeiro', () => {
    expect(projectAwaitsPlanReview({ slides: [{ title: '' }], presentationPlanReview: review('awaiting') })).toBe(true);
    expect(projectAwaitsPlanReview({ slides: [{ title: '' }], presentationPlanReview: review('writing') })).toBe(true);
  });
  it('projeto com slides escritos, sem registro ou sem doc: falso', () => {
    expect(projectAwaitsPlanReview({ slides: [{ title: 'Mercado de cafés em 2026' }], presentationPlanReview: review('awaiting') })).toBe(false);
    expect(projectAwaitsPlanReview({ slides: [{ title: '' }], presentationPlanReview: null })).toBe(false);
    expect(projectAwaitsPlanReview({ slides: [{ title: '' }], presentationPlanReview: { status: 'awaiting' } })).toBe(false);
    expect(projectAwaitsPlanReview(undefined)).toBe(false);
  });
  it('é a mesma regra da retomada ao abrir o projeto', () => {
    const doc = { slides: [{ title: '' }], presentationPlanReview: review('awaiting') };
    expect(projectAwaitsPlanReview(doc)).toBe(!!planReviewToResume(doc, { hasContent: false }));
  });
});

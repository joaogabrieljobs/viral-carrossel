// Roteiro do carrossel (03/12): pedido, limpeza da resposta, chamada de IA e
// bloco do roteiro aprovado na redação. Revisão (draft, exclusão, mínimo) e
// estado gravado no projeto usam o mesmo caminho da apresentação.
import { describe, it, expect, vi } from 'vitest';
import {
  CAROUSEL_PLAN_SYSTEM_PROMPT, buildApprovedCarouselPlanBlock, buildCarouselPlanPrompt, carouselPlanFactualSource,
  generateCarouselPlan, normalizeCarouselPlan
} from '../../src/utils/carousel-plan.js';
import {
  applyPlanReview, canRemovePlanSlide, movePlanSlide, planReviewDraft, planReviewIncompleteSlide, removePlanSlide
} from '../../src/utils/plan-review.js';
import {
  normalizePlanReviewRecord, planReviewInvalidatedBy, planReviewProductKind, planReviewRecord, planReviewToResume, projectAwaitsPlanReview,
  withPlanReviewDraft
} from '../../src/utils/plan-review-state.js';
import { creationStateFromPlanReview } from '../../src/utils/create-project-flow.js';

const reply = (n = 6) => ({
  thesis: 'Reservar as salas com antecedência libera horários parados.',
  cards: Array.from({ length: n }, (_, i) => ({ role: ['cover', 'development', 'proof', 'turn', 'development', 'closing'][i] || 'development', idea: `Ideia ${i + 1}` })),
  gaps: ['Quantas pessoas usam cada sala.'],
});
const plan = (n = 6) => normalizeCarouselPlan(reply(n), { count: n });

describe('normalizeCarouselPlan', () => {
  it('grava papel, papel visual e ideia de cada card, com capa e fecho nas pontas', () => {
    const out = plan();
    expect(out).toMatchObject({ kind: 'carousel_plan', version: 1, thesis: reply().thesis, gaps: ['Quantas pessoas usam cada sala.'] });
    expect(out.slides.map(s => s.role)).toEqual(['cover', 'development', 'proof', 'turn', 'development', 'closing']);
    expect(out.slides.map(s => s.visualRole)).toEqual(['cover', 'content', 'content', 'content', 'content', 'closing']);
    expect(out.slides.map(s => s.index)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(out.slides[2]).toEqual({ index: 3, role: 'proof', visualRole: 'content', question: '', keyMessage: 'Ideia 3' });
  });

  it('capa e fecho fora das pontas e papel desconhecido viram desenvolvimento; ponta sempre capa e fecho', () => {
    const out = normalizeCarouselPlan({ cards: [{ role: 'proof', idea: 'a' }, { role: 'cover', idea: 'b' }, { role: 'x', idea: 'c' }, { role: 'turn', idea: 'd' }] }, { count: 4 });
    expect(out.slides.map(s => s.role)).toEqual(['cover', 'development', 'development', 'closing']);
  });

  it('card sem ideia sai; mais cards que o pedido ficam os primeiros e o fecho', () => {
    const raw = { cards: [...reply(8).cards.slice(0, 7), { role: 'closing', idea: 'Fecho' }] };
    raw.cards[1].idea = '   ';
    const out = normalizeCarouselPlan(raw, { count: 5 });
    expect(out.slides.map(s => s.keyMessage)).toEqual(['Ideia 1', 'Ideia 3', 'Ideia 4', 'Ideia 5', 'Fecho']);
  });

  it('corta ideia em 400, tese em 180 e lacunas em 4', () => {
    const out = normalizeCarouselPlan({ thesis: 'palavra '.repeat(60), cards: [{ idea: 'x'.repeat(500) }, { idea: 'b' }, { idea: 'c' }], gaps: ['1', '2', '3', '4', '5'] }, { count: 3 });
    expect(out.slides[0].keyMessage.length).toBeLessThanOrEqual(400);
    expect(out.thesis.length).toBeLessThanOrEqual(180);
    expect(out.gaps).toHaveLength(4);
  });
});

describe('generateCarouselPlan', () => {
  it('uma chamada com o roteirista, JSON e teto abaixo de 8192 (conta 1 pedido de texto)', async () => {
    const callAI = vi.fn(async () => reply(6));
    const { plan: out } = await generateCarouselPlan({ prompt: 'P', count: 6, aiOptions: { maxTokens: 99999, contentLanguage: 'pt-BR' } }, callAI);
    expect(callAI).toHaveBeenCalledTimes(1);
    const [prompt, options] = callAI.mock.calls[0];
    expect(prompt).toBe('P');
    expect(options).toMatchObject({ json: true, thinking: 'disabled', systemPrompt: CAROUSEL_PLAN_SYSTEM_PROMPT, contentLanguage: 'pt-BR' });
    expect(options.maxTokens).toBeLessThanOrEqual(8192);
    expect(out.slides).toHaveLength(6);
  });

  it('roteiro curto: uma segunda chamada com a correção; continua curto: erro sem gravar nada', async () => {
    const callAI = vi.fn().mockResolvedValueOnce(reply(4)).mockResolvedValueOnce(reply(6));
    const { plan: out } = await generateCarouselPlan({ prompt: 'P', count: 6 }, callAI);
    expect(callAI).toHaveBeenCalledTimes(2);
    expect(callAI.mock.calls[1][0]).toContain('Devolva exatamente 6 cards');
    expect(out.slides).toHaveLength(6);
    const short = vi.fn(async () => reply(4));
    await expect(generateCarouselPlan({ prompt: 'P', count: 6 }, short)).rejects.toMatchObject({ code: 'carousel_plan_invalid' });
    expect(short).toHaveBeenCalledTimes(2);
  });

  it('menos de 3 cards: recusa antes de chamar a IA', async () => {
    const callAI = vi.fn();
    await expect(generateCarouselPlan({ prompt: 'P', count: 2 }, callAI)).rejects.toMatchObject({ code: 'carousel_plan_invalid' });
    expect(callAI).not.toHaveBeenCalled();
  });
});

describe('pedidos do roteiro e da redação', () => {
  it('o pedido do roteiro troca o contrato dos cards pelo do roteiro e leva a fidelidade ao material', () => {
    const out = buildCarouselPlanPrompt('CONTEXTO DO PEDIDO', { count: 6, factualBlock: 'FIDELIDADE AO MATERIAL' });
    expect(out.startsWith('CONTEXTO DO PEDIDO')).toBe(true);
    expect(out).toContain('FIDELIDADE AO MATERIAL');
    expect(out).toContain('ETAPA DE ROTEIRO — NÃO ESCREVA OS CARDS AGORA.');
    expect(out).toContain('Exatamente 6 cards');
    expect(out).toContain('"cards":[{"role":"cover"');
  });

  it('o bloco da redação traz ordem, papel e ideia aprovados, e a ideia central', () => {
    const approved = applyPlanReview(plan(), removePlanSlide(movePlanSlide(planReviewDraft(plan()), '4', -1), '2')).plan;
    const block = buildApprovedCarouselPlanBlock(approved);
    expect(block).toContain('Gere exatamente 5 cards, nesta ordem.');
    expect(block).toContain(`IDEIA CENTRAL DO CARROSSEL: ${reply().thesis}`);
    const line = block.split('\n').find(value => value.startsWith('CARDS DO ROTEIRO APROVADO: '));
    expect(JSON.parse(line.slice('CARDS DO ROTEIRO APROVADO: '.length))).toEqual([
      { card: 1, papel: 'Capa', ideia: 'Ideia 1' }, { card: 2, papel: 'Virada', ideia: 'Ideia 4' }, { card: 3, papel: 'Prova', ideia: 'Ideia 3' },
      { card: 4, papel: 'Desenvolvimento', ideia: 'Ideia 5' }, { card: 5, papel: 'Fecho', ideia: 'Ideia 6' },
    ]);
    expect(buildApprovedCarouselPlanBlock(null)).toBe('');
  });

  it('só o texto mudado pela pessoa vira fonte factual', () => {
    const draft = planReviewDraft(plan());
    draft.slides[2].keyMessage = 'Faturamos R$ 2 mi em 2026.';
    const { editedText } = applyPlanReview(plan(), draft);
    expect(editedText).toBe('Faturamos R$ 2 mi em 2026.');
    expect(carouselPlanFactualSource(editedText)).toContain('Faturamos R$ 2 mi em 2026.');
    expect(carouselPlanFactualSource('')).toBe('');
  });
});

describe('revisão do roteiro do carrossel', () => {
  it('draft em cards: papel para a tela e a ideia como único campo', () => {
    const draft = planReviewDraft(plan());
    expect(draft.kind).toBe('carousel');
    expect(draft.slides[2]).toEqual({ key: '3', role: 'proof', question: '', keyMessage: 'Ideia 3' });
    // Pergunta vazia não trava a escrita; ideia vazia trava.
    expect(planReviewIncompleteSlide(draft)).toBe(-1);
    draft.slides[3].keyMessage = ' ';
    expect(planReviewIncompleteSlide(draft)).toBe(3);
    expect(() => applyPlanReview(plan(), draft)).toThrow('A ideia do card não pode ficar vazia.');
  });

  it('mínimo de 3 cards; capa e fecho não saem', () => {
    let draft = planReviewDraft(plan(4));
    draft = removePlanSlide(draft, '2');
    expect(draft.slides).toHaveLength(3);
    expect(canRemovePlanSlide(draft, '3')).toBe(false);
    expect(canRemovePlanSlide(draft, '1')).toBe(false);
    expect(() => applyPlanReview(plan(4), { ...draft, slides: draft.slides.slice(0, 2) })).toThrow('Roteiro com menos de 3 cards.');
  });

  it('o papel acompanha o card reordenado; capa e fecho mantêm o deles', () => {
    const out = applyPlanReview(plan(), movePlanSlide(planReviewDraft(plan()), '3', 1)).plan;
    expect(out.slides.map(s => [s.index, s.role, s.keyMessage])).toEqual([
      [1, 'cover', 'Ideia 1'], [2, 'development', 'Ideia 2'], [3, 'turn', 'Ideia 4'], [4, 'proof', 'Ideia 3'], [5, 'development', 'Ideia 5'], [6, 'closing', 'Ideia 6'],
    ]);
    expect(out.kind).toBe('carousel_plan');
  });
});

describe('roteiro do carrossel gravado no projeto', () => {
  const generation = { topic: 'Salas', count: 6, mode: 'editorial', creativePreset: 'livre', contentObjective: 'auto', tone: 'direto',
    visualPreset: 'social_free', fetchImagesNow: true, carouselImageDensity: 'most', slideTextDensity: '1_2', cardVisualStyle: 'full' };
  const record = () => planReviewRecord({ plan: plan(), generation, sources: [], userInstructions: '' });

  it('registro com 3 cards vale; com 2 não; o draft guarda o papel e sobrevive ao JSON', () => {
    expect(planReviewProductKind(record())).toBe('carrossel');
    const saved = record();
    expect(normalizePlanReviewRecord(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(normalizePlanReviewRecord(planReviewRecord({ plan: plan(3), generation }))).not.toBeNull();
    expect(normalizePlanReviewRecord({ ...record(), originalPlan: { ...plan(), slides: plan().slides.slice(0, 2) } })).toBeNull();
    const edited = withPlanReviewDraft(record(), removePlanSlide(record().draft, '2'));
    expect(edited.draft.kind).toBe('carousel');
    expect(edited.draft.slides.map(s => s.role)).toEqual(['cover', 'proof', 'turn', 'development', 'closing']);
  });

  it('a apresentação continua sendo apresentação', () => {
    const presentation = planReviewRecord({ plan: { thesis: 'T', slides: Array.from({ length: 5 }, (_, i) => ({ index: i + 1, question: 'P', keyMessage: 'M' })) }, generation: {} });
    expect(planReviewProductKind(presentation)).toBe('apresentacao');
    expect(presentation.draft.kind).toBeUndefined();
  });

  it('tema, quantidade, material e narrativa invalidam; tom, estilo e imagens não', () => {
    const rec = record();
    const material = { content: 'a', sources: '', context: '' };
    expect(planReviewInvalidatedBy(rec, generation, material, material)).toBe(false);
    for (const change of [{ topic: 'Outro' }, { count: 5 }, { mode: 'storytelling' }, { creativePreset: 'tendencia_cultura' }, { contentObjective: 'vendas' }, { scriptMode: 'own' }]) {
      expect(planReviewInvalidatedBy(rec, { ...generation, ...change }, material, material)).toBe(true);
    }
    expect(planReviewInvalidatedBy(rec, generation, { ...material, content: 'b' }, material)).toBe(true);
    for (const change of [{ tone: 'leve' }, { visualPreset: 'minimal_clean' }, { fetchImagesNow: false }, { carouselImageDensity: 'auto' }]) {
      expect(planReviewInvalidatedBy(rec, { ...generation, ...change }, material, material)).toBe(false);
    }
  });

  it('projeto de carrossel sem cards com roteiro esperando: retoma e leva o selo da biblioteca', () => {
    const doc = { productKind: 'carrossel', fmt: 'stories', slides: [{ title: '', subtitle: '' }], presentationPlanReview: record() };
    expect(planReviewToResume(doc)).not.toBeNull();
    expect(projectAwaitsPlanReview(doc)).toBe(true);
  });

  it('a retomada volta ao assistente do carrossel com as escolhas gravadas', () => {
    const doc = { productKind: 'carrossel', fmt: 'stories', brand: { name: 'Sede' }, styleKit: {},
      material: { content: 'Relatório.', sources: '', context: '' }, presentationPlanReview: record() };
    const state = creationStateFromPlanReview({ name: 'Salas', doc, generation: { ...generation, creativePreset: 'tendencia_cultura' } });
    expect(state).toMatchObject({ productKind: 'carrossel', formatId: 'stories', narrative: 'tendencia_cultura', objective: 'auto', count: '6',
      cardStyle: 'full', wantImages: true, carouselImageDensity: 'most', visualPreset: 'social_free', topic: 'Salas' });
    expect(creationStateFromPlanReview({ name: 'Salas', doc, generation }).narrative).toBe('editorial');
  });
});

// Gráficos nativos, Task 3: o campo chart no contrato, nos pedidos e nos reparos.
import { describe, expect, it, vi } from 'vitest';
import { buildPresentationBlocksPrompt, keepChart, normalizePresentationBlocks, presentationBlockTextForNotes } from '../../src/utils/presentation-quality.js';
import { generateReviewedCarousel, presentationReviewBlockContract } from '../../src/utils/editorial-review.js';
import { repairRenderedPresentation } from '../../src/utils/presentation-render-review.js';
import { PRESENTATION_PLAN_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';

const base = { type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2024', 'R$ 1 mi'], ['2025', 'R$ 2 mi']] };

describe('campo chart no contrato', () => {
  it('o normalizador preserva chart válido e tira o resto', () => {
    expect(normalizePresentationBlocks([{ ...base, chart: 'line' }])[0].chart).toBe('line');
    expect(normalizePresentationBlocks([{ ...base, chart: 'pie' }])[0]).toEqual(base);
    expect(normalizePresentationBlocks([base])[0]).toEqual(base);
    expect(normalizePresentationBlocks([{ ...base, chart: 'bar', rows: [['2024', 'a definir'], ['2025', 'R$ 2 mi']] }])[0].chart).toBe('bar');
    const pairs = { type: 'comparison', variant: 'pairs', headers: ['Traço', 'Sem ser'], rows: [['Viva', 'sem ser barulhenta.']], chart: 'bar' };
    expect(normalizePresentationBlocks([pairs])[0].chart).toBeUndefined();
  });

  it('keepChart devolve o gráfico que a IA esqueceu', () => {
    expect(keepChart({ ...base, chart: 'bar' }, { ...base, rows: [['2024', 'R$ 3 mi'], ['2025', 'R$ 2 mi']] }).chart).toBe('bar');
    expect(keepChart({ ...base, chart: 'bar' }, { ...base, chart: 'line' }).chart).toBe('line');
    expect(keepChart(base, base)).toEqual(base);
    // Outra tabela no lugar (categorias diferentes): o gráfico não vai junto.
    expect(keepChart({ ...base, chart: 'line' }, { ...base, rows: [['Plano A', 'R$ 1 mi'], ['Plano B', 'R$ 2 mi']] }).chart).toBeUndefined();
    expect(keepChart({ ...base, chart: 'bar' }, { type: 'metrics', items: [] })).toEqual({ type: 'metrics', items: [] });
  });

  it('chart não vira texto de notas', () => {
    expect(presentationBlockTextForNotes([{ ...base, chart: 'bar' }])).not.toMatch(/\bbar\b/);
  });

  it('os pedidos explicam o gráfico', () => {
    expect(buildPresentationBlocksPrompt()).toContain('"chart": "bar"');
    expect(buildPresentationBlocksPrompt({ free: true })).toContain('"chart": "bar"');
    expect(presentationReviewBlockContract(true)).toContain('preserve "chart" quando existir');
  });
});

// Caminhos que trocam um quadro por outro vindo da IA: revisão e reparo de render.
const SRC = [{ id: 'brief', text: 'A receita foi de R$ 1 mi em 2024 e de R$ 2 mi em 2025. A oferta continua em estudo.' }];
const plan = () => ({
  schemaVersion: 1, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION,
  objective: 'Mostrar a receita', audience: 'Parceiros', thesis: 'A receita dobrou.',
  evidence: [{ id: 'e1', status: 'fact', sourceId: 'brief', quote: 'A receita foi de R$ 1 mi em 2024 e de R$ 2 mi em 2025.', claim: 'Receita dobrou.' }],
  gaps: [],
  slides: [
    { index: 1, visualRole: 'cover', purpose: 'introduction', question: 'Qual é a proposta?', keyMessage: 'Receita em alta.', evidenceIds: ['e1'], imageBrief: '' },
    { index: 2, visualRole: 'data', purpose: 'business_model', question: 'Quanto cresceu?', keyMessage: 'A receita dobrou.', evidenceIds: ['e1'], imageBrief: '' },
    { index: 3, visualRole: 'closing', purpose: 'decision', question: 'Qual é o próximo passo?', keyMessage: 'Seguir com a oferta.', evidenceIds: [], imageBrief: '' },
  ],
});
const draft = () => ({
  slides: [
    { title: 'Receita em alta', subtitle: 'A oferta continua em estudo.', bodyAfterImage: '', imageQuery: '', speakerNotes: '', presentationBlocks: [] },
    { title: 'A receita dobrou', subtitle: 'De um ano para o outro.', bodyAfterImage: '', imageQuery: '', speakerNotes: '',
      presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2024', 'R$ 1 mi de receita'], ['2025', 'R$ 2 mi de receita']], chart: 'bar' }] },
    { title: 'Seguir com a oferta', subtitle: 'Parceiros decidem o próximo passo.', bodyAfterImage: '', imageQuery: '', speakerNotes: '', presentationBlocks: [] },
  ], caption: '',
});

describe('chart preservado nos reparos', () => {
  it('a revisão devolve a tabela sem chart e o gráfico continua', async () => {
    const review = { edits: [{ slideIndex: 1, reason: 'Células mais curtas', presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2024', 'R$ 1 mi'], ['2025', 'R$ 2 mi']] }] }] };
    const ai = vi.fn().mockResolvedValueOnce(plan()).mockResolvedValueOnce(draft()).mockResolvedValueOnce(review).mockResolvedValue({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: 'Material.', config: { count: 3, presetId: 'apresentacao', presentationPath: 'auto', presentationPlanning: true, planningContext: { brief: 'Receita.', sources: SRC } } }, ai);
    expect(output.result.slides[1].presentationBlocks[0]).toEqual({ type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2024', 'R$ 1 mi'], ['2025', 'R$ 2 mi']], chart: 'bar' });
  });

  it('o reparo de render devolve a tabela sem chart e o gráfico continua', async () => {
    const slides = [
      { id: 's0', title: 'Abertura', subtitle: 'Não modificar', caption: '', presentationBlocks: [] },
      { id: 's1', title: 'A receita dobrou', subtitle: 'De um ano para o outro, com detalhes que podem ir para as notas da apresentação.', bodyAfterImage: '', caption: 'Nota.',
        presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2024', 'R$ 1 mi de receita recorrente'], ['2025', 'R$ 2 mi de receita recorrente']], chart: 'bar' }] },
    ];
    const repairPlan = { schemaVersion: 1, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION, evidence: [],
      slides: [{ index: 1, purpose: 'introduction', question: 'Abertura?', keyMessage: 'Abrir', evidenceIds: [] },
        { index: 2, purpose: 'business_model', question: 'Quanto cresceu?', keyMessage: 'Dobrou.', evidenceIds: [] }] };
    const edit = { slideIndex: 1, reason: 'Células mais curtas', subtitle: 'De um ano para o outro.', caption: 'Nota.\n\nDetalhes nas notas.',
      presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2024', 'R$ 1 mi'], ['2025', 'R$ 2 mi']] }] };
    const prompts = [];
    const result = await repairRenderedPresentation({ slides, plan: repairPlan, issues: [{ code: 'render-overflow', slideId: 's1', slideIndex: 1 }], presentationPath: 'auto', aiOptions: {} },
      async prompt => { prompts.push(prompt); return { edits: [edit] }; });
    expect(prompts[0]).toContain('preserve "chart" quando existir');
    expect(result.status).toBe('repaired');
    expect(result.patches[0].patch.presentationBlocks[0]).toEqual({ type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2024', 'R$ 1 mi'], ['2025', 'R$ 2 mi']], chart: 'bar' });
  });
});

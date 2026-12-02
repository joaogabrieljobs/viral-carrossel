// Editar por conversa, Task 3: recompor o slide quando o quadro entra ou sai.
import { describe, expect, it } from 'vitest';
import { getPresentationCompositionOverrides } from '../../src/styles/presentation-presets.jsx';
import { DEFAULT_DECK_DESIGN } from '../../src/utils/free-design.js';
import { blockPresenceChanged, fitSlideToLimits, forceRecompose, recomposeAfterBlockChange } from '../../src/utils/slide-chat-layout.js';

const PRESET = 'presentation_executive_minimal';
const LIVRE = 'presentation_free';
const TABLE = [{ type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2025', '120'], ['2026', '310']] }];
const STEPS = [{ type: 'steps', items: [{ title: 'Planejar', body: '' }, { title: 'Testar', body: '' }, { title: 'Lançar', body: '' }] }];
const compose = (slide, presetId = PRESET, extra = {}) => ({ ...slide, ...getPresentationCompositionOverrides(presetId, { slide, stage: {}, index: 2, count: 6, ...extra }) });
const textSlide = () => compose({ id: 's3', title: 'Tração do produto', subtitle: 'Em 2025 foram 120 clientes. Em 2026, 310.', bodyAfterImage: '', presentationBlocks: [], presentationQualityVersion: 1, presentationPlan: { visualRole: 'content' } });
const ctx = { presetId: PRESET, stage: {}, index: 2, count: 6 };

describe('recompor quando o quadro muda', () => {
  it('estilo fixo: o slide que ganha tabela ganha a área de dados e guarda texto e família', () => {
    const before = textSlide();
    const after = { ...before, subtitle: 'Clientes por ano.', presentationBlocks: TABLE };
    expect(blockPresenceChanged(before, after)).toBe(true);
    const out = recomposeAfterBlockChange(before, after, ctx);
    expect(out).toMatchObject({ recomposed: true, needsConfirm: false });
    expect(out.slide.canvas.zones.evidence.w).toBeGreaterThanOrEqual(50);
    expect(out.slide.canvas.zones.evidence.h).toBeGreaterThanOrEqual(25);
    expect(out.slide.title).toBe('Tração do produto');
    expect(out.slide.presentationBlocks).toEqual(TABLE);
    expect(out.slide.presentationComposition).toBe('data');
    if (before.presentationDesignFamily) expect(out.slide.presentationDesignFamily).toBe(before.presentationDesignFamily);
  });

  it('estilo fixo: o slide que perde a tabela volta a texto', () => {
    const withTable = compose({ ...textSlide(), presentationBlocks: TABLE });
    const after = { ...withTable, presentationBlocks: [] };
    const out = recomposeAfterBlockChange(withTable, after, ctx);
    expect(out.recomposed).toBe(true);
    expect(out.slide.presentationComposition).not.toBe('data');
    expect(out.slide.subtitle).toBe(withTable.subtitle);
  });

  it('Livre: o slide que ganha passos atualiza a intenção e ganha a área de dados', () => {
    const plan = { visualRole: 'content', design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: [], icons: [], items: 0 } };
    const before = compose({ id: 'l1', title: 'Como lançar', subtitle: 'Planejar, testar e lançar.', presentationBlocks: [], presentationQualityVersion: 1, presentationPlan: plan, presentationPresetId: LIVRE }, LIVRE, { deckDesign: DEFAULT_DECK_DESIGN });
    const after = { ...before, presentationBlocks: STEPS };
    const out = recomposeAfterBlockChange(before, after, { ...ctx, presetId: LIVRE, deckDesign: DEFAULT_DECK_DESIGN });
    expect(out.recomposed).toBe(true);
    expect(out.slide.presentationPlan.design.block).toBe('steps');
    expect(out.slide.canvas.zones.evidence.w).toBeGreaterThanOrEqual(50);
    expect(out.slide.presentationPresetId).toBe(LIVRE);
  });

  it('slide organizado à mão pede confirmação e não é tocado; forceRecompose recompõe', () => {
    const before = { ...textSlide(), canvas: { ...textSlide().canvas, enabled: true } };
    const after = { ...before, presentationBlocks: TABLE };
    const out = recomposeAfterBlockChange(before, after, ctx);
    expect(out).toEqual({ slide: after, recomposed: false, needsConfirm: true });
    expect(forceRecompose(before, after, ctx).recomposed).toBe(true);
  });

  it('troca só de texto não recompõe', () => {
    const before = textSlide();
    const after = { ...before, subtitle: 'Mais curto.' };
    const out = recomposeAfterBlockChange(before, after, ctx);
    expect(out.recomposed).toBe(false);
    expect(out.slide).toBe(after);
  });

  it('apoio maior que o limite da composição com quadro vai para as notas', () => {
    const before = textSlide();
    const long = Array.from({ length: 12 }, (_, i) => `Frase de apoio número ${i + 1} sobre o crescimento.`).join(' ');
    const { slide } = recomposeAfterBlockChange(before, { ...before, subtitle: long, presentationBlocks: TABLE, caption: 'Nota.' }, ctx);
    const out = fitSlideToLimits(slide);
    expect(out.moved).toBe(true);
    expect(out.slide.subtitle.length).toBeLessThan(long.length);
    expect(out.slide.caption).toContain('Nota.');
    expect(`${out.slide.subtitle} ${out.slide.caption}`).toContain('Frase de apoio número 12');
  });

  it('frase única acima do limite que não dá para dividir é recusada', () => {
    const slide = { ...textSlide(), subtitle: 'palavra '.repeat(80).trim(), presentationTextLimits: { subtitle: { maxChars: 120 } } };
    expect(() => fitSlideToLimits(slide)).toThrow(expect.objectContaining({ code: 'slide_chat_limits', field: 'subtitle' }));
  });

  it('título acima do limite é recusado', () => {
    const slide = { ...textSlide(), title: 'x'.repeat(400) };
    const limited = { ...slide, presentationTextLimits: { ...(slide.presentationTextLimits || {}), title: { maxChars: 90 } } };
    expect(() => fitSlideToLimits(limited)).toThrow(expect.objectContaining({ code: 'slide_chat_limits' }));
  });
});

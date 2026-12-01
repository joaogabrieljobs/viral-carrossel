// Quadro pela quantidade de itens (01/12), redação do Livre: o caso do ZEUS
// (ícones com 5 itens) vira passos na primeira tentativa, sem nova chamada.
import { describe, expect, it, vi } from 'vitest';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { buildPresentationBlocksPrompt } from '../../src/utils/presentation-quality.js';
import { SRC, planoV3 } from '../helpers/plano-v3.js';

const SUBTITLES = ['A oferta continua em estudo.', 'O escopo ainda depende do piloto.', 'Preço segue em definição.'];
const batch = (offset, size = 3) => ({
  slides: Array.from({ length: size }, (_, index) => ({
    title: `Mensagem ${offset + index + 1}`, subtitle: SUBTITLES[(offset + index) % SUBTITLES.length], bodyAfterImage: '', imageQuery: '',
    speakerNotes: 'Preço a definir.', presentationBlocks: [],
  })), caption: 'Primeira oferta em estudo.',
});
const fiveIcons = () => [{ type: 'icons', items: [
  { icon: 'message-circle', title: 'Conversa' }, { icon: 'zap', title: 'Age' }, { icon: 'lightbulb', title: 'Lembra' },
  { icon: 'clock', title: 'Trabalha sozinho' }, { icon: 'shield', title: 'Pede licença' },
] }];
const freePlan3 = () => planoV3(3);
const config = overrides => ({
  count: 3, presetId: 'apresentacao', presentationPath: 'pitch', presentationPlanning: true,
  planningContext: { brief: 'x', sources: SRC }, ...overrides,
});

describe('quadro pela quantidade de itens: redação do Livre', () => {
  it('Livre: ícones com 5 itens viram passos na primeira tentativa', async () => {
    const written = batch(0); written.slides[1].presentationBlocks = fiveIcons();
    const ai = vi.fn().mockResolvedValueOnce(freePlan3()).mockResolvedValueOnce(written).mockResolvedValueOnce({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ freeDesign: true }) }, ai);
    expect(ai).toHaveBeenCalledTimes(3);
    expect(output.result.slides[1].presentationBlocks).toEqual([{ type: 'steps', items: [
      { title: 'Conversa', body: '' }, { title: 'Age', body: '' }, { title: 'Lembra', body: '' }, { title: 'Trabalha sozinho', body: '' }, { title: 'Pede licença', body: '' } ] }]);
    expect(output.writingDiagnostics).toContainEqual(expect.objectContaining({ outcome: 'validated', blockConversions: [{ slideIndex: 1, from: 'icons', to: 'steps', items: 5 }] }));
    expect(output.writingDiagnostics.some(item => item.outcome === 'block_dropped')).toBe(false);
  });

  it('Livre: ícones com 5 itens e um título acima de 60 caracteres seguem o caminho de hoje', async () => {
    const bad = () => { const value = batch(0); const blocks = fiveIcons(); blocks[0].items[2].title = 'x'.repeat(61); value.slides[1].presentationBlocks = blocks; return value; };
    const ai = vi.fn().mockResolvedValueOnce(freePlan3()).mockResolvedValueOnce(bad()).mockResolvedValueOnce(batch(0)).mockResolvedValueOnce({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ freeDesign: true }) }, ai);
    expect(ai).toHaveBeenCalledTimes(4);
    expect(output.writingDiagnostics.some(item => item.blockConversions)).toBe(false);
  });

  it('o pedido de redação do Livre cita a contagem; o comum não muda', () => {
    expect(buildPresentationBlocksPrompt({ free: true })).toContain('Quando design.items da posição for maior que zero');
    expect(buildPresentationBlocksPrompt({ free: true })).toContain('o que passar vai para speakerNotes');
    expect(buildPresentationBlocksPrompt()).not.toContain('design.items');
  });
});

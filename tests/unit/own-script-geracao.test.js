// "Já tenho o roteiro", Task 3: redação literal, conferência e geração sem reescrita.
import { describe, expect, it, vi } from 'vitest';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { PRESENTATION_PLAN_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';
import { auditOwnScriptFidelity, composeOwnScriptSlide, presentationOwnScript } from '../../src/utils/own-script.js';

const BLOCKS = [
  'Título: Primeira oferta\nUm software para organizar a rotina da clínica.',
  'Título: O problema\nA agenda vive em papéis soltos.',
  'Título: A solução\nTudo fica em uma tela só.',
  'Título: Como funciona\nA equipe registra e acompanha cada paciente.',
  'Título: O piloto\nUma clínica parceira testa por um mês.',
  'Título: Próximo passo\nDefinir a clínica do piloto.',
];
const scriptWith = (patch = {}) => presentationOwnScript({ content: BLOCKS.map((text, i) => `Slide ${i + 1}\n${patch[i] ?? text}`).join('\n\n') });
const script6 = scriptWith();
const scriptWithLongBlock = index => scriptWith({ [index]: `Título: Detalhes\n${Array.from({ length: 40 }, (_, i) => `A frase de apoio ${i + 1} explica a rotina da clínica.`).join(' ')}` });
const sources = script => [{ id: 'brief', text: script.blocks.map(block => block.text).join('\n\n') }];
const plan6 = (script = script6) => ({
  schemaVersion: 1, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION,
  objective: 'Apresentar a oferta', audience: 'Clínicas', thesis: 'Organizar a rotina da clínica.',
  evidence: [{ id: 'e1', status: 'fact', sourceId: 'brief', quote: script.blocks[0].text.split('\n')[1], claim: 'Software para a rotina.' }],
  gaps: [],
  slides: script.blocks.map((block, index) => ({
    index: index + 1, visualRole: index === 0 ? 'cover' : index === 5 ? 'closing' : 'content',
    purpose: index === 0 ? 'introduction' : index === 5 ? 'decision' : 'solution',
    question: `Qual é a contribuição ${index + 1}?`, keyMessage: `Bloco ${index + 1} da pessoa.`, evidenceIds: index === 0 ? ['e1'] : [], imageBrief: '',
  })),
});
// Redação que só distribui o texto do bloco (literal), três posições por lote.
const literalDraft = (offset, script = script6, size = 3) => ({
  slides: script.blocks.slice(offset, offset + size).map(block => ({ ...composeOwnScriptSlide(block.text), imageQuery: '' })),
  caption: '',
});
const LIMITS = Array.from({ length: 6 }, () => ({ title: { maxChars: 90 }, subtitle: { maxChars: 220 }, bodyAfterImage: { maxChars: 0 } }));
const config = ({ ownScript, ...overrides }) => ({
  count: ownScript.count, presetId: 'apresentacao', presentationPath: 'auto', presentationPlanning: true, presentationTextLimits: LIMITS,
  planningContext: { brief: 'Apresentação da oferta.', sources: sources(ownScript) }, ownScript, ...overrides,
});

describe('roteiro próprio: geração literal', () => {
  it('gera sem revisão e mantém o texto de cada bloco', async () => {
    const ai = vi.fn().mockResolvedValueOnce(plan6()).mockResolvedValueOnce(literalDraft(0)).mockResolvedValueOnce(literalDraft(3));
    const output = await generateReviewedCarousel({ prompt: '', config: config({ ownScript: script6 }) }, ai);
    expect(ai).toHaveBeenCalledTimes(3);
    expect(ai.mock.calls[0][0]).toContain('ROTEIRO ENTREGUE PELA PESSOA');
    expect(ai.mock.calls[1][0]).toContain('TEXTO LITERAL DA PESSOA');
    expect(ai.mock.calls[1][0]).toContain('BLOCO 3\n');
    expect(ai.mock.calls[1][0]).not.toContain('BLOCO 4\n');
    expect(ai.mock.calls[1][0]).toContain('speakerNotes guarda o texto do bloco que não couber, até 6000 caracteres.');
    expect(output.reviewStatus).toBe('literal');
    output.result.slides.forEach((slide, i) => expect(auditOwnScriptFidelity(slide, script6.blocks[i].text).ok, `slide ${i + 1}`).toBe(true));
    expect(output.ownScriptReport).toEqual({ movedToNotes: [], composedInCode: [], arrangedInCode: [] });
  });

  it('lacuna do plano não vira aviso de texto fora: o texto é o da pessoa (teste real 02/12)', async () => {
    const plan = { ...plan6(), gaps: ['Preço da oferta não definido'] };
    const ai = vi.fn().mockResolvedValueOnce(plan).mockResolvedValueOnce(literalDraft(0)).mockResolvedValueOnce(literalDraft(3));
    const output = await generateReviewedCarousel({ prompt: '', config: config({ ownScript: script6 }) }, ai);
    expect(output.reviewStatus).toBe('literal');
    expect(output.materialGaps).toBeUndefined();
  });

  it('lote que reescreve ganha uma nova tentativa com as palavras e depois é montado em código', async () => {
    const rewritten = () => { const value = literalDraft(0); value.slides[1].subtitle = 'Texto reescrito pela IA.'; return value; };
    const ai = vi.fn().mockResolvedValueOnce(plan6()).mockResolvedValueOnce(rewritten()).mockResolvedValueOnce(rewritten()).mockResolvedValueOnce(literalDraft(3));
    const output = await generateReviewedCarousel({ prompt: '', config: config({ ownScript: script6 }) }, ai);
    expect(ai).toHaveBeenCalledTimes(4);
    expect(ai.mock.calls[2][0]).toContain('own_script_changed');
    expect(ai.mock.calls[2][0]).toContain('reescrito');
    expect(output.ownScriptReport.composedInCode).toEqual([1]);
    expect(output.result.slides[1].presentationPlan).toBeTruthy();
    expect(auditOwnScriptFidelity(output.result.slides[1], script6.blocks[1].text).ok).toBe(true);
    expect(output.result.slides).toHaveLength(6);
  });

  it('texto acima do limite vai para as notas e é reportado', async () => {
    const long = scriptWithLongBlock(2);
    const ai = vi.fn().mockResolvedValueOnce(plan6(long)).mockResolvedValueOnce(literalDraft(0, long)).mockResolvedValueOnce(literalDraft(3, long));
    const output = await generateReviewedCarousel({ prompt: '', config: config({ ownScript: long }) }, ai);
    expect(output.ownScriptReport.movedToNotes).toContain(2);
    expect(output.result.slides[2].subtitle.length).toBeLessThanOrEqual(220);
    expect(auditOwnScriptFidelity(output.result.slides[2], long.blocks[2].text).ok).toBe(true);
  });

  // Reteste 37ef9da (M2): Livre com imagens não marca foto cheia no roteiro próprio.
  it('roteiro próprio no Livre com imagens não ganha páginas de foto cheia', async () => {
    const ai = vi.fn().mockResolvedValueOnce(plan6()).mockResolvedValueOnce(literalDraft(0)).mockResolvedValueOnce(literalDraft(3));
    const output = await generateReviewedCarousel({ prompt: '', config: config({ ownScript: script6, freeDesign: true, withImages: true }) }, ai);
    expect(output.plan.fullPhotoPages).toBeUndefined();
    expect(output.plan.slides.some(entry => entry.fullPhoto === 'full')).toBe(false);
    expect(ai.mock.calls[0][0]).not.toContain('PÁGINAS DE FOTO CHEIA');
  });

  it('nada reescreve depois da redação', async () => {
    const special = scriptWith({ 1: 'Título: Próximos passos\nA data de lançamento está a confirmar.', 2: 'Título: Personalidade\nBrasileira sem ser caricata. Sofisticada sem ser pretensiosa. Viva sem ser barulhenta.' });
    const ai = vi.fn().mockResolvedValueOnce(plan6(special)).mockResolvedValueOnce(literalDraft(0, special)).mockResolvedValueOnce(literalDraft(3, special));
    const output = await generateReviewedCarousel({ prompt: '', config: config({ ownScript: special, freeDesign: true }) }, ai);
    expect(ai).toHaveBeenCalledTimes(3);
    expect(output.result.slides[1].subtitle).toContain('a confirmar');
    expect(JSON.stringify(output.result.slides[2].presentationBlocks)).not.toContain('Traço');
    output.result.slides.forEach((slide, i) => expect(auditOwnScriptFidelity(slide, special.blocks[i].text).ok).toBe(true));
  });

  it('posição isolada com resposta inválida é montada em código e o deck termina', async () => {
    const one = index => literalDraft(index, script6, 1);
    const ai = vi.fn().mockResolvedValueOnce(plan6()).mockResolvedValueOnce(literalDraft(0))
      .mockResolvedValueOnce({}).mockResolvedValueOnce({})
      .mockResolvedValueOnce({}).mockResolvedValueOnce({})
      .mockResolvedValueOnce(one(4)).mockResolvedValueOnce(one(5));
    const output = await generateReviewedCarousel({ prompt: '', config: config({ ownScript: script6 }) }, ai);
    expect(output.incomplete).toBeFalsy();
    expect(output.result.slides).toHaveLength(6);
    expect(output.ownScriptReport.composedInCode).toContain(3);
    expect(output.result.slides[3].presentationPlan).toBeTruthy();
    expect(auditOwnScriptFidelity(output.result.slides[3], script6.blocks[3].text).ok).toBe(true);
  });

  it('erro de acesso continua interrompendo como hoje', async () => {
    const ai = vi.fn().mockResolvedValueOnce(plan6()).mockResolvedValueOnce(literalDraft(0))
      .mockRejectedValueOnce(Object.assign(new Error('Sessão expirada.'), { code: 'session_expired', status: 401 }));
    const output = await generateReviewedCarousel({ prompt: '', config: config({ ownScript: script6 }) }, ai);
    expect(output.incomplete).toBe(true);
    expect(output.result.slides).toHaveLength(3);
    expect(output.reviewStatus).toBe('needs_attention');
  });
});

// ZEUS 1.0 (01/12/2026), pitch de 15 slides com GLM-4.7.
// 1ª geração: o slide 4 pedia bloco de ícones (máx. 4) e a redação devolveu um
// bloco inválido quatro vezes; a nova tentativa não sabia qual regra caiu e o
// deck parou em 3 de 15. 2ª geração: o roteiro veio cortado nas duas tentativas
// com o teto de 8192 tokens de saída.
import { describe, expect, it, vi } from 'vitest';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { generatePresentationPlan } from '../../src/utils/presentation-planning.js';
import {
  PRESENTATION_PLAN_MAX_TOKENS, PRESENTATION_PLAN_MAX_TOKENS_LONG, PRESENTATION_PLAN_PROMPT_VERSION,
  buildPresentationPlanPrompt, presentationPlanMaxTokens,
} from '../../src/utils/presentation-plan.js';
import { describePresentationBlockProblem, presentationBlockTextForNotes } from '../../src/utils/presentation-quality.js';
import { PLATFORM_MAX_TOKENS } from '../../shared/ai-models.js';

const sources = [{ id: 'brief', text: 'O software está construído. A assinatura ainda está em estudo. O piloto pago será a próxima validação.' }];
const planWithCount = count => ({
  schemaVersion: 1, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION,
  objective: 'Avaliar a primeira oferta', audience: 'Parceiros', thesis: 'Validar a continuidade em uma primeira oferta paga.',
  evidence: [{ id: 'e1', status: 'fact', sourceId: 'brief', quote: 'O software está construído.', claim: 'Software construído.' }],
  gaps: [],
  slides: Array.from({ length: count }, (_, index) => ({
    index: index + 1, visualRole: index === 0 ? 'cover' : index === count - 1 ? 'closing' : 'content',
    purpose: index === 0 ? 'introduction' : index === count - 1 ? 'decision' : 'solution',
    question: `Qual é a contribuição ${index + 1}?`, keyMessage: `Contribuição ${index + 1} para definir a oferta.`,
    evidenceIds: index === 0 ? ['e1'] : [], imageBrief: '',
  })),
});
const SUBTITLES = ['A oferta continua em estudo.', 'O escopo ainda depende do piloto.', 'Preço segue em definição.', 'Parceiros avaliam a proposta.', 'Critérios de sucesso em discussão.', 'Próxima validação marcada.'];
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
const config = overrides => ({
  count: 6, presetId: 'apresentacao', presentationPath: 'pitch', presentationPlanning: true,
  planningContext: { brief: 'Criar apresentação para parceiros.', sources }, ...overrides,
});

describe('diagnóstico do bloco inválido', () => {
  it('diz a regra que caiu, sem repetir o texto gerado', () => {
    const rule = describePresentationBlockProblem(fiveIcons());
    expect(rule).toBe('icons: 2 a 4 itens (vieram 5); junte ou corte itens, ou mova o excedente para speakerNotes');
    expect(rule).not.toMatch(/Conversa|Pede licença/);
    expect(describePresentationBlockProblem([{ type: 'icons', items: [{ icon: 'robot', title: 'A' }, { icon: 'zap', title: 'B' }] }]))
      .toBe('icons: items[0].icon fora da lista permitida');
    expect(describePresentationBlockProblem([{ type: 'steps', items: [{ title: 'x'.repeat(101) }, { title: 'B' }] }]))
      .toBe('steps: items[0].title passou de 100 caracteres (veio com 101)');
    expect(describePresentationBlockProblem([{ type: 'icons', items: [{ icon: 'zap', title: 'A' }, { icon: 'clock', title: 'B' }] }])).toBe('');
    expect(describePresentationBlockProblem([])).toBe('');
  });

  it('guarda o texto do bloco para as notas, sem tipo nem nome de ícone', () => {
    const notes = presentationBlockTextForNotes(fiveIcons());
    expect(notes).toBe('• Conversa\n• Age\n• Lembra\n• Trabalha sozinho\n• Pede licença');
    expect(notes).not.toMatch(/icons|message-circle|zap/);
  });
});

describe('redação: um quadro opcional inválido não encerra o deck', () => {
  it('a nova tentativa recebe a regra e, esgotada a posição isolada, o slide segue sem o quadro', async () => {
    const bad = offset => { const value = batch(offset); value.slides[0].presentationBlocks = fiveIcons(); return value; };
    const badOne = () => { const value = batch(3, 1); value.slides[0].presentationBlocks = fiveIcons(); return value; };
    const ai = vi.fn().mockResolvedValueOnce(planWithCount(6)).mockResolvedValueOnce(batch(0))
      .mockResolvedValueOnce(bad(3)).mockResolvedValueOnce(bad(3))
      .mockResolvedValueOnce(badOne()).mockResolvedValueOnce(badOne())
      .mockResolvedValueOnce(batch(4, 1)).mockResolvedValueOnce(batch(5, 1))
      .mockResolvedValueOnce({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: '', config: config() }, ai);

    expect(ai.mock.calls[3][0]).toContain('icons: 2 a 4 itens (vieram 5)');
    expect(output.incomplete).toBeFalsy();
    expect(output.result.slides.map(slide => slide.title)).toEqual(['Mensagem 1', 'Mensagem 2', 'Mensagem 3', 'Mensagem 4', 'Mensagem 5', 'Mensagem 6']);
    expect(output.result.slides[3].presentationBlocks).toEqual([]);
    expect(output.result.slides[3].speakerNotes).toContain('Preço a definir.');
    expect(output.result.slides[3].speakerNotes).toContain('• Pede licença');
    expect(output.writingDiagnostics).toContainEqual(expect.objectContaining({ from: 4, to: 4, attempt: 2, outcome: 'block_dropped',
      issue: expect.objectContaining({ code: 'presentation_blocks_invalid', slideIndex: 3, rule: expect.stringContaining('vieram 5') }) }));
  });

  it('no lote de três, o quadro inválido ainda é refeito antes de qualquer descarte', async () => {
    const bad = batch(0); bad.slides[1].presentationBlocks = fiveIcons();
    const ai = vi.fn().mockResolvedValueOnce(planWithCount(3)).mockResolvedValueOnce(bad).mockResolvedValueOnce(batch(0)).mockResolvedValueOnce({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ count: 3 }) }, ai);
    expect(ai).toHaveBeenCalledTimes(4);
    expect(output.writingDiagnostics.some(item => item.outcome === 'block_dropped')).toBe(false);
  });
});

describe('roteiro de deck longo', () => {
  it('pede 16384 tokens acima de 12 slides e mantém 8192 nos decks curtos', async () => {
    expect(presentationPlanMaxTokens(12)).toBe(PRESENTATION_PLAN_MAX_TOKENS);
    expect(presentationPlanMaxTokens(15)).toBe(PRESENTATION_PLAN_MAX_TOKENS_LONG);
    expect(PRESENTATION_PLAN_MAX_TOKENS_LONG).toBe(16384);
    expect(PLATFORM_MAX_TOKENS).toBeGreaterThanOrEqual(PRESENTATION_PLAN_MAX_TOKENS_LONG);
    expect(buildPresentationPlanPrompt({ sources, count: 15 })).toContain('o limite da resposta é 16384 tokens');
    expect(buildPresentationPlanPrompt({ sources, count: 6 })).toContain('o limite da resposta é 8192 tokens');

    const callAI = vi.fn().mockResolvedValue(planWithCount(15));
    await generatePresentationPlan({ brief: 'Pitch', sources, count: 15, presentationPath: 'pitch' }, callAI);
    expect(callAI.mock.calls[0][1].maxTokens).toBe(16384);
  });
});

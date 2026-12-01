import { describe, expect, it, vi } from 'vitest';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { PRESENTATION_PLAN_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';

// Helpers copiados de presentation-generation.test.js.
const sources = [{ id: 'brief', text: 'O software está construído. A assinatura ainda está em estudo. O piloto pago será a próxima validação.' }];
const plan = () => ({
  schemaVersion: 1, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION,
  objective: 'Avaliar a primeira oferta', audience: 'Parceiros', thesis: 'Validar a continuidade em uma primeira oferta paga.',
  evidence: [
    { id: 'e1', status: 'fact', sourceId: 'brief', quote: 'O software está construído.', claim: 'Software construído.' },
    { id: 'e2', status: 'proposal', sourceId: 'brief', quote: 'A assinatura ainda está em estudo.', claim: 'Assinatura em estudo.' },
  ],
  gaps: ['Preço ainda não definido.'],
  slides: [
    { index: 1, visualRole: 'cover', purpose: 'introduction', question: 'Qual é a proposta?', keyMessage: 'Acompanhar com continuidade.', evidenceIds: ['e1'], imageBrief: 'A person reviewing their personal records at a desk' },
    { index: 2, visualRole: 'data', purpose: 'business_model', question: 'Como a oferta poderá gerar receita?', keyMessage: 'Validar a assinatura antes de escalar.', evidenceIds: ['e2'], imageBrief: '' },
    { index: 3, visualRole: 'closing', purpose: 'decision', question: 'Qual é o próximo passo?', keyMessage: 'Definir o piloto pago.', evidenceIds: [], imageBrief: '' },
  ],
});
const config = overrides => ({
  count: 3, presetId: 'apresentacao', presentationPath: 'pitch', presentationPlanning: true,
  planningContext: { brief: 'Criar apresentação para parceiros.', sources }, ...overrides,
});
const SUBTITLES = ['A oferta continua em estudo.', 'O escopo ainda depende do piloto.', 'Preço segue em definição.', 'Parceiros avaliam a proposta.', 'Critérios de sucesso em discussão.', 'Próxima validação marcada.', 'Riscos mapeados pela equipe.', 'Cronograma depende de aprovação.', 'Dados do teste chegam depois.', 'Decisão fica para a reunião.', 'Responsáveis definidos por etapa.', 'Feedback dos parceiros orienta ajustes.'];
const batch = (offset, size = 3) => ({
  slides: Array.from({ length: size }, (_, index) => ({
    title: `Mensagem ${offset + index + 1}`, subtitle: SUBTITLES[(offset + index) % SUBTITLES.length], bodyAfterImage: '', imageQuery: '',
    speakerNotes: 'Preço a definir.', presentationBlocks: [],
  })), caption: 'Primeira oferta em estudo.',
});

describe('roteiro revisado pela pessoa na geração', () => {
  it('planOnly devolve só o roteiro e faz uma única chamada', async () => {
    const ai = vi.fn().mockResolvedValueOnce(plan());
    const output = await generateReviewedCarousel({ prompt: '', config: config({ planOnly: true }) }, ai);
    expect(ai).toHaveBeenCalledTimes(1);
    expect(output).toMatchObject({ planOnly: true, plan: { slides: expect.any(Array) } });
    expect(output.result).toBeUndefined();
  });

  it('approvedPlan pula o planejamento e escreve na ordem do roteiro aprovado', async () => {
    const approved = plan(); // validado e já editado
    const onPlan = vi.fn();
    const ai = vi.fn().mockResolvedValueOnce(batch(0)).mockResolvedValueOnce({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: approved }), onPlan }, ai);
    expect(ai).toHaveBeenCalledTimes(2);
    expect(ai.mock.calls[0][0]).toContain('ETAPA DE REDAÇÃO EM LOTES');
    expect(ai.mock.calls.some(call => String(call[1]?.systemPrompt || '').includes('planejador editorial'))).toBe(false);
    expect(onPlan).toHaveBeenCalledWith(approved, expect.objectContaining({ attempts: 0 }));
    expect(output.result.slides).toHaveLength(3);
  });

  it('texto escrito pela pessoa vale como fonte: o número não é marcado nem derruba o quadro', async () => {
    const approved = plan(); approved.slides[1].keyMessage = 'Faturamos R$ 2 mi em 2026.';
    const written = batch(0); written.slides[1].title = 'R$ 2 mi em 2026';
    written.slides[1].presentationBlocks = [{ type: 'metrics', items: [{ label: 'Faturamento', value: 'R$ 2 mi', detail: '2026' }] }];
    const ai = vi.fn().mockResolvedValueOnce(written).mockResolvedValueOnce({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: approved, planReviewText: 'Faturamos R$ 2 mi em 2026.', factualSource: sources[0].text }) }, ai);
    expect((output.violations || []).filter(v => v.kind === 'factual')).toEqual([]); // sem violações a chave não vem
    expect(output.result.slides[1].presentationBlocks[0].items[0].value).toBe('R$ 2 mi');
    expect(ai.mock.calls[0][0]).toContain('Roteiro revisado pela pessoa');
  });

  it('sem planReviewText o mesmo número continua marcado para conferência', async () => {
    const written = batch(0); written.slides[1].title = 'R$ 2 mi em 2026';
    const ai = vi.fn().mockResolvedValueOnce(written).mockResolvedValue({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: plan(), factualSource: sources[0].text }) }, ai);
    expect(output.violations.some(v => v.kind === 'factual')).toBe(true);
  });
  it('approvedPlan confere o cancelamento depois de onPlan, antes de qualquer redação', async () => {
    const controller = new AbortController();
    const ai = vi.fn().mockResolvedValue(batch(0));
    const onPlan = vi.fn(() => controller.abort());
    const onStage = vi.fn();
    const presentationLimitsForPlan = vi.fn(() => null);
    await expect(generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: plan(), presentationLimitsForPlan }),
      aiOptions: { signal: controller.signal }, onPlan, onStage }, ai)).rejects.toMatchObject({ name: 'AbortError' });
    expect(onPlan).toHaveBeenCalledTimes(1);
    // Para logo depois de onPlan: nem limites, nem etapa de redação, nem chamada de IA.
    expect(presentationLimitsForPlan).not.toHaveBeenCalled();
    expect(onStage).not.toHaveBeenCalled();
    expect(ai).not.toHaveBeenCalled();
  });

  it('Livre: número digitado pela pessoa segura o número grande; sem o texto dela o bloco cai', async () => {
    const write = () => {
      const written = batch(0);
      written.slides[1].title = 'Faturamento de 2026';
      written.slides[1].presentationBlocks = [{ type: 'bignumber', value: 'R$ 2 mi', label: 'faturamento em 2026' }];
      return written;
    };
    const run = async (extra) => {
      const approved = plan(); approved.slides[1].keyMessage = 'Faturamos R$ 2 mi em 2026.';
      const ai = vi.fn().mockResolvedValueOnce(write()).mockResolvedValue({ edits: [] });
      return generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: approved, freeDesign: true, factualSource: sources[0].text, ...extra }) }, ai);
    };
    const comTexto = await run({ planReviewText: 'Faturamos R$ 2 mi em 2026.' });
    expect(comTexto.result.slides[1].presentationBlocks).toEqual([expect.objectContaining({ type: 'bignumber', value: 'R$ 2 mi' })]);
    const semTexto = await run({});
    expect(semTexto.result.slides[1].presentationBlocks).toEqual([]);
  });
});

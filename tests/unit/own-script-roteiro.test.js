// "Já tenho o roteiro", Task 2: o roteiro segue os blocos da pessoa, não o caminho.
import { describe, expect, it } from 'vitest';
import { buildPresentationPlanPrompt, PRESENTATION_PLAN_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';
import { buildPresentationRoadmapPrompt } from '../../src/utils/presentation-roadmap.js';
import { generatePresentationPlan } from '../../src/utils/presentation-planning.js';
import { presentationOwnScript } from '../../src/utils/own-script.js';

const SRC = [{ id: 'brief', text: 'O software está construído. A assinatura ainda está em estudo. O piloto pago será a próxima validação.' }];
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
const scriptOf = n => presentationOwnScript({ content: Array.from({ length: n }, (_, i) => `Slide ${i + 1}\nTexto ${i + 1}.`).join('\n\n') });
const script6 = scriptOf(6);
const script3 = scriptOf(3);

describe('roteiro próprio: pedido do roteiro', () => {
  it('com roteiro próprio o pedido segue os blocos e não o caminho', () => {
    const prompt = buildPresentationPlanPrompt({ brief: 'Pitch', sources: SRC, count: 6, presentationPath: 'pitch', ownScript: script6 });
    expect(prompt).toContain('ROTEIRO ENTREGUE PELA PESSOA');
    expect(prompt).toContain('BLOCO 6');
    expect(prompt).toContain('Quantidade EXATA: 6 slides');
    expect(prompt).not.toContain(buildPresentationRoadmapPrompt('pitch', 6, { keyMessageLimit: 160 }));
    expect(prompt).not.toContain('INTENÇÃO DE ');
  });

  it('a quantidade vem dos blocos', () => {
    expect(buildPresentationPlanPrompt({ brief: 'Pitch', sources: SRC, count: 12, ownScript: script3 })).toContain('Quantidade EXATA: 3 slides');
  });

  it('sem roteiro próprio o pedido é idêntico ao de hoje', () => {
    const input = { brief: 'Pitch', sources: SRC, count: 6, presentationPath: 'pitch' };
    expect(buildPresentationPlanPrompt({ ...input, ownScript: null })).toBe(buildPresentationPlanPrompt(input));
    expect(buildPresentationPlanPrompt({ ...input, freeDesign: true, ownScript: null })).toBe(buildPresentationPlanPrompt({ ...input, freeDesign: true }));
  });

  it('roteiro de 3 blocos é aceito', async () => {
    const prompts = [];
    const ai = async prompt => { prompts.push(prompt); return planWithCount(3); };
    const { plan } = await generatePresentationPlan({ brief: 'Pitch', sources: SRC, count: 3, ownScript: script3 }, ai);
    expect(plan.slides).toHaveLength(3);
    expect(prompts[0]).toContain('BLOCO 3\nTexto 3.');
  });
});

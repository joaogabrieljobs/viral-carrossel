// Reteste 21d1877 (04/12), M13: carrossel com imagens falhou 1 vez na etapa 1
// de 3 com "Formato de resposta inválido. Tente novamente."; as outras 2
// criações com as mesmas escolhas passaram. O erro vem de extractJSON no
// cliente de IA e subia direto até a tela. Aceite: uma resposta fora do formato
// na redação tenta de novo sozinha, com a regra do formato, antes do erro.
import { describe, expect, it, vi } from 'vitest';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { extractJSON } from '../../src/utils/parsers.js';
import { ownScriptFromText } from '../../src/utils/own-script.js';

const card = (title, extra = {}) => ({ title, subtitle: `${title}: apoio do card.`, imageQuery: `photo of ${title}`, ...extra });
const deck = () => ({ caption: 'Legenda.', slides: [card('Oficina de cerâmica'), card('Primeiro encontro'), card('Segundo encontro'), card('Terceiro encontro'), card('Inscrição aberta')] });
const INVALID = 'Claro! Aqui está o carrossel pedido, com 5 cards sobre a oficina.';

/** Cliente simulado com o mesmo parser do cliente real (parseStructuredText → extractJSON). */
function textClient(responses) {
  const queue = [...responses];
  return vi.fn(async (_prompt, options = {}) => {
    const next = queue.length > 1 ? queue.shift() : queue[0];
    const raw = typeof next === 'function' ? next(_prompt) : next;
    return options.json ? extractJSON(raw) : raw;
  });
}

describe('M13: resposta fora do formato na redação do carrossel', () => {
  it('estilo fixo: a 1ª resposta sem JSON tenta de novo com a regra do formato e a geração conclui', async () => {
    const ai = textClient([INVALID, JSON.stringify(deck()), JSON.stringify({ edits: [] })]);
    const output = await generateReviewedCarousel({ prompt: 'Oficina de cerâmica da Lu', config: { count: 5, presetId: 'livre', densityId: '1_3', narrativeMode: 'editorial' } }, ai);
    expect(output.result.slides).toHaveLength(5);
    expect(output.result.slides[0].title).toBe('Oficina de cerâmica');
    expect(ai.mock.calls[1][0]).toContain('FORMATO DA RESPOSTA');
    expect(ai.mock.calls[1][0]).toContain(ai.mock.calls[0][0]);
  });

  it('Livre social com imagens: o mesmo', async () => {
    const ai = textClient([INVALID, JSON.stringify({ deckDesign: {}, visualDirection: {}, ...deck() }), JSON.stringify({ edits: [] })]);
    const output = await generateReviewedCarousel({ prompt: 'Oficina', config: { count: 5, presetId: 'livre', densityId: '1_1', narrativeMode: 'editorial' }, socialFree: { formato: 'carrossel' } }, ai);
    expect(output.result.slides).toHaveLength(5);
  });

  it('roteiro próprio: a resposta fora do formato também ganha a nova tentativa', async () => {
    const blocks = ['Título: Oficina de cerâmica\nQuatro encontros.', 'Título: Turmas\nTerças 19h ou sábados 9h.', 'Título: Inscrição\nPelo WhatsApp.'];
    const script = ownScriptFromText({ content: blocks.map((text, i) => `Card ${i + 1}\n${text}`).join('\n\n') });
    const literal = { caption: '', slides: blocks.map(text => { const [first, ...rest] = text.split('\n'); return { title: first.replace(/^Título: /, ''), subtitle: rest.join('\n'), bodyAfterImage: '', imageQuery: 'pottery class', presentationBlocks: [] }; }) };
    const ai = textClient([INVALID, JSON.stringify(literal)]);
    const output = await generateReviewedCarousel({ prompt: 'PEDIDO', config: { count: 3, presetId: 'livre', densityId: '1_3', narrativeMode: 'none', ownScript: script, explicitCardScript: script, factualSource: blocks.join('\n') } }, ai);
    expect(output.result.slides.map(slide => slide.title)).toEqual(['Oficina de cerâmica', 'Turmas', 'Inscrição']);
    expect(ai.mock.calls[1][0]).toContain('NOVA TENTATIVA');
  });

  it('duas respostas fora do formato: o erro aparece, sem laço infinito', async () => {
    const ai = textClient([INVALID]);
    await expect(generateReviewedCarousel({ prompt: 'Tema', config: { count: 5, presetId: 'livre', densityId: '1_3', narrativeMode: 'editorial' } }, ai))
      .rejects.toThrow('Formato de resposta inválido');
    expect(ai).toHaveBeenCalledTimes(2);
  });
});

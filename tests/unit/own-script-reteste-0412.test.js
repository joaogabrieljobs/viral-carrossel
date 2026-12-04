// Reteste 04/12 (21d1877), "Já tenho o roteiro": carrossel da oficina de
// cerâmica (projeto E, blocos "---") e deck do Café Ladeira. Cada bloco abaixo
// reproduz um defeito do relatório; a regra corrigida vale para todo roteiro.
import { describe, expect, it, vi } from 'vitest';
import { auditOwnScriptFidelity, ownScriptFromText, ownScriptKeepsUnits } from '../../src/utils/own-script.js';
import { buildOwnScriptCarouselRule, composeOwnScriptCard, fitOwnScriptCard } from '../../src/utils/own-script-carousel.js';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';

// Roteiro do projeto E como a pessoa colou (blocos separados por "---").
const CONTEXTO = 'Oficina de cerâmica da Lu, pra mandar pros alunos novos';
const CITACAO = '"Eu achava que não tinha jeito pra isso. Saí com seis canecas."\nAna, aluna de março';
const ENCONTROS = 'Encontro 1 modelagem à mão\nEncontro 2 torno\nEncontro 3 acabamento e engobe\nEncontro 4 queima e esmalte';
const CARDS_E = [
  'Bem-vinda à Oficina da Lu! aqui você aprende a fazer sua primeira peça em 4 encontros',
  'O que você vai precisar\navental, toalha velha, unha curta\n(a argila e o forno são por nossa conta)',
  ENCONTROS,
  CITACAO,
  'turmas: terças 19h ou sábados 9h\nvalor: R$ 480 os 4 encontros, material incluso\n8 alunos por turma no máximo',
  'Inscrição pelo whats (79) 99999-0000',
];
const scriptOf = blocks => ownScriptFromText({ content: blocks.join('\n---\n') });
const carouselConfig = (blocks, overrides = {}) => {
  const own = scriptOf(blocks);
  return { count: blocks.length, presetId: 'livre', densityId: '1_2', narrativeMode: 'none', ownScript: own, explicitCardScript: own, factualSource: blocks.join('\n'), ...overrides };
};
const card = (title, subtitle = '') => ({ title, subtitle, bodyAfterImage: '', imageQuery: '', eyebrow: '', avoid: [], scene: null,
  design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: [], icons: [] }, presentationBlocks: [] });
const literal = text => { const [first, ...rest] = text.split('\n'); return card(first, rest.join('\n')); };
const SENTENCE_END = /[.!?…]["”»')\]]*$/u;

describe('M5: citação do carrossel nunca é partida no meio', () => {
  const quote = CITACAO.split('\n')[0];

  it('título acima do limite de palavras: a citação fica inteira no título e a autora no apoio', () => {
    const fitted = fitOwnScriptCard({ title: quote, subtitle: 'Ana, aluna de março', bodyAfterImage: '' }, { densityId: '1_2', bodyAllowed: false });
    // Hoje: o título termina em "Saí com" e "seis canecas." desce para o apoio.
    expect(fitted.title.endsWith('Saí com')).toBe(false);
    expect(fitted.title).toBe(quote);
    expect(fitted.subtitle).toBe('Ana, aluna de março');
    expect(auditOwnScriptFidelity(fitted, CITACAO).ok).toBe(true);
    expect(ownScriptKeepsUnits(fitted, CITACAO)).toBe(true);
  });

  it('montagem em código do mesmo bloco: frase inteira no título', () => {
    const composed = composeOwnScriptCard({ imageQuery: '' }, CITACAO, { densityId: '1_2' });
    expect(composed.title).toBe(quote);
    expect(composed.subtitle).toBe('Ana, aluna de março');
  });

  it('frases sem aspas: o título termina em fim de frase, nunca no meio', () => {
    const text = 'Eu achava que não tinha jeito pra isso. Saí da oficina com seis canecas prontas e muita vontade de voltar.';
    const fitted = fitOwnScriptCard({ title: text, subtitle: '', bodyAfterImage: '' }, { densityId: '1_2', bodyAllowed: false });
    expect(fitted.title).toBe('Eu achava que não tinha jeito pra isso.');
    expect(fitted.title).toMatch(SENTENCE_END);
    expect(ownScriptKeepsUnits(fitted, text)).toBe(true);
  });

  it('geração: a redação que parte a citação é remontada em código, com a frase inteira', async () => {
    const split = CARDS_E.map((text, index) => (index === 3 ? card('"Eu achava que não tinha jeito pra isso. Saí com', 'seis canecas."\nAna, aluna de março') : literal(text)));
    const ai = vi.fn().mockResolvedValue({ caption: 'Legenda.', slides: split });
    const output = await generateReviewedCarousel({ prompt: 'PEDIDO', config: carouselConfig(CARDS_E) }, ai);
    const quoteCard = output.result.slides[3];
    expect(quoteCard.title).toBe(quote);
    expect(quoteCard.subtitle).toBe('Ana, aluna de março');
    expect(output.ownScriptReport.composedInCode).toContain(3);
  });
});

describe('M11: itens paralelos ficam no mesmo nível', () => {
  const items = ENCONTROS.split('\n');

  it('montagem em código: os 4 encontros ficam juntos no apoio, nenhum vira título sozinho', () => {
    const composed = composeOwnScriptCard({ imageQuery: '' }, ENCONTROS, { densityId: '1_2' });
    // Hoje: "Encontro 1 modelagem à mão" vira título e os outros três, apoio.
    expect(composed.title).toBe('');
    expect(composed.subtitle).toBe(ENCONTROS);
    expect(composed.speakerNotes).toBe('');
    expect(auditOwnScriptFidelity(composed, ENCONTROS).ok).toBe(true);
  });

  it('geração: a redação que põe só o primeiro encontro no título é remontada com os 4 no mesmo nível', async () => {
    const promoted = CARDS_E.map((text, index) => (index === 2 ? card('**Encontro 1** modelagem à mão', items.slice(1).join('\n')) : literal(text)));
    const ai = vi.fn().mockResolvedValue({ caption: 'Legenda.', slides: promoted });
    const output = await generateReviewedCarousel({ prompt: 'PEDIDO', config: carouselConfig(CARDS_E) }, ai);
    const list = output.result.slides[2];
    const level = field => items.filter(item => String(list[field]).replace(/\*\*/g, '').includes(item)).length;
    expect([level('title'), level('subtitle')]).toEqual([0, 4]);
    expect(output.ownScriptReport.movedToCaption).not.toContain(2);
  });

  it('o título com a linha que abre a lista continua valendo (a lista não começa nele)', () => {
    const block = `Como são os encontros\n${ENCONTROS}`;
    const composed = composeOwnScriptCard({ imageQuery: '' }, block, { densityId: '1_1' });
    expect(composed.title).toBe('Como são os encontros');
    expect(composed.subtitle).toBe(ENCONTROS);
  });
});

describe('M16: a linha de contexto antes do primeiro "---" não vira card', () => {
  it('linha de contexto em parágrafo próprio, antes do texto do card 1: vira contexto do roteiro', () => {
    const script = ownScriptFromText({ content: `${CONTEXTO}\n\n${CARDS_E.join('\n---\n')}` });
    // Hoje: o card 1 começa por "Oficina de cerâmica da Lu, pra mandar pros alunos novos".
    expect(script.preamble).toBe(CONTEXTO);
    expect(script.count).toBe(6);
    expect(script.blocks[0].text).toBe(CARDS_E[0]);
    const rule = buildOwnScriptCarouselRule(script);
    expect(rule).toContain(`CONTEXTO ANTES DO ROTEIRO (não é texto de card):\n${CONTEXTO}`);
    expect(rule).not.toContain(`BLOCO 1\n${CONTEXTO}`);
  });

  it('frase de instrução sozinha antes do primeiro "---" (com ou sem linha em branco) não conta como card', () => {
    const alone = ownScriptFromText({ content: `Carrossel pra mandar pros alunos novos.\n---\n${CARDS_E.join('\n---\n')}` });
    expect(alone).toMatchObject({ count: 6, preamble: 'Carrossel pra mandar pros alunos novos.' });
    const glued = ownScriptFromText({ content: `${CONTEXTO}\n${CARDS_E.join('\n---\n')}` });
    expect(glued).toMatchObject({ count: 6, preamble: CONTEXTO });
    expect(glued.blocks[0].text).toBe(CARDS_E[0]);
  });

  it('primeira linha que é texto de card (sem instrução sobre a peça) continua sendo o card 1', () => {
    const cover = ownScriptFromText({ content: `Sua primeira peça em 4 encontros\n---\n${CARDS_E.slice(1).join('\n---\n')}` });
    expect(cover).toMatchObject({ count: 6, preamble: '' });
    expect(cover.blocks[0].text).toBe('Sua primeira peça em 4 encontros');
    // Duas frases não são uma linha de contexto.
    const two = ownScriptFromText({ content: `Carrossel novo. Ele mostra a oficina.\n---\n${CARDS_E.slice(1).join('\n---\n')}` });
    expect(two.preamble).toBe('');
    // Sem blocos suficientes depois da linha, nada muda.
    expect(ownScriptFromText({ content: 'Carrossel pra mandar pros alunos.\n---\nSó um card.' })).toMatchObject({ count: 2, preamble: '' });
  });
});

// Reteste 04/12 (21d1877), "Já tenho o roteiro": carrossel da oficina de
// cerâmica (projeto E, blocos "---") e deck do Café Ladeira. Cada bloco abaixo
// reproduz um defeito do relatório; a regra corrigida vale para todo roteiro.
import { describe, expect, it, vi } from 'vitest';
import { auditOwnScriptFidelity, buildOwnScriptWritingRule, composeOwnScriptSlide, ownScriptBlockMissesItems, ownScriptBlockStructure, ownScriptFromText, ownScriptHiddenText, ownScriptKeepsUnits } from '../../src/utils/own-script.js';
import { normalizePresentationBlocks } from '../../src/utils/presentation-quality.js';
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

// Deck do Café Ladeira (10 slides): slide 4 com 5 linhas e slide 6 com a comparação.
const NUMEROS = 'Os números de 2025\nFaturamento: R$ 1,2 milhão\nMargem: 18%\nClientes que voltam toda semana: 64%\nAvaliação no Google: 4,9 com 1.840 notas\n1º lugar no bairro em café da manhã';

describe('M8: o quadro de números leva as 5 linhas do slide 4', () => {
  it('os 4 números continuam iguais e o 5º entra no mesmo quadro, com o número no valor', () => {
    const found = ownScriptBlockStructure(NUMEROS);
    // Hoje: 4 itens no quadro e "1º lugar no bairro em café da manhã" fora dele.
    expect(found.block.type).toBe('metrics');
    expect(found.block.items).toHaveLength(5);
    expect(found.block.items.slice(0, 4)).toEqual([
      { label: 'Faturamento', value: 'R$ 1,2 milhão', detail: '' },
      { label: 'Margem', value: '18%', detail: '' },
      { label: 'Clientes que voltam toda semana', value: '64%', detail: '' },
      { label: 'Avaliação no Google', value: '4,9 com 1.840 notas', detail: '' },
    ]);
    expect(found.block.items[4]).toEqual({ label: 'lugar no bairro em café da manhã', value: '1º', detail: '' });
  });

  it('slide montado: título, quadro com 5 itens, nada solto no apoio nem nas notas', () => {
    const slide = composeOwnScriptSlide(NUMEROS, {}, { blocks: true });
    expect(slide.title).toBe('Os números de 2025');
    expect(slide.subtitle).toBe('');
    expect(slide.presentationBlocks[0].items).toHaveLength(5);
    expect(auditOwnScriptFidelity(slide, NUMEROS).ok).toBe(true);
    expect(ownScriptHiddenText(slide, NUMEROS)).toBe('');
    // O bloco de 5 números é válido no contrato do quadro.
    expect(normalizePresentationBlocks(slide.presentationBlocks)).toHaveLength(1);
  });

  it('redação com 4 números no quadro e o 5º no apoio é remontada; o pedido manda os 5 no quadro', () => {
    const made = composeOwnScriptSlide(NUMEROS, {}, { blocks: true });
    const four = { ...made, subtitle: '1º lugar no bairro em café da manhã', presentationBlocks: [{ ...made.presentationBlocks[0], items: made.presentationBlocks[0].items.slice(0, 4) }] };
    expect(ownScriptBlockMissesItems(four, NUMEROS)).toBe(true);
    expect(ownScriptBlockMissesItems(made, NUMEROS)).toBe(false);
    expect(buildOwnScriptWritingRule({ blocks: [{ number: 1, text: NUMEROS }] }, [1])).toContain('Nenhuma linha dessas fica fora do quadro.');
  });

  it('linha comum sem número ao lado dos pares continua fora do quadro', () => {
    const found = ownScriptBlockStructure('Faturamento: R$ 1,2 milhão\nMargem: 18%\nObrigado a toda a equipe');
    expect(found.block.items).toHaveLength(2);
  });
});

const LOJAS = 'Loja atual e loja nova\nLoja atual: 40 lugares, só manhã e tarde, 6 pessoas na equipe.\nLoja nova: 70 lugares, manhã, almoço e tarde, 11 pessoas na equipe.';

describe('M6: comparação "Rótulo: valor" de 2 linhas paralelas vira quadro de comparação', () => {
  it('os valores passam de 48 caracteres (limite do valor no quadro de números): vira tabela de duas colunas com as mesmas palavras', () => {
    // "40 lugares, só manhã e tarde, 6 pessoas na equipe." tem 51 caracteres.
    const found = ownScriptBlockStructure(LOJAS);
    // Hoje: nenhum quadro, e o slide sai como parágrafo.
    expect(found?.block).toEqual({ type: 'comparison', headers: ['Loja atual', 'Loja nova'],
      rows: [['40 lugares, só manhã e tarde, 6 pessoas na equipe.', '70 lugares, manhã, almoço e tarde, 11 pessoas na equipe.']] });
  });

  it('slide montado: título, quadro e nada solto no apoio nem nas notas; o parágrafo da redação é remontado', () => {
    const slide = composeOwnScriptSlide(LOJAS, {}, { blocks: true });
    expect(slide).toMatchObject({ title: 'Loja atual e loja nova', subtitle: '' });
    expect(slide.presentationBlocks[0].type).toBe('comparison');
    expect(auditOwnScriptFidelity(slide, LOJAS).ok).toBe(true);
    expect(ownScriptHiddenText(slide, LOJAS)).toBe('');
    const paragraph = { title: 'Loja atual e loja nova', subtitle: LOJAS.split('\n').slice(1).join('\n'), presentationBlocks: [] };
    expect(ownScriptBlockMissesItems(paragraph, LOJAS)).toBe(true);
    expect(buildOwnScriptWritingRule({ blocks: [{ number: 1, text: LOJAS }] }, [1])).toContain('viram comparison');
  });

  it('rótulos sem paralelo ou numerados ("Tela 1:", "Tela 2:") não viram comparação', () => {
    expect(ownScriptBlockStructure('Quem somos\nTela 1: o cardápio do dia aparece no app.\nTela 2: o pedido chega pronto no balcão.')).toBeNull();
    expect(ownScriptBlockStructure('Missão: servir café honesto a quem passa pela ladeira.\nHorário: das sete da manhã às sete da noite, todos os dias.')).toBeNull();
  });
});

describe('M15: o passo Conteúdo reconhece roteiro sem marcação', () => {
  it('parágrafos curtos sem "Card N" nem "---" parecem roteiro; marcado, texto corrido ou longo, não', async () => {
    const { ownScriptLooksUnmarked } = await import('../../src/utils/own-script.js');
    const unmarked = CARDS_E.join('\n\n');
    expect(ownScriptLooksUnmarked({ content: unmarked })).toBe(true);
    expect(ownScriptLooksUnmarked({ content: CARDS_E.join('\n---\n') })).toBe(false);
    expect(ownScriptLooksUnmarked({ content: 'Um parágrafo só de material.' })).toBe(false);
    expect(ownScriptLooksUnmarked({ content: Array.from({ length: 4 }, () => 'Frase longa de artigo. '.repeat(20)).join('\n\n') })).toBe(false);
  });
});

// Reteste real 04/12 (moont.ai, 4c1e180): no roteiro da Ingrid a autora vem na
// mesma linha da citação, sem travessão. A redação devolveu a linha inteira no
// título e o encaixe cortou na primeira frase, dentro das aspas:
// título '"Eu achava que não tinha jeito pra isso.' e apoio 'Saí com seis
// canecas." Ana, aluna de março'.
describe('M5 (real): citação com autoria na mesma linha', () => {
  const line = '"Eu achava que não tinha jeito pra isso. Saí com seis canecas." Ana, aluna de março';
  const quote = '"Eu achava que não tinha jeito pra isso. Saí com seis canecas."';

  it('a citação fica inteira no título e a autora abre o apoio', () => {
    const fitted = fitOwnScriptCard({ title: line, subtitle: '', bodyAfterImage: '' }, { densityId: '1_2', bodyAllowed: false });
    expect(fitted.title).toBe(quote);
    expect(fitted.subtitle).toBe('Ana, aluna de março');
    expect(ownScriptKeepsUnits(fitted, line)).toBe(true);
  });

  it('com travessão também', () => {
    const fitted = fitOwnScriptCard({ title: `${quote} — Ana, aluna de março`, subtitle: '', bodyAfterImage: '' }, { densityId: '1_2', bodyAllowed: false });
    expect(fitted.title).toBe(quote);
    expect(fitted.subtitle).toBe('Ana, aluna de março');
  });

  it('nenhum corte de título fica dentro de aspas abertas', () => {
    const text = 'Ela disse: "Eu achava que não tinha jeito pra isso. Saí com seis canecas." E voltou na semana seguinte com duas amigas da escola.';
    const fitted = fitOwnScriptCard({ title: text, subtitle: '', bodyAfterImage: '' }, { densityId: '1_2', bodyAllowed: false });
    const open = (fitted.title.match(/["“”]/g) || []).length;
    expect(open % 2, `título: ${fitted.title}`).toBe(0);
  });
});

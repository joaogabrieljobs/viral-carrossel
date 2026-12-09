import { describe, expect, it, vi } from 'vitest';
import {
  auditOwnScriptFidelity, composeOwnScriptSlide, evenOwnScriptSteps, ownScriptBlockStructure, ownScriptFromText, ownScriptTopicPaste, withOwnScriptNotes,
} from '../../src/utils/own-script.js';
import { generatePresentationPlan } from '../../src/utils/presentation-planning.js';
import { PRESENTATION_PLAN_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';
import { comparisonSizeProblem, normalizePresentationBlocks } from '../../src/utils/presentation-quality.js';
import { validateContentPatch } from '../../shared/content-patch.js';
import { applySlideChatEdits } from '../../src/utils/slide-chat.js';

// Defeitos de 09/12 (relatório "Moont-defeitos-pitch-0912"), grupo A: roteiro.

const SCRIPT_8 = Array.from({ length: 8 }, (_, i) => `Slide ${i + 1}\nTítulo: Parte ${i + 1} do pitch\nA frase ${i + 1} explica por que o mercado ${i + 1} cresce todo ano.`).join('\n\n');

const paraphrasedPlan = count => ({
  schemaVersion: 1, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION,
  objective: 'Apresentar o pitch', audience: 'Investidores', thesis: 'O mercado cresce.',
  // A IA parafraseou: nenhuma destas citações está literal no material.
  evidence: Array.from({ length: count }, (_, i) => ({ id: `e${i + 1}`, status: 'fact', sourceId: 'material', quote: `O mercado número ${i + 1} cresce bastante a cada ano`, claim: 'Mercado cresce.' })),
  gaps: [],
  slides: Array.from({ length: count }, (_, i) => ({
    index: i + 1, visualRole: i === 0 ? 'cover' : i === count - 1 ? 'closing' : 'content', purpose: 'other',
    question: `Pergunta ${i + 1}?`, keyMessage: `Mensagem ${i + 1}.`, evidenceIds: [`e${i + 1}`], imageBrief: '',
  })),
});

describe('item 1: roteiro próprio não para em quote_not_found', () => {
  it('8 blocos colados sem mudança geram as 8 posições na primeira tentativa, mesmo com citação parafraseada', async () => {
    const script = ownScriptFromText({ content: SCRIPT_8 });
    expect(script.count).toBe(8);
    const callAI = vi.fn().mockResolvedValue(paraphrasedPlan(8));
    const result = await generatePresentationPlan({
      brief: 'Pitch', sources: [{ id: 'material', text: SCRIPT_8 }], count: 8, presentationPath: 'auto', ownScript: script,
    }, callAI);
    expect(result.attempts).toBe(1);
    expect(callAI).toHaveBeenCalledTimes(1);
    expect(result.plan.slides).toHaveLength(8);
    // A evidência é o próprio bloco: citação literal do material, uma por posição.
    result.plan.slides.forEach((slide, index) => {
      expect(slide.evidenceIds).toHaveLength(1);
      const item = result.plan.evidence.find(entry => entry.id === slide.evidenceIds[0]);
      expect(item.sourceId).toBe('material');
      expect(SCRIPT_8).toContain(item.quote);
      expect(item.quote).toContain(`${index + 1}`);
    });
  });

  it('roteiro que não está nas fontes vira a própria fonte, sem reprovar o plano', async () => {
    const script = ownScriptFromText({ content: SCRIPT_8 });
    const callAI = vi.fn().mockResolvedValue(paraphrasedPlan(8));
    const result = await generatePresentationPlan({ brief: 'Pitch', sources: [{ id: 'request', text: 'Pedido curto.' }], count: 8, ownScript: script }, callAI);
    expect(result.attempts).toBe(1);
    expect(result.plan.evidence.every(item => item.status === 'fact' && item.quote)).toBe(true);
  });

  it('o pedido do roteiro não pede mais citação literal à IA', async () => {
    const script = ownScriptFromText({ content: SCRIPT_8 });
    const callAI = vi.fn().mockResolvedValue(paraphrasedPlan(8));
    await generatePresentationPlan({ brief: 'Pitch', sources: [{ id: 'material', text: SCRIPT_8 }], count: 8, ownScript: script }, callAI);
    expect(callAI.mock.calls[0][0]).toContain('o Moont monta a evidência');
  });
});

const TABLE_BLOCK = [
  'Benchmark de valuation',
  '| Empresa | País | Capital captado | Avaliação | Múltiplo de receita (conta nossa) |',
  '|---|---|---|---|---|',
  '| Higgsfield | EUA | US$ 50 mi | US$ 1 bi | 20x |',
  '| Runway | EUA | US$ 500 mi | US$ 3 bi | 30x |',
  '| Kling | China | interno | n/d | n/d |',
  '| MUSA | Brasil | R$ 2 mi | R$ 20 mi | 10x |',
].join('\n');

describe('item 5: tabela em markdown vira quadro', () => {
  it('cabeçalho, linha |---| e linhas de dados viram comparison com 5 colunas e 4 linhas', () => {
    const found = ownScriptBlockStructure(TABLE_BLOCK);
    expect(found.block.type).toBe('comparison');
    expect(found.block.headers).toEqual(['Empresa', 'País', 'Capital captado', 'Avaliação', 'Múltiplo de receita (conta nossa)']);
    expect(found.block.rows).toHaveLength(4);
    expect(found.block.rows[0]).toEqual(['Higgsfield', 'EUA', 'US$ 50 mi', 'US$ 1 bi', '20x']);
  });

  it('no slide montado em código não há "|" e os dados não vão para as notas', () => {
    const slide = composeOwnScriptSlide(TABLE_BLOCK, { title: { maxChars: 60 }, subtitle: { maxChars: 180, maxLines: 3 } }, { blocks: true });
    expect(slide.title).toBe('Benchmark de valuation');
    expect(slide.presentationBlocks[0].type).toBe('comparison');
    expect([slide.title, slide.subtitle, slide.bodyAfterImage].join('\n')).not.toContain('|');
    expect(slide.speakerNotes).toBe('');
    const noted = withOwnScriptNotes(slide, TABLE_BLOCK);
    expect(noted.speakerNotes).toBe('');
    expect(auditOwnScriptFidelity(slide, TABLE_BLOCK).ok).toBe(true);
  });

  it('tabela maior que o quadro fica como texto, sem "|" e sem a linha |---|', () => {
    const big = `Tabela\n| A | B |\n|---|---|\n${Array.from({ length: 7 }, (_, i) => `| x${i} | y${i} |`).join('\n')}`;
    const slide = composeOwnScriptSlide(big, { subtitle: { maxChars: 400, maxLines: 12 } }, { blocks: true });
    expect(slide.presentationBlocks).toEqual([]);
    expect(slide.subtitle).not.toMatch(/[|]|---/u);
    expect(slide.subtitle.split('\n')[1]).toBe('x0 · y0');
  });

  it('tabela de 2 colunas sem pipes nas pontas também vale', () => {
    const found = ownScriptBlockStructure('Plano | Preço\n--- | ---\nBásico | R$ 10\nPro | R$ 30');
    expect(found.block).toMatchObject({ type: 'comparison', headers: ['Plano', 'Preço'], rows: [['Básico', 'R$ 10'], ['Pro', 'R$ 30']] });
  });
});

describe('item 6: marcação de markdown sai do título e do apoio', () => {
  it('"## Mercado" vira "Mercado" e ** nas pontas some', () => {
    const script = ownScriptFromText({ content: 'Slide 1\n## Mercado\n**Um texto em destaque.**\n\nSlide 2\n**Título:** Fecho\n### Última frase com **meio em negrito**.' });
    expect(script.blocks[0].text).toBe('Mercado\nUm texto em destaque.');
    expect(script.blocks[1].text).toBe('Título: Fecho\nÚltima frase com **meio em negrito**.');
    const slide = composeOwnScriptSlide(script.blocks[0].text, {}, { blocks: true });
    expect(slide.title).toBe('Mercado');
  });

  it('hashtag sem espaço fica', () => {
    const script = ownScriptFromText({ content: 'Slide 1\n#marketing no topo\n\nSlide 2\nFim.' });
    expect(script.blocks[0].text).toBe('#marketing no topo');
  });
});

describe('item 7: roteiro colado no tema vai inteiro para o Texto de apoio', () => {
  const long = Array.from({ length: 8 }, (_, i) => `Slide ${i + 1}\n${'Uma frase longa do roteiro com bastante texto. '.repeat(15)}`).join('\n\n');
  it('com 2 ou mais blocos, move o texto inteiro', () => {
    expect(long.length).toBeGreaterThan(5000);
    const moved = ownScriptTopicPaste(long, '', { topicLimit: 1500, contentLimit: 20000 });
    expect(moved.moved).toBe(true);
    expect(moved.topic).toBe('');
    expect(moved.content).toBe(long);
    expect(ownScriptFromText({ content: moved.content }).count).toBe(8);
  });
  it('junta ao texto de apoio que já existe', () => {
    const moved = ownScriptTopicPaste(long, 'Contexto da empresa.', { topicLimit: 1500, contentLimit: 20000 });
    expect(moved.content).toBe(`Contexto da empresa.\n\n${long}`);
  });
  it('texto longo sem blocos não é movido', () => {
    expect(ownScriptTopicPaste('a '.repeat(1000), '', { topicLimit: 1500, contentLimit: 20000 }).moved).toBe(false);
  });
  it('texto dentro do limite não é movido', () => {
    expect(ownScriptTopicPaste('Slide 1\nA\n\nSlide 2\nB', '', { topicLimit: 1500, contentLimit: 20000 }).moved).toBe(false);
  });
});

describe('item 8: itens do mesmo formato com o mesmo peso', () => {
  it('4 itens "Frase. Outra frase." saem iguais: título e explicação', () => {
    const block = [
      'Como vamos conquistar uma fatia',
      '1. Entrar pela guarda compartilhada. É um nicho com dor clara, tema público desde a nova lei e que traz dois usuários por pet.',
      '2. Ficar pela rotina e pela saúde. Depois que o histórico do pet está no Louu, sair custa caro.',
      '3. Monetizar pela rede de parceiros. Levando o tutor organizado até clínicas e pet shops, com comissão por indicação e venda.',
      '4. Crescer pela comunidade. Porque tutor recomenda para tutor.',
    ].join('\n');
    const { block: steps } = ownScriptBlockStructure(block);
    expect(steps.type).toBe('steps');
    expect(steps.items.map(item => item.title)).toEqual([
      'Entrar pela guarda compartilhada.', 'Ficar pela rotina e pela saúde.', 'Monetizar pela rede de parceiros.', 'Crescer pela comunidade.',
    ]);
    expect(steps.items.every(item => item.body)).toBe(true);
  });
  it('etapas montadas pela redação com pesos diferentes ficam iguais', () => {
    const slide = { presentationBlocks: [{ type: 'steps', items: [
      { title: 'Entrar pela guarda.', body: 'Nicho com dor clara.' },
      { title: 'Ficar pela rotina. Sair custa caro.', body: '' },
    ] }] };
    expect(evenOwnScriptSteps(slide).presentationBlocks[0].items[1]).toEqual({ title: 'Ficar pela rotina.', body: 'Sair custa caro.' });
  });
  it('item de uma frase só continua título inteiro', () => {
    const { block: steps } = ownScriptBlockStructure('1. Abrir a loja\n2. Vender mais');
    expect(steps.items).toEqual([{ title: 'Abrir a loja', body: '' }, { title: 'Vender mais', body: '' }]);
  });
});

describe('item 9: campo de notas no roteiro', () => {
  it.each(['Notas', 'Nota', 'Notas do apresentador', '**Notas:**'])('"%s:" vai para as notas, fora do texto visível', (label) => {
    const head = label.endsWith(':**') ? label : `${label}:`;
    const script = ownScriptFromText({ content: `Slide 1\nTítulo: Abertura\nO texto do slide.\n${head} Falar devagar e citar o caso.\n\nSlide 2\nFecho.` });
    expect(script.blocks[0].text).toBe('Título: Abertura\nO texto do slide.');
    expect(script.blocks[0].notes).toBe('Falar devagar e citar o caso.');
    const slide = composeOwnScriptSlide(script.blocks[0].text, {}, { blocks: true });
    expect(auditOwnScriptFidelity(slide, script.blocks[0].text).ok).toBe(true);
    const noted = withOwnScriptNotes(slide, script.blocks[0].text, script.blocks[0].notes);
    expect(noted.speakerNotes).toBe('Falar devagar e citar o caso.');
    expect([noted.title, noted.subtitle].join(' ')).not.toContain('devagar');
    // "Trazer de volta para o slide" não traz a nota do apresentador.
    expect(noted.notesFromSlide).toEqual([]);
  });
  it('notas em várias linhas seguem até o fim do bloco', () => {
    const script = ownScriptFromText({ content: 'Slide 1\nAbertura.\nNotas:\nPrimeira lembrança.\nSegunda lembrança.\n\nSlide 2\nFecho.' });
    expect(script.blocks[0].text).toBe('Abertura.');
    expect(script.blocks[0].notes).toBe('Primeira lembrança.\nSegunda lembrança.');
  });
  it('bloco sem notas não ganha o campo', () => {
    const script = ownScriptFromText({ content: 'Slide 1\nA.\n\nSlide 2\nB.' });
    expect(script.blocks[0]).toEqual({ number: 1, text: 'A.' });
  });
});

describe('item 10: tabela larga não falha em silêncio', () => {
  const table = columns => ({ type: 'comparison', headers: Array.from({ length: columns }, (_, i) => `Coluna ${i + 1}`), rows: [Array.from({ length: columns }, (_, i) => `valor ${i + 1}`)] });
  it('o quadro aceita até 6 colunas', () => {
    expect(normalizePresentationBlocks([table(5)])).toHaveLength(1);
    expect(normalizePresentationBlocks([table(6)])).toHaveLength(1);
    expect(normalizePresentationBlocks([table(7)])).toEqual([]);
    expect(comparisonSizeProblem(table(5))).toBeNull();
    expect(comparisonSizeProblem(table(7))).toEqual({ kind: 'columns', count: 7, max: 6 });
  });
  it('o patch diz quantas colunas a tabela tem e quantas o quadro aceita', () => {
    expect(() => validateContentPatch({ slideEdits: [{ slideId: 's1', presentationBlocks: [table(7)] }] })).toThrow('a tabela tem 7 colunas, o quadro aceita até 6');
  });
  it('"Em tabela" com 7 colunas devolve o motivo', () => {
    const slides = [{ id: 's1', title: 'Valuation', subtitle: 'Coluna 1 valor 1', presentationBlocks: [] }];
    let error;
    try { applySlideChatEdits({ slides, edits: [{ slideId: 's1', presentationBlocks: [table(7)] }] }); } catch (caught) { error = caught; }
    expect(error).toMatchObject({ code: 'slide_chat_table_size', kind: 'columns', count: 7, max: 6 });
  });
  it('"Em tabela" com 5 colunas é aplicado', () => {
    const slides = [{ id: 's1', title: 'Valuation', subtitle: '', presentationBlocks: [] }];
    const out = applySlideChatEdits({ slides, edits: [{ slideId: 's1', presentationBlocks: [table(5)] }], factualSource: 'Coluna 1 Coluna 2 Coluna 3 Coluna 4 Coluna 5 valor 1 valor 2 valor 3 valor 4 valor 5' });
    expect(out.slides[0].presentationBlocks[0].headers).toHaveLength(5);
  });
});

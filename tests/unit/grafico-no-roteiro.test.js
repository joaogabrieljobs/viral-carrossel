// Gráfico sozinho na geração (02/12): o teste real com o relatório das salas
// não trouxe gráfico, porque o roteiro escolheu métricas e a redação deixou
// a tabela sem "chart". Agora o roteiro do Livre pede tabela para o mesmo
// indicador em categorias ou períodos, e a tabela gerada só de números ganha
// barras ou linha no código, sem chamada nova.
import { describe, expect, it, vi } from 'vitest';
import { generatedTableChart } from '../../src/utils/chart-data.js';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { PRESENTATION_PLAN_PROMPT_VERSION, buildFreeArtDirectionBlock, buildPresentationPlanPrompt } from '../../src/utils/presentation-plan.js';
import { buildPresentationBlocksPrompt } from '../../src/utils/presentation-quality.js';
import { SRC, planoV3 } from '../helpers/plano-v3.js';

const table = (headers, rows, extra = {}) => ({ type: 'comparison', headers, rows, ...extra });
const salas = (extra = {}) => table(['Sala', 'Agosto', 'Setembro'], [['Cedro', '60%', '75%'], ['Ipê', '50%', '55%'], ['Araucária', '30%', '25%']], extra);

describe('gráfico sozinho: qual tabela gerada vira gráfico', () => {
  it('categorias com números viram barras; 3 ou mais períodos viram linha', () => {
    expect(generatedTableChart(salas())).toBe('bar');
    expect(generatedTableChart(table(['Mês', 'Receita'], [['Jan/2026', 'R$ 10 mil'], ['Fev/2026', 'R$ 12 mil'], ['Mar/2026', 'R$ 15 mil']]))).toBe('line');
    expect(generatedTableChart(table(['Ano', 'Clientes'], [['2024', '120'], ['2025', '310'], ['2026', '500']]))).toBe('line');
    expect(generatedTableChart(table(['Trimestre', 'Vendas'], [['1º tri', '10'], ['2º tri', '12'], ['3º tri', '9']]))).toBe('line');
    expect(generatedTableChart(table(['Semana', 'Pedidos'], [['Semana 1', '40'], ['Semana 2', '52'], ['Semana 3', '61']]))).toBe('line');
    // Dois períodos só: barras (linha pede 3 pontos ou mais).
    expect(generatedTableChart(table(['Ano', 'Clientes'], [['2025', '310'], ['2026', '500']]))).toBe('bar');
  });

  it('na dúvida, tabela: texto, anos como valor, pares, gráfico já escolhido e unidade misturada', () => {
    expect(generatedTableChart(table(['Critério', 'A', 'B'], [['Preço', 'Alto', 'Baixo'], ['Prazo', '3 dias', '5 dias']]))).toBeNull();
    expect(generatedTableChart(table(['Empresa', 'Fundação'], [['A', '2019'], ['B', '2021']]))).toBeNull();
    expect(generatedTableChart(table(['Traço', 'Sem ser'], [['Brasileira', 'sem ser caricata'], ['Viva', 'sem ser ruidosa']], { variant: 'pairs' }))).toBeNull();
    expect(generatedTableChart(salas({ chart: 'donut' }))).toBeNull();
    expect(generatedTableChart(table(['Sala', 'Uso'], [['Cedro', '60%'], ['Ipê', '110 horas']]))).toBeNull();
    expect(generatedTableChart(table(['Sala', 'Uso'], [['Cedro', '60%']]))).toBeNull();
    expect(generatedTableChart({ type: 'metrics', items: [{ label: 'Ocupação', value: '51,7%' }] })).toBeNull();
  });

  it('"1.299" em inglês e "1,5" em português seguem o leitor do gráfico', () => {
    expect(generatedTableChart(table(['Plan', 'Price'], [['Basic', '$1,299'], ['Pro', '$2,499']]), { lang: 'en' })).toBe('bar');
    expect(generatedTableChart(table(['Linha', 'Tempo'], [['A', '1,5%'], ['B', '2,25%']]))).toBe('bar');
  });
});

describe('gráfico sozinho: pedidos à IA', () => {
  it('o roteiro do Livre manda o mesmo indicador em categorias ou períodos para a tabela', () => {
    const block = buildFreeArtDirectionBlock();
    expect(block).toMatch(/mesmo indicador em 2 a 5 categorias ou períodos[^\n]*block comparison[^\n]*o app desenha o gráfico/);
    expect(block).toMatch(/metrics fica para indicadores diferentes entre si/);
    expect(buildPresentationPlanPrompt({ freeDesign: true, count: 8 })).toContain('o app desenha o gráfico');
    // Os estilos fixos não têm o campo block no roteiro: o pedido deles não muda.
    expect(buildPresentationPlanPrompt({ count: 8 })).not.toContain('o app desenha o gráfico');
  });

  it('a redação manda o mesmo indicador para a tabela, com só o número na célula', () => {
    for (const free of [false, true]) {
      const prompt = buildPresentationBlocksPrompt({ free });
      expect(prompt).toMatch(/mesmo indicador em 2 ou mais categorias ou períodos vai em comparison, não em métricas/);
      expect(prompt).toMatch(/métricas \(indicadores diferentes entre si\)/);
    }
  });
});

describe('gráfico sozinho: geração', () => {
  const material = [{ ...SRC[0], text: `${SRC[0].text} Ocupação da sala Cedro: agosto 60%, setembro 75%. Ipê: agosto 50%, setembro 55%. Araucária: agosto 30%, setembro 25%.` }];
  const batch = blocks => ({
    slides: [
      { title: 'Abertura', subtitle: 'A ocupação mudou entre agosto e setembro.', bodyAfterImage: '', imageQuery: '', speakerNotes: '', presentationBlocks: [] },
      { title: 'Ocupação por sala', subtitle: 'A Cedro cresceu mais; a Araucária caiu.', bodyAfterImage: '', imageQuery: '', speakerNotes: '', presentationBlocks: blocks },
      { title: 'Decisão', subtitle: 'Testar um arranjo menor na Araucária.', bodyAfterImage: '', imageQuery: '', speakerNotes: '', presentationBlocks: [] },
    ], caption: 'Ocupação das salas.',
  });
  const config = overrides => ({
    count: 3, presetId: 'apresentacao', presentationPath: 'pitch', presentationPlanning: true,
    planningContext: { brief: 'x', sources: material }, factualSource: material[0].text, ...overrides,
  });

  it.each([[false], [true]])('tabela de números sem "chart" sai como gráfico na primeira tentativa (Livre: %s)', async (freeDesign) => {
    // Estilo fixo: roteiro v1, no formato de presentation-generation.test.js.
    const fixed = () => ({
      schemaVersion: 1, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION,
      objective: 'Decidir o arranjo das salas', audience: 'Gestão', thesis: 'A ocupação mudou entre agosto e setembro.',
      evidence: [{ id: 'e1', status: 'fact', sourceId: 's1', quote: 'O festival reúne 40 mil pessoas em 12 noites.', claim: '40 mil pessoas' }],
      gaps: [],
      slides: [
        { index: 1, visualRole: 'cover', purpose: 'introduction', question: 'O que mudou?', keyMessage: 'A ocupação mudou.', evidenceIds: [], imageBrief: '' },
        { index: 2, visualRole: 'data', purpose: 'metrics', question: 'Quanto cada sala foi usada?', keyMessage: 'A Cedro cresceu mais.', evidenceIds: ['e1'], imageBrief: '' },
        { index: 3, visualRole: 'closing', purpose: 'decision', question: 'Qual é o próximo passo?', keyMessage: 'Testar um arranjo menor.', evidenceIds: [], imageBrief: '' },
      ],
    });
    const plan = freeDesign ? planoV3(3) : fixed();
    const ai = vi.fn().mockResolvedValueOnce(plan).mockResolvedValueOnce(batch([salas()])).mockResolvedValue({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: '', config: config(freeDesign ? { freeDesign } : {}) }, ai);
    expect(output.result.slides[1].presentationBlocks).toEqual([salas({ chart: 'bar' })]);
    expect(output.writingDiagnostics).toContainEqual(expect.objectContaining({ outcome: 'validated',
      blockConversions: [{ slideIndex: 1, from: 'comparison', to: 'chart', chart: 'bar', items: 3 }] }));
    expect(output.writingDiagnostics.some(item => item.attempt === 2)).toBe(false);
  });

  // Reteste 37ef9da (N5): número que não está no material fica na tabela.
  it('tabela com número que não está no material continua tabela', async () => {
    const semFonte = [{ ...material[0], text: SRC[0].text }];
    const ai = vi.fn().mockResolvedValueOnce(planoV3(3)).mockResolvedValueOnce(batch([salas()])).mockResolvedValue({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ freeDesign: true, planningContext: { brief: 'x', sources: semFonte }, factualSource: semFonte[0].text }) }, ai);
    expect(output.result.slides[1].presentationBlocks[0].chart).toBeUndefined();
    expect(output.writingDiagnostics.some(item => item.blockConversions?.some(conversion => conversion.to === 'chart'))).toBe(false);
  });

  it('tableNumbersInSource: cada número com fonte, inclusive com separador de milhar', async () => {
    const { tableNumbersInSource } = await import('../../src/utils/chart-data.js');
    const block = table(['Ano', 'Receita'], [['2024', 'R$ 1.200'], ['2025', 'R$ 1.500']]);
    expect(tableNumbersInSource(block, 'Receita de 1200 em 2024 e 1 500 em 2025.')).toBe(true);
    expect(tableNumbersInSource(block, 'Receita de 1.200 em 2024.')).toBe(false);
    expect(tableNumbersInSource(block, '')).toBe(false);
    // Verificação de 7c6c04a: "2024 100" não vira 2024100.
    const lojas = table(['Ano', 'Lojas'], [['2024', '100'], ['2025', '140']]);
    expect(tableNumbersInSource(lojas, 'Em 2024 100 lojas. Em 2025 140 lojas.')).toBe(true);
  });

  it('o gráfico que a IA escolheu e a tabela de texto ficam como vieram', async () => {
    const text = table(['Sala', 'Uso'], [['Cedro', 'Mais procurada'], ['Araucária', 'Grande demais']]);
    for (const blocks of [[salas({ chart: 'donut' })], [text]]) {
      const ai = vi.fn().mockResolvedValueOnce(planoV3(3)).mockResolvedValueOnce(batch(blocks)).mockResolvedValue({ edits: [] });
      const output = await generateReviewedCarousel({ prompt: '', config: config({ freeDesign: true }) }, ai);
      expect(output.result.slides[1].presentationBlocks).toEqual(blocks);
      expect(output.writingDiagnostics.some(item => item.blockConversions)).toBe(false);
    }
  });
});

// Gráficos nativos, Task 2: leitura dos números e modelo do gráfico.
import { describe, expect, it } from 'vitest';
import { CHART_KINDS, CHART_LIMITS, blockWithChart, chartDecimalMark, chartModel, chartOptionState, parseChartNumber } from '../../src/utils/chart-data.js';

describe('leitura de número de célula', () => {
  it('tipos e limites', () => {
    expect(CHART_KINDS).toEqual(['bar', 'line', 'donut']);
    expect(CHART_LIMITS).toEqual({ minRows: 2, maxRows: 5, maxSeries: 3, lineMinRows: 3 });
  });

  it.each([
    ['R$ 1,2 mi', 1200000, 'R$'], ['R$1,2mi', 1200000, 'R$'], ['R$ 1,2 mi', 1200000, 'R$'], ['R$ 800 mil', 800000, 'R$'],
    ['40%', 40, '%'], ['40 %', 40, '%'], ['1.299', 1299, ''], ['1.299,90', 1299.9, ''], ['1.000.000', 1000000, ''],
    ['12 mil', 12000, ''], ['12K', 12000, ''], ['3x', 3, 'x'], ['2,5 bi', 2500000000, ''], ['40 mil pessoas', 40000, 'pessoas'], ['0', 0, ''], ['36 horas', 36, 'horas'],
    ['2 milhões', 2000000, ''], ['US$ 3 MM', 3000000, 'US$'], ['12 horas por mês', 12, 'horas por mês'], ['5 pp', 5, 'pp'],
  ])('lê %s', (text, value, unit) => { expect(parseChartNumber(text)).toEqual({ value, unit }); });

  it('lê formato em inglês com decimal em ponto', () => {
    expect(parseChartNumber('US$ 4.5M', { decimal: '.', lang: 'en' })).toEqual({ value: 4500000, unit: 'US$' });
    expect(parseChartNumber('1,299', { decimal: '.', lang: 'en' })).toEqual({ value: 1299, unit: '' });
    expect(parseChartNumber('$2B', { decimal: '.', lang: 'en' })).toEqual({ value: 2000000000, unit: '$' });
  });

  it.each(['cerca de 40', '–', '', 'n/d', '10 a 20', 'a definir', '12/2026', '%40', '4M', '10 20', '1,2,3'])('não lê %j em português', text => {
    expect(parseChartNumber(text)).toBeNull();
  });

  it('negativo por sinal ou parênteses', () => {
    expect(parseChartNumber('-5')).toEqual({ value: -5, unit: '' });
    expect(parseChartNumber('−5%')).toEqual({ value: -5, unit: '%' });
    expect(parseChartNumber('(5)')).toEqual({ value: -5, unit: '' });
  });

  it('zero à esquerda ou grupo inicial longo nunca vira milhar', () => {
    expect(parseChartNumber('0.875', { decimal: ',' })).toBeNull();
    expect(parseChartNumber('12345.678', { decimal: ',' })).toBeNull();
    expect(parseChartNumber('0,875', { decimal: '.', lang: 'en' })).toBeNull();
    expect(parseChartNumber('0.875', { decimal: '.' })).toEqual({ value: 0.875, unit: '' });
    expect(chartModel({ type: 'comparison', headers: ['Item', 'Taxa'], rows: [['A', '0.875'], ['B', '1,2']], chart: 'bar' })).toEqual({ ok: false, reason: 'ambiguous' });
  });

  it('separador igual ao decimal seguido de 3 dígitos é ambíguo', () => {
    expect(parseChartNumber('1.299', { decimal: '.' })).toBeNull();
    expect(parseChartNumber('1,299', { decimal: ',' })).toBeNull();
  });

  it('decide o separador decimal pelos votos das células', () => {
    expect(chartDecimalMark(['1.299', '850', '2.100'], 'pt-BR')).toBe(',');
    expect(chartDecimalMark(['1.5', '2.25'], 'pt-BR')).toBe('.');
    expect(chartDecimalMark(['1,5', '2.25'], 'pt-BR')).toBeNull();
    expect(chartDecimalMark(['1,299'], 'en')).toBe('.');
    expect(chartDecimalMark(['1.000.000', '500.000'], 'pt-BR')).toBe(',');
  });
});

const table = (rows, headers = ['Ano', 'Receita'], chart = 'bar') => ({ type: 'comparison', headers, rows, chart });

describe('modelo do gráfico', () => {
  it('monta o modelo com rótulos originais e proporção certa', () => {
    const model = chartModel(table([['2024', 'R$ 800 mil'], ['2025', 'R$ 1,2 mi']]));
    expect(model).toMatchObject({ ok: true, kind: 'bar', categories: ['2024', '2025'], groups: [[0]] });
    expect(model.series[0]).toEqual({ name: 'Receita', unit: 'R$', values: [800000, 1200000], labels: ['R$ 800 mil', 'R$ 1,2 mi'] });
    expect(chartModel(table([['A', '1.000.000'], ['B', '500.000']])).series[0].values).toEqual([1000000, 500000]);
    expect(chartModel(table([['A', '1.299'], ['B', '850'], ['C', '2.100']])).series[0].values).toEqual([1299, 850, 2100]);
  });

  it('n colunas dão n−1 séries; uma escala por unidade', () => {
    expect(chartModel(table([['2024', 'R$ 1 mi', '12%'], ['2025', 'R$ 2 mi', '18%']], ['Ano', 'Receita', 'Margem'])).groups).toEqual([[0], [1]]);
    expect(chartModel(table([['A', '10', '20'], ['B', '15', '5']], ['Item', 'Antes', 'Depois'])).groups).toEqual([[0, 1]]);
    expect(chartModel(table([['2024', 'R$ 1 mi', 'R$ 2 mi', '12%'], ['2025', 'R$ 2 mi', 'R$ 3 mi', '18%']], ['Ano', 'Receita', 'Custo', 'Margem'])).groups).toEqual([[0, 1], [2]]);
  });

  it.each([
    [table([['2024', 'a definir'], ['2025', '10']]), 'not_numeric'],
    [table([['2024', 'R$ 10'], ['2025', '10%']]), 'mixed_unit'],
    [table([['2024', '-5'], ['2025', '10']]), 'negative'],
    [table([['2024', '10']]), 'rows'],
    [table(Array.from({ length: 6 }, (_, i) => [`${i}`, `${i + 1}`])), 'rows'],
    [table([['A', '1', '2', '3', '4'], ['B', '1', '2', '3', '4']], ['I', 'a', 'b', 'c', 'd']), 'series'],
    [table([['A', '1,5'], ['B', '2.25']]), 'ambiguous'],
    [table([['A', '1.5'], ['B', '1.299']]), 'ambiguous'],
    [table([['A', '0'], ['B', '0']], ['Item', 'Parte'], 'donut'), 'zero_total'],
    [table([['A', '0'], ['B', '0']]), 'zero_total'],
    [{ ...table([['Brasileira', 'sem ser caricata.'], ['Sofisticada', 'sem ser pretensiosa.'], ['Viva', 'sem ser barulhenta.']]), variant: 'pairs' }, 'pairs'],
    [{ type: 'comparison', headers: ['A', 'B'], rows: [['x', '1'], ['y', '2']] }, 'no_chart'],
    [{ type: 'metrics', items: [] }, 'not_table'],
  ])('cai para tabela: %#', (block, reason) => { expect(chartModel(block)).toEqual({ ok: false, reason }); });

  it('quedas de tipo: linha curta, rosca com duas séries e rosca em % que não soma 100 viram barras', () => {
    expect(chartModel(table([['2024', '1'], ['2025', '2']], ['Ano', 'Clientes'], 'line')).kind).toBe('bar');
    expect(chartModel(table([['A', '1', '2'], ['B', '2', '3']], ['Item', 'X', 'Y'], 'donut')).kind).toBe('bar');
    expect(chartModel(table([['A', '40%'], ['B', '30%']], ['Item', 'Parte'], 'donut')).kind).toBe('bar');
    expect(chartModel(table([['A', '60%'], ['B', '40%']], ['Item', 'Parte'], 'donut')).kind).toBe('donut');
    expect(chartModel(table([['A', '60'], ['B', '30']], ['Item', 'Parte'], 'donut')).kind).toBe('donut');
    expect(chartModel(table([['2024', '1'], ['2025', '2'], ['2026', '4']], ['Ano', 'Clientes'], 'line')).kind).toBe('line');
  });

  it('estado das opções e troca de formato', () => {
    const plain = { type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2024', '1'], ['2025', '2']] };
    expect(chartOptionState(plain, 'bar')).toEqual({ enabled: true, reason: '' });
    expect(chartOptionState(plain, 'line')).toEqual({ enabled: false, reason: 'A linha precisa de 3 pontos ou mais.' });
    expect(chartOptionState(plain, 'table').enabled).toBe(true);
    expect(chartOptionState({ ...plain, rows: [['2024', 'a definir'], ['2025', '2']] }, 'bar')).toEqual({ enabled: false, reason: 'Todas as células de valor precisam ser números.' });
    expect(chartOptionState({ ...plain, headers: ['Ano', 'A', 'B'], rows: [['2024', '1', '2'], ['2025', '2', '3']] }, 'donut').reason).toBe('A rosca mostra uma coluna de valores só.');
    expect(chartOptionState({ ...plain, rows: [['A', '40%'], ['B', '30%']] }, 'donut').reason).toBe('As partes não somam 100%.');
    expect(blockWithChart(plain, 'bar')).toEqual({ ...plain, chart: 'bar' });
    expect(blockWithChart({ ...plain, chart: 'bar' }, 'table')).toEqual(plain);
  });
});

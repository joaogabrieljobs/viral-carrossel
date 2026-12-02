// Gráficos nativos, Task 4: o gráfico desenhado a partir da tabela.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PresentationBlocks from '../../src/components/PresentationBlocks.jsx';
import { DEFAULT_DECK_DESIGN, freePaletteOverrides } from '../../src/utils/free-design.js';
import { chartSeriesColors } from '../../src/components/PresentationChart.jsx';
import { wcagContrast } from '../../src/utils/wcag.js';

const FRAME = { w: 1920, h: 1080 };
const RECT = { x: 6, y: 34, w: 88, h: 56 };
const palette = freePaletteOverrides(DEFAULT_DECK_DESIGN);
const render = (block, extra = {}) => renderToStaticMarkup(React.createElement(PresentationBlocks, {
  blocks: [block], rect: RECT, frame: FRAME, ink: palette.muted, strongInk: palette.ink, background: palette.surface,
  fontFamily: 'Inter, sans-serif', family: 'executive', accent: palette.accent, paletteOverrides: palette, artDirectionVersion: 2,
  allowChart: true, ...extra,
}));
const table = (rows, headers = ['Ano', 'Receita'], chart = 'bar') => ({ type: 'comparison', headers, rows, ...(chart ? { chart } : {}) });
const tagsWith = (html, attr) => html.split('<').filter(tag => tag.includes(attr));
const heightOf = tag => Number(tag.match(/height:([\d.]+)(?:px)?/)?.[1]);

describe('gráfico de barras', () => {
  it('proporção certa, rótulos originais, sem tabela', () => {
    const html = render(table([['2024', 'R$ 800 mil'], ['2025', 'R$ 1,2 mi']]));
    expect(html).toContain('data-vc-chart="bar"');
    const bars = tagsWith(html, 'data-vc-chart-bar');
    expect(bars).toHaveLength(2);
    expect(heightOf(bars[1]) / heightOf(bars[0])).toBeCloseTo(1.5, 2);
    expect(html).toContain('R$ 800 mil');
    expect(html).toContain('R$ 1,2 mi');
    expect(html).not.toContain('<table');
    expect(html).toContain('data-vc-quality-zone="evidence"');
    expect(html).toContain('data-vc-evidence-surface="true"');
  });

  it('valor zero: barra sem altura e rótulo visível', () => {
    const html = render(table([['A', '0'], ['B', '10']]));
    const bars = tagsWith(html, 'data-vc-chart-bar');
    expect(heightOf(bars[0])).toBe(0);
    expect(html).toMatch(/>0<\/span>/);
  });

  it('duas séries de mesma unidade num grupo, com legenda', () => {
    const html = render(table([['A', '10', '20'], ['B', '15', '5']], ['Item', 'Antes', 'Depois']));
    expect(tagsWith(html, 'data-vc-chart-group=')).toHaveLength(1);
    expect(html).toContain('data-vc-chart-legend');
    expect(html).toContain('>Antes<');
    expect(html).toContain('>Depois<');
    expect(tagsWith(html, 'data-vc-chart-bar')).toHaveLength(4);
  });

  it('R$, R$ e %: dois grupos, cada um com a própria escala', () => {
    const html = render(table([['2024', 'R$ 1 mi', 'R$ 2 mi', '12%'], ['2025', 'R$ 2 mi', 'R$ 3 mi', '18%']], ['Ano', 'Receita', 'Custo', 'Margem']));
    expect(tagsWith(html, 'data-vc-chart-group=')).toHaveLength(2);
  });

  it('rótulo de categoria longo quebra dentro da coluna', () => {
    const rows = Array.from({ length: 5 }, (_, i) => [`Assinaturas corporativas anuais ${i}`.slice(0, 31), `${i + 1}0`]);
    const html = render(table(rows, ['Plano', 'Clientes']));
    const category = tagsWith(html, 'data-vc-chart-category="0"')[0];
    expect(category).toMatch(/max-width:[\d.]+px/);
    expect(category).toContain('white-space:normal');
  });
});

describe('linha e rosca', () => {
  it('linha com 4 categorias: uma polyline de 4 pontos e 4 valores, sem <text>', () => {
    const html = render(table([['2023', '10'], ['2024', '20'], ['2025', '15'], ['2026', '30']], ['Ano', 'Clientes'], 'line'));
    expect(html).toContain('data-vc-chart="line"');
    const points = html.match(/<polyline[^>]*points="([^"]+)"/)[1].trim().split(/\s+/);
    expect(points).toHaveLength(4);
    expect(tagsWith(html, 'data-vc-chart-point=')).toHaveLength(4);
    expect(html).not.toContain('<text');
  });

  it('rosca: uma fatia por categoria e legenda com categoria e valor', () => {
    const html = render(table([['A', '60%'], ['B', '30%'], ['C', '10%']], ['Item', 'Parte'], 'donut'));
    expect(html).toContain('data-vc-chart="donut"');
    expect(tagsWith(html, 'data-vc-chart-slice=')).toHaveLength(3);
    for (const text of ['>A<', '>60%<', '>C<', '>10%<']) expect(html).toContain(text);
    expect(html).not.toContain('<text');
  });
});

describe('quando não há gráfico', () => {
  const plain = table([['2024', 'a definir'], ['2025', '10']], ['Ano', 'Receita'], null);
  it('célula não numérica, allowChart falso ou sem chart: igual a uma tabela sem o campo', () => {
    const expected = render(plain);
    expect(render({ ...plain, chart: 'bar' })).toBe(expected);
    const numeric = table([['2024', '5'], ['2025', '10']], ['Ano', 'Receita'], null);
    expect(render({ ...numeric, chart: 'bar' }, { allowChart: false })).toBe(render(numeric, { allowChart: false }));
    expect(render(numeric)).toContain('<table');
  });
});

describe('acessibilidade e leitura', () => {
  it('figura com rótulo e lista de dados', () => {
    const html = render(table([['2024', 'R$ 800 mil'], ['2025', 'R$ 1,2 mi']]));
    expect(html).toContain('role="figure"');
    expect(html).toContain('aria-label="Gráfico de barras: Receita."');
    const id = html.match(/aria-describedby="([^"]+)"/)[1];
    expect(html).toContain(`id="${id}"`);
    expect(html).toContain('2024, R$ 800 mil; 2025, R$ 1,2 mi.');
  });

  it('nenhum texto abaixo de 26 px na base 1920', () => {
    for (const chart of ['bar', 'line', 'donut']) {
      const html = render(table([['A', '60%'], ['B', '30%'], ['C', '10%']], ['Item', 'Parte'], chart));
      const sizes = [...html.matchAll(/font-size:([\d.]+)px/g)].map(match => Number(match[1]));
      expect(sizes.length, chart).toBeGreaterThan(0);
      expect(Math.min(...sizes), chart).toBeGreaterThanOrEqual(26);
    }
  });

  it('cores das séries com 3:1 contra a superfície', () => {
    for (const color of chartSeriesColors(palette.accent, palette.surface, palette.ink, 3)) {
      expect(wcagContrast(color, palette.surface)).toBeGreaterThanOrEqual(3);
    }
  });
});

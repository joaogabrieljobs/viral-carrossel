// Gráficos nativos, Task 5: controle de formato do quadro (tabela, barras, linha, rosca).
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PresentationBlocks from '../../src/components/PresentationBlocks.jsx';
import { DEFAULT_DECK_DESIGN, freePaletteOverrides } from '../../src/utils/free-design.js';

const palette = freePaletteOverrides(DEFAULT_DECK_DESIGN);
const render = (block, extra = {}) => renderToStaticMarkup(React.createElement(PresentationBlocks, {
  blocks: [block], rect: { x: 6, y: 34, w: 88, h: 56 }, frame: { w: 1920, h: 1080 }, ink: palette.muted, strongInk: palette.ink, background: palette.surface,
  fontFamily: 'Inter, sans-serif', family: 'executive', accent: palette.accent, paletteOverrides: palette, artDirectionVersion: 2,
  allowChart: true, onChange: () => {}, ...extra,
}));
const four = { type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2023', '10'], ['2024', '20'], ['2025', '15'], ['2026', '30']] };
const button = (html, label) => html.match(new RegExp(`<button[^>]*>${label}</button>`))?.[0] || '';

describe('controle de formato', () => {
  it('quatro botões; o pressionado é o que está desenhado', () => {
    const html = render(four);
    expect(html).toContain('role="group" aria-label="Formato do quadro"');
    for (const label of ['Tabela', 'Barras', 'Linha', 'Rosca']) expect(button(html, label)).not.toBe('');
    expect(button(html, 'Tabela')).toContain('aria-pressed="true"');
    expect(button(render({ ...four, chart: 'bar' }), 'Barras')).toContain('aria-pressed="true"');
  });

  it('linha sem sustentação fica desligada com o motivo', () => {
    const two = { ...four, rows: four.rows.slice(0, 2) };
    const line = button(render(two), 'Linha');
    expect(line).toContain('disabled=""');
    expect(line).toContain('title="A linha precisa de 3 pontos ou mais."');
  });

  it('célula não numérica com chart gravado: tabela pressionada, gráficos desligados', () => {
    const html = render({ ...four, rows: [['2023', 'a definir'], ...four.rows.slice(1)], chart: 'bar' });
    expect(button(html, 'Tabela')).toContain('aria-pressed="true"');
    for (const label of ['Barras', 'Linha', 'Rosca']) {
      expect(button(html, label)).toContain('disabled=""');
      expect(button(html, label)).toContain('title="Todas as células de valor precisam ser números."');
    }
  });

  it('não aparece na exportação nem sem edição', () => {
    expect(render(four, { forExport: true })).not.toContain('Formato do quadro');
    expect(render(four, { onChange: undefined })).not.toContain('Formato do quadro');
  });

  it('fica fora da área do quadro', () => {
    const html = render(four);
    const group = html.indexOf('aria-label="Formato do quadro"');
    const zone = html.indexOf('data-vc-quality-zone="evidence"');
    expect(group).toBeGreaterThan(-1);
    expect(group).toBeLessThan(zone);
    expect(html.slice(group, zone)).toContain('</div>');
  });
});

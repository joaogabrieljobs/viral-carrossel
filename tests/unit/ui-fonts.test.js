import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadUiFonts, UI_FONTS_HREF } from '../../src/utils/ui-fonts.js';

describe('fontes da interface', () => {
  function fakeDocument() {
    const children = [];
    return {
      children,
      head: {
        appendChild: (el) => { children.push(el); return el; },
        querySelector: () => children.find((el) => 'moontUiFonts' in el.dataset) || null,
      },
      createElement: () => ({ dataset: {} }),
    };
  }

  it('injeta uma única folha de fontes, com troca rápida', () => {
    const doc = fakeDocument();
    const a = loadUiFonts(doc);
    const b = loadUiFonts(doc);
    expect(a).toBe(b);
    expect(doc.children).toHaveLength(1);
    expect(a.rel).toBe('stylesheet');
    expect(a.href).toBe(UI_FONTS_HREF);
    expect(loadUiFonts(null)).toBeNull();
    expect(UI_FONTS_HREF).toContain('display=swap');
  });

  it('o index.html não carrega fonte de rede de forma bloqueante', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html).not.toMatch(/<link[^>]+rel="stylesheet"[^>]+fonts\.googleapis/);
  });

  it('a landing pública mantém as fontes anteriores', () => {
    const css = readFileSync(new URL('../../src/styles/landing-product.css', import.meta.url), 'utf8');
    const bloco = css.slice(0, css.indexOf('}'));
    expect(bloco).toMatch(/--font-ui:\s*-apple-system/);
    expect(bloco).toMatch(/--font-mono:\s*'JetBrains Mono'/);
  });
});

// João, 08/12:
// 1. "Ao aplicar fundo translúcido não vai o texto todo e o formato tá vindo
//    estranho": o vidro era padding da caixa do texto, roubava espaço da zona
//    e a última linha era cortada pelo overflow da zona.
// 2. "Tento alterar a fonte selecionando o título e muda só o subtítulo":
//    a combinação ia para a marca; o título da apresentação tem fonte própria.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SlideCardInner } from '../../src/components/card/SlideCardInner.jsx';
import { FontPairingPicker } from '../../src/components/ui/font-pickers.jsx';
import { DEFAULT_BRAND, mkSlide } from '../../src/utils/doc-schema.js';

const brand = { ...DEFAULT_BRAND, showHandle: false, logo: null };
const texto = 'Cadastro aberto desde agosto de 2026, com checkout funcionando. **Não há base pagante** para apresentar.';
function card(textBg) {
  const slide = { ...mkSlide(1, brand), title: 'Produto no ar, estágio pré-receita', subtitle: texto, textBg, textBgOpacity: 55,
    canvas: { enabled: false, applied: true, variant: 'classic', preserveZones: true,
      zones: { photo: { x: 0, y: 0, w: 100, h: 100 }, title: { x: 5, y: 44, w: 56, h: 10 }, subtitle: { x: 5, y: 54, w: 44, h: 16 } } } };
  return renderToStaticMarkup(React.createElement(SlideCardInner, { slide, brand, fmt: 'apresentacao', num: 1, total: 3, scale: 1 }));
}
const zona = html => html.match(/<div[^>]*data-vc-zone="subtitle"[^>]*>/)?.[0] || '';

describe('fundo translúcido envolve o texto inteiro', () => {
  it('o vidro é uma camada atrás do texto, e a zona deixa a camada passar da borda', () => {
    const html = card(true);
    expect(html).toContain('data-vc-text-glass="1"');
    expect(zona(html)).toMatch(/overflow:\s*visible/);
    const camada = html.match(/<span[^>]*data-vc-text-glass="1"[^>]*>/)[0];
    expect(camada).toMatch(/position:\s*absolute/);
    expect(camada).toMatch(/z-index:\s*-1/);
  });

  it('sem vidro, a zona continua cortando o que passar dela', () => {
    const html = card(false);
    expect(html).not.toContain('data-vc-text-glass');
    expect(zona(html)).toMatch(/overflow:\s*hidden/);
  });
});

describe('Fontes do projeto com texto selecionado', () => {
  it('o painel diz que a escolha vale só para o texto selecionado', () => {
    const html = renderToStaticMarkup(React.createElement(FontPairingPicker, { brand, onApply: () => {}, targetLabel: 'Título' }));
    expect(html).toContain('Fonte do Título');
    expect(html).toContain('Vale só para o Título selecionado neste card');
    expect(html).not.toContain('is-selected');
  });

  it('sem seleção, segue como combinação do projeto', () => {
    const html = renderToStaticMarkup(React.createElement(FontPairingPicker, { brand, onApply: () => {} }));
    expect(html).toContain('Fontes do projeto');
  });
});

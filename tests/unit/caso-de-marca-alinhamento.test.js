// Revisão de tela de 30/12/2026: no Caso de marca a última palavra do apoio
// sobrava sozinha e o título começava depois do texto de baixo.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SlideCardInner } from '../../src/components/card/SlideCardInner.jsx';
import { applySocialVisualComposition } from '../../src/utils/social-visual-composition.js';
import { VISUAL_PRESETS, applyVisualPreset, getSlideOverridesForPreset } from '../../src/styles/visual-presets.jsx';
import { mkSlide } from '../../src/utils/doc-schema.js';

const FOTO = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

function estilos(presetId) {
  const brand = applyVisualPreset({ name: 'Marca Exemplo' }, presetId, VISUAL_PRESETS);
  const slides = applySocialVisualComposition([0, 1, 2, 3, 4].map((i) => ({
    ...mkSlide(i + 1, brand), ...getSlideOverridesForPreset(presetId), id: `c${i}`,
    title: 'Copiar o vizinho não chama ninguém', subtitle: 'Nenhuma delas fica na memória.',
    bodyAfterImage: 'Escolha uma peça que só você tem.', bgImage: i % 2 ? null : FOTO,
  })), { preset: VISUAL_PRESETS.find((p) => p.id === presetId), brand, formato: 'carrossel' });
  const html = renderToStaticMarkup(React.createElement(SlideCardInner, { slide: slides[2], brand, fmt: 'carrossel', num: 3, total: 5 }));
  const estilo = (re) => html.match(re)?.[0].match(/style="([^"]*)"/)?.[1] || '';
  return { titulo: estilo(/<h1\b[^>]*>/), apoio: estilo(/<p\b[^>]*data-vc-support-text="true"[^>]*>/) };
}

describe('alinhamento do Caso de marca', () => {
  it('equilibra o apoio e encosta o título na margem do texto', () => {
    const { titulo, apoio } = estilos('caso_de_marca');
    expect(apoio).toContain('text-wrap:balance');
    expect(titulo).toContain('margin-left:-0.06em');
  });

  it('não muda os outros estilos', () => {
    const { titulo, apoio } = estilos('sports_editorial');
    expect(apoio).not.toBe('');
    expect(apoio).not.toContain('text-wrap');
    expect(titulo).not.toContain('margin-left:-0.06em');
  });
});

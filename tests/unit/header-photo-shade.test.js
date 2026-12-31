// Defeito visto na conferência de 30/12/2026: no Sports Editorial, com a foto em
// faixa no topo e fundo claro, o nome da marca e o ano (brancos) sumiam.
import { describe, expect, it } from 'vitest';
import { headerNeedsPhotoShade, headerSidePhotoShade, photoBehindHeaderChrome } from '../../src/utils/card-chrome.js';
import { applySocialVisualComposition } from '../../src/utils/social-visual-composition.js';
import { VISUAL_PRESETS, applyVisualPreset, getSlideOverridesForPreset } from '../../src/styles/visual-presets.jsx';
import { mkSlide } from '../../src/utils/doc-schema.js';

const deck = (id, formato) => {
  const preset = VISUAL_PRESETS.find(p => p.id === id);
  const brand = applyVisualPreset({ name: 'Marca Exemplo' }, id, VISUAL_PRESETS);
  return applySocialVisualComposition([1, 2, 3, 4, 5].map(i => ({
    ...mkSlide(i, brand), ...getSlideOverridesForPreset(id), id: `c${i}`, title: 'Toda loja de bairro perde venda',
    subtitle: 'A mesma vitrine montada por um mês inteiro', bgImage: i % 2 ? 'data:image/png;base64,AAAA' : null,
  })), { preset, brand, formato });
};
const shade = slide => headerNeedsPhotoShade(slide, { hasHeader: true, photoBehind: photoBehindHeaderChrome(slide) });

describe('cabeçalho da marca sobre foto', () => {
  it.each(['carrossel', 'quadrado', 'stories'])('%s: Sports Editorial protege o cabeçalho na foto em faixa', formato => {
    const banded = deck('sports_editorial', formato).filter(s => photoBehindHeaderChrome(s) && s.canvas.zones.photo.h < 90);
    expect(banded.length).toBeGreaterThan(0);
    expect(banded.every(shade)).toBe(true);
  });

  it('foto cheia já tem degradê próprio e não escurece duas vezes', () => {
    const full = deck('sports_editorial', 'carrossel').filter(s => s.bgImage && s.canvas.zones.photo.h >= 90);
    expect(full.length).toBeGreaterThan(0);
    expect(full.some(shade)).toBe(false);
  });

  it('sem cabeçalho, sem foto atrás ou projeto antigo: nada muda', () => {
    const slide = { socialArt: { family: 'manchete', photoInks: {} } };
    expect(headerNeedsPhotoShade(slide, { hasHeader: false, photoBehind: true })).toBe(false);
    expect(headerNeedsPhotoShade(slide, { hasHeader: true, photoBehind: false })).toBe(false);
    expect(headerNeedsPhotoShade({ socialArt: { family: 'manchete' } }, { hasHeader: true, photoBehind: true })).toBe(false);
  });
});

describe('foto em coluna lateral', () => {
  const lateral = id => deck(id, 'quadrado').filter(s => s.bgImage).map(s => ({
    ...s, canvas: { ...s.canvas, zones: { ...s.canvas.zones, photo: { x: 0, y: 0, w: 50, h: 100 } } },
  }));

  it('a sombra cobre só a foto e usa a cor do papel do card', () => {
    const cards = lateral('caso_de_marca');
    expect(cards.length).toBeGreaterThan(0);
    for (const slide of cards) {
      const { photo } = slide.canvas.zones;
      expect(headerSidePhotoShade(slide, { hasHeader: true, surface: '#0A0A10' })).toEqual({ x: photo.x, y: photo.y, w: photo.w, rgb: [10, 10, 16] });
    }
  });

  it('sem cabeçalho, com a foto quebrada, em projeto antigo ou com foto cheia não desenha', () => {
    const [slide] = lateral('caso_de_marca');
    expect(headerSidePhotoShade(slide, { hasHeader: false, surface: '#000000' })).toBeNull();
    expect(headerSidePhotoShade(slide, { hasHeader: true, imgErr: true, surface: '#000000' })).toBeNull();
    expect(headerSidePhotoShade({ ...slide, socialArt: { family: 'manchete' } }, { hasHeader: true, surface: '#000000' })).toBeNull();
    const cheia = deck('caso_de_marca', 'carrossel').find(s => s.bgImage && s.canvas.zones.photo.h >= 90);
    expect(headerSidePhotoShade(cheia, { hasHeader: true, surface: '#000000' })).toBeNull();
  });
});

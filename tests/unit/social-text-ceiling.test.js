// Pedido do João, 29/12/2026: nenhum preset entrega card abaixo do padrão.
// Mede cada estilo com o texto no teto que o app dá para a IA.
import { describe, expect, it } from 'vitest';
import { SOCIAL_VISUAL_PRESET_CATALOG as CATALOG, applyVisualPreset } from '../../src/styles/visual-presets.jsx';
import { DEFAULT_BRAND, mkSlide } from '../../src/utils/doc-schema.js';
import { applySocialVisualComposition, usesSocialLibrary } from '../../src/utils/social-visual-composition.js';
import { socialTextLimits } from '../../src/utils/social-generation.js';

const TEXTO = 'Toda loja de bairro perde venda quando deixa a mesma vitrine montada por um mês inteiro e quem passa na porta todo dia já conhece cada peça e para de olhar para ela depois de poucas semanas';
const cortar = (max, palavras = 99) => TEXTO.split(' ').slice(0, palavras).reduce((o, p) => (`${o} ${p}`.trim().length > max ? o : `${o} ${p}`.trim()), '');
const presets = CATALOG.filter(usesSocialLibrary);

function deck(id, formato, densityId) {
  const L = socialTextLimits({ densityId });
  const brand = applyVisualPreset(DEFAULT_BRAND, id, CATALOG);
  const slides = Array.from({ length: 7 }, (_, i) => ({ ...mkSlide(i + 1, brand), title: cortar(L.title, L.titleWords), subtitle: cortar(L.subtitle),
    bodyAfterImage: i === 0 || i === 6 ? '' : cortar(L.bodyAfterImage), imageQuery: i % 2 ? '' : 'vitrine' }));
  return { slides, out: applySocialVisualComposition(slides, { preset: presets.find((p) => p.id === id), brand, formato }) };
}

describe('texto no teto do app', () => {
  it.each(presets.map((p) => p.id))('%s: letra legível, foto mantida e texto intacto', (id) => {
    for (const formato of ['carrossel', 'quadrado', 'stories']) for (const d of ['1_1', '1_3']) {
      const { slides, out } = deck(id, formato, d);
      out.forEach((s, i) => {
        const onde = `${formato} ${d} card ${i + 1}`;
        expect(s.titleSize * 0.9072, onde).toBeGreaterThanOrEqual(45);
        expect(s.subSize * 0.3024, onde).toBeGreaterThanOrEqual(28);
        expect([s.title, s.subtitle, s.bodyAfterImage], onde).toEqual([slides[i].title, slides[i].subtitle, slides[i].bodyAfterImage]);
        if (s.imageQuery) expect(s.canvas.zones.photo.w, onde).toBeGreaterThan(2);
      });
    }
  });

  // Cada caso ficava apertado antes de 30/12/2026 e tem saída no mesmo estilo.
  it.each([
    ['caso_de_marca', 'quadrado', '1_1', 4], ['sports_editorial', 'stories', '1_1', 4], ['cinematic_hybrid', 'carrossel', '1_1', 2],
    ['social_cinema', 'carrossel', '1_1', 2], ['social_grade', 'quadrado', '1_3', 0], ['social_grade', 'quadrado', '1_3', 6],
  ])('%s · %s · %s: o card %i muda de página ou abre a coluna e o texto cabe', (id, formato, densityId, i) => {
    expect(deck(id, formato, densityId).out[i].socialArt.density).toBe('ok');
  });

  it('rótulo decorativo do pé sai quando o apoio está no limite', () => {
    for (const p of presets) for (const s of deck(p.id, 'quadrado', '1_1').out.filter((c) => c.socialArt.density === 'over')) {
      expect(s.socialArt.chrome.filter((d) => d.t === 'text' && d.y >= s.canvas.zones.subtitle.y), p.id).toEqual([]);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BASE_CAROUSEL_VISUAL_PRESET_ID, SOCIAL_VISUAL_PRESET_CATALOG, applyVisualPreset, getSlideOverridesForPreset } from '../../src/styles/visual-presets.jsx';
import { DEFAULT_BRAND, mkSlide } from '../../src/utils/doc-schema.js';
import { applyFreeSocialDesign } from '../../src/utils/social-free-design.js';
import { applySocialVisualComposition, designAddedSlides, usesSocialLibrary } from '../../src/utils/social-visual-composition.js';
import { composeImportedSlides, enforceSocialFreeFloor, socialFreeFloorFailures } from '../../src/utils/social-floor.js';
import { CARD_VISUAL_STYLE_OPTIONS } from '../../src/components/panels/GenerateModal.jsx';

const FORMATS = ['carrossel', 'quadrado', 'stories'];
const presets = SOCIAL_VISUAL_PRESET_CATALOG;
const base = presets.find((p) => p.id === BASE_CAROUSEL_VISUAL_PRESET_ID);
const free = presets.find((p) => p.id === 'social_free');
const deck = () => ['A vitrine que ninguém olha', 'O cliente passa reto', 'Troque uma peça por semana', 'Mostre o preço', 'Comece hoje'].map((title, i) => ({
  ...mkSlide(i + 1, DEFAULT_BRAND), title, subtitle: 'Uma frase de apoio com tamanho comum para o card.',
  imageQuery: i % 2 ? '' : 'vitrine de loja de bairro',
}));
const texts = (slides) => slides.map((s) => [s.title, s.subtitle]);

describe('piso visual: toda rota sai com desenho de preset', () => {
  for (const formato of FORMATS) {
    it(`posição de foto escolhida à mão mantém o desenho em todos os estilos (${formato})`, () => {
      for (const preset of presets.filter(usesSocialLibrary)) {
        for (const { id: photoRegion } of CARD_VISUAL_STYLE_OPTIONS) {
          const brand = applyVisualPreset(DEFAULT_BRAND, preset.id, presets);
          const out = applySocialVisualComposition(deck(), { preset, photoRegion, brand, formato });
          expect(out.every((s) => s.socialVisualPresetId === preset.id && s.canvas?.zones?.title), `${preset.id} ${photoRegion}`).toBe(true);
          expect(texts(out)).toEqual(texts(deck()));
          for (const s of out) for (const key of ['title', 'subtitle']) {
            const z = s.canvas.zones[key];
            const p = s.canvas.zones.photo;
            if (photoRegion !== 'full' && s.imageQuery) {
              expect(z.y >= p.y + p.h || z.y + z.h <= p.y, `${preset.id} ${photoRegion} ${formato} ${s.num} ${key} sobre a foto`).toBe(true);
              expect(p.h, `${preset.id} ${photoRegion} foto`).toBeGreaterThanOrEqual(20);
            }
            if (z) expect(z.x >= 0 && z.y >= 0 && z.x + z.w <= 100.1 && z.y + z.h <= 100.1, `${preset.id} ${photoRegion} ${s.num} ${key}`).toBe(true);
          }
        }
      }
    });
  }

  it('texto importado e template recebem o preset e só nos cards pedidos', () => {
    const overrides = getSlideOverridesForPreset(base.id, presets);
    const out = composeImportedSlides(deck(), { preset: base, brand: DEFAULT_BRAND, overrides, count: 3 });
    expect(out.slice(0, 3).every((s) => s.socialVisualPresetId === base.id && s.socialArt)).toBe(true);
    expect(out[4]).toEqual(expect.objectContaining({ title: 'Comece hoje' }));
    expect(out[4].socialArt).toBeUndefined();
    expect(texts(out)).toEqual(texts(deck()));
  });
});

describe('piso visual do Livre', () => {
  const livre = (formato) => applyFreeSocialDesign(deck(), { preset: free, brand: DEFAULT_BRAND, formato });

  it.each(FORMATS)('Livre que passa continua Livre (%s)', (formato) => {
    const slides = livre(formato);
    const out = enforceSocialFreeFloor(slides, { preset: base, brand: DEFAULT_BRAND, formato });
    expect(out).toEqual({ slides, failures: [], replaced: false });
  });

  it('letra abaixo do piso troca o carrossel inteiro pelo base, com o mesmo texto', () => {
    const slides = livre('carrossel').map((s, i) => (i === 1 ? { ...s, subSize: 10 } : s));
    expect(socialFreeFloorFailures(slides).map((v) => v.code)).toContain('social_free_reading_floor');
    const out = enforceSocialFreeFloor(slides, { preset: base, brand: DEFAULT_BRAND });
    expect(out.replaced).toBe(true);
    expect(out.slides.every((s) => s.socialVisualPresetId === base.id && !s.socialFreeDesign)).toBe(true);
    expect(texts(out.slides)).toEqual(texts(deck()));
  });

  it('título longo na capa é defeito de texto e não troca o desenho', () => {
    const slides = livre('carrossel');
    slides[0] = { ...slides[0], title: 'um dois três quatro cinco seis sete oito nove' };
    expect(enforceSocialFreeFloor(slides, { preset: base }).replaced).toBe(false);
  });

  it('card ajustado à mão impede a troca', () => {
    const slides = livre('carrossel').map((s, i) => (i === 1 ? { ...s, subSize: 10, canvas: { ...s.canvas, userEdited: true } } : s));
    const out = enforceSocialFreeFloor(slides, { preset: base });
    expect(out.replaced).toBe(false);
    expect(out.slides).toBe(slides);
  });
});

it('o editor passa todas as rotas pelo piso', () => {
  const app = readFileSync(new URL('../../ViralCarrossel.jsx', import.meta.url), 'utf8');
  expect(app.match(/enforceSocialFreeFloor\(/g)).toHaveLength(2);
  expect(app.match(/composeImportedSlides\(/g)).toHaveLength(2);
});

describe('piso visual nos cards acrescentados e nos presets', () => {
  it('card novo num projeto Livre nasce com o desenho do Livre, sem mexer nos outros', () => {
    const slides = applyFreeSocialDesign(deck(), { preset: free, brand: DEFAULT_BRAND, formato: 'carrossel' });
    const out = designAddedSlides([...slides, { ...mkSlide(6, DEFAULT_BRAND), title: '', subtitle: '' }], slides.length, { preset: free, brand: DEFAULT_BRAND });
    expect(out.slice(0, 5)).toEqual(slides);
    expect(out[5].socialFreeDesign).toBeTruthy();
    expect(out[5].socialDeckDesign).toEqual(slides[0].socialDeckDesign);
  });

  it.each(FORMATS)('todo preset entrega letra de 28 px ou mais e texto que cabe (%s)', (formato) => {
    for (const preset of presets.filter(usesSocialLibrary)) {
      const brand = applyVisualPreset(DEFAULT_BRAND, preset.id, presets);
      for (const s of applySocialVisualComposition(deck(), { preset, brand, formato })) {
        const where = `${preset.id} ${s.num}`;
        expect(s.titleSize * 1080 * 0.084 / 100, where).toBeGreaterThanOrEqual(28);
        expect(s.subSize * 1080 * 0.028 / 100, where).toBeGreaterThanOrEqual(27.9);
        expect(s.bodyAfterSize * 1080 * 0.018 / 100, where).toBeGreaterThanOrEqual(27.9);
        expect(s.socialArt.density, where).toBe('ok');
      }
    }
  });
});

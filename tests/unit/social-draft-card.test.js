// Projeto em branco: o card nasce vazio e o desenho acompanha o que a pessoa põe.
import { describe, expect, it } from 'vitest';
import { applyFormatEdit, applyPhotoSwapSlides } from '../../src/utils/format-view.js';
import { designAddedSlides, designedPresetId, restyleSocialSlides } from '../../src/utils/social-visual-composition.js';
import { VISUAL_PRESETS, applyVisualPreset, getSlideOverridesForPreset, BASE_CAROUSEL_VISUAL_PRESET_ID } from '../../src/styles/visual-presets.jsx';

const preset = VISUAL_PRESETS.find(p => p.id === BASE_CAROUSEL_VISUAL_PRESET_ID);
const brand = applyVisualPreset({}, preset.id);
const blank = (extra = {}) => ({ fmt: 'carrossel', formatViews: {}, brand, slides: restyleSocialSlides(
  [{ id: 'a', title: '', subtitle: '', bodyAfterImage: '', bgImage: null, bgImageId: null }],
  { preset, brand, overrides: getSlideOverridesForPreset(preset.id) },
).map(s => ({ ...s, socialDraft: true, ...extra })) });
const TITLE = 'O logo perdeu o detalhe. O público perdeu a pista.';
const area = z => z.w * z.h;

describe('card em branco acompanha o conteúdo', () => {
  it('a foto enviada ocupa o card, em vez de ficar no canto', () => {
    const doc = blank();
    expect(area(doc.slides[0].canvas.zones.photo)).toBeLessThan(10);
    const next = applyFormatEdit(doc, 0, { bgImageId: 'x', bgImage: 'blob:x', photoFraming: 'auto', overlay: 30 });
    expect(area(next.slides[0].canvas.zones.photo)).toBeGreaterThan(3000);
    expect(next.slides[0].bgImageId).toBe('x');
  });

  it('a foto gerada pela lista de slides também refaz o desenho', () => {
    const doc = blank();
    const next = applyPhotoSwapSlides(doc, [{ ...doc.slides[0], bgImageId: 'x', bgImage: 'blob:x', photoFraming: 'auto' }]);
    expect(area(next.slides[0].canvas.zones.photo)).toBeGreaterThan(3000);
  });

  it('o espaço do título é recalculado ao digitar, e o estilo não desenha fio sobre ele', () => {
    const doc = blank();
    const { slides: [card] } = applyFormatEdit(doc, 0, { title: TITLE });
    expect(card.title).toBe(TITLE);
    expect(card.socialArt.titleUsed).toBeGreaterThan(doc.slides[0].socialArt.titleUsed || 0);
    for (const s of [doc.slides[0], card]) expect(s.socialArt.chrome.filter(d => d.t === 'block' && d.anchor === 'text')).toEqual([]);
  });

  it('depois de um ajuste manual o card não muda mais sozinho', () => {
    const manual = applyFormatEdit(blank(), 0, { titleSize: 140 });
    expect(manual.slides[0].socialDraft).toBeUndefined();
    const next = applyFormatEdit(manual, 0, { title: TITLE });
    expect(next.slides[0].titleSize).toBe(140);
    expect(next.slides[0].canvas).toEqual(manual.slides[0].canvas);
  });

  it('card gerado ou antigo, sem a marca, continua como estava', () => {
    const doc = blank({ socialDraft: undefined });
    const next = applyFormatEdit(doc, 0, { title: TITLE });
    expect(next.slides[0].canvas).toEqual(doc.slides[0].canvas);
  });

  it('card novo e fotos em lote seguem o desenho do projeto e não mexem nos anteriores', () => {
    const { slides } = blank();
    const raw = (id) => ({ id, title: '', subtitle: '', bodyAfterImage: '', bgImageId: id, layout: 'bl' });
    const next = designAddedSlides([...slides, raw('b'), raw('c')], 1, { preset, brand, overrides: getSlideOverridesForPreset(preset.id) });
    expect(next).toHaveLength(3);
    expect(next[0]).toBe(slides[0]);
    for (const card of next.slice(1)) {
      expect(card).toMatchObject({ bgImageId: card.id, socialVisualPresetId: preset.id, socialDraft: true });
      expect(area(card.canvas.zones.photo)).toBeGreaterThan(3000);
    }
  });

  it('usa o estilo dos cards quando o projeto não guarda um escolhido', () => {
    expect(designedPresetId(blank().slides, null)).toBe(preset.id);
    expect(designedPresetId([{ id: 'a' }], null)).toBe(null);
  });
});

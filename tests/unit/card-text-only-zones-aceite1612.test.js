import { describe, it, expect } from 'vitest';
import { centerTextZonesWithoutPhoto, compositionReservesPhoto } from '../../src/utils/card-photo-zone.js';

const photo = { x: 0, y: 0, w: 100, h: 48 };
const title = { x: 6, y: 50, w: 88, h: 22 };
const subtitle = { x: 6, y: 72, w: 88, h: 18 };

describe('aceite 16/12: card só de texto em composição com zona de foto', () => {
  it('sem foto, título e apoio vão juntos para o meio', () => {
    const r = centerTextZonesWithoutPhoto({ photo, title, subtitle });
    expect(r.title.y + r.title.h).toBeCloseTo(50, 5);
    expect(r.subtitle.y - (r.title.y + r.title.h)).toBeCloseTo(0, 5);
    expect(r.title.y).toBeLessThan(title.y);
  });
  it('sem foto, texto que ficava por cima da zona da foto também sobe', () => {
    const t = { x: 6, y: 60, w: 88, h: 20 }; const s2 = { x: 6, y: 80, w: 88, h: 8 };
    const r = centerTextZonesWithoutPhoto({ title: t, subtitle: s2 });
    expect(r.title.y + r.title.h).toBeCloseTo(50, 5);
  });
  it('respeita a reserva do rodapé', () => {
    const t = { x: 6, y: 4, w: 88, h: 30 }; const s = { x: 6, y: 34, w: 88, h: 30 };
    const r = centerTextZonesWithoutPhoto({ photo: { x: 0, y: 66, w: 100, h: 34 }, title: t, subtitle: s }, { maxBottom: 80 });
    expect(r.subtitle.y + r.subtitle.h).toBeLessThanOrEqual(80);
  });
});

describe('19/12: só recentraliza composição que guardou lugar para a foto', () => {
  it('estilo social com zona de foto', () => {
    expect(compositionReservesPhoto({ canvas: { source: 'social-preset' } })).toBe(true);
    expect(compositionReservesPhoto({ presentationSuppressPhoto: false, socialFreeDesign: { photo: 'full' } })).toBe(true);
  });
  it('composição só de texto e apresentação ficam como foram desenhadas', () => {
    expect(compositionReservesPhoto({ presentationSuppressPhoto: true, socialFreeDesign: { photo: 'none' } })).toBe(false);
    expect(compositionReservesPhoto({ presentationPresetId: 'presentation_free' })).toBe(false);
    expect(compositionReservesPhoto({ canvas: { source: 'presentation-format' } })).toBe(false);
  });
});

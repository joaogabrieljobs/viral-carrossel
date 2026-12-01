// ZEUS 5 (01/12/2026): no Livre, a logo saía no canto superior esquerdo,
// em cima do rótulo e do título, em 10 de 15 páginas.
import { describe, expect, it } from 'vitest';
import { freeLogoBox, freeLogoCorner, logoCornerRetryPatches } from '../../src/utils/free-logo-corner.js';
import { logoRenderPx } from '../../src/utils/format-view.js';

describe('canto da logo no Livre', () => {
  it('usa a mesma caixa do renderer', () => {
    for (const size of [48, 80, 260, 900]) {
      expect(freeLogoBox('tl', size).h).toBeCloseTo(logoRenderPx('apresentacao', 1920, size) / 1080 * 100, 6);
    }
    expect(freeLogoBox('br', 80)).toMatchObject({ x: expect.closeTo(100 - 4.5 - freeLogoBox('br', 80).w, 6) });
  });

  it('sai de cima do título e do rótulo (slide 6 do ZEUS 5)', () => {
    const zones = { title: { x: 4, y: 13, w: 92, h: 20.51 }, subtitle: { x: 4, y: 37.01, w: 72, h: 53.99 } };
    const devices = [{ t: 'text', x: 4.63, y: 8.8, w: 90.75 }];
    expect(freeLogoCorner({ zones, devices, logoSize: 80 })).toBe('br');
  });

  it('entre texto e foto, prefere a foto; sem conflito, o canto superior direito', () => {
    const zones = { photo: { x: 0, y: 0, w: 60, h: 100 }, title: { x: 64, y: 14, w: 31, h: 20 }, subtitle: { x: 64, y: 37, w: 31, h: 52 } };
    const devices = [{ t: 'text', x: 64.63, y: 7, w: 29.75 }, { t: 'text', x: 64, y: 92, w: 31 }];
    expect(freeLogoCorner({ zones, devices, photoZone: zones.photo })).toBe('tl');
    expect(freeLogoCorner({ zones: { title: { x: 4, y: 40, w: 50, h: 20 } } })).toBe('tr');
  });
});

describe('reparo da logo depois do render', () => {
  it('testa os cantos em ordem e volta ao original quando todos falham', () => {
    const tried = new Map();
    const issues = [{ code: 'logo-overlap', slideId: 'a' }];
    let slides = [{ id: 'a', logoPosition: 'tl' }, { id: 'b', logoPosition: 'tl' }];
    const seen = [];
    for (let step = 0; step < 5; step += 1) {
      const patches = logoCornerRetryPatches(slides, issues, tried);
      if (!patches.length) break;
      expect(patches.every(patch => patch.slideId === 'a')).toBe(true);
      seen.push(patches[0].patch.logoPosition);
      slides = slides.map(slide => (slide.id === 'a' ? { ...slide, ...patches[0].patch } : slide));
    }
    expect(seen).toEqual(['tr', 'br', 'bl', 'tl']);
  });

  it('não move logo que a pessoa arrastou', () => {
    const slides = [{ id: 'a', logoPosition: 'tl', elementOffsets: { logo: { x: 3, y: 2 } } }];
    expect(logoCornerRetryPatches(slides, [{ code: 'logo-overlap', slideId: 'a' }])).toEqual([]);
  });
});

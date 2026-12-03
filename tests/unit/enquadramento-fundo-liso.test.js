// ZEUS 9 (03/12): ao trocar a apresentação para Stories, Feed ou Quadrado, o
// recorte automático mirava no calendário e na sacola (a sacola kraft passava
// por pele) e a pessoa sumia; a logo azul sumia no fundo azul.
import { describe, expect, it } from 'vitest';
import { flatBackgroundSubjectCrop } from '../../src/utils/photo-framing.js';
import { classifyLogoPixels, logoToneForSurface } from '../../src/utils/slide-logo.js';

const W = 192; const H = 108;
function scene({ busy = false } = {}) {
  const data = new Uint8ClampedArray(W * H * 4);
  const paint = (x0, y0, x1, y1, [r, g, b]) => {
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) {
      const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  };
  paint(0, 0, W, H, [22, 49, 252]);
  // Foto comum (rua, escritório): cor muda o tempo todo, inclusive na borda.
  let seed = 7; const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  if (busy) for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) paint(x, y, x + 1, y + 1, [rand() * 255, rand() * 255, rand() * 255]);
  paint(80, 10, 110, 35, [240, 240, 240]); // calendário
  paint(160, 20, 185, 55, [190, 150, 110]); // sacola kraft
  paint(120, 15, 140, 40, [225, 170, 140]); // cabeça
  paint(108, 40, 152, H, [240, 200, 40]); // corpo até a base
  return data;
}

describe('enquadramento sobre fundo liso', () => {
  it('Stories, Feed e Quadrado centram a cabeça da pessoa, não o calendário nem a sacola', () => {
    for (const [aw, ah] of [[9, 16], [4, 5], [1, 1]]) {
      const fit = Math.min(W / aw, H / ah);
      const crop = flatBackgroundSubjectCrop(scene(), W, H, aw * fit, ah * fit);
      expect(crop).not.toBeNull();
      const center = crop.x + crop.width / 2;
      expect(Math.abs(center - 130)).toBeLessThan(8);
      expect(crop.x).toBeLessThanOrEqual(120);
      expect(crop.x + crop.width).toBeGreaterThanOrEqual(140);
    }
  });

  it('fundo que não é liso fica com o enquadramento de antes (null)', () => {
    const fit = Math.min(W / 9, H / 16);
    expect(flatBackgroundSubjectCrop(scene({ busy: true }), W, H, 9 * fit, 16 * fit)).toBeNull();
  });

  it('sem mancha alta (só objetos pequenos) não inventa pessoa', () => {
    const data = scene();
    for (let y = 40; y < H; y += 1) for (let x = 108; x < 152; x += 1) { const i = (y * W + x) * 4; data[i] = 22; data[i + 1] = 49; data[i + 2] = 252; }
    for (let y = 15; y < 40; y += 1) for (let x = 120; x < 140; x += 1) { const i = (y * W + x) * 4; data[i] = 22; data[i + 1] = 49; data[i + 2] = 252; }
    expect(flatBackgroundSubjectCrop(data, W, H, 61, 108)).toBeNull();
  });
});

describe('logo com a mesma cor do fundo', () => {
  const logo = (r, g, b) => { const d = new Uint8ClampedArray(400 * 4); for (let i = 0; i < 400; i += 1) d.set([r, g, b, 255], i * 4); return d; };
  it('logo azul sobre o azul da marca fica clara; logo amarela sobre azul fica como está', () => {
    const azul = classifyLogoPixels(logo(30, 60, 240));
    expect(logoToneForSurface(azul.inkLuminance, azul.chroma, '#1631FC', undefined, azul.inkRgb)).toBe('light');
    const amarela = classifyLogoPixels(logo(244, 251, 39));
    expect(logoToneForSurface(amarela.inkLuminance, amarela.chroma, '#1631FC', undefined, amarela.inkRgb)).toBe('original');
    expect(logoToneForSurface(azul.inkLuminance, azul.chroma, '#1631FC', 'dark', azul.inkRgb)).toBe('dark');
  });
});

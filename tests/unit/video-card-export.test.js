// Exportar card com vídeo como vídeo (relato do João, 02/12: "ao exportar o
// card só baixa o vídeo, não vem o card com os textos").
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { extensionForMime, matteFromPasses, objectFitRect, pickRecorderMime } from '../../src/utils/video-card-export.js';

const px = (...v) => Uint8ClampedArray.from(v);

describe('camada de cima por diferença preto/branco', () => {
  it('área livre fica transparente, texto fica opaco, escurecimento fica pela metade', () => {
    const black = px(0, 0, 0, 255, 200, 10, 10, 255, 0, 0, 0, 255);
    const white = px(255, 255, 255, 255, 200, 10, 10, 255, 128, 128, 128, 255);
    const out = matteFromPasses(black, white);
    expect(out[3]).toBe(0);
    expect([...out.slice(4, 8)]).toEqual([200, 10, 10, 255]);
    expect(out[11]).toBeGreaterThan(120);
    expect(out[11]).toBeLessThan(135);
    expect(out[8]).toBe(0);
  });
});

describe('enquadramento do vídeo', () => {
  const box = { x: 0, y: 0, width: 100, height: 100 };
  it('cover preenche a caixa e respeita a posição', () => {
    expect(objectFitRect(box, { width: 200, height: 100 }, 'cover', '50% 50%')).toEqual({ x: -50, y: 0, width: 200, height: 100 });
    expect(objectFitRect(box, { width: 200, height: 100 }, 'cover', '0% 50%').x).toBe(0);
    expect(objectFitRect(box, { width: 200, height: 100 }, 'cover', '100% 50%').x).toBe(-100);
  });
  it('contain cabe inteiro', () => {
    expect(objectFitRect(box, { width: 200, height: 100 }, 'contain', '50% 50%')).toEqual({ x: 0, y: 25, width: 100, height: 50 });
  });
});

describe('formato do arquivo', () => {
  it('prefere MP4 e cai para WebM', () => {
    expect(pickRecorderMime((m) => m.startsWith('video/mp4'))).toMatch(/^video\/mp4/);
    expect(pickRecorderMime((m) => m === 'video/webm')).toBe('video/webm');
    expect(pickRecorderMime(() => false)).toBeNull();
    expect(pickRecorderMime(undefined)).toBeNull();
    expect(extensionForMime('video/mp4;codecs=avc1')).toBe('mp4');
    expect(extensionForMime('video/webm;codecs=vp9')).toBe('webm');
  });
});

describe('export usa o vídeo composto', () => {
  const src = fs.readFileSync('src/hooks/useExport.js', 'utf8');
  it('card avulso e ZIP tentam gravar o card antes do vídeo bruto', () => {
    expect(src.match(/renderVideoCard\(slide, (idx|i)\)/g)).toHaveLength(2);
  });
});

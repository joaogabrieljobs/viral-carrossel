// Reteste 21d1877 (04/12), M12: Stories saía 2991 x 5318 px e Feed/Quadrado
// com 3240 de largura. A 3× o Stories (3240 x 5760, 18,66 Mpx) passa do teto
// de canvas do Safari no iPhone (16.777.216 px, MOO-02), então 3× inteiro não
// cabe em todo aparelho. Regra documentada: o PNG sai na maior escala INTEIRA,
// até 3×, cujo canvas cabe no teto do iOS. Feed e Quadrado a 3×; Stories e
// Apresentação a 2× (2160 x 3840 e 3840 x 2160, o 4K padrão), em vez de uma
// escala quebrada que dá medida fora de padrão.
import { describe, expect, it } from 'vitest';
import { canvasScaleWithinArea } from '../../src/hooks/useExport.js';
import { FORMATS } from '../../src/utils/formats.js';

const IOS_CANVAS_MAX_AREA = 16_777_216;
// html2canvas cria o canvas com floor(lado × escala).
const exportSize = (fmt, requested = 3) => {
  const { w, h } = FORMATS[fmt];
  const scale = canvasScaleWithinArea(w, h, requested);
  return [Math.floor(w * scale), Math.floor(h * scale)];
};

describe('M12: dimensões do PNG exportado nos 3 formatos do carrossel', () => {
  it('Feed 4:5 sai 3240 x 4050', () => expect(exportSize('carrossel')).toEqual([3240, 4050]));
  it('Quadrado sai 3240 x 3240', () => expect(exportSize('quadrado')).toEqual([3240, 3240]));
  it('Stories sai 2160 x 3840 (2× inteiro, 4K vertical), nunca 2991 x 5318', () => expect(exportSize('stories')).toEqual([2160, 3840]));
  it('Apresentação sai 3840 x 2160', () => expect(exportSize('apresentacao')).toEqual([3840, 2160]));
  it('a escala é sempre inteira e cada arquivo é múltiplo exato do formato', () => {
    for (const fmt of ['carrossel', 'quadrado', 'stories', 'apresentacao']) {
      const { w, h } = FORMATS[fmt];
      const scale = canvasScaleWithinArea(w, h, 3);
      expect(Number.isInteger(scale)).toBe(true);
      const [width, height] = exportSize(fmt);
      expect(width * h).toBe(height * w);
      expect(width * height).toBeLessThanOrEqual(IOS_CANVAS_MAX_AREA);
    }
  });
});

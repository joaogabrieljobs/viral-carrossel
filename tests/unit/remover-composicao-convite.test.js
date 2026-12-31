// 31/12/2026: tirar o desenho do modelo pronto deixava o convite da foto por
// cima do título, porque o desenho grava o texto em cima.
import { describe, expect, it } from 'vitest';
import { removeCanvasLayoutSlides } from '../../src/utils/canvas-zones.js';

const card = (extra = {}, canvas = {}) => ({
  id: 'c', title: 'Título', layout: 'tl', imageQuery: 'loja vazia', imgMode: 'dalle', bgImage: null,
  ...extra, canvas: { source: 'social-preset', applied: true, zones: {}, ...canvas },
});
const remover = (s) => removeCanvasLayoutSlides([s])[0];

describe('remover composição com foto por inserir', () => {
  it('desce o texto e mantém o lado', () => {
    expect(remover(card())).toMatchObject({ canvas: null, layout: 'bl' });
    expect(remover(card({ layout: 'tc' })).layout).toBe('bc');
  });

  it('não mexe em card com foto, sem intenção de foto, já embaixo ou ajustado pela pessoa', () => {
    expect(remover(card({ bgImage: 'data:image/gif;base64,AA' })).layout).toBe('tl');
    expect(remover(card({ imageQuery: '', imgMode: 'none' })).layout).toBe('tl');
    expect(remover(card({ layout: 'mc' })).layout).toBe('mc');
    expect(remover(card({}, { userEdited: true })).layout).toBe('tl');
    expect(remover(card({}, { source: 'manual' })).layout).toBe('tl');
  });
});

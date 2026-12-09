// Relatório 09/12, item 16 (defeito 14): a moldura só aceitava "cobrir".
// photoCropState convertia todo encaixe que não fosse custom em cover, e o
// "Mais quadrado" (foto inteira) se perdia no primeiro arrasto do recorte.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { panPhoto, photoCropState, photoFitPatch, zoomPhoto } from '../../src/utils/photo-frame.js';
import PhotoFrameEditor, { PHOTO_FRAME_Z } from '../../src/components/card/PhotoFrameEditor.jsx';

// Moldura 1000×500, foto quadrada 2000×2000: inteira, ela vira 500×500.
const geo = { frameW: 1000, frameH: 500, imageW: 2000, imageH: 2000 };

describe('moldura: foto inteira sobrevive ao recorte', () => {
  it('"Mais quadrado" (contain) continua contain depois de arrastar e de dar zoom', () => {
    const state = photoCropState({ bgFit: 'contain', bgX: 50, bgY: 50, bgZoom: 100 });
    expect(state.bgFit).toBe('contain');
    expect(panPhoto(state, 40, 30, geo).bgFit).toBe('contain');
    expect(zoomPhoto(state, 1.3).bgFit).toBe('contain');
  });

  it('foto inteira sem zoom não anda (não há sobra); com zoom, anda no eixo que sobra', () => {
    const state = photoCropState({ bgFit: 'contain', bgX: 50, bgY: 50, bgZoom: 100 });
    expect(panPhoto(state, 100, 100, geo)).toMatchObject({ bgX: 50, bgY: 50 });
    // Zoom 300: a foto vira 1500×1500; sobra 500 na largura e 1000 na altura.
    const zoomed = photoCropState({ bgFit: 'contain', bgX: 50, bgY: 50, bgZoom: 300 });
    expect(panPhoto(zoomed, -100, 0, geo)).toMatchObject({ bgX: 70, bgY: 50, bgFit: 'contain' });
  });

  it('cover e custom continuam como eram', () => {
    expect(photoCropState({ bgFit: 'cover' }).bgFit).toBe('cover');
    expect(photoCropState({}).bgFit).toBe('cover');
    expect(photoCropState({ bgFit: 'custom', bgZoom: 60 }).bgFit).toBe('custom');
  });
});

describe('moldura: "Foto inteira / Preencher"', () => {
  it('troca o encaixe e recentraliza sem zoom', () => {
    expect(photoFitPatch('contain')).toEqual({ bgFit: 'contain', bgX: 50, bgY: 50, bgZoom: 100, photoFraming: 'manual' });
    expect(photoFitPatch('cover')).toEqual({ bgFit: 'cover', bgX: 50, bgY: 50, bgZoom: 100, photoFraming: 'manual' });
  });

  it('a moldura selecionada mostra os dois botões, com o atual marcado', () => {
    const html = renderToStaticMarkup(React.createElement(PhotoFrameEditor, {
      rect: { x: 10, y: 10, w: 50, h: 60 }, frame: { w: 1920, h: 1080 },
      slide: { bgFit: 'contain' }, imageSrc: '', onPatch: () => {},
    }));
    expect(html).toContain('Foto inteira');
    expect(html).toContain('Preencher');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Foto inteira/);
    // A moldura continua acima do texto e da foto por cima (duplo clique chega nela).
    expect(html).toContain(`z-index:${PHOTO_FRAME_Z}`);
  });
});

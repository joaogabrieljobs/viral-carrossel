// João, 08/12: "ao importar foto para um slide sem imagem ele deve vir pra
// cima do card para ser editada". Deck MUSA, slide 3 (Ensaio fotográfico,
// página de dados com três passos): a foto importada ficava gravada, mas a
// página tem blocos, a família não reserva lugar de foto nela e a zona
// continuava inativa (96, 94, 1, 1). "Foto importada" e nada aparecia.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PRESENTATION_VISUAL_PRESETS, getPresentationCompositionOverrides } from '../../src/styles/presentation-presets.jsx';
import { restorePresentationPhotoComposition } from '../../src/utils/presentation-composition.js';
import { FAMILY_KEYS, familyFromPresetId } from '../../src/utils/presentation-families.js';
import { slideForFormatDisplay } from '../../src/utils/format-view.js';
import { SlideCardInner } from '../../src/components/card/SlideCardInner.jsx';
import { DEFAULT_BRAND } from '../../src/utils/doc-schema.js';

const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const PRESETS = PRESENTATION_VISUAL_PRESETS.map(preset => preset.id);
const passos = [{ type: 'steps', items: [
  { title: 'DNA de identidade', body: 'O personagem, com o mesmo rosto em todas as cenas.' },
  { title: 'DNA de marca', body: 'Cores, tom e elementos visuais da marca.' },
  { title: 'DNA de locação', body: 'O cenário que se repete em toda geração.' },
] }];

function paginaComBlocos(preset) {
  const slide = { title: 'Consistência é o produto central', subtitle: 'O usuário cadastra uma vez o que não pode mudar.',
    presentationBlocks: passos, presentationPlan: { visualRole: 'content' } };
  return { ...slide, ...getPresentationCompositionOverrides(preset, { slide, index: 2, count: 10 }) };
}
const cruza = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01
  && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01;
const visivel = zona => zona && zona.w >= 20 && zona.h >= 20 && zona.x >= 0 && zona.y >= 0
  && zona.x + zona.w <= 100.01 && zona.y + zona.h <= 100.01;

// 09/12 (item 14): nos estilos prontos a página de passos passou a ter coluna
// de foto. A foto importada sai da zona inativa para essa coluna, ao lado do
// quadro, em vez de vir por cima dele. "Por cima" continua para zona que a
// pessoa já moveu (e no Livre).
describe('foto importada em página de blocos fica visível', () => {
  it('Ensaio fotográfico, página de passos: a foto importada sai da zona inativa para a coluna ao lado do quadro', () => {
    const pagina = paginaComBlocos('presentation_photo_essay');
    expect(pagina.presentationSuppressPhoto).toBe(true);
    expect(pagina.canvas.zones.photo).toEqual({ x: 96, y: 94, w: 1, h: 1 });
    const importada = { ...pagina, bgImage: FOTO, bgImageId: 'img_1', bgImageSource: 'imported' };
    const vista = slideForFormatDisplay(importada, 'apresentacao', {}, 'apresentacao');
    expect(vista.presentationSuppressPhoto).toBe(false);
    expect(vista.presentationPhotoOnTop).toBeUndefined();
    expect(visivel(vista.canvas.zones.photo)).toBe(true);
    expect(cruza(vista.canvas.zones.photo, vista.canvas.zones.evidence)).toBe(false);
    // Os passos continuam na página; só a foto ganha lugar.
    expect(vista.presentationBlocks).toEqual(passos);
    expect(importada.presentationSuppressPhoto).toBe(true);
  });

  it('em toda família, a foto importada numa página de blocos fica visível', () => {
    const falhas = [];
    for (const family of FAMILY_KEYS) {
      const preset = PRESETS.find(id => familyFromPresetId(id) === family);
      const pagina = paginaComBlocos(preset);
      if (!pagina.presentationSuppressPhoto) continue;
      const vista = restorePresentationPhotoComposition({ ...pagina, bgImage: FOTO, bgImageId: 'x', bgImageSource: 'imported' });
      if (vista.presentationSuppressPhoto || !visivel(vista.canvas.zones.photo) || cruza(vista.canvas.zones.photo, vista.canvas.zones.evidence)) {
        falhas.push(`${family}: suprimida ${vista.presentationSuppressPhoto}, zona ${JSON.stringify(vista.canvas.zones.photo)}`);
      }
    }
    expect(falhas).toEqual([]);
  });

  it('a zona que a pessoa já moveu ou redimensionou é mantida', () => {
    const pagina = paginaComBlocos('presentation_photo_essay');
    const movida = { x: 10, y: 20, w: 30, h: 40 };
    const vista = restorePresentationPhotoComposition({ ...pagina, bgImage: FOTO, bgImageId: 'x', bgImageSource: 'imported',
      canvas: { ...pagina.canvas, zones: { ...pagina.canvas.zones, photo: movida } } });
    expect(vista.canvas.zones.photo).toEqual(movida);
    expect(vista.presentationPhotoOnTop).toBe(true);
  });

  it('foto do roteiro (não importada) numa página de blocos continua fora, como a família desenha', () => {
    const pagina = paginaComBlocos('presentation_photo_essay');
    const vista = restorePresentationPhotoComposition({ ...pagina, bgImage: FOTO, bgImageId: 'x', bgImageSource: 'ai' });
    expect(vista.presentationSuppressPhoto).toBe(true);
    expect(vista.presentationPhotoOnTop).toBeUndefined();
  });

  it('no card, a foto importada fica na própria coluna, abaixo do texto e dos blocos', () => {
    const pagina = paginaComBlocos('presentation_photo_essay');
    const vista = slideForFormatDisplay({ ...pagina, bgImage: FOTO, bgImageId: 'img_1', bgImageSource: 'imported' }, 'apresentacao', {}, 'apresentacao');
    const html = renderToStaticMarkup(React.createElement(SlideCardInner, {
      slide: vista, brand: { ...DEFAULT_BRAND, showHandle: false, logo: null }, fmt: 'apresentacao', num: 3, total: 10, scale: 1, creativePreset: 'apresentacao',
    }));
    const zona = html.match(/<div[^>]*data-vc-photo-zone="1"[^>]*>/)?.[0] || '';
    expect(zona).not.toBe('');
    const z = Number(zona.match(/z-index:\s*(\d+)/)?.[1]);
    expect(z).toBeLessThan(5);
  });
});

// João, 08/12: "cria a função enviar para trás, enviar para frente, trazer
// pra frente…" (menu do Canva) e "ao aplicar a foto ela fica presa como fundo
// em vez de ficar como elemento solto e manipulável". A foto importada numa
// página com blocos vinha por cima (zIndex 7), mas a moldura com as alças
// ficava em 3, embaixo da própria foto: o arrasto caía na foto, que só
// reenquadrava, e não dava para redimensionar.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  layerActionForKey, layerAvailability, layerPatch, layerZValues, moveInStack, readLayerStack,
  storedLayerZ, toggleLockPatch, isElementLocked, LAYER_Z_MAX,
} from '../../src/utils/card-layers.js';
import { duplicateOverlayPatch, makeTextOverlay, normalizeOverlays } from '../../src/utils/card-overlays.js';
import PhotoFrameEditor, { PHOTO_FRAME_Z, elementAbovePhotoAt } from '../../src/components/card/PhotoFrameEditor.jsx';
import { applyFormatEdit, slideForFormatDisplay } from '../../src/utils/format-view.js';
import { SlideCardInner } from '../../src/components/card/SlideCardInner.jsx';
import { DEFAULT_BRAND } from '../../src/utils/doc-schema.js';

/** DOM mínimo: um contêiner com filhos que têm atributos e zIndex. */
function fakeCard(children) {
  const parent = { children: [] };
  const nodes = children.map(([attr, key, z]) => ({
    attrs: { [attr]: key },
    z,
    style: {},
    parentElement: parent,
    getAttribute(name) { return this.attrs[name] ?? null; },
  }));
  parent.children = nodes;
  return {
    querySelectorAll: () => nodes,
    querySelector: () => nodes[0],
    nodes,
  };
}
const zOf = (node) => String(node.z);

describe('pilha de camadas lida do card', () => {
  const card = fakeCard([
    ['data-vc-movable', 'photo', 7],
    ['data-vc-movable', 'title', 6],
    ['data-vc-movable', 'subtitle', 6],
    ['data-vc-layer', 'blocks', 5],
    ['data-vc-movable', 'ov_a', 27],
  ]);

  it('ordena de trás para frente; no empate vale a ordem no HTML', () => {
    const stack = readLayerStack(card, 'photo', zOf);
    expect(stack.map((item) => item.key)).toEqual(['blocks', 'title', 'subtitle', 'photo', 'ov_a']);
  });

  it('cada comando move uma casa ou vai para a ponta', () => {
    const keys = ['blocks', 'title', 'subtitle', 'photo', 'ov_a'];
    expect(moveInStack(keys, 'photo', 'backward')).toEqual(['blocks', 'title', 'photo', 'subtitle', 'ov_a']);
    expect(moveInStack(keys, 'photo', 'forward')).toEqual(['blocks', 'title', 'subtitle', 'ov_a', 'photo']);
    expect(moveInStack(keys, 'photo', 'back')).toEqual(['photo', 'blocks', 'title', 'subtitle', 'ov_a']);
    expect(moveInStack(keys, 'photo', 'front')).toEqual(['blocks', 'title', 'subtitle', 'ov_a', 'photo']);
  });

  it('enviar a foto para o fundo a põe atrás do texto e dos blocos', () => {
    const stack = readLayerStack(card, 'photo', zOf);
    const patch = layerPatch({}, stack, 'photo', 'back');
    const z = patch.elementLayers;
    expect(z.photo).toBeLessThan(z.blocks);
    expect(z.blocks).toBeLessThan(z.title);
    expect(z.title).toBeLessThan(z.subtitle);
    expect(z.subtitle).toBeLessThan(z.ov_a);
    // Reaproveita a faixa que já existia: não desce abaixo do fundo do card.
    expect(Math.min(...Object.values(z))).toBe(5);
  });

  it('zIndex estritamente crescente e abaixo das alças da foto', () => {
    const stack = [{ key: 'a', z: 38 }, { key: 'b', z: 38 }, { key: 'c', z: 2 }];
    const values = layerZValues(stack, ['c', 'a', 'b']);
    expect(values.c).toBe(2);
    expect(values.a).toBe(38);
    expect(values.b).toBeLessThanOrEqual(LAYER_Z_MAX);
    expect(PHOTO_FRAME_Z).toBeGreaterThan(LAYER_Z_MAX);
  });

  it('nada muda quando o elemento já está na ponta', () => {
    const stack = readLayerStack(card, 'ov_a', zOf);
    expect(layerPatch({}, stack, 'ov_a', 'front')).toBeNull();
    expect(layerAvailability(stack, 'ov_a')).toEqual({ forward: false, front: false, backward: true, back: true });
    expect(layerAvailability(stack, 'blocks')).toEqual({ forward: true, front: true, backward: false, back: false });
  });

  it('elemento escondido não entra na pilha', () => {
    const hidden = fakeCard([
      ['data-vc-movable', 'photo', 2],
      ['data-vc-movable', 'title', 4],
    ]);
    hidden.nodes[1].style.display = 'none';
    expect(readLayerStack(hidden, 'photo', zOf).map((item) => item.key)).toEqual(['photo']);
  });
});

describe('atalhos de camada', () => {
  it('⌘] / ⌘[ e, com Option, topo e fundo (no Mac o Option muda o caractere)', () => {
    expect(layerActionForKey({ metaKey: true, key: ']', code: 'BracketRight' })).toBe('forward');
    expect(layerActionForKey({ metaKey: true, key: '[', code: 'BracketLeft' })).toBe('backward');
    expect(layerActionForKey({ metaKey: true, altKey: true, key: '‘', code: 'BracketRight' })).toBe('front');
    expect(layerActionForKey({ ctrlKey: true, altKey: true, key: '[', code: 'BracketLeft' })).toBe('back');
    expect(layerActionForKey({ key: ']', code: 'BracketRight' })).toBeNull();
    expect(layerActionForKey({ metaKey: true, key: 'd', code: 'KeyD' })).toBeNull();
  });
});

describe('travar posição', () => {
  it('alterna a chave na lista do slide', () => {
    const locked = { ...toggleLockPatch({}, 'photo') };
    expect(isElementLocked(locked, 'photo')).toBe(true);
    expect(isElementLocked({ ...locked, ...toggleLockPatch(locked, 'photo') }, 'photo')).toBe(false);
  });
});

describe('duplicar elemento inserido', () => {
  it('cópia logo acima do original, deslocada, com posição e camada próprias', () => {
    const ov = { ...makeTextOverlay({ x: 20, y: 30 }), id: 'orig' };
    const other = { ...makeTextOverlay({ x: 60, y: 60 }), id: 'outro' };
    const slide = {
      overlays: [ov, other],
      elementOffsets: { ov_orig: { x: 4, y: -2 } },
      elementLayers: { ov_orig: 12 },
    };
    const { patch, newKey } = duplicateOverlayPatch(slide, 'orig');
    const list = normalizeOverlays(patch.overlays);
    expect(list.map((o) => o.id)).toEqual(['orig', newKey.slice(3), 'outro']);
    expect(list[1]).toMatchObject({ x: 23, y: 33, text: ov.text, type: 'text' });
    expect(patch.elementOffsets[newKey]).toEqual({ x: 4, y: -2 });
    expect(patch.elementLayers[newKey]).toBe(12);
  });

  it('não passa do limite de elementos do card', () => {
    const full = Array.from({ length: 12 }, (_, i) => ({ ...makeTextOverlay(), id: `t${i}` }));
    expect(duplicateOverlayPatch({ overlays: full }, 't0')).toBeNull();
    expect(duplicateOverlayPatch({ overlays: full.slice(0, 2) }, 'nao-existe')).toBeNull();
  });
});

describe('ordem e trava ficam na proporção aberta', () => {
  it('apresentação: a edição vai para a vista e volta na exibição', () => {
    const doc = {
      fmt: 'apresentacao',
      creativePreset: 'apresentacao',
      slides: [{ id: 's1', title: 'T', canvas: { zones: { photo: { x: 0, y: 0, w: 50, h: 100 } } } }],
      formatViews: { apresentacao: { slides: {} } },
    };
    const edited = applyFormatEdit(doc, 0, { elementLayers: { photo: 9 }, lockedElements: ['photo'] });
    const shown = slideForFormatDisplay(edited.slides[0], edited.fmt, edited.formatViews, edited.creativePreset);
    expect(storedLayerZ(shown, 'photo')).toBe(9);
    expect(isElementLocked(shown, 'photo')).toBe(true);
  });
});

describe('moldura da foto acima de tudo quando selecionada', () => {
  it('fica acima da foto importada por cima (7), do texto e dos elementos', () => {
    const html = renderToStaticMarkup(React.createElement(PhotoFrameEditor, {
      rect: { x: 10, y: 10, w: 40, h: 40 },
      frame: { w: 1920, h: 1080 },
      slide: {},
      imageSrc: '',
      onPatch: () => {},
    }));
    expect(html).toContain(`z-index:${PHOTO_FRAME_Z}`);
    expect(PHOTO_FRAME_Z).toBeGreaterThan(32);
  });

  it('toque sem arrasto passa para o elemento por cima da foto naquele ponto', () => {
    const editorNode = { closest: () => null };
    const title = { getAttribute: () => 'title' };
    const titleText = { closest: () => title };
    const root = { contains: (node) => node === editorNode };
    const doc = { elementsFromPoint: () => [editorNode, titleText] };
    expect(elementAbovePhotoAt(root, 1, 1, doc)).toBe(title);
    const photo = { getAttribute: () => 'photo' };
    const photoLayer = { closest: () => photo };
    expect(elementAbovePhotoAt(root, 1, 1, { elementsFromPoint: () => [editorNode, photoLayer, titleText] })).toBeNull();
  });
});

describe('camada gravada chega ao card', () => {
  const base = {
    id: 'c1',
    num: 1,
    title: 'Consistência é o produto central',
    subtitle: 'Apoio',
    layout: 'tl',
    align: 'left',
    photoRegion: 'full',
    bgImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    canvas: {
      enabled: false, applied: true, variant: 'classic', source: 'presentation-preset', preserveZones: true,
      zones: {
        photo: { x: 50, y: 0, w: 50, h: 100 },
        title: { x: 5, y: 10, w: 40, h: 20 },
        subtitle: { x: 5, y: 40, w: 40, h: 20 },
      },
    },
    presentationCompositionVersion: 3,
  };
  const render = (slide) => renderToStaticMarkup(React.createElement(SlideCardInner, {
    slide, brand: DEFAULT_BRAND, fmt: 'apresentacao', num: 1, total: 1, scale: 1, forExport: true,
  }));

  it('foto enviada para o fundo e título trazido para frente', () => {
    const html = render({ ...base, elementLayers: { photo: 1, title: 30 } });
    const photoTag = html.match(/<div[^>]*data-vc-photo-zone="1"[^>]*>/)?.[0] || '';
    const titleTag = html.match(/<div[^>]*data-vc-zone="title"[^>]*>/)?.[0] || '';
    expect(photoTag).toContain('z-index:1');
    expect(titleTag).toContain('z-index:30');
  });

  it('sem camada gravada o card não muda', () => {
    const html = render(base);
    const photoTag = html.match(/<div[^>]*data-vc-photo-zone="1"[^>]*>/)?.[0] || '';
    expect(photoTag).toContain('z-index:2');
  });
});

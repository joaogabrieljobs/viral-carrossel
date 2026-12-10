// João, 09/12: "atualize tudo" depois da verificação do MCP. Camadas, trava,
// foto solta e duplicar elemento chegaram ao app em 08/12 (3228957), mas o
// patch visual do MCP recusava `elementLayers` e `lockedElements`.
import { describe, expect, it } from 'vitest';
import {
  applyVisualPatchToEntry, projectDesignView, validateVisualPatch, VISUAL_PATCH_SCHEMA,
} from '../../api/_lib/visual-patch.js';
import { LAYER_Z_MAX } from '../../src/utils/card-layers.js';
import { MAX_CARD_OVERLAYS } from '../../src/utils/card-overlays.js';

function entry(slideExtra = {}) {
  return {
    id: 'p1', name: 'Projeto',
    doc: {
      brand: { titleColor: '#111111' },
      slides: [
        {
          id: 's1', title: 'Título', subtitle: 'Apoio', bgImageAssetId: 'foto-1',
          canvas: { enabled: false, applied: true, variant: 'classic', zones: {
            photo: { x: 0, y: 0, w: 100, h: 100 }, title: { x: 5, y: 10, w: 40, h: 20 },
          } },
          bgZoom: 140, bgX: 30, bgY: 70,
          overlays: [{ id: 'cta1', type: 'cta', text: 'Fale comigo', x: 40, y: 80 }],
          elementOffsets: { ov_cta1: { x: 2, y: -1 } },
          elementLayers: { ov_cta1: 27 },
          ...slideExtra,
        },
        { id: 's2', title: 'Outro', subtitle: '' },
      ],
    },
  };
}

describe('camadas pelo MCP', () => {
  it('grava o zIndex de cada elemento e apaga com null, sem mexer no resto', () => {
    const before = entry({ elementLayers: { ov_cta1: 27, subtitle: 9 } });
    const result = applyVisualPatchToEntry(before, {
      elementLayers: { photo: 1, title: 30, subtitle: null },
    }, ['s1']);
    const slide = result.entry.doc.slides[0];
    expect(slide.elementLayers).toEqual({ ov_cta1: 27, photo: 1, title: 30 });
    expect(slide.title).toBe('Título');
    expect(result.changes).toEqual([{ slideId: 's1', index: 0, fields: ['elementLayers'] }]);
  });

  it('aceita as chaves do card, os blocos e os elementos inseridos; recusa o resto', () => {
    expect(validateVisualPatch({ elementLayers: { blocks: 2, logo: 12, ov_cta1: 38 } }).elementLayers)
      .toEqual({ blocks: 2, logo: 12, ov_cta1: 38 });
    for (const bad of [
      { elementLayers: { photo: LAYER_Z_MAX + 1 } },
      { elementLayers: { photo: -1 } },
      { elementLayers: { photo: 2.5 } },
      { elementLayers: { fundo: 3 } },
      { elementLayers: { __proto__: 3 } },
      { elementLayers: {} },
    ]) expect(() => validateVisualPatch(bad)).toThrow(/Campo visual inválido/);
  });

  it('o projeto lido mostra a ordem gravada', () => {
    const view = projectDesignView({ id: 'p1', version: 3, entry: entry({ lockedElements: ['photo'] }) });
    expect(view.slides[0].visual.elementLayers).toEqual({ ov_cta1: 27 });
    expect(view.slides[0].visual.lockedElements).toEqual(['photo']);
  });
});

describe('trava de posição pelo MCP', () => {
  it('troca a lista inteira, sem repetição, e lista vazia destrava tudo', () => {
    const locked = applyVisualPatchToEntry(entry(), { lockedElements: ['photo', 'ov_cta1'] }, ['s1']);
    expect(locked.entry.doc.slides[0].lockedElements).toEqual(['photo', 'ov_cta1']);
    const freed = applyVisualPatchToEntry(locked.entry, { lockedElements: [] }, ['s1']);
    expect(freed.entry.doc.slides[0].lockedElements).toEqual([]);
    expect(() => validateVisualPatch({ lockedElements: ['photo', 'photo'] })).toThrow(/Campo visual inválido/);
    expect(() => validateVisualPatch({ lockedElements: ['qualquer'] })).toThrow(/Campo visual inválido/);
    expect(() => validateVisualPatch({ lockedElements: 'photo' })).toThrow(/Campo visual inválido/);
  });
});

describe('soltar a foto do fundo pelo MCP', () => {
  it('faz o mesmo que o menu do app: moldura no meio e recorte padrão', () => {
    const result = applyVisualPatchToEntry(entry(), { detachPhoto: true }, ['s1']);
    const slide = result.entry.doc.slides[0];
    expect(slide.canvas.zones.photo).toEqual({ x: 25, y: 20, w: 50, h: 60 });
    expect(slide.canvas.zones.title).toEqual({ x: 5, y: 10, w: 40, h: 20 });
    expect(slide.canvas.userEdited).toBe(true);
    expect(slide).toMatchObject({ bgZoom: 100, bgX: 50, bgY: 50, bgImageAssetId: 'foto-1' });
    expect(result.changes[0].fields).toEqual(['detachPhoto']);
  });

  it('recusa card sem foto ocupando o card', () => {
    const small = entry({ canvas: { applied: true, zones: { photo: { x: 60, y: 10, w: 30, h: 80 } } } });
    expect(() => applyVisualPatchToEntry(small, { detachPhoto: true }, ['s1']))
      .toThrow(/foto que ocupa o card/);
    expect(() => applyVisualPatchToEntry(entry({ bgImageAssetId: undefined }), { detachPhoto: true }, ['s1']))
      .toThrow(/foto que ocupa o card/);
    expect(() => validateVisualPatch({ detachPhoto: false })).toThrow(/Campo visual inválido/);
  });
});

describe('duplicar elemento pelo MCP', () => {
  it('copia o elemento logo acima do original, deslocado, com posição e camada próprias', () => {
    const before = entry();
    const result = applyVisualPatchToEntry(before, { duplicateOverlay: { overlayId: 'cta1' } }, ['s1']);
    const slide = result.entry.doc.slides[0];
    expect(slide.overlays).toHaveLength(2);
    const [orig, copy] = slide.overlays;
    expect(orig.id).toBe('cta1');
    expect(copy).toMatchObject({ type: 'cta', text: 'Fale comigo', x: 43, y: 83 });
    expect(copy.id).not.toBe('cta1');
    expect(slide.elementOffsets[`ov_${copy.id}`]).toEqual({ x: 2, y: -1 });
    expect(slide.elementLayers[`ov_${copy.id}`]).toBe(27);
    expect(result.changes[0].fields).toEqual(['duplicateOverlay']);
    // Mesmo pedido gera o mesmo ID: a prévia mostra o que o apply grava.
    const again = applyVisualPatchToEntry(before, { duplicateOverlay: { overlayId: 'cta1' } }, ['s1']);
    expect(again.entry.doc.slides[0].overlays[1].id).toBe(copy.id);
  });

  it('recusa elemento que não existe e card no limite', () => {
    expect(() => applyVisualPatchToEntry(entry(), { duplicateOverlay: { overlayId: 'nada' } }, ['s1']))
      .toThrow(/não encontrado/);
    const full = Array.from({ length: MAX_CARD_OVERLAYS }, (_, i) => ({ id: `t${i}`, type: 'text', text: 'x' }));
    expect(() => applyVisualPatchToEntry(entry({ overlays: full }), { duplicateOverlay: { overlayId: 't0' } }, ['s1']))
      .toThrow(/limite/);
  });
});

describe('esquema publicado', () => {
  it('descreve os campos novos para o agente', () => {
    expect(VISUAL_PATCH_SCHEMA.slide.elementLayers).toBeTruthy();
    expect(VISUAL_PATCH_SCHEMA.slide.lockedElements).toBeTruthy();
    expect(VISUAL_PATCH_SCHEMA.detachPhoto).toBeTruthy();
    expect(VISUAL_PATCH_SCHEMA.duplicateOverlay).toBeTruthy();
    expect(VISUAL_PATCH_SCHEMA.notes.join(' ')).toMatch(/elementLayers/);
  });
});

// MOONT-MCP-04 (revisão do MCP de 09/12; decisão do João em 10/12: "Sim,
// recusar com 409"). No app, elemento travado não anda. Antes, o patch visual
// do MCP movia elemento travado sem avisar.
import { describe, expect, it } from 'vitest';
import { applyVisualPatchToEntry, lockedElementHits, VISUAL_PATCH_SCHEMA } from '../../api/_lib/visual-patch.js';
import { mcpToolError } from '../../api/mcp.js';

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
            evidence: { x: 30, y: 30, w: 60, h: 50 },
          } },
          overlays: [{ id: 'cta1', type: 'cta', text: 'Fale comigo', x: 40, y: 80 }],
          elementOffsets: { title: { x: 0, y: 0 } },
          lockedElements: ['photo', 'title', 'ov_cta1', 'blocks'],
          ...slideExtra,
        },
        { id: 's2', title: 'Outro', subtitle: '' },
      ],
    },
  };
}

const lockedError = (fn) => {
  try { fn(); } catch (error) { return error; }
  throw new Error('esperava recusa');
};

describe('MOONT-MCP-04: trava do app vale no MCP', () => {
  it('aceite: mover elemento travado é recusado com 409 visual_element_locked e diz onde', () => {
    const error = lockedError(() => applyVisualPatchToEntry(entry(), { elementOffsets: { title: { x: 5, y: 5 } } }, ['s1']));
    expect(error).toMatchObject({ status: 409, code: 'visual_element_locked' });
    expect(error.lockedHits).toEqual([{ slideId: 's1', index: 0, elements: ['title'] }]);
    expect(error.message).toMatch(/card 1 \(title\)/);
  });

  it('cobre zona da foto e do quadro, x/y do elemento inserido e soltar foto travada', () => {
    const slide = entry().doc.slides[0];
    expect(lockedElementHits(slide, { canvas: { zones: { photo: { x: 10, y: 10, w: 50, h: 50 } } } })).toEqual(['photo']);
    expect(lockedElementHits(slide, { canvas: { zones: { evidence: { x: 10, y: 10, w: 50, h: 50 } } } })).toEqual(['blocks']);
    expect(lockedElementHits(slide, { overlayStyles: { cta1: { x: 10 } } })).toEqual(['ov_cta1']);
    expect(lockedElementHits(slide, { detachPhoto: true })).toEqual(['photo']);
    expect(lockedElementHits(slide, { elementOffsets: { title: null } })).toEqual(['title']);
  });

  it('não trava o que não move: cor, camada, fonte, valor igual e elemento destravado', () => {
    const slide = entry().doc.slides[0];
    expect(lockedElementHits(slide, { overlayStyles: { cta1: { bg: '#000000', x: 40 } } })).toEqual([]);
    expect(lockedElementHits(slide, { elementLayers: { title: 10 } })).toEqual([]);
    expect(lockedElementHits(slide, { elementOffsets: { title: { x: 0, y: 0 }, subtitle: { x: 4, y: 4 } } })).toEqual([]);
    expect(lockedElementHits(slide, { canvas: { zones: { title: { x: 5, y: 10, w: 40, h: 20 } } } })).toEqual([]);
    const result = applyVisualPatchToEntry(entry(), { titleColor: '#222222', elementLayers: { title: 10 } }, ['s1']);
    expect(result.changes[0].fields).toEqual(['titleColor', 'elementLayers']);
  });

  it('unlock: true move quando a pessoa pediu, mantém a trava e avisa o que passou por cima', () => {
    const result = applyVisualPatchToEntry(entry(), { unlock: true, elementOffsets: { title: { x: 5, y: 5 } } }, ['s1']);
    const slide = result.entry.doc.slides[0];
    expect(slide.elementOffsets.title).toEqual({ x: 5, y: 5 });
    expect(slide.lockedElements).toEqual(['photo', 'title', 'ov_cta1', 'blocks']);
    expect(slide).not.toHaveProperty('unlock');
    expect(result.lockedOverrides).toEqual([{ slideId: 's1', index: 0, elements: ['title'] }]);
    expect(() => applyVisualPatchToEntry(entry(), { unlock: 'sim', titleColor: '#222222' }, ['s1'])).toThrow(/unlock só aceita true/);
  });

  it('card sem trava e projeto inteiro: só os cards com trava atingida contam', () => {
    const result = applyVisualPatchToEntry(entry({ lockedElements: [] }), { elementOffsets: { title: { x: 5, y: 5 } } });
    expect(result.changes.map(change => change.slideId)).toEqual(['s1', 's2']);
  });

  it('a recusa chega ao agente com lockedHits pelo MCP e o esquema explica a regra', () => {
    const error = lockedError(() => applyVisualPatchToEntry(entry(), { detachPhoto: true }, ['s1']));
    expect(mcpToolError(error, 'preview_visual_edit')).toMatchObject({
      code: 'visual_element_locked', lockedHits: [{ slideId: 's1', index: 0, elements: ['photo'] }],
    });
    expect(VISUAL_PATCH_SCHEMA.notes.join(' ')).toMatch(/visual_element_locked/);
  });
});

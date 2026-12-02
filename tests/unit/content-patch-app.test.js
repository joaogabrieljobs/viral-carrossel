// Editar por conversa, Task 1: o validador de texto do MCP em shared/, com
// quadro e rótulo só para o editor.
import { describe, expect, it } from 'vitest';
import { applyContentPatchToEntry, validateContentPatch } from '../../shared/content-patch.js';
import * as agentSide from '../../api/lib/content-patch.js';

const entry = () => ({ name: 'Deck', doc: { caption: '', slides: [{ id: 's1', title: 'Título', subtitle: 'Apoio longo.', bodyAfterImage: '', presentationBlocks: [] }] } });
const table = [{ type: 'comparison', headers: ['Item', 'Valor'], rows: [['A', '10'], ['B', '20']] }];

describe('validador compartilhado', () => {
  it('o lado do MCP exporta as mesmas funções e continua recusando quadro e rótulo', () => {
    expect(agentSide.validateContentPatch).toBe(validateContentPatch);
    expect(agentSide.applyContentPatchToEntry).toBe(applyContentPatchToEntry);
    expect(() => validateContentPatch({ slideEdits: [{ slideId: 's1', presentationBlocks: table }] })).toThrow(expect.objectContaining({ code: 'content_patch_invalid' }));
    expect(() => validateContentPatch({ slideEdits: [{ slideId: 's1', eyebrow: 'DADOS' }] })).toThrow(expect.objectContaining({ code: 'content_patch_invalid' }));
  });

  it('com app: true aceita quadro e rótulo e os registra nas mudanças', () => {
    const out = applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', subtitle: '', eyebrow: 'DADOS', presentationBlocks: table }] }, { app: true });
    expect(out.entry.doc.slides[0]).toMatchObject({ subtitle: '', eyebrow: 'DADOS', presentationBlocks: table });
    expect(Object.keys(out.changes[0].fields).sort()).toEqual(['eyebrow', 'presentationBlocks', 'subtitle']);
  });

  it('quadro fora do contrato é recusado, não gravado pela metade', () => {
    const bad = [{ type: 'steps', items: [{ title: 'Só um' }] }];
    expect(() => applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', presentationBlocks: bad }] }, { app: true })).toThrow(expect.objectContaining({ code: 'content_patch_invalid' }));
    expect(() => applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', eyebrow: 'x'.repeat(61) }] }, { app: true })).toThrow(expect.objectContaining({ code: 'content_patch_invalid' }));
  });
});

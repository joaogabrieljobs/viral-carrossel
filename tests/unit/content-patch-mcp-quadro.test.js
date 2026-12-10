// Relato de teste real (03/12): editar o texto pelo MCP deixava o quadro antigo
// no slide, e a prévia cortava o texto em 500 caracteres sem avisar.
import { describe, expect, it } from 'vitest';
import { applyContentPatchToEntry, CONTENT_PATCH_SCHEMA, previewText, PREVIEW_TEXT_MAX, slideBlockType, slideBlocksView } from '../../shared/content-patch.js';
import { projectDesignView } from '../../api/_lib/visual-patch.js';

const table = [{ type: 'comparison', headers: ['Item', 'Valor'], rows: [['A', '10'], ['B', '20']] }];
const table2 = [{ type: 'comparison', headers: ['Item', 'Valor'], rows: [['A', '15'], ['B', '25']] }];
const steps = [{ type: 'steps', items: [{ title: 'Um' }, { title: 'Dois' }, { title: 'Três' }] }];
const entry = () => ({ id: 'p1', name: 'Deck', doc: { caption: '', slides: [
  { id: 's1', title: 'Vendas', eyebrow: 'DADOS', subtitle: 'Crescemos 10 e 20.', bodyAfterImage: '', presentationBlocks: table },
  { id: 's2', title: 'Sem quadro', subtitle: 'Apoio.', bodyAfterImage: 'Corpo.' },
  { id: 's3', title: 'Social', subtitle: 'Card do Livre social.', socialBlocks: steps },
] } });

describe('MCP: quadro e rótulo', () => {
  it('get_project_content mostra rótulo, quadro e tipo do quadro', () => {
    const view = projectDesignView({ id: 'p1', version: 3, entry: entry() }, { includeText: true });
    expect(view.slides[0]).toMatchObject({ eyebrow: 'DADOS', presentationBlocks: table, blockType: 'comparison' });
    expect(view.slides[1]).toMatchObject({ eyebrow: '', presentationBlocks: [], blockType: 'none' });
    // Livre social: o quadro do card vem de socialBlocks, como no desenho.
    expect(view.slides[2]).toMatchObject({ presentationBlocks: steps, blockType: 'steps' });
    expect(projectDesignView({ id: 'p1', version: 3, entry: entry() }).slides[0].presentationBlocks).toBeUndefined();
  });

  it('texto novo com o quadro conferido grava os dois juntos', () => {
    const out = applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', subtitle: 'Crescemos 15 e 25.', eyebrow: 'NÚMEROS', presentationBlocks: table2 }] });
    expect(out.entry.doc.slides[0]).toMatchObject({ subtitle: 'Crescemos 15 e 25.', eyebrow: 'NÚMEROS', presentationBlocks: table2 });
    expect(Object.keys(out.changes[0].fields).sort()).toEqual(['eyebrow', 'presentationBlocks', 'subtitle']);
  });

  it('mesmo quadro reenviado confirma que continua certo e não conta como mudança', () => {
    const out = applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', title: 'Vendas do ano', presentationBlocks: table }] });
    expect(out.entry.doc.slides[0].title).toBe('Vendas do ano');
    expect(Object.keys(out.changes[0].fields)).toEqual(['title']);
  });

  it('texto mudado em card com quadro, sem o quadro no pedido, é recusado (o quadro não fica desatualizado)', () => {
    for (const field of ['title', 'subtitle', 'bodyAfterImage']) {
      expect(() => applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', [field]: 'Outro texto' }] }))
        .toThrow(expect.objectContaining({ code: 'content_block_stale', slideIds: ['s1'] }));
    }
    expect(() => applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's3', subtitle: 'Outro' }] }))
      .toThrow(expect.objectContaining({ code: 'content_block_stale' }));
    // Notas, direção de imagem e texto igual ao atual não tocam o quadro.
    const ok = applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', caption: 'Notas', imageQuery: 'gráfico de barras', subtitle: 'Crescemos 10 e 20.' }] });
    expect(ok.entry.doc.slides[0].presentationBlocks).toBe(table);
  });

  it('pôr, tirar ou trocar o tipo do quadro e pôr ou tirar o rótulo ficam no app', () => {
    const refused = patch => expect(() => applyContentPatchToEntry(entry(), { slideEdits: [patch] }))
      .toThrow(expect.objectContaining({ code: 'content_layout_change' }));
    refused({ slideId: 's2', presentationBlocks: table });
    refused({ slideId: 's1', presentationBlocks: [] });
    refused({ slideId: 's1', presentationBlocks: steps });
    refused({ slideId: 's1', eyebrow: '' });
    refused({ slideId: 's2', eyebrow: 'NOVO' });
    refused({ slideId: 's1', bodyAfterImage: 'Corpo novo', presentationBlocks: table });
    // Card sem quadro: [] é o que ele já tem.
    expect(applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's2', presentationBlocks: [], subtitle: 'Novo' }] }).entry.doc.slides[1].subtitle).toBe('Novo');
  });

  it('quadro fora do contrato é recusado inteiro', () => {
    expect(() => applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', presentationBlocks: [{ type: 'comparison', headers: ['Só'], rows: [] }] }] }))
      .toThrow(expect.objectContaining({ code: 'content_patch_invalid' }));
  });

  it('o editor (app: true) continua podendo pôr e tirar o quadro, porque recompõe o slide', () => {
    const out = applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's2', presentationBlocks: table, bodyAfterImage: '' }] }, { app: true });
    expect(out.entry.doc.slides[1].presentationBlocks).toEqual(table);
  });

  it('o esquema publicado descreve rótulo e quadro', () => {
    expect(CONTENT_PATCH_SCHEMA.slideEdits.fields).toHaveProperty('eyebrow');
    expect(CONTENT_PATCH_SCHEMA.slideEdits.fields).toHaveProperty('presentationBlocks');
    expect(CONTENT_PATCH_SCHEMA.notes.join(' ')).toContain('content_block_stale');
  });

  it('tipo e visão do quadro seguem a leitura do desenho', () => {
    expect(slideBlockType({ presentationBlocks: [], socialBlocks: steps })).toBe('none');
    expect(slideBlockType({ socialBlocks: steps })).toBe('steps');
    expect(slideBlocksView({ presentationBlocks: [{ type: 'quote', text: 'data:image/png;base64,AAAA', author: 'X' }] })[0].text).toBe('[mídia]');
  });
});

describe('prévia de texto', () => {
  it('texto curto volta inteiro, sem marca', () => {
    expect(previewText('Olá')).toBe('Olá');
    expect(previewText('x'.repeat(PREVIEW_TEXT_MAX))).toBe('x'.repeat(PREVIEW_TEXT_MAX));
  });

  it('texto cortado termina em "…" e informa o total de caracteres', () => {
    const long = 'a'.repeat(1234);
    expect(previewText(long)).toBe(`${'a'.repeat(PREVIEW_TEXT_MAX)}… (1234 caracteres no total)`);
    const out = applyContentPatchToEntry(entry(), { caption: long });
    expect(out.projectChanges.caption.after).toMatch(/… \(1234 caracteres no total\)$/);
  });

  it('mídia embutida continua fora da prévia', () => {
    expect(previewText('foto data:image/png;base64,AAAA fim')).toBe('foto [mídia] fim');
  });
});

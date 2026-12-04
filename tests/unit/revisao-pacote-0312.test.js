import { describe, expect, it } from 'vitest';
import { moveOverflowToSpeakerNotes } from '../../src/utils/editorial-review.js';
import { isEmptyCreationProject } from '../../src/utils/creation-empty-project.js';

// Revisão independente do pacote de 03/12.
describe('notas de excesso mantêm as quebras de linha', () => {
  it('lista longa vai para as notas por item, sem achatar as linhas', () => {
    const slide = { title: 'Etapas', subtitle: '', bodyAfterImage: '- Primeiro item da lista\n- Segundo item da lista\n- Terceiro item da lista' };
    const { slides } = moveOverflowToSpeakerNotes([slide], [{ bodyAfterImage: { maxChars: 50 } }]);
    expect(slides[0].bodyAfterImage).toBe('- Primeiro item da lista\n- Segundo item da lista');
    expect(slides[0].speakerNotes).toBe('- Terceiro item da lista');
  });
});

describe('criação que falhou só apaga projeto sem trabalho da pessoa', () => {
  const empty = { slides: [{ title: '', subtitle: '', bodyAfterImage: '' }] };
  it('projeto realmente vazio continua sendo vazio', () => {
    expect(isEmptyCreationProject(empty)).toBe(true);
  });
  it('material, contexto, pedido, referências ou logo seguram o projeto', () => {
    expect(isEmptyCreationProject({ ...empty, material: 'Slide 1\nRoteiro colado' })).toBe(false);
    expect(isEmptyCreationProject({ ...empty, contextMd: 'Contexto' })).toBe(false);
    expect(isEmptyCreationProject({ ...empty, quickPromptDraft: 'Pedido' })).toBe(false);
    expect(isEmptyCreationProject({ ...empty, styleKit: { refImages: [{ imageId: 'a', name: 'ref' }] } })).toBe(false);
    expect(isEmptyCreationProject({ ...empty, styleKit: { refImages: [], logo: { imageId: 'l' } } })).toBe(false);
  });
});

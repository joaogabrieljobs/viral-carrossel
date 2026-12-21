/** FE-60: no plano grátis, a aba antiga regravava a lista e apagava o projeto da outra. */
import { describe, expect, it } from 'vitest';
import { applyOtherTab, diffOtherTab, rebaseOtherTab } from '../../src/utils/library-tabs.js';

const p = (id, texto = id) => ({ id, texto, updatedAt: Math.random() });
const fingerprint = item => (item ? `${item.id}|${item.texto}` : '');
let n = 0;
const copy = item => ({ ...item, id: `copia-${++n}`, texto: `${item.texto} (cópia)` });
const juntar = ({ base, mine, disk, excluidos = [], ...extra }) => {
  const patch = diffOtherTab({ mine, mineBase: base, disk, diskBase: base, fingerprint, copy, isDeleted: id => excluidos.includes(id), ...extra });
  return { patch, textos: applyOtherTab(mine, patch).map(item => item.texto) };
};

describe('projetos entre abas', () => {
  it('sem mudança em outra aba não há nada a trazer', () => {
    expect(juntar({ base: [p('a')], mine: [p('a', 'editado aqui')], disk: [p('a')] }).patch).toBeNull();
  });

  it('projeto criado na outra aba entra', () => {
    expect(juntar({ base: [p('a')], mine: [p('a')], disk: [p('novo'), p('a')] }).textos).toEqual(['novo', 'a']);
  });

  it('edição da outra aba vale quando esta não mexeu; a daqui em outro projeto continua', () => {
    const { textos } = juntar({ base: [p('a'), p('b')], mine: [p('a'), p('b', 'b daqui')], disk: [p('a', 'a de lá'), p('b')] });
    expect(textos).toEqual(['a de lá', 'b daqui']);
  });

  it('o mesmo projeto editado nas duas: fica o daqui e o de lá vira cópia', () => {
    const { textos } = juntar({ base: [p('a')], mine: [p('a', 'daqui')], disk: [p('a', 'de lá')] });
    expect(textos).toEqual(['de lá (cópia)', 'daqui']);
  });

  it('a mesma edição nas duas não gera cópia', () => {
    expect(juntar({ base: [p('a')], mine: [p('a', 'x')], disk: [p('a', 'x')] }).patch).toBeNull();
  });

  it('excluído nesta aba não volta', () => {
    expect(juntar({ base: [p('a'), p('b')], mine: [p('b')], disk: [p('a'), p('b')] }).textos).toEqual(['b']);
  });

  it('excluído aqui e editado na outra aba: a edição fica com outro id, uma vez só', () => {
    const versoes = { mine: [], mineBase: [p('a')], disk: [p('a', 'editado lá')], diskBase: [p('a')], fingerprint, copy, isDeleted: id => id === 'a' };
    const patch = diffOtherTab(versoes);
    expect(applyOtherTab([], patch).map(item => item.texto)).toEqual(['editado lá (cópia)']);
    expect(patch.add[0].id).not.toBe('a');
    expect(diffOtherTab({ ...versoes, mine: patch.add, mineBase: rebaseOtherTab(versoes), diskBase: versoes.disk })).toBeNull();
  });

  it('excluído na outra aba sai; sumido sem exclusão confirmada fica', () => {
    const caso = { base: [p('a'), p('b')], mine: [p('a'), p('b')], disk: [p('b')] };
    expect(juntar({ ...caso, excluidos: ['a'] }).textos).toEqual(['b']);
    expect(juntar(caso).textos).toEqual(['a', 'b']);
  });

  it('excluído lá e editado aqui: a edição fica com outro id', () => {
    const { patch, textos } = juntar({ base: [p('a')], mine: [p('a', 'editado')], disk: [], excluidos: ['a'] });
    expect(textos).toEqual(['editado (cópia)']);
    expect(patch.movedTo.get('a')).toBe(patch.add[0].id);
  });

  it('aplicar duas vezes não duplica', () => {
    const { patch } = juntar({ base: [], mine: [], disk: [p('novo')] });
    expect(applyOtherTab(applyOtherTab([], patch), patch)).toHaveLength(1);
  });

  it('conflito já recebido não vira outra cópia, mesmo se a gravação falhar', () => {
    const versoes = { mine: [p('a', 'daqui')], mineBase: [p('a')], disk: [p('a', 'de lá')], diskBase: [p('a')], fingerprint, copy, isDeleted: () => false };
    const depois = { ...versoes, mine: applyOtherTab(versoes.mine, diffOtherTab(versoes)), mineBase: rebaseOtherTab(versoes), diskBase: versoes.disk };
    expect(diffOtherTab(depois)).toBeNull();
  });

  it('sem cópia nem lápide (marcas e pastas): conflito fica com esta aba e o que sumiu sai', () => {
    const extra = { copy: null, isDeleted: null };
    expect(juntar({ ...extra, base: [p('a'), p('b')], mine: [p('a', 'daqui'), p('b')], disk: [p('a', 'de lá')] }).textos).toEqual(['daqui']);
  });
});

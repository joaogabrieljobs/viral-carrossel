import { describe, expect, it } from 'vitest';
import { clampInsertIndex, insertSlideAt, moveSlideTo } from '../../src/utils/slide-order.js';

const deck = () => ['a', 'b', 'c'].map((id, i) => ({ id, num: i + 1 }));
const ids = (list) => list.map((s) => s.id).join('');
const nums = (list) => list.map((s) => s.num).join('');

describe('ordem das páginas', () => {
  it('insere antes de qualquer página e renumera', () => {
    expect(ids(insertSlideAt(deck(), 0, { id: 'n' }))).toBe('nabc');
    expect(ids(insertSlideAt(deck(), 1, { id: 'n' }))).toBe('anbc');
    expect(nums(insertSlideAt(deck(), 1, { id: 'n' }))).toBe('1234');
  });

  it('insere depois da última e limita posições fora do intervalo', () => {
    expect(ids(insertSlideAt(deck(), 3, { id: 'n' }))).toBe('abcn');
    expect(ids(insertSlideAt(deck(), 99, { id: 'n' }))).toBe('abcn');
    expect(ids(insertSlideAt(deck(), -4, { id: 'n' }))).toBe('nabc');
    expect(clampInsertIndex(3, 'x')).toBe(3);
  });

  it('move uma página para qualquer posição', () => {
    expect(ids(moveSlideTo(deck(), 0, 2))).toBe('bca');
    expect(ids(moveSlideTo(deck(), 2, 0))).toBe('cab');
    expect(nums(moveSlideTo(deck(), 2, 0))).toBe('123');
  });

  it('não mexe quando a posição é inválida', () => {
    const list = deck();
    expect(moveSlideTo(list, 1, 1)).toBe(list);
    expect(moveSlideTo(list, 0, 3)).toBe(list);
    expect(moveSlideTo(list, -1, 0)).toBe(list);
  });
});

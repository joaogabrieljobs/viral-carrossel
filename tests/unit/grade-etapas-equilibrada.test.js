import { describe, expect, it } from 'vitest';
import { balancedStepGrid } from '../../src/utils/presentation-quality.js';

// Prints do ZEUS (03/12): 5 etapas em 4 colunas deixavam o "05" sozinho na segunda linha.
describe('balancedStepGrid', () => {
  it('até 4 etapas fica numa linha só, como antes', () => {
    for (const n of [2, 3, 4]) expect(balancedStepGrid(n, 4)).toMatchObject({ columns: n, span: 1, lastRowStart: null });
  });
  it('5 etapas viram 3 em cima e 2 centralizadas embaixo', () => {
    expect(balancedStepGrid(5, 4)).toEqual({ columns: 3, tracks: 6, span: 2, lastRowFirst: 3, lastRowStart: 2 });
  });
  it('nenhuma linha fica com um item só quando há mais itens que colunas', () => {
    for (const n of [5, 6, 7]) {
      const g = balancedStepGrid(n, 4);
      expect(n - g.lastRowFirst).toBeGreaterThan(1);
    }
  });
});

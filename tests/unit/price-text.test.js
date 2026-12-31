import { describe, expect, it } from 'vitest';
import { keepPriceTogether } from '../../src/utils/price-text.js';

describe('preço não quebra no meio', () => {
  it('prende a moeda ao número sem mudar o tamanho do texto', () => {
    const text = 'Pão de fermento por R$ 18 e kit por US$ 40';
    const out = keepPriceTogether(text);
    expect(out).toBe('Pão de fermento por R$\u00a018 e kit por US$\u00a040');
    expect(out).toHaveLength(text.length);
  });
  it('não mexe no resto', () => {
    expect(keepPriceTogether('R$ por unidade, 18 pães')).toBe('R$ por unidade, 18 pães');
    expect(keepPriceTogether('R$18')).toBe('R$18');
    expect(keepPriceTogether(undefined)).toBeUndefined();
  });
});

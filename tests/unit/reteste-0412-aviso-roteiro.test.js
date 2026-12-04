// Reteste 21d1877 (04/12), M14: ao abrir a apresentação com roteiro próprio, o
// aviso dizia "Slides 3, 4, 5, 6, 8, 9: a redação mudou o seu texto, e o Moont
// montou o slide com as suas palavras, sem reescrever." (3 de 3): a frase diz
// que mudou e que não reescreveu. O que o código faz (finishOwnScriptPresentation,
// composedInCode): a versão da redação mudava o texto do bloco (ou não veio
// aproveitável duas vezes) e foi descartada; o slide foi montado em código com
// as palavras exatas da pessoa. "Não manteve" vale para os dois casos.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ownScriptPresentationNotice } from '../../src/utils/editorial-review.js';

describe('M14: aviso do roteiro próprio na apresentação', () => {
  it('vários slides: frase única, coerente com o que aconteceu', () => {
    expect(ownScriptPresentationNotice({ composedInCode: [2, 3, 4, 5, 7, 8] }))
      .toBe('Slides 3, 4, 5, 6, 8 e 9: a redação não manteve o seu texto, então o Moont montou esses slides com as suas palavras exatas.');
  });
  it('um slide', () => {
    expect(ownScriptPresentationNotice({ composedInCode: [9] }))
      .toBe('Slide 10: a redação não manteve o seu texto, então o Moont montou este slide com as suas palavras exatas.');
  });
  it('nada montado em código: sem aviso', () => {
    expect(ownScriptPresentationNotice({ composedInCode: [] })).toBe('');
    expect(ownScriptPresentationNotice(null)).toBe('');
  });
  it('o projeto usa esse aviso, e a frase contraditória sumiu', () => {
    const app = readFileSync(new URL('../../ViralCarrossel.jsx', import.meta.url), 'utf8');
    expect(app).not.toContain('a redação mudou o seu texto, e o Moont montou o slide com as suas palavras, sem reescrever');
    expect(app).toContain('ownScriptPresentationNotice(ownScriptReport)');
  });
});

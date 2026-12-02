// Título vazio (pedido do João, 02/12): no relatório das salas em Modular
// contemporâneo o slide 6 saiu sem título. A limpeza de lacunas apagou o
// título e o reparo por IA, que deveria reescrevê-lo, não veio.
import { describe, expect, it } from 'vitest';
import { emptyTitleFallback } from '../../src/utils/editorial-review.js';

describe('título que a limpeza de lacunas esvaziou', () => {
  it('o caso do slide 6: o trecho antes de ":" na mensagem do roteiro', () => {
    const plan = { purpose: 'problem', keyMessage: 'Riscos e oportunidades: sem dados de procura recusada não há prova de demanda reprimida; teste pode gerar evidência.' };
    expect(emptyTitleFallback({ eyebrow: 'RISCOS E OPORTUNIDADES' }, plan)).toBe('Riscos e oportunidades');
  });

  it('sem trecho curto no roteiro, usa o rótulo do slide; sem rótulo, a função dele no idioma do deck', () => {
    expect(emptyTitleFallback({ eyebrow: 'O MODELO' }, { purpose: 'business_model', keyMessage: 'Validar a assinatura antes de escalar.' })).toBe('O modelo');
    expect(emptyTitleFallback({}, { purpose: 'decision', keyMessage: 'Aprovar o teste.' })).toBe('A decisão');
    expect(emptyTitleFallback({}, { purpose: 'decision' }, 'en')).toBe('The decision');
    expect(emptyTitleFallback({}, { purpose: 'decision' }, 'es')).toBe('La decisión');
    expect(emptyTitleFallback({}, {})).toBe('Em foco');
  });

  it('trecho longo, pergunta ou nota sobre o material não vira título', () => {
    const long = { purpose: 'context', keyMessage: 'Uma frase muito longa que passa de oito palavras antes dos dois pontos: resto.' };
    expect(emptyTitleFallback({}, long)).toBe('Contexto');
    expect(emptyTitleFallback({}, { purpose: 'context', keyMessage: 'Há obrigação?: talvez.' })).toBe('Contexto');
  });
});

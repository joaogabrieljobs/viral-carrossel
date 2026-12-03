// Reteste 37ef9da (N6): na escrita do roteiro revisado, o pedido com o tom e a
// marca de quando o roteiro foi feito chegava à redação e ao diretor criativo.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { reviewedPlanSources } from '../../src/utils/plan-review-state.js';

describe('N6: pedido remontado com as escolhas atuais', () => {
  const gravadas = [
    { id: 'request', title: 'Pedido atual e marca', kind: 'brief', text: 'Tom: formal\nMarca: Antiga' },
    { id: 'source-base', title: 'Material', kind: 'material', text: 'O ZEUS organiza a operação.' },
  ];

  it('troca só o texto do pedido; o material gravado fica', () => {
    const fontes = reviewedPlanSources(gravadas, 'Tom: direto\nMarca: Nova');
    expect(fontes).toEqual([{ ...gravadas[0], text: 'Tom: direto\nMarca: Nova' }, gravadas[1]]);
    expect(gravadas[0].text).toBe('Tom: formal\nMarca: Antiga');
  });

  it('registro sem pedido gravado ganha o pedido atual na frente', () => {
    expect(reviewedPlanSources([gravadas[1]], 'Tom: direto')[0]).toMatchObject({ id: 'request', text: 'Tom: direto' });
    expect(reviewedPlanSources(null, '')).toEqual([]);
  });

  it('a geração não usa mais o pedido gravado com o roteiro', () => {
    const source = readFileSync(new URL('../../ViralCarrossel.jsx', import.meta.url), 'utf8');
    expect(source).not.toMatch(/reviewContext\s*\?\s*String\(reviewContext\.planningBrief/);
    expect(source).toContain('sources: reviewedPlanSources(reviewContext.sources, planningBrief)');
  });
});

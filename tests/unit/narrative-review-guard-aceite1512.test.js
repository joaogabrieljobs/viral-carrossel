// Aceite 15/12 (modos narrativos): a revisão automática reintroduzia "PASSO 1"
// (modo 8) e copiava o subtítulo de um card no outro (modo 6); o modo none saía
// com "PASSO 01" no rótulo e "Passo 01:" no título.
import { describe, expect, it } from 'vitest';
import { dedupeStepNumbers, guardReviewedSlides } from '../../src/utils/narrative-pipeline.js';

describe('guardReviewedSlides (MO-02 depois da revisão)', () => {
  const draft = [
    { title: 'Moont: criar e organizar', subtitle: 'Plataforma para quem cria todo dia', eyebrow: '' },
    { title: 'Estrutura para cada formato', subtitle: 'A plataforma organiza a narrativa', eyebrow: 'FORMATOS' },
    { title: 'Cole a pauta, o briefing ou a referência', subtitle: 'Reúna links na Moont', eyebrow: '' },
  ];
  it('rótulo "PASSO 1" que a revisão criou volta ao rascunho fora do how_to', () => {
    const reviewed = draft.map((slide, index) => (index === 2 ? { ...slide, eyebrow: 'PASSO 1' } : slide));
    expect(guardReviewedSlides(reviewed, draft, { modeId: 'jornalistico' })[2].eyebrow).toBe('');
    expect(guardReviewedSlides(reviewed, draft, { modeId: 'how_to' })[2].eyebrow).toBe('PASSO 1');
  });
  it('subtítulo copiado de outro card pela revisão volta ao rascunho', () => {
    const reviewed = draft.map((slide, index) => (index === 1 ? { ...slide, subtitle: draft[0].subtitle } : slide));
    expect(guardReviewedSlides(reviewed, draft, { modeId: 'pain' })[1].subtitle).toBe('A plataforma organiza a narrativa');
  });
  it('edição própria da revisão fica', () => {
    const reviewed = draft.map((slide, index) => (index === 1 ? { ...slide, subtitle: 'Carrossel e apresentação com estruturas próprias' } : slide));
    expect(guardReviewedSlides(reviewed, draft, { modeId: 'pain' })[1].subtitle).toBe('Carrossel e apresentação com estruturas próprias');
  });
});

describe('dedupeStepNumbers (MO-11 no modo none)', () => {
  it('tira "Passo 01:" do título quando o rótulo já traz o número', () => {
    const [slide] = dedupeStepNumbers([{ eyebrow: 'PASSO 01', title: 'Passo 01: junte o material' }]);
    expect(slide).toEqual({ eyebrow: 'PASSO 01', title: 'Junte o material' });
  });
  it('números diferentes ou só no título ficam', () => {
    expect(dedupeStepNumbers([{ eyebrow: 'PASSO 02', title: 'Passo 01: junte' }])[0].title).toBe('Passo 01: junte');
    expect(dedupeStepNumbers([{ eyebrow: '', title: 'Passo 01: junte' }])[0].title).toBe('Passo 01: junte');
  });
});

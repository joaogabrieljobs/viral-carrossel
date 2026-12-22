// Aceite 18/12 (modo 6 pain): a revisão trocou o título do fecho "Escolher
// plano e começar" e o aviso não apareceu, porque o apoio tinha "Escolha o
// formato". Valores reais de 6-pain-chamadas.json.
import { describe, expect, it } from 'vitest';
import { guardReviewedSlides } from '../../src/utils/narrative-pipeline.js';
import { auditSocialFreeTextContract } from '../../src/utils/editorial-review.js';

const MATERIAL = 'Passos: 01 Junte o material. 02 Escolha o formato. 03 Revise com liberdade.\nCTA: Escolher plano e começar.';
const meio = [{ title: 'Capa', subtitle: 'a' }, { title: 'Meio', subtitle: 'b' }];
const rascunho = [...meio, { title: 'Escolher plano e começar', subtitle: 'Cole a pauta, o link ou o briefing. Escolha o formato e deixe a Moont preparar a primeira versão.' }];
const revisado = [...meio, { title: 'Cada nova peça começa com o que você definiu', subtitle: 'Cole a pauta, o link ou o briefing. Escolha o formato e deixe a Moont preparar a primeira versão.' }];

describe('chamada do material no fecho', () => {
  it('a revisão não tira do fecho a chamada que o rascunho tinha', () => {
    const out = guardReviewedSlides(revisado, rascunho, { modeId: 'pain', cta: 'Escolher plano e começar' });
    expect(out[2].title).toBe('Escolher plano e começar');
  });
  it('revisão que mantém a chamada passa intacta', () => {
    const outro = [...meio, { title: 'Pronto para começar?', subtitle: 'Escolher plano e começar.' }];
    expect(guardReviewedSlides(outro, rascunho, { modeId: 'pain', cta: 'Escolher plano e começar' })[2].title).toBe('Pronto para começar?');
  });
  it('fecho sem a chamada do material avisa, mesmo com outro verbo de ação', () => {
    expect(auditSocialFreeTextContract(revisado, { source: MATERIAL }).map(i => i.code)).toContain('social_free_closing_cta');
  });
  it('a mesma chamada em outra conjugação não avisa (MO-04)', () => {
    const conj = [...meio, { title: 'Escolha um plano e comece', subtitle: 'x' }];
    expect(auditSocialFreeTextContract(conj, { source: MATERIAL }).map(i => i.code)).not.toContain('social_free_closing_cta');
  });
});

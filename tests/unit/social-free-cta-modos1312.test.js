import { describe, expect, it } from 'vitest';
import { auditSocialFreeTextContract, materialCallToAction, socialFreeClosingCtaNotice } from '../../src/utils/editorial-review.js';

// MO-04 (MODOS 1312, 13/12): o material trazia "CTA: Escolher plano e começar."
// e o card 6 tinha esse título, mas o aviso dizia que faltava chamada.
const source = 'Passos: 01 Junte o material. 02 Escolha o formato. 03 Revise com liberdade.\nCTA: Escolher plano e começar.';
const deck = closing => [{ title: 'Capa curta', subtitle: '' }, { title: 'Meio', subtitle: '' }, closing];
const codes = (slides, opts) => auditSocialFreeTextContract(slides, opts).map(issue => issue.code);

describe('MO-04: chamada para ação no fecho', () => {
  it('modo 8 real: "Escolher plano e começar" não gera aviso', () => {
    const closing = { title: 'Escolher plano e começar', subtitle: 'Reúna seu material na Moont e deixe a plataforma preparar a primeira versão para você revisar.' };
    expect(codes(deck(closing))).not.toContain('social_free_closing_cta');
    expect(codes(deck(closing), { source })).not.toContain('social_free_closing_cta');
  });
  it('imperativo também conta', () => {
    expect(codes(deck({ title: 'Escolha um plano e comece', subtitle: '' }))).not.toContain('social_free_closing_cta');
  });
  it('fecho sem chamada ainda gera aviso', () => {
    expect(codes(deck({ title: 'Uma ideia passa por muita gente', subtitle: 'Antes de ficar pronta.' }), { source })).toContain('social_free_closing_cta');
  });
  it('lê a CTA do material e o aviso cita a CTA sem afirmar que o material não tem', () => {
    expect(materialCallToAction(source)).toBe('Escolher plano e começar');
    expect(socialFreeClosingCtaNotice(source)).toContain('Escolher plano e começar');
    expect(socialFreeClosingCtaNotice('')).not.toMatch(/material não traz/);
  });
});

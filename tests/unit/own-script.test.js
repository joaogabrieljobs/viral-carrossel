// "Já tenho o roteiro" (docs/superpowers/specs/2026-12-01-ja-tenho-o-roteiro-design.md):
// reconhecimento dos blocos, conferência literal e montagem em código.
import { describe, expect, it } from 'vitest';
import {
  OWN_SCRIPT_FIELD_LABELS, OWN_SCRIPT_LIMITS, auditOwnScriptFidelity, buildOwnScriptPlanBlock, buildOwnScriptWritingRule,
  composeOwnScriptSlide, ownScriptBody, ownScriptFields, ownScriptOnlyInNotes, presentationOwnScript,
} from '../../src/utils/own-script.js';

const block = 'Título: Por que agora\nO mercado dobrou em 2026.\n- Conversa\n- Age\n- Lembra\n- Pede licença';

describe('roteiro próprio: reconhecimento', () => {
  it('reconhece blocos "Slide N" e respeita 2 a 24', () => {
    expect(OWN_SCRIPT_LIMITS).toEqual({ minSlides: 2, maxSlides: 24 });
    expect(OWN_SCRIPT_FIELD_LABELS.title).toContain('título');
    const text = Array.from({ length: 6 }, (_, i) => `Slide ${i + 1}\nTexto do slide ${i + 1}.`).join('\n\n');
    expect(presentationOwnScript({ content: text })).toMatchObject({ count: 6, blocks: expect.any(Array) });
    expect(presentationOwnScript({ content: 'Slide 1\nSó um bloco.' })).toBeNull();
    expect(presentationOwnScript({ content: '' }, text)).toMatchObject({ count: 6 });
    expect(presentationOwnScript({ content: `Contexto do pitch.\n\n${text}` }).preamble).toBe('Contexto do pitch.');
    const many = Array.from({ length: 25 }, (_, i) => `Slide ${i + 1}\nTexto ${i + 1}.`).join('\n\n');
    expect(presentationOwnScript({ content: many })).toBeNull();
    expect(presentationOwnScript(null, '')).toBeNull();
  });

  it('marcador de lista só com espaço depois', () => {
    expect(ownScriptBody('2026. Foi o ano.\n1. Primeiro\n1) Segundo\n- Terceiro')).toBe('2026. Foi o ano.\nPrimeiro\nSegundo\nTerceiro');
    expect(ownScriptBody('Preço: 1.299,90 por mês.')).toBe('Preço: 1.299,90 por mês.');
    expect(ownScriptFields('Título: Tese\nTexto: Apoio.\nLinha solta')).toEqual({ title: 'Tese', subtitle: '', body: 'Apoio.', rest: 'Linha solta' });
    expect(ownScriptFields('SUBTÍTULO: Um apoio\nO título: no meio da frase fica.')).toEqual({ title: '', subtitle: 'Um apoio', body: '', rest: 'O título: no meio da frase fica.' });
  });
});

describe('roteiro próprio: conferência literal', () => {
  it('aceita redistribuição entre título, apoio, quadro e notas', () => {
    const slide = { title: 'Por que agora', subtitle: 'O mercado dobrou em 2026.', eyebrow: 'O MERCADO',
      presentationBlocks: [{ type: 'icons', items: ['Conversa', 'Age', 'Lembra', 'Pede licença'].map(title => ({ icon: 'check', title, body: '' })) }], speakerNotes: '' };
    expect(auditOwnScriptFidelity(slide, block)).toEqual({ ok: true, missing: [], added: [] });
    expect(auditOwnScriptFidelity({ ...slide, subtitle: 'O **mercado dobrou** em 2026.' }, block).ok).toBe(true);
    expect(auditOwnScriptFidelity({ ...slide, subtitle: '', speakerNotes: 'O mercado dobrou em 2026.' }, block).ok).toBe(true);
    expect(auditOwnScriptFidelity({ ...slide, speakerNotes: undefined, subtitle: '', caption: 'O mercado dobrou em 2026.' }, block).ok).toBe(true);
  });

  it('recusa palavra trocada, frase nova, frase sumida e cabeçalho inventado', () => {
    const base = { title: 'Por que agora', subtitle: 'O mercado dobrou em 2026.', presentationBlocks: [], speakerNotes: 'Conversa Age Lembra Pede licença' };
    expect(auditOwnScriptFidelity({ ...base, subtitle: 'O mercado triplicou em 2026.' }, block)).toMatchObject({ ok: false, missing: ['dobrou'], added: ['triplicou'] });
    expect(auditOwnScriptFidelity({ ...base, bodyAfterImage: 'Uma oportunidade única.' }, block).added).toEqual(['uma', 'oportunidade', 'unica']);
    expect(auditOwnScriptFidelity({ ...base, speakerNotes: '' }, block).missing).toEqual(['conversa', 'age', 'lembra', 'pede', 'licenca']);
    const table = { ...base, speakerNotes: '', presentationBlocks: [{ type: 'comparison', headers: ['Comportamento', 'Sinal'], rows: [['Conversa', 'Age'], ['Lembra', 'Pede licença']] }] };
    expect(auditOwnScriptFidelity(table, block).added).toEqual(['comportamento', 'sinal']);
  });

  it('cópia a mais no slide e palavra inventada nas notas também reprovam', () => {
    const own = 'Título: Vendas\nVendas cresceram 10% em 2026.';
    expect(auditOwnScriptFidelity({ title: 'Vendas', subtitle: 'Vendas cresceram cresceram 10% em 2026.', speakerNotes: '' }, own)).toMatchObject({ ok: false, added: ['cresceram'] });
    expect(auditOwnScriptFidelity({ title: 'Vendas', subtitle: 'Vendas cresceram 10% em 2026.', speakerNotes: 'Texto inventado pelo modelo.' }, own).added)
      .toEqual(['texto', 'inventado', 'pelo', 'modelo']);
    expect(auditOwnScriptFidelity({ title: 'Vendas', subtitle: 'Vendas cresceram 10% em 2026.', speakerNotes: 'Vendas cresceram 10% em 2026.' }, own).ok).toBe(true);
  });

  it('número com separador é uma palavra só', () => {
    const own = 'Título: Preço\nCusta 1.299,90 por mês.';
    expect(auditOwnScriptFidelity({ title: 'Preço', subtitle: 'Custa 1.299 por mês.', speakerNotes: '' }, own)).toMatchObject({ ok: false, missing: ['1.299,90'], added: ['1.299'] });
  });
});

describe('roteiro próprio: montagem em código', () => {
  it('número de lista no começo da linha fica no slide montado em código (teste real 02/12, ÉTER slide 14)', () => {
    const inline = 'Título: O capital financia a próxima prova.\n1. Fechar oferta (escopo/preço). 2. Ativar primeiro grupo. 3. Demonstrar continuidade.';
    const slide = composeOwnScriptSlide(inline, { subtitle: { maxChars: 220 } });
    expect(slide.subtitle.startsWith('1. Fechar oferta')).toBe(true);
    expect(auditOwnScriptFidelity(slide, inline).ok).toBe(true);
    const lines = composeOwnScriptSlide('Título: Plano\n1. Primeiro\n2) Segundo\n- Terceiro');
    expect(lines.subtitle).toBe('1. Primeiro\n2) Segundo\nTerceiro');
    expect(auditOwnScriptFidelity(lines, 'Título: Plano\n1. Primeiro\n2) Segundo\n- Terceiro').ok).toBe(true);
    // Sem o número (etapas em quadro) a conferência também passa; número a mais, não.
    expect(auditOwnScriptFidelity({ title: 'Plano', subtitle: 'Primeiro\nSegundo\nTerceiro' }, 'Título: Plano\n1. Primeiro\n2) Segundo\n- Terceiro').ok).toBe(true);
    expect(auditOwnScriptFidelity({ title: 'Plano', subtitle: '3. Primeiro' }, 'Título: Plano\nPrimeiro').ok).toBe(false);
  });

  it('montagem em código nunca perde texto', () => {
    const long = `Título: Tese\n${'Frase de apoio número um. '.repeat(40)}`;
    const slide = composeOwnScriptSlide(long, { subtitle: { maxChars: 220 } });
    expect(slide.title).toBe('Tese');
    expect(slide.subtitle.length).toBeLessThanOrEqual(220);
    expect(slide.speakerNotes.length).toBeGreaterThan(0);
    expect(auditOwnScriptFidelity(slide, long).ok).toBe(true);
    expect(ownScriptOnlyInNotes(slide, long)).toBe(true);
    expect(composeOwnScriptSlide('Primeira linha\nSegunda linha.').title).toBe('Primeira linha');
    expect(composeOwnScriptSlide('Linha A\nLinha B\nTexto: X')).toMatchObject({ title: 'Linha A', subtitle: 'Linha B\nX' });
    const longTitle = composeOwnScriptSlide(`${'palavra '.repeat(30)}\nApoio.`, { title: { maxChars: 90 } });
    // Teste real 03/12: a frase não é partida no último espaço; sem frase que caiba, ela vai inteira para o apoio.
    expect(longTitle.title).toBe('');
    expect(longTitle.subtitle.startsWith('palavra palavra')).toBe(true);
    expect(auditOwnScriptFidelity(longTitle, `${'palavra '.repeat(30)}\nApoio.`).ok).toBe(true);
    const listed = composeOwnScriptSlide(block, { subtitle: { maxChars: 220 } });
    expect(auditOwnScriptFidelity(listed, block).ok).toBe(true);
    expect(listed).toMatchObject({ bodyAfterImage: '', eyebrow: '', presentationBlocks: [] });
  });

  it('os pedidos trazem os blocos certos', () => {
    const script = presentationOwnScript({ content: Array.from({ length: 6 }, (_, i) => `Slide ${i + 1}\nTexto ${i + 1}.`).join('\n\n') });
    const plan = buildOwnScriptPlanBlock(script);
    expect(plan).toContain('ROTEIRO ENTREGUE PELA PESSOA — PRIORIDADE MÁXIMA:');
    expect(plan).toContain('BLOCO 6\nTexto 6.');
    const rule = buildOwnScriptWritingRule(script, [4, 5, 6]);
    expect(rule).toContain('TEXTO LITERAL DA PESSOA');
    expect(rule).toContain('BLOCO 4\nTexto 4.');
    expect(rule).not.toContain('BLOCO 1\n');
  });
});

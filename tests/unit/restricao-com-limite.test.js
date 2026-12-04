import { describe, expect, it } from 'vitest';
import { auditDraftFactuality, buildFactualGroundingPrompt, buildReviewFactCheckPrompt, RESTRICTION_SCOPE_RULE } from '../../src/utils/factual-grounding.js';
import { PRESENTATION_FIELD_GROUNDING_RULES } from '../../src/utils/presentation-content.js';
import { moveGapNotesOutOfSlides } from '../../src/utils/editorial-review.js';

// Reteste real 03/12 (GLM-4.7 × GLM-5.2, padaria Fermento Lento).
const SOURCE = 'Padaria Fermento Lento, Rio Vermelho. Encomenda pelo WhatsApp com 1 dia de antecedência. Não faz entrega fora do bairro.';
const draft = (...titles) => ({ caption: '', slides: titles.map(title => ({ title, subtitle: '', bodyAfterImage: '' })) });
const categories = text => auditDraftFactuality(draft(text), { factualSource: SOURCE }).map(issue => issue.category);

describe('restrição com limite (não faz entrega fora do bairro)', () => {
  it('marca a negação ampliada sem o limite', () => {
    expect(categories('Retirada na padaria, sem entrega.')).toContain('restrição ampliada');
    expect(categories('Sem entrega externa.')).toContain('restrição ampliada');
    expect(categories('Não há entrega a domicílio.')).toContain('restrição ampliada');
  });

  it('aceita a restrição com o limite e a leitura correta', () => {
    expect(categories('A Fermento Lento não faz entrega fora do Rio Vermelho.')).toEqual([]);
    expect(categories('Sem entrega fora do bairro.')).toEqual([]);
    expect(categories('A entrega fica dentro do Rio Vermelho.')).toEqual([]);
  });

  it('retirada ou busca só entra quando o material fala nela', () => {
    expect(categories('Retire seu pedido na padaria.')).toContain('forma de receber sem fonte');
    expect(auditDraftFactuality(draft('Retire na loja.'), { factualSource: 'Retirada na loja de segunda a sexta.' })).toEqual([]);
  });

  it('negação sem limite no material não vira restrição', () => {
    expect(auditDraftFactuality(draft('Sem pagamento em dinheiro.'), { factualSource: 'Não aceitamos pagamento em dinheiro.' })).toEqual([]);
  });

  it('a regra chega ao carrossel, à revisão e à apresentação', () => {
    expect(buildFactualGroundingPrompt({ factualSource: SOURCE })).toContain(RESTRICTION_SCOPE_RULE);
    expect(buildReviewFactCheckPrompt()).toMatch(/restrição ampliada/);
    expect(PRESENTATION_FIELD_GROUNDING_RULES).toContain(RESTRICTION_SCOPE_RULE);
    expect(PRESENTATION_FIELD_GROUNDING_RULES).not.toMatch(/fica pronto para retirada/);
  });
});

describe('notas do apresentador sem comentário sobre o material', () => {
  it('tira a nota de bastidor das notas e manda para o aviso de material', () => {
    const result = moveGapNotesOutOfSlides({ slides: [{ title: 'Encomende pelo WhatsApp', subtitle: '', bodyAfterImage: '', speakerNotes: 'O número de WhatsApp não foi informado no material. A encomenda pede 1 dia de antecedência.' }] });
    expect(result.draft.slides[0].speakerNotes).not.toMatch(/não foi informado/);
    expect(result.draft.slides[0].speakerNotes).toMatch(/1 dia de antecedência/);
    expect(result.gaps.join(' ')).toMatch(/não foi informado/);
  });
});

describe('reteste real depois da correção (03/12, 21:15)', () => {
  it('"antes de buscar" sem objeto também é forma de receber sem fonte', () => {
    expect(categories('Pelo WhatsApp, você reserva o pão antes de buscar.')).toContain('forma de receber sem fonte');
    expect(categories('Encomende e busque.')).toContain('forma de receber sem fonte');
    expect(categories('Use o site para buscar receitas.')).not.toContain('forma de receber sem fonte');
  });

  it('horário de abertura não vira horário de forno', () => {
    expect(categories('Camponês, integral e brioche saem do forno de terça a domingo, das 7h às 13h.')).toContain('rotina ou feitura sem fonte');
  });
});

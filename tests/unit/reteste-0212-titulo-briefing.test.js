// Reteste 37ef9da (N1): "Do briefing à primeira versão." era apagado como nota
// de bastidor e trocado por um título de reserva sem marca.
import { describe, expect, it } from 'vitest';
import { splitBriefingNotes } from '../../src/utils/factual-grounding.js';
import { moveGapNotesOutOfSlides } from '../../src/utils/editorial-review.js';

describe('N1: título de roteiro com "briefing" fica', () => {
  it('splitBriefingNotes devolve o texto inteiro', () => {
    expect(splitBriefingNotes('Do briefing à primeira versão.').text).toBe('Do briefing à primeira versão.');
    expect(splitBriefingNotes('Do briefing ao site no ar em 7 dias').text).toBe('Do briefing ao site no ar em 7 dias');
  });

  it('a frase negativa sobre o material continua saindo', () => {
    expect(splitBriefingNotes('O briefing não traz telefone. Retire na loja.').text).toBe('Retire na loja.');
    expect(splitBriefingNotes('Endereço não informado no briefing.').text).toBe('');
    expect(splitBriefingNotes('Conforme o briefing, a entrega é sexta.').text).toBe('');
    // Verificação de 7c6c04a: a primeira versão da regra deixava estas passarem.
    for (const frase of ['Pelo briefing, a entrega é grátis.', 'O briefing menciona apenas o horário.', 'O briefing traz só o endereço da loja.',
      'No briefing, o cliente pede tom leve.', 'Como pede o briefing, o tom é leve.', 'Telefone: não consta do briefing.']) {
      expect(splitBriefingNotes(frase).text).toBe('');
    }
  });

  it('título sobre briefing que não comenta o material fica', () => {
    for (const titulo of ['Do briefing às entregas', 'Do briefing até o site', 'Briefing não é burocracia.', 'Um bom briefing não é formulário.']) {
      expect(splitBriefingNotes(titulo).text).toBe(titulo);
    }
  });

  it('deck com esse título mantém o título original', () => {
    const draft = { slides: [
      { title: 'Do briefing à primeira versão.', subtitle: 'Três etapas até o site no ar.', bodyAfterImage: '' },
      { title: 'Preço', subtitle: 'US$ 399.', bodyAfterImage: '' },
    ] };
    const moved = moveGapNotesOutOfSlides(draft);
    expect(moved.emptiedTitles).toEqual([]);
    expect(moved.draft.slides[0].title).toBe('Do briefing à primeira versão.');
  });
});

describe('Aceite 15/12: título de passo do produto com "briefing" fica', () => {
  it('verbo de ação ou item de lista antes de "o briefing" não é nota', () => {
    for (const titulo of ['Cole o briefing e o Moont monta a primeira versão', 'Cole o briefing, receba a estrutura', 'Cole a pauta, o briefing ou a referência']) {
      expect(splitBriefingNotes(titulo).text).toBe(titulo);
    }
  });
});

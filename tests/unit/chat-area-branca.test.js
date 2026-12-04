import { describe, expect, it } from 'vitest';
import { backgroundAreaReply } from '../../src/utils/chat-background.js';

// Reteste 21d1877 (04/12, M3): card 4 laranja (#C25B3F), sem área branca.
// "pinta a área branca de vinho" pintou o fundo inteiro e a resposta dizia
// "Pintei a área branca de vinho". A resposta passa a dizer o que foi feito.
const change = (before, after, index = 3) => ({ index, before, after });

describe('M3: resposta sobre área branca que não existe', () => {
  it('fundo laranja: diz que não há área branca e o que mudou de verdade', () => {
    const reply = backgroundAreaReply({ instruction: 'pinta a área branca de vinho', changes: [change('#C25B3F', '#6B1F2A')], label: 'Card' });
    expect(reply).not.toMatch(/pintei a área branca/i);
    expect(reply).toBe('O card 4 não tem área branca: mudei o fundo inteiro de #C25B3F para #6B1F2A.');
  });

  it('sem acento, "area clara" e "parte branca" valem igual', () => {
    for (const instruction of ['pinta a area branca de vinho', 'deixa a área clara azul', 'a parte branca em verde']) {
      expect(backgroundAreaReply({ instruction, changes: [change('#1B2A4A', '#1B3A2F')], label: 'Card' }), instruction).toMatch(/não tem área branca/);
    }
  });

  it('fundo claro de verdade (creme, branco): a resposta da conversa fica', () => {
    expect(backgroundAreaReply({ instruction: 'pinta a área branca de vinho', changes: [change('#F5F0EB', '#6B1F2A')], label: 'Card' })).toBeNull();
    expect(backgroundAreaReply({ instruction: 'pinta a área branca de vinho', changes: [change('#FFFFFF', '#6B1F2A')], label: 'Card' })).toBeNull();
  });

  it('pedido que não fala de área branca, ou nada mudou: a resposta da conversa fica', () => {
    expect(backgroundAreaReply({ instruction: 'deixe o fundo vinho', changes: [change('#C25B3F', '#6B1F2A')], label: 'Card' })).toBeNull();
    expect(backgroundAreaReply({ instruction: 'pinta a área branca de vinho', changes: [], label: 'Card' })).toBeNull();
  });

  it('vários cards: só os de fundo escuro ou saturado entram, cada um com o seu', () => {
    const reply = backgroundAreaReply({ instruction: 'pinta a área branca de vinho',
      changes: [change('#F5F0EB', '#6B1F2A', 1), change('#C25B3F', '#6B1F2A', 3), change('#1B2A4A', '#6B1F2A', 4)], label: 'Slide' });
    expect(reply).toBe('O slide 4 não tem área branca: mudei o fundo inteiro de #C25B3F para #6B1F2A. O slide 5 não tem área branca: mudei o fundo inteiro de #1B2A4A para #6B1F2A.');
  });
});

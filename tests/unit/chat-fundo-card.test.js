import { describe, expect, it } from 'vitest';
import { CHAT_VISUAL_KEYS, chatVisualPromptBlock, isBackgroundOnlyRequest } from '../../src/utils/slide-chat-visual.js';
import { parseSlideChatResponse } from '../../src/utils/slide-chat.js';
import { validateVisualPatch } from '../../shared/visual-patch-schema.js';

// Teste real 04/12 (card 2 de "QA-0412 imagens com referencia"): "deixe o fundo
// marrom" mudou cor do título e caixa atrás do texto; "deixe o BG marrom" pôs o
// degradê da foto em 100; "deixe a area branca marrom" criou a caixa cinza. A
// conversa não tinha o campo da cor do fundo do card (customBg).
const raw = visual => JSON.stringify({ reply: 'Fundo do card alterado para marrom.', edits: [], visual, outOfScope: '' });

describe('conversa: cor do fundo do card', () => {
  it('o fundo do card (customBg) é um campo da conversa e do contrato visual', () => {
    expect(CHAT_VISUAL_KEYS).toContain('customBg');
    expect(validateVisualPatch({ customBg: '#6B4226' })).toEqual({ customBg: '#6B4226' });
    expect(chatVisualPromptBlock()).toMatch(/customBg/);
    expect(chatVisualPromptBlock({ carousel: true })).toMatch(/fundo, BG, background ou área branca/i);
  });

  it('reconhece pedido só de fundo', () => {
    for (const pedido of ['deixe o fundo marrom', 'deixe o BG marrom', 'deixe a area branca marrom', 'Muda o background para azul', 'a área vazia em bege']) {
      expect(isBackgroundOnlyRequest(pedido), pedido).toBe(true);
    }
    for (const pedido of ['deixe o título marrom', 'fundo da foto mais escuro', 'caixa atrás do texto marrom', 'tira o degradê do fundo', 'letra branca no fundo escuro']) {
      expect(isBackgroundOnlyRequest(pedido), pedido).toBe(false);
    }
  });

  it('pedido só de fundo: mudança no texto, na caixa ou no degradê não passa', () => {
    const parsed = parseSlideChatResponse(raw([{ slideId: 's2', patch: { titleColor: '#F5E6D3', textBg: true, textBgOpacity: 100, overlay: 100 } }]),
      { targetIds: ['s2'], carousel: true, instruction: 'deixe o fundo marrom' });
    expect(parsed.visual).toEqual([]);
    expect(parsed.reply).not.toMatch(/alterado/i);
    expect(parsed.reply).toMatch(/fundo/i);
  });

  it('pedido só de fundo: a cor do fundo passa e o resto do patch sai', () => {
    const parsed = parseSlideChatResponse(raw([{ slideId: 's2', patch: { customBg: '#6B4226', textBg: true } }]),
      { targetIds: ['s2'], carousel: true, instruction: 'deixe a area branca marrom' });
    expect(parsed.visual).toEqual([{ slideId: 's2', patch: { customBg: '#6B4226' } }]);
  });

  it('pedido que cita o texto continua podendo mudar a cor do texto', () => {
    const parsed = parseSlideChatResponse(raw([{ slideId: 's2', patch: { titleColor: '#FFFFFF', customBg: '#6B4226' } }]),
      { targetIds: ['s2'], carousel: true, instruction: 'fundo marrom e título branco' });
    expect(parsed.visual).toEqual([{ slideId: 's2', patch: { titleColor: '#FFFFFF', customBg: '#6B4226' } }]);
  });
});

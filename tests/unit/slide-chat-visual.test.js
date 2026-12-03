// Ajustes visuais pela conversa (03/12): "TIRE O DEGRADE DA FOTO" na capa do
// ZEUS 9 recebia "Fotos ficam na aba Imagem". Agora qualquer ajuste de estilo
// vai pela conversa, com o mesmo vocabulário validado do agente.
import { describe, expect, it } from 'vitest';
import { applyChatVisual, chatVisualState, summarizeChatVisual, validateChatVisual } from '../../src/utils/slide-chat-visual.js';
import { buildSlideChatPrompt, parseSlideChatResponse } from '../../src/utils/slide-chat.js';

const capa = { id: 's1', title: 'ZEUS', subtitle: 'O assistente que mora no seu computador.', overlay: 75, overlayMode: 'side', overlaySide: 'left', overlayReach: 68, overlayColor: '#1631FC', bgImageId: 'img_1', titleSize: 100 };

describe('conversa: ajustes visuais', () => {
  it('o pedido mostra o estado visual do slide e a lista de campos', () => {
    const prompt = buildSlideChatPrompt({ slides: [capa], targetIds: ['s1'], instruction: 'TIRE O DEGRADE DA FOTO' });
    expect(prompt).toContain('"visual":{"overlay":75');
    expect(prompt).toContain('overlay: escurecimento ou degradê sobre a foto, 0 a 100 (0 tira o degradê)');
    expect(prompt).not.toContain('Se o pedido for sobre foto, cores, fontes, posição');
  });

  it('"tire o degradê da foto": escurecimento 75 → 0, texto intacto, linha do que mudou', () => {
    const parsed = parseSlideChatResponse({ reply: 'Tirei o degradê da foto.', edits: [], visual: [{ slideId: 's1', patch: { overlay: 0 } }], outOfScope: '' }, { targetIds: ['s1'] });
    const after = applyChatVisual([capa], parsed.visual);
    expect(after[0]).toMatchObject({ overlay: 0, title: 'ZEUS', subtitle: capa.subtitle });
    expect(summarizeChatVisual([capa], after)).toEqual(['Slide 1: degradê da foto 75 → 0.']);
  });

  it('vários ajustes de uma vez: posição, tamanho, cor e fonte', () => {
    const visual = validateChatVisual([{ slideId: 's1', patch: { layout: 'bl', titleSize: 130, titleColor: '#FFFFFF', textFonts: { title: 'Inter' } } }], ['s1']);
    const [after] = applyChatVisual([capa], visual);
    expect(after).toMatchObject({ layout: 'bl', titleSize: 130, titleColor: '#FFFFFF', textFonts: { title: 'Inter' } });
  });

  it('recusa slide fora do pedido, campo fora da conversa e valor inválido', () => {
    expect(() => validateChatVisual([{ slideId: 's2', patch: { overlay: 0 } }], ['s1'])).toThrow();
    expect(() => validateChatVisual([{ slideId: 's1', patch: { canvas: { zones: {} } } }], ['s1'])).toThrow();
    expect(() => validateChatVisual([{ slideId: 's1', patch: { overlay: 140 } }], ['s1'])).toThrow();
    expect(() => validateChatVisual([{ slideId: 's1', patch: { titleColor: 'url(x)' } }], ['s1'])).toThrow();
    expect(() => validateChatVisual([{ slideId: 's1', patch: { title: 'Novo' } }], ['s1'])).toThrow();
  });

  it('sem ajuste visual o slide volta igual; estado só com campos presentes', () => {
    expect(applyChatVisual([capa], [])[0]).toBe(capa);
    expect(applyChatVisual([capa], validateChatVisual([{ slideId: 's1', patch: { overlay: 75 } }], ['s1']))[0]).toBe(capa);
    expect(chatVisualState({ id: 'x', overlay: 10 })).toEqual({ overlay: 10 });
  });

  it('pedido de outra foto continua fora: nada muda', () => {
    const parsed = parseSlideChatResponse({ reply: '', edits: [], visual: [{ slideId: 's1', patch: { overlay: 0 } }], outOfScope: 'photo' }, { targetIds: ['s1'] });
    expect(parsed.visual).toEqual([]);
  });
});

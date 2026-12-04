import { describe, expect, it } from 'vitest';
import { contrastRatio, socialChromeBrand, socialChromeElements } from '../../src/utils/social-chrome.js';

// Reteste real 04/12 (moont.ai, card 4 do QA-0412): "muda o BG para azul
// marinho" deixou título e apoio brancos, mas o fio da família acima do título
// continuou na tinta da marca (escura) e sumiu no azul. O desenho da família
// mede a tinta contra a cor que o card mostra de fato.
const brand = { bg: '#F7F7F8', titleColor: '#111111', subtitleColor: '#333333', textColor: '#444444', accent: '#7C3AED' };
const art = { family: 'editorial', ground: 'bg', chrome: [{ t: 'rule', x: 45, y: 30, w: 10, h: 0.3, color: 'rule' }] };
const frame = { w: 1080, h: 1350 };

describe('desenho da família sobre a cor do fundo do card', () => {
  it('fio fica legível quando o fundo do card muda para escuro', () => {
    const slide = { customBg: '#0A1F44', titleColor: '#FFFFFF', subtitleColor: '#FFFFFF', socialArt: art };
    const [rule] = socialChromeElements(art, { frame, brand: socialChromeBrand(brand, slide) });
    expect(contrastRatio(rule.style.background, '#0A1F44')).toBeGreaterThanOrEqual(3);
  });

  it('marca intacta quando a tinta dela ainda lê no fundo do card', () => {
    expect(socialChromeBrand(brand, { customBg: '#FFFFFF', socialArt: art })).toBe(brand);
    expect(socialChromeBrand(brand, { socialArt: art })).toBe(brand);
  });

  it('chão próprio da família (inverso, acento) não muda', () => {
    const own = { ...art, ground: 'inverse' };
    expect(socialChromeBrand(brand, { customBg: '#0A1F44', socialArt: own })).toBe(brand);
  });
});

import { backgroundHiddenReply } from '../../src/utils/chat-background.js';

// Reteste real 04/12 (card 1 com foto cheia): "muda o fundo para verde escuro"
// respondeu "Fundo do card alterado para verde escuro." e, logo abaixo, que a
// foto cobre o fundo. A abertura não pode dar a troca como visível.
describe('resposta quando a cor nova do fundo não aparece', () => {
  it('troca a frase que diz que o fundo mudou', () => {
    const text = backgroundHiddenReply('Fundo do card alterado para verde escuro.', { hidden: [{ index: 0, color: '#1B3A1B' }], label: 'Card' });
    expect(text).toBe('A cor #1B3A1B ficou gravada no fundo do card 1, mas não aparece agora.');
  });
  it('mantém resposta que não fala do fundo', () => {
    expect(backgroundHiddenReply('Texto encurtado.', { hidden: [{ index: 0, color: '#1B3A1B' }] })).toBe('Texto encurtado.');
  });
  it('sem cor escondida, a resposta fica', () => {
    expect(backgroundHiddenReply('Fundo alterado.', { hidden: [] })).toBe('Fundo alterado.');
  });
});

import { describe, it, expect } from 'vitest';
import { socialChromeElements } from '../../src/utils/social-chrome.js';

// Aceite 16/12: no card sem foto o texto vai para o meio; chapéu e fio do
// título ficavam no lugar antigo e cortavam o texto.
const art = { ground: 'paper', chrome: [
  { t: 'rule', x: 6, y: 3, w: 88, h: 0.1, color: 'rule' },          // borda do card
  { t: 'text', x: 6, y: 52, text: 'COMEÇAR', size: 18, role: 'label' }, // chapéu do título
  { t: 'rule', x: 6, y: 74, w: 6, h: 0.2, color: 'accent' },        // fio sob o título
  { t: 'rule', x: 6, y: 96, w: 88, h: 0.1, color: 'rule' },         // borda do card
] };
const frame = { w: 1080, h: 1350 };
const tops = (els) => els.map((e) => e.style.top);

describe('socialChromeElements com o texto centralizado', () => {
  it('sem deslocamento nada muda', () => {
    expect(tops(socialChromeElements(art, { frame, brand: {} }))).toEqual(['3%', '52%', '74%', '96%']);
  });
  it('chapéu e fio do título andam com o texto; bordas ficam', () => {
    const els = socialChromeElements(art, { frame, brand: {}, textShiftPct: -20, textBandPct: [58, 90] });
    expect(tops(els)).toEqual(['3%', '32%', '54%', '96%']);
  });
});

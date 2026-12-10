// MOONT-0912-04: paleta pronta muda também slides que tinham cor própria salva.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyReadyPalette, resolveSlideBrandBg } from '../../src/utils/brand-helpers.js';
import { createHistoryStore } from '../../src/utils/history-store.js';
import { PALETTES } from '../../src/utils/design-data.js';

function editor() {
  let t = 0;
  const store = createHistoryStore({
    brand: { bg: '#ffffff', titleColor: '#111111' },
    slides: [
      { id: 'a', title: 'Gerado', titleColor: '#ff0000', subtitleColor: '#00ff00', textColor: '#0000ff', customBg: '#222222' },
      { id: 'b', title: 'Sem cor própria' },
    ],
  }, { now: () => (t += 10) });
  return {
    store,
    setBrand: (fn) => store.set((d) => ({ ...d, brand: fn(d.brand) })),
    setSlides: (fn) => store.set((d) => ({ ...d, slides: fn(d.slides) })),
  };
}

describe('MOONT-0912-04 clique na paleta pronta', () => {
  it('limpa titleColor, subtitleColor, textColor e customBg salvos nos slides', () => {
    const e = editor();
    const p = PALETTES[0];
    applyReadyPalette(p, e);
    const { brand, slides } = e.store.getState();
    expect(brand.titleColor).toBe(p.title);
    expect(slides[0].titleColor).toBeUndefined();
    expect(slides[0].subtitleColor).toBeUndefined();
    expect(slides[0].textColor).toBeUndefined();
    expect(resolveSlideBrandBg(brand, 0, slides[0])).toBe(p.bg);
    expect(slides[0].title).toBe('Gerado');
  });

  it('um único Desfazer volta a marca e as cores dos slides', () => {
    const e = editor();
    const antes = e.store.getState();
    applyReadyPalette(PALETTES[0], e);
    e.store.undo();
    expect(e.store.getState()).toBe(antes);
  });

  it('o botão da paleta na barra lateral usa applyReadyPalette com setSlides', () => {
    const src = readFileSync(new URL('../../src/components/SidebarContent.jsx', import.meta.url), 'utf8');
    expect(src).toContain('onClick={() => applyReadyPalette(p, { setBrand, setSlides })}');
  });
});

import { describe, expect, it } from 'vitest';
import { applyChatVisual } from '../../src/utils/slide-chat-visual.js';
import { backgroundCoveredByPhoto } from '../../src/utils/chat-background.js';
import { applyFreeSocialDesign } from '../../src/utils/social-free-design.js';
import { deckArtLayer } from '../../src/utils/deck-art.js';
import { wcagContrast } from '../../src/utils/wcag.js';

// Reteste 21d1877 (04/12, M2): card 2 com superfície #F5F0EB, arte de fundo e
// proteção creme rgba(245,240,235,0.9). "deixe o fundo marrom" respondia
// "#F5F0EB → #5C4033", mas o marrom ficava por baixo da arte e da proteção
// (derivada da cor antiga): editor e PNG seguiam creme, só a miniatura mudava.
const BRAND = { bg: '#F5F0EB', titleColor: '#2B2420', subtitleColor: '#2B2420', textColor: '#5A4E45', accent: '#C25B3F' };
const DECK = { palette: { bg: '#F5F0EB', surface: '#E8DFD4', ink: '#2B2420', muted: '#5A4E45', accent: '#C25B3F', accent2: '#1B3A2F', inverse: '#2B2420', inverseInk: '#F5F0EB' },
  fonts: { display: 'Fraunces', text: 'Inter' }, mood: 'Quente e claro.' };
const ART = 'data:image/png;base64,AAAA';
const artCard = () => {
  const slides = applyFreeSocialDesign([0, 1, 2].map(i => ({ id: `c${i + 1}`, title: `Assunto ${i + 1}`, subtitle: `Apoio ${i + 1}.`, bodyAfterImage: '' })),
    { preset: 'social_free', brand: BRAND, formato: 'carrossel', deckDesign: DECK });
  const art = slides.find(slide => slide.socialFreeDesign.ground === 'art');
  return { ...art, presentationArtImage: ART };
};
/** Cor e opacidade da proteção no meio do card (o gradiente vai da esquerda para a direita). */
const middleOfScrim = (layer) => {
  const stops = [...layer.gradient.matchAll(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)\s+([\d.]+)%/g)]
    .map(m => ({ rgb: [m[1], m[2], m[3]].map(Number), a: Number(m[4]), at: Number(m[5]) }));
  return stops.filter(stop => stop.at <= 50).at(-1);
};

describe('M2: fundo trocado pela conversa no card com arte de fundo', () => {
  it('a proteção sobre a arte passa a ser a cor pedida, opaca no lado do texto', () => {
    const before = artCard();
    expect(before.presentationArtScrim.color).toBe('#F5F0EB');
    const [after] = applyChatVisual([before], [{ slideId: before.id, patch: { customBg: '#5C4033' } }], { brand: BRAND });
    const middle = middleOfScrim(deckArtLayer(after));
    expect(middle.rgb).toEqual([0x5C, 0x40, 0x33]);
    expect(middle.a).toBe(1);
    // A superfície medida pelo card é a cor pedida e o texto lê sobre ela.
    expect(after.socialFreeTextSurfaces.title).toBe('#5C4033');
    expect(wcagContrast(after.titleColor, '#5C4033')).toBeGreaterThanOrEqual(4.5);
    expect(wcagContrast(after.subtitleColor, '#5C4033')).toBeGreaterThanOrEqual(4.5);
  });

  it('a foto cobrindo o card inteiro esconde o fundo: a conversa avisa em vez de dizer que mudou', () => {
    const covered = { id: 'f', bgImage: ART, photoRegion: 'full', customBg: '#F5F0EB' };
    expect(backgroundCoveredByPhoto(covered)).toBe(true);
    expect(backgroundCoveredByPhoto({ ...covered, bgOpacity: 60 })).toBe(false);
    expect(backgroundCoveredByPhoto({ ...covered, photoRegion: 'inset_h_top' })).toBe(false);
    expect(backgroundCoveredByPhoto(artCard())).toBe(false);
  });
});

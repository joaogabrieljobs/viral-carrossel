import { describe, expect, it } from 'vitest';
import { applyChatVisual } from '../../src/utils/slide-chat-visual.js';
import { applyFreeSocialDesign } from '../../src/utils/social-free-design.js';
import { cardThumbnailModel } from '../../src/components/card/CardThumbnail.jsx';
import { applyVisualPatchToEntry } from '../../api/_lib/visual-patch.js';
import { wcagContrast } from '../../src/utils/wcag.js';

// Reteste 21d1877 (04/12, M1): "muda o BG para azul marinho" no card de lista
// com texto escuro deixava título e apoio em rgb(43,36,32) sobre #1B2A4A
// (1,07:1); verde escuro 1,23:1. A miniatura media contra o fundo novo e
// mostrava branco; o card media contra a superfície gravada pela composição
// (o creme antigo) e mantinha a tinta escura.
const BRAND = { bg: '#F5F0EB', titleColor: '#2B2420', subtitleColor: '#2B2420', textColor: '#5A4E45', accent: '#C25B3F' };
const DECK = { palette: { bg: '#F5F0EB', surface: '#E8DFD4', ink: '#2B2420', muted: '#5A4E45', accent: '#C25B3F', accent2: '#1B3A2F', inverse: '#2B2420', inverseInk: '#F5F0EB' },
  fonts: { display: 'Fraunces', text: 'Inter' }, mood: 'Quente e claro.' };
const PHOTO = 'data:image/png;base64,AAAA';
const deck = () => applyFreeSocialDesign([
  { id: 'capa', title: 'Oficina de cerâmica', subtitle: 'Bem-vinda à oficina.', bgImage: PHOTO, imageQuery: 'oficina' },
  { id: 'texto', title: 'O que você vai precisar', subtitle: 'Avental, toalha velha e unhas curtas.' },
  { id: 'lista', title: 'Como são os encontros', subtitle: 'Centralizar o barro.\nPuxar as paredes.\nAcabamento e forno.' },
  { id: 'citacao', title: 'Eu achava que não tinha jeito pra isso', subtitle: 'Ana, aluna de março' },
  { id: 'fecho', title: 'Garanta sua vaga', subtitle: 'Escreva para a oficina.' },
].map(item => ({ bodyAfterImage: '', caption: '', ...item })), { preset: 'social_free', brand: BRAND, formato: 'carrossel', deckDesign: DECK });

/** A tinta que o card desenha é medida contra a superfície gravada; sobre foto, contra a proteção dela. */
const editorSurface = slide => slide.socialFreeTextSurfaces?.title;

describe('M1: fundo trocado pela conversa mantém o texto legível', () => {
  for (const [name, color] of [['azul marinho', '#1B2A4A'], ['verde escuro', '#1B3A2F'], ['vinho', '#6B1F2A'], ['bege claro', '#EFE3D0']]) {
    it(`${name}: título e apoio >= 4,5:1 em todo tipo de card, editor e miniatura iguais`, () => {
      const slides = deck();
      for (const slide of slides) {
        const [after] = applyChatVisual([slide], [{ slideId: slide.id, patch: { customBg: color } }], { brand: BRAND });
        expect(after.customBg).toBe(color);
        if (after.socialArt?.textOnPhoto) {
          // Texto sobre a foto: a cor do fundo não fica atrás dele, nada muda além do fundo.
          expect(after.titleColor, slide.id).toBe(slide.titleColor);
          continue;
        }
        expect(editorSurface(after), `${slide.id}: superfície medida pelo card`).toBe(color);
        for (const key of ['titleColor', 'subtitleColor']) {
          const ratio = wcagContrast(after[key], color);
          expect(ratio, `${slide.id} ${key} ${after[key]} sobre ${color}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
        }
        // A miniatura desenha a foto no card inteiro (texto branco sobre ela); sem foto, repete a tinta do editor.
        if (!after.bgImage) expect(cardThumbnailModel(after, BRAND, 0).titleColor, `${slide.id}: miniatura`).toBe(after.titleColor);
        expect(cardThumbnailModel(after, BRAND, 0).background, `${slide.id}: fundo da miniatura`).toBe(color);
      }
    });
  }

  it('tinta que já lê no fundo novo fica (inclusive a escolhida pela pessoa)', () => {
    const slide = { ...deck()[2], titleColor: '#FFD166' };
    const [after] = applyChatVisual([slide], [{ slideId: slide.id, patch: { customBg: '#1B2A4A' } }], { brand: BRAND });
    expect(after.titleColor).toBe('#FFD166');
    expect(wcagContrast(after.subtitleColor, '#1B2A4A')).toBeGreaterThanOrEqual(4.5);
  });

  it('cor do texto pedida junto com o fundo fica como a pessoa pediu', () => {
    const slide = deck()[2];
    const [after] = applyChatVisual([slide], [{ slideId: slide.id, patch: { customBg: '#1B2A4A', titleColor: '#3A3A3A' } }], { brand: BRAND });
    expect(after.titleColor).toBe('#3A3A3A');
  });

  it('card comum (sem composição) com a tinta da marca também troca', () => {
    const slide = { id: 'k', title: 'Título', subtitle: 'Apoio', layout: 'tl' };
    const [after] = applyChatVisual([slide], [{ slideId: 'k', patch: { customBg: '#1B2A4A' } }], { brand: BRAND });
    expect(wcagContrast(after.titleColor, '#1B2A4A')).toBeGreaterThanOrEqual(4.5);
    expect(wcagContrast(after.subtitleColor, '#1B2A4A')).toBeGreaterThanOrEqual(4.5);
  });

  it('agente (patch visual pela API) segue a mesma regra', () => {
    const slides = deck();
    const entry = { id: 'p', doc: { brand: BRAND, slides } };
    const result = applyVisualPatchToEntry(entry, { customBg: '#1B2A4A' }, ['lista']);
    const after = result.entry.doc.slides.find(item => item.id === 'lista');
    expect(after.socialFreeTextSurfaces.title).toBe('#1B2A4A');
    expect(wcagContrast(after.titleColor, '#1B2A4A')).toBeGreaterThanOrEqual(4.5);
    expect(wcagContrast(after.subtitleColor, '#1B2A4A')).toBeGreaterThanOrEqual(4.5);
  });
});

// Revisão de tela 21/12/2026, item 1: carrossel Livre criado em "Criar o texto
// primeiro". O card pede foto, a composição grava tinta branca para o véu
// escuro e, sem a foto, título e apoio saíam brancos no fundo creme (1,14:1).
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SlideCardInner } from '../../src/components/card/SlideCardInner.jsx';
import { cardThumbnailModel } from '../../src/components/card/CardThumbnail.jsx';
import { DEFAULT_BRAND, mkSlide } from '../../src/utils/doc-schema.js';
import { SOCIAL_FREE_FAMILY_KEYS, applyFreeSocialDesign, socialFreeWithoutPhoto } from '../../src/utils/social-free-design.js';
import { wcagContrast } from '../../src/utils/wcag.js';

const PALETTES = {
  creme: { bg: '#F5EFE6', surface: '#EAE3D7', ink: '#1B1916', muted: '#5C554D', accent: '#A8321E', accent2: '#1B1916', inverse: '#1B1916', inverseInk: '#F5EFE6' },
  escura: { bg: '#242247', surface: '#36345B', ink: '#FFFFFF', muted: '#DDDFEB', accent: '#EA792C', accent2: '#55BFC4', inverse: '#F2EFED', inverseInk: '#242247' },
};
const BRAND = { ...DEFAULT_BRAND, bg: '#FFFFFF', titleColor: '#FFFFFF', subtitleColor: '#FFFFFF', textColor: '#FFFFFF', showHandle: false, logo: null };
const PHOTO = 'data:image/png;base64,PHOTO';
const copy = i => ({ title: `TITULO_${i} da padaria`, subtitle: `APOIO_${i} com **DESTAQUE_${i}** no meio.`, bodyAfterImage: `CORPO_${i} de terça a domingo.`, eyebrow: `ROTULO_${i}` });

function deck(family, palette, { formato = 'carrossel', extra = {} } = {}) {
  const cards = Array.from({ length: 6 }, (_, i) => ({ ...mkSlide(i + 1, BRAND), ...copy(i), imageQuery: 'baker hands, warm light', bgImage: null, ...extra }));
  const plan = { deckDesign: { palette: PALETTES[palette], fonts: { display: 'Fraunces', text: 'Inter' } },
    cards: cards.map((_, index) => ({ index, eyebrow: `ROTULO_${index}`, design: { family, ground: 'photo', photo: 'full', block: 'none' } })) };
  return applyFreeSocialDesign(cards, { preset: 'social_free', brand: BRAND, formato, plan });
}
const render = (slide, index, fmt = 'carrossel') => renderToStaticMarkup(React.createElement(SlideCardInner, {
  slide, brand: BRAND, fmt, num: index + 1, total: 6, creativePreset: 'livre', forExport: true }));
const toHex = css => {
  const m = String(css).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? '#' + m.slice(1, 4).map(n => Number(n).toString(16).padStart(2, '0')).join('') : css;
};
/** Cor declarada mais próxima antes do texto. */
function inkOf(html, needle) {
  const i = html.indexOf(needle);
  if (i < 0) return null;
  const colors = html.slice(Math.max(0, i - 1200), i).match(/(?:;|")color:([^;"]+)/g) || [];
  return colors.length ? toHex(colors.at(-1).replace(/^[;"]color:/, '').trim()) : null;
}

describe('Livre social sem a foto pedida: todo texto lê no fundo exportado', () => {
  for (const palette of Object.keys(PALETTES)) for (const formato of ['carrossel', 'quadrado', 'stories']) {
    it.each(SOCIAL_FREE_FAMILY_KEYS)(`${palette} · ${formato} · %s`, family => {
      const slides = deck(family, palette, { formato });
      expect(slides.some(s => s.socialArt.textOnPhoto), 'nenhum card com texto sobre foto').toBe(true);
      slides.forEach((slide, i) => {
        const html = render(slide, i, formato);
        for (const key of ['TITULO', 'APOIO', 'DESTAQUE', 'CORPO', 'ROTULO']) {
          const ink = inkOf(html, `${key}_${i}`);
          if (key !== 'ROTULO') expect(ink, `card ${i + 1} · ${key}: sem cor`).toBeTruthy();
          if (ink) expect(wcagContrast(ink, slide.customBg), `card ${i + 1} · ${key}: ${ink} sobre ${slide.customBg}`).toBeGreaterThanOrEqual(4.5);
        }
      });
    });
  }

  it('sem foto usa a paleta do carrossel, não preto ou branco genérico', () => {
    const slide = deck('editorial', 'creme')[0];
    expect(inkOf(render(slide, 0), 'TITULO_0').toUpperCase()).toBe(PALETTES.creme.ink);
  });

  it('cor escolhida pela pessoa que lê no fundo continua', () => {
    const slide = { ...deck('editorial', 'creme')[0], titleColor: '#7A1F12' };
    expect(inkOf(render(slide, 0), 'TITULO_0').toUpperCase()).toBe('#7A1F12');
  });

  it('miniatura também lê sem a foto', () => {
    const slide = deck('editorial', 'creme')[0];
    const model = cardThumbnailModel(slide, BRAND, 0);
    expect(wcagContrast(model.titleColor, model.background)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('com a foto, nada muda', () => {
  it('com foto o título segue claro sobre o véu', () => {
    const slide = { ...deck('editorial', 'creme')[0], bgImage: PHOTO };
    expect(inkOf(render(slide, 0), 'TITULO_0').toLowerCase()).toMatch(/^#fff(fff)?$/);
  });

  it('vídeo conta como mídia: a tinta clara fica', () => {
    const slide = { ...deck('editorial', 'creme')[0], videoId: 'video-1' };
    expect(inkOf(render(slide, 0), 'TITULO_0').toLowerCase()).toMatch(/^#fff(fff)?$/);
  });

  it('o ajuste é só de leitura: o card gravado guarda as tintas da foto', () => {
    const slide = deck('editorial', 'creme')[0];
    const before = JSON.stringify(slide);
    const view = socialFreeWithoutPhoto(slide, slide.customBg);
    expect(view).not.toBe(slide);
    expect(JSON.stringify(slide)).toBe(before);
  });

  it('card composto sem foto volta igual', () => {
    const slide = deck('editorial', 'creme')[0];
    const plain = { ...slide, socialArt: { ...slide.socialArt, textOnPhoto: false } };
    expect(socialFreeWithoutPhoto(plain, plain.customBg)).toBe(plain);
  });
});

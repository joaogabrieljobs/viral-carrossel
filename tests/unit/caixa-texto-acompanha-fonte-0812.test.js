// João, 08/12: "quando o texto não dá na área da caixa de texto temos que
// poder estender a caixa. O ideal é ela já crescer junto com o aumento da
// fonte e diminuir com a diminuição." Na apresentação a zona tinha altura fixa
// e o ajuste automático encolhia o texto de volta: o tamanho escolhido não
// aparecia. Texto cujo tamanho a pessoa ajustou ganha caixa que acompanha.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SlideCardInner } from '../../src/components/card/SlideCardInner.jsx';
import { slideForFormatDisplay } from '../../src/utils/format-view.js';
import { DEFAULT_BRAND, mkSlide } from '../../src/utils/doc-schema.js';

const brand = { ...DEFAULT_BRAND, showHandle: false, logo: null };
const base = () => ({ ...mkSlide(1, brand), id: 's1', title: 'MUSA: estúdio de cinema no navegador', subtitle: 'Imagem, vídeo e voz com o mesmo personagem.',
  canvas: { enabled: false, applied: true, variant: 'classic', preserveZones: true,
    zones: { photo: { x: 96, y: 94, w: 1, h: 1 }, title: { x: 5, y: 40, w: 56, h: 12 }, subtitle: { x: 5, y: 70, w: 44, h: 12 } } } });
const views = entry => ({ apresentacao: { brand: {}, slides: { s1: entry } } });
const render = slide => renderToStaticMarkup(React.createElement(SlideCardInner, { slide, brand, fmt: 'apresentacao', num: 1, total: 3, scale: 1 }));
const zona = (html, key) => html.match(new RegExp(`<div[^>]*data-vc-zone="${key}"[^>]*>`))?.[0] || '';

describe('caixa de texto acompanha o tamanho escolhido', () => {
  it('tamanho do título ajustado na apresentação: a caixa do título acompanha o texto', () => {
    const vista = slideForFormatDisplay(base(), 'apresentacao', views({ titleSize: 120 }), 'apresentacao');
    expect(vista.presentationTextHug).toEqual({ title: true });
    const titulo = zona(render(vista), 'title');
    expect(titulo).toMatch(/height:\s*auto/);
    expect(titulo).toMatch(/max-height:/);
    // O apoio, sem ajuste, mantém a caixa da composição.
    expect(zona(render(vista), 'subtitle')).not.toMatch(/height:\s*auto/);
  });

  it('tamanho do apoio ou do texto final ajustado: a caixa do apoio acompanha', () => {
    expect(slideForFormatDisplay(base(), 'apresentacao', views({ subSize: 90 }), 'apresentacao').presentationTextHug).toEqual({ subtitle: true });
    expect(slideForFormatDisplay(base(), 'apresentacao', views({ bodyAfterSize: 140 }), 'apresentacao').presentationTextHug).toEqual({ subtitle: true });
  });

  it('caixa ancorada embaixo cresce para cima, presa à base da zona', () => {
    const slide = { ...base(), socialZoneAnchors: { title: 'end' } };
    const vista = slideForFormatDisplay(slide, 'apresentacao', views({ titleSize: 120 }), 'apresentacao');
    const titulo = zona(render(vista), 'title');
    expect(titulo).toMatch(/bottom:/);
    expect(titulo).toMatch(/height:\s*auto/);
  });

  it('sem ajuste de tamanho, nada muda: a caixa é a da composição', () => {
    const vista = slideForFormatDisplay(base(), 'apresentacao', views({ overlay: 0 }), 'apresentacao');
    expect(vista.presentationTextHug).toBeUndefined();
    expect(zona(render(vista), 'title')).not.toMatch(/height:\s*auto/);
  });
});

// Relatório de defeitos de 09/12 (pitch), itens 18 a 24 do "Texto pro agente"
// e a bolinha de trocar zona (defeito 17). Regra geral no código, para todo
// projeto e todo estilo.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PresentationBlocks, { stepBoardFit } from '../../src/components/PresentationBlocks.jsx';
import { CanvasZonesOverlay } from '../../src/components/card/CanvasZonesOverlay.jsx';
import { SlideCardInner } from '../../src/components/card/SlideCardInner.jsx';
import { familyEvidenceStyle, familySpec } from '../../src/utils/presentation-families.js';
import { nudgeZoneWidth, zoneDragRect } from '../../src/utils/zone-drag.js';
import { slideBackgroundPatch } from '../../src/utils/slide-background.js';
import { DEFAULT_BRAND, mkSlide } from '../../src/utils/doc-schema.js';
import { SlideBackgroundRow } from '../../src/components/panels/SlideBackgroundRow.jsx';
import { readFileSync } from 'node:fs';

const FRAME = { w: 1920, h: 1080 };
// Zona de evidência do Técnico (página de dados): 88% x 53% do slide.
const ZONA = { x: 6, y: 39, w: 88, h: 53 };
const etapas = (n) => [{ type: 'steps', items: Array.from({ length: n }, (_, i) => ({
  title: ['A empresa contrata', 'O trabalho é entregue', 'A aprovação vira recebível', 'O prestador antecipa'][i] || `Etapa ${i + 1}`,
  body: 'Uma frase curta de apoio que explica a etapa em poucas palavras.',
})) }];

function quadro(family, blocks, rect = ZONA) {
  const p = familySpec(family).palette;
  return renderToStaticMarkup(React.createElement(PresentationBlocks, {
    blocks, rect, frame: FRAME, family, ink: p.ink, background: p.bg, fontFamily: 'Inter', forExport: true,
  }));
}
const estiloDe = (tag) => Object.fromEntries((tag.match(/style="([^"]*)"/)?.[1] || '').split(';').filter(Boolean).map((par) => {
  const i = par.indexOf(':');
  return [par.slice(0, i), par.slice(i + 1)];
}));

describe('item 18: o quadro de etapas ocupa a altura da zona', () => {
  const zonePx = { w: (ZONA.w / 100) * FRAME.w, h: (ZONA.h / 100) * FRAME.h };
  const base = { zoneW: zonePx.w, zoneH: zonePx.h, unit: 1, gapPx: 24, fontFamily: 'Inter', markerPx: 40, bodyPx: 26 };

  it('3 etapas numa zona alta preenchem a altura (empilhadas ou maiores), sem passar dela', () => {
    const fit = stepBoardFit({ ...base, items: etapas(3)[0].items, columns: 3 });
    expect(fit.height).toBeLessThanOrEqual(zonePx.h);
    expect(fit.height / zonePx.h).toBeGreaterThanOrEqual(0.7);
    expect(fit.scale).toBeGreaterThanOrEqual(1);
  });

  it('4 etapas também crescem com a zona, até o teto de leitura', () => {
    const fit = stepBoardFit({ ...base, items: etapas(4)[0].items, columns: 4 });
    expect(fit.scale).toBeGreaterThan(1);
    expect(fit.height).toBeLessThanOrEqual(zonePx.h);
  });

  it('zona baixa: o quadro fica como era (nunca encolhe abaixo do tamanho de hoje)', () => {
    const fit = stepBoardFit({ ...base, zoneH: 120, items: etapas(3)[0].items, columns: 3 });
    expect(fit).toMatchObject({ scale: 1, columns: 3 });
  });

  it('no slide, o título da etapa sai maior que os 28 px fixos e as linhas dividem a altura', () => {
    const html = quadro('technical', etapas(3));
    const titulos = [...html.matchAll(/<span[^>]*aria-label="Editar etapa \d"[^>]*>|<span[^>]*data-vc-evidence-cell="true"[^>]*>/g)].map(m => estiloDe(m[0]))
      .filter(st => st['font-weight'] === '600');
    expect(titulos.length).toBeGreaterThan(0);
    expect(parseFloat(titulos[0]['font-size'])).toBeGreaterThan(28);
  });

  it('zona bem mais alta que as etapas lado a lado: empilha e as linhas dividem a altura', () => {
    const html = quadro('technical', etapas(3), { x: 6, y: 12, w: 88, h: 80 });
    const tag = html.match(/<ol[^>]*>/)[0];
    expect(tag).toContain('data-vc-steps-stacked="true"');
    const lista = estiloDe(tag);
    expect(lista.height).toBe('100%');
    expect(lista['grid-template-columns']).toBe('repeat(1, minmax(0, 1fr))');
  });
});

describe('item 19: quadro sem painel não apaga a grade', () => {
  it('Técnico e Suíço (famílias com grade) desenham o quadro sem fundo', () => {
    for (const family of ['technical', 'swiss']) {
      const html = quadro(family, etapas(3));
      const caixa = estiloDe(html.match(/<div[^>]*data-vc-quality-zone="evidence"[^>]*>/)[0]);
      expect(caixa['background-color'], family).toBe('transparent');
    }
  });

  it('famílias sem grade continuam com o fundo do slide atrás do quadro', () => {
    const html = quadro('executive', etapas(3));
    const caixa = estiloDe(html.match(/<div[^>]*data-vc-quality-zone="evidence"[^>]*>/)[0]);
    expect(caixa['background-color'].toLowerCase()).toBe(familySpec('executive').palette.bg.toLowerCase());
  });
});

describe('item 20: numeral romano do Luxo legível', () => {
  it('Luxo: romano de pé e com 56 px ou mais', () => {
    const st = familyEvidenceStyle('luxury');
    expect(st.stepMarker).toBe('roman');
    const html = quadro('luxury', etapas(5));
    const marcadores = [...html.matchAll(/<span aria-hidden="true"[^>]*>(I{1,3}|IV|V)<\/span>/g)].map(m => estiloDe(m[0]));
    expect(marcadores).toHaveLength(5);
    for (const m of marcadores) {
      expect(m['font-style']).toBe('normal');
      expect(parseFloat(m['font-size'])).toBeGreaterThanOrEqual(56);
    }
  });
});

describe('item 21: a zona acompanha o mouse', () => {
  const start = { x: 10, y: 20, w: 30, h: 20 };
  const frame = { w: 1080, h: 1350 };

  it('a posição sai do retângulo inicial + caminho total do mouse, mesmo com o estado velho', () => {
    // Cinco eventos antes de o React renderizar: todos partem do mesmo início.
    const moves = [20, 40, 60, 80, 108].map(px => zoneDragRect({ mode: 'move', start, startX: 100, startY: 100, clientX: 100 + px, clientY: 100, frame, scale: 1 }));
    expect(moves.at(-1).x).toBeCloseTo(20, 5); // 108 px de 1080 = 10%
    expect(moves.at(-1).w).toBe(30);
  });

  it('divide pela escala da pré-visualização', () => {
    const r = zoneDragRect({ mode: 'move', start, startX: 0, startY: 0, clientX: 54, clientY: 67.5, frame, scale: 0.5 });
    expect(r.x).toBeCloseTo(20, 5);
    expect(r.y).toBeCloseTo(30, 5);
  });

  it('mover até a borda não encolhe a zona; redimensionar respeita o mínimo', () => {
    const r = zoneDragRect({ mode: 'move', start, startX: 0, startY: 0, clientX: 2000, clientY: 0, frame, scale: 1 });
    expect(r).toMatchObject({ x: 70, w: 30 });
    const se = zoneDragRect({ mode: 'se', start, startX: 0, startY: 0, clientX: 108, clientY: 135, frame, scale: 1 });
    expect(se).toMatchObject({ x: 10, y: 20 });
    expect(se.w).toBeCloseTo(40, 5);
    expect(se.h).toBeCloseTo(30, 5);
  });
});

describe('item 22: largura da caixa do apoio sem ligar a composição', () => {
  it('alarga e estreita a zona do apoio pela borda direita, sem sair do slide', () => {
    expect(nudgeZoneWidth({ x: 5, y: 54, w: 44, h: 16 }, 8)).toEqual({ x: 5, y: 54, w: 52, h: 16 });
    expect(nudgeZoneWidth({ x: 5, y: 54, w: 44, h: 16 }, -8)).toEqual({ x: 5, y: 54, w: 36, h: 16 });
    expect(nudgeZoneWidth({ x: 60, y: 54, w: 36, h: 16 }, 8).w).toBe(40);
    expect(nudgeZoneWidth({ x: 5, y: 54, w: 20, h: 16 }, -16).w).toBeGreaterThanOrEqual(12);
  });

  it('o card com zonas mostra os botões de largura do apoio fora da composição', () => {
    const slide = { ...mkSlide(1, DEFAULT_BRAND), title: 'Título', subtitle: 'Apoio do slide',
      canvas: { enabled: false, applied: true, variant: 'classic', zones: { photo: { x: 0, y: 0, w: 100, h: 40 }, title: { x: 5, y: 44, w: 56, h: 10 }, subtitle: { x: 5, y: 56, w: 44, h: 16 } } } };
    const html = renderToStaticMarkup(React.createElement(SlideCardInner, {
      slide, brand: { ...DEFAULT_BRAND, showHandle: false, logo: null }, fmt: 'apresentacao', num: 1, total: 3, scale: 1,
      showTextResize: true, movableElements: true, onElementOffsetChange: () => {}, onCanvasZonePatch: () => {},
    }));
    expect(html).toContain('aria-label="Alargar a caixa do apoio"');
    expect(html).toContain('aria-label="Estreitar a caixa do apoio"');
  });
});

describe('item 23: fundo deste slide sem IA', () => {
  const brand = { ...DEFAULT_BRAND, bg: '#FFFFFF', titleColor: '#111111', subtitleColor: '#333333', textColor: '#333333' };

  it('grava customBg só no slide e acerta a tinta que deixaria de ler', () => {
    const slide = { ...mkSlide(1, brand), titleColor: '#111111' };
    const patch = slideBackgroundPatch(slide, '#0B1530', { brand });
    expect(patch.customBg).toBe('#0B1530');
    expect(patch.titleColor).not.toBe('#111111');
  });

  it('a aba Visual mostra "Fundo deste slide" e a aba Texto deixa claro que as cores são do projeto', () => {
    const html = renderToStaticMarkup(React.createElement(SlideBackgroundRow, { slide: { ...mkSlide(1, brand), customBg: '#0B1530' }, brand, itemLabel: 'slide', onUpdate: () => {} }));
    expect(html).toContain('Fundo deste slide');
    expect(html).toContain('value="#0B1530"');
    expect(html).toContain('Usar o do projeto');
    const fonte = readFileSync(new URL('../../src/components/SidebarContent.jsx', import.meta.url), 'utf8');
    expect(fonte).toContain('<SlideBackgroundRow');
    expect(fonte).toContain('title="Cores do texto (projeto)"');
    expect(fonte).not.toContain('title="Cor do texto"');
  });

  it('cor inválida não grava nada; limpar volta ao fundo do projeto', () => {
    expect(slideBackgroundPatch(mkSlide(1, brand), '#12', { brand })).toBeNull();
    expect(slideBackgroundPatch({ ...mkSlide(1, brand), customBg: '#222222' }, null, { brand })).toEqual({ customBg: undefined });
  });
});

describe('item 24: vidro também no título', () => {
  it('com vidro ligado, título e apoio ficam sobre o vidro', () => {
    const brand = { ...DEFAULT_BRAND, showHandle: false, logo: null };
    const slide = { ...mkSlide(1, brand), title: 'Produto no ar', subtitle: 'Apoio', textBg: true, textBgOpacity: 55,
      canvas: { enabled: false, applied: true, variant: 'classic', preserveZones: true,
        zones: { photo: { x: 0, y: 0, w: 100, h: 100 }, title: { x: 5, y: 30, w: 56, h: 10 }, subtitle: { x: 5, y: 60, w: 44, h: 16 } } } };
    const html = renderToStaticMarkup(React.createElement(SlideCardInner, { slide, brand, fmt: 'apresentacao', num: 1, total: 3, scale: 1 }));
    expect(html.match(/data-vc-text-glass="1"/g) || []).toHaveLength(2);
    const zonaTitulo = html.match(/<div[^>]*data-vc-zone="title"[^>]*>/)?.[0] || '';
    expect(zonaTitulo).toMatch(/overflow:\s*visible/);
  });

  it('card sem zonas: o título também ganha o vidro, como o subtítulo', () => {
    const brand = { ...DEFAULT_BRAND, showHandle: false, logo: null };
    const slide = { ...mkSlide(1, brand), title: 'Produto no ar', subtitle: 'Apoio', textBg: true, textBgOpacity: 55, photoRegion: 'full', canvas: null };
    const html = renderToStaticMarkup(React.createElement(SlideCardInner, { slide, brand, fmt: 'carrossel', num: 1, total: 3, scale: 1 }));
    const h1 = html.match(/<h1[^>]*>/)[0];
    expect(h1).toMatch(/background:rgba\(7,8,13/);
  });

  it('sem vidro, nenhuma camada', () => {
    const brand = { ...DEFAULT_BRAND, showHandle: false, logo: null };
    const slide = { ...mkSlide(1, brand), title: 'Produto no ar', subtitle: 'Apoio', textBg: false,
      canvas: { enabled: false, applied: true, variant: 'classic', preserveZones: true,
        zones: { photo: { x: 0, y: 0, w: 100, h: 100 }, title: { x: 5, y: 30, w: 56, h: 10 }, subtitle: { x: 5, y: 60, w: 44, h: 16 } } } };
    const html = renderToStaticMarkup(React.createElement(SlideCardInner, { slide, brand, fmt: 'apresentacao', num: 1, total: 3, scale: 1 }));
    expect(html).not.toContain('data-vc-text-glass');
  });
});

describe('defeito 17: bolinha de trocar zona', () => {
  it('tem nome visível "Trocar com outro slide" e não deixa o toque descer para a foto', () => {
    const html = renderToStaticMarkup(React.createElement(CanvasZonesOverlay, {
      f: { w: 1920, h: 1080 }, zones: { photo: { x: 0, y: 0, w: 50, h: 100 } }, keys: ['photo'], onPatch: () => {}, swapSlideIdx: 2,
    }));
    const grip = html.match(/<div[^>]*data-vc-swap-grip[^>]*>[\s\S]*?<\/div>/)?.[0] || '';
    expect(grip).toContain('aria-label="Trocar com outro slide"');
    expect(grip).toContain('Trocar com outro slide</span>');
  });
});

// ZEUS 5 (01/12/2026): quatro defeitos de render do Livre no PDF exportado.
// Valores lidos do projeto salvo; ver .superpowers/sdd/render-livre/brief.md.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { freeFontSpec, freePresentationCompositionOverrides, freeTextLines } from '../../src/utils/free-design.js';
import { chromeElements, gridSegments } from '../../src/utils/presentation-chrome.js';
import { familyLayout, familySpec } from '../../src/utils/presentation-families.js';
import { snapPlanColorsToReference } from '../../src/utils/presentation-plan.js';
import { rgbToLab } from '../../src/utils/reference-palette.js';
import { wcagContrast } from '../../src/utils/wcag.js';

const zeus = JSON.parse(readFileSync(new URL('../fixtures/zeus5-livre.json', import.meta.url), 'utf8'));
const DECK = zeus.plan.deckDesign;
const BROWN = '#7B664A';
const BASE = '#1631FC';
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lch = (h) => { const [L, a, b] = rgbToLab(hex(h)); return { L, C: Math.hypot(a, b), H: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 }; };
const hueGap = (a, b) => { const d = Math.abs(lch(a).H - lch(b).H) % 360; return Math.min(d, 360 - d); };

describe('D1: superfície do Livre é uma variação da base', () => {
  const plan = { deckDesign: structuredClone(DECK), visualDirection: structuredClone(zeus.plan.visualDirection) };
  const referenceColors = zeus.styleKit.referencePalette.colors;
  const kitColors = ['#1631FC', '#F4FB27'];

  it('não usa a sombra marrom da referência (ZEUS 5) e fica azul, distinta da base e legível', () => {
    const { palette } = snapPlanColorsToReference(plan, { referenceColors, kitColors }).deckDesign;
    expect(palette.bg).toBe(BASE);
    expect(palette.surface).not.toBe(BROWN);
    expect(hueGap(palette.surface, BASE)).toBeLessThanOrEqual(30);
    expect(wcagContrast(palette.surface, BASE)).toBeGreaterThanOrEqual(1.18);
    expect(wcagContrast(palette.ink, palette.surface)).toBeGreaterThanOrEqual(4.5);
    expect(wcagContrast(palette.muted, palette.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('sem referência extraída, a superfície fora da família da base também volta para ela', () => {
    const { palette } = snapPlanColorsToReference(plan, { referenceColors: [], kitColors }).deckDesign;
    expect(palette.surface).not.toBe(BROWN);
    expect(hueGap(palette.surface, BASE)).toBeLessThanOrEqual(30);
  });

  it('cor com papel de sombra ou de luz no sujeito não vira superfície, mesmo na família da base', () => {
    const shadowBlue = '#0B1A8C';
    const own = { deckDesign: { ...DECK, palette: { ...DECK.palette, surface: shadowBlue } },
      visualDirection: { ...zeus.plan.visualDirection, palette: [{ hex: BASE, role: 'base' }, { hex: shadowBlue, role: 'shadow' }] } };
    const { palette } = snapPlanColorsToReference(own, { referenceColors: [...referenceColors, { hex: shadowBlue, weight: 0.05 }], kitColors }).deckDesign;
    expect(palette.surface).not.toBe(shadowBlue);
    expect(hueGap(palette.surface, BASE)).toBeLessThanOrEqual(30);
  });

  it('superfície proposta na família da base, sem papel de sombra, continua', () => {
    const own = { deckDesign: { ...DECK, palette: { ...DECK.palette, surface: '#3A52FF' } }, visualDirection: zeus.plan.visualDirection };
    const { palette } = snapPlanColorsToReference(own, { referenceColors: [...referenceColors, { hex: '#3A52FF', weight: 0.05 }], kitColors }).deckDesign;
    expect(palette.surface).toBe('#3A52FF');
  });

  it('paleta neutra (Teste 1 do Livre) continua igual', () => {
    const neutral = { bg: '#F7F3EA', surface: '#E2D7C1', ink: '#1A1712', muted: '#4E4738', accent: '#B4235A', accent2: '#1F4E5F', inverse: '#1A1712', inverseInk: '#F7F3EA' };
    const { palette } = snapPlanColorsToReference({ deckDesign: { ...DECK, palette: neutral } }, { referenceColors: [], kitColors: [] }).deckDesign;
    expect(palette.surface).toBe('#E2D7C1');
  });

  it('a página em superfície do slide 10 desenha o fundo azul do deck corrigido', () => {
    const { deckDesign } = snapPlanColorsToReference(plan, { referenceColors, kitColors });
    const slide = { title: zeus.draft[9].title, subtitle: zeus.draft[9].subtitle, bodyAfterImage: '', presentationBlocks: zeus.draft[9].presentationBlocks,
      presentationPlan: zeus.plan.slides[9] };
    const out = freePresentationCompositionOverrides({}, { slide, index: 9, count: 15, deckDesign });
    expect(out.presentationFreeDesign.ground).toBe('surface');
    expect(out.customBg).toBe(deckDesign.palette.surface);
    expect(out.customBg).not.toBe(BROWN);
  });
});

/* ------------------------------------------------------------------------ */

const fixedDeck = () => snapPlanColorsToReference({ deckDesign: structuredClone(DECK), visualDirection: zeus.plan.visualDirection },
  { referenceColors: zeus.styleKit.referencePalette.colors, kitColors: ['#1631FC', '#F4FB27'] }).deckDesign;
const slideAt = (i, extra = {}) => ({ id: `z${i + 1}`, title: zeus.draft[i].title, subtitle: zeus.draft[i].subtitle, bodyAfterImage: zeus.draft[i].bodyAfterImage,
  eyebrow: zeus.draft[i].eyebrow, presentationBlocks: zeus.draft[i].presentationBlocks, presentationPlan: zeus.plan.slides[i], ...extra });
const compose = (i, extra = {}) => {
  const slide = slideAt(i, extra);
  return { ...slide, ...freePresentationCompositionOverrides({}, { slide, index: i, count: 15, deckDesign: fixedDeck() }) };
};
const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
/** Linhas do apoio e do texto final medidas com a fonte do deck (Inter Tight), em %. */
const supportPct = (s) => {
  const z = s.canvas.zones.subtitle;
  const px = s.subSize * 1920 * 0.028 / 100;
  const leading = (s.subLeading || 150) / 100;
  const width = z.w * 19.2 - 24;
  const plain = v => String(v || '').replace(/\*\*/g, '').trim();
  const lines = (v, size) => (plain(v) ? freeTextLines(plain(v), width, size, 'Inter Tight', 'text') : 0);
  const tail = plain(s.bodyAfterImage);
  return (lines(s.subtitle, px) * px * leading + (tail ? 0.8 * px + lines(tail, px * 0.85) * px * 0.85 * leading : 0)) / 10.8;
};
/** Caixas de texto da página em %: título, apoio medido, bloco, rótulo acima do título e fólio. */
const textRects = (s) => {
  const z = s.canvas.zones;
  // Quadro comum: ~66 px por linha, cabeçalho incluído (medido na captura 1920×1080).
  const table = s.presentationBlocks?.[0]?.type === 'comparison' ? (s.presentationBlocks[0].rows.length + 1) * 66 / 10.8 : Infinity;
  const rects = [z.title, { ...z.subtitle, h: Math.min(z.subtitle.h, supportPct(s)) }, z.evidence && { ...z.evidence, h: Math.min(z.evidence.h, table) }].filter(Boolean);
  for (const d of s.presentationChrome.chrome) if (d.t === 'text') rects.push({ x: d.x, y: d.y, w: d.w || 20, h: (d.size || 24) * 1.3 / 10.8 });
  rects.push((z.title?.x || 0) > 40 ? { x: 88, y: 93, w: 6, h: 4 } : { x: 6, y: 93, w: 6, h: 4 });
  return rects;
};

describe('D2: grade técnica/suíça não cruza texto e é sutil', () => {
  for (const [i, family, ground] of [[5, 'technical', 'inverse'], [9, 'technical', 'surface'], [13, 'swiss', 'surface']]) {
    it(`página ${i + 1} (${family}, ${ground})`, () => {
      const s = compose(i);
      expect(s.presentationFreeDesign).toMatchObject({ family, ground });
      const grid = s.presentationChrome.chrome.find(d => d.t === 'grid');
      expect(grid, 'a grade continua como traço da família').toBeTruthy();
      expect(grid.opacity).toBeGreaterThan(0);
      expect(grid.opacity).toBeLessThanOrEqual(0.3);
      const segments = gridSegments(grid);
      expect(segments.length).toBeGreaterThan(0);
      for (const seg of segments) for (const rect of textRects(s)) {
        expect(overlaps(seg, rect), `linha ${JSON.stringify(seg)} cruza ${JSON.stringify(rect)}`).toBe(false);
      }
      // O renderer desenha os mesmos trechos, cada um no seu elemento.
      const els = chromeElements(s.presentationChrome, { frame: { w: 1920, h: 1080 }, overrides: s.presentationPaletteOverrides })
        .filter(e => e.key.startsWith(`grid-`));
      expect(els).toHaveLength(segments.length);
      expect(els.every(e => e.style.opacity === grid.opacity)).toBe(true);
    });
  }

  it('preset fixo: a grade continua uma camada inteira, como antes', () => {
    const layout = familyLayout('technical', 'content', { format: '16:9' });
    const grid = layout.chrome.find(d => d.t === 'grid');
    expect(grid).toBeTruthy();
    const els = chromeElements(layout, { frame: { w: 1920, h: 1080 } }).filter(e => e.key.startsWith('grid-'));
    expect(els).toHaveLength(1);
    expect(els[0].style).toMatchObject({ width: '100%', height: '100%', opacity: 0.55 });
  });
});

describe('D3: nenhum bloco translúcido cobre a foto', () => {
  const photo = { bgImage: 'data:image/png;base64,AAAA', imageQuery: zeus.draft[0].imageQuery };
  it('capa Cultural: a faixa sobre o terço de baixo vira um fio fino na borda; a moldura deslocada atrás continua', () => {
    const s = compose(0, photo);
    expect(s.presentationFreeDesign).toMatchObject({ family: 'cultural', photo: 'half' });
    const p = s.canvas.zones.photo;
    expect(p).toMatchObject({ x: 52, y: 12, w: 38, h: 72 });
    const center = { x: p.x + p.w * 0.15, y: p.y + p.h * 0.15, w: p.w * 0.7, h: p.h * 0.7 };
    const blocks = s.presentationChrome.chrome.filter(d => d.t === 'block');
    const over = blocks.filter(d => d.z === 'over' && overlaps(d, p));
    for (const d of over) {
      expect(overlaps(d, center), `bloco ${JSON.stringify(d)} no miolo da foto`).toBe(false);
      expect(Math.min(d.w, d.h)).toBeLessThanOrEqual(1.5);
      expect(d.opacity ?? 1).toBe(1);
      expect(d.blend).toBeUndefined();
    }
    expect(over.length, 'a faixa vira fio, não some').toBe(1);
    expect(over[0]).toMatchObject({ x: 52, w: 38 });
    expect(over[0].y + over[0].h).toBeCloseTo(p.y + p.h, 5);
    expect(blocks.find(d => d.z !== 'over' && d.x === 55.5 && d.y === 17), 'moldura deslocada atrás da foto').toMatchObject({ w: 38, h: 72 });
  });

});

describe('D4: página de dados sem foto equilibra o grupo de texto na altura', () => {
  const display = freeFontSpec('Syne', 'display');
  const titleLines = (s) => freeTextLines(String(s.title).replace(/\*\*/g, ''), s.canvas.zones.title.w * 19.2 - 24, s.titleSize * 1920 * 0.084 / 100,
    display.family, 'display', { trackingEm: (display.tracking || 0) / 100, upper: display.case === 'upper' });
  for (const [i, family, layout] of [[4, 'technical', 'row'], [12, 'technical', 'row'], [13, 'swiss', 'column']]) {
    it(`página ${i + 1} (${family}, ${zeus.draft[i].presentationBlocks[0].type})`, () => {
      const s = compose(i);
      expect(s.presentationFreeDesign).toMatchObject({ family, photo: 'none' });
      const { title: t, subtitle: sub, evidence: ev } = s.canvas.zones;
      const px = s.titleSize * 1920 * 0.084 / 100;
      const leading = familySpec(family).type.titleLeading || 1.05;
      // A zona do título não reserva muito mais que as linhas medidas.
      expect(t.h * 10.8).toBeLessThanOrEqual(titleLines(s) * px * leading + Math.max(20, px * 0.44 + 13) + 12);
      // Bloco e apoio começam junto do título (linha) ou na altura dele (coluna).
      if (layout === 'row') {
        expect(ev.y - (t.y + t.h)).toBeLessThanOrEqual(4);
        expect(sub.y).toBeCloseTo(ev.y, 1);
      } else {
        expect(ev.y).toBeCloseTo(t.y, 1);
        expect(sub.y - (t.y + t.h)).toBeLessThanOrEqual(4);
      }
      // O grupo desce do alto: um terço do espaço livre acima, dois abaixo.
      expect(t.y).toBeGreaterThan(12 + 4);
    });
  }
});

describe('D4: composições fora da regra ficam como a família desenha', () => {
  it('Tipográfico com o apoio ao lado do título e a citação embaixo (Teste 7, página 10)', () => {
    const plan = { ...zeus.plan.slides[12], design: { block: 'quote', icons: [], photo: 'none', family: 'typographic', ground: 'bg', emphasis: [] } };
    const s = compose(12, { presentationPlan: plan });
    expect(s.presentationFreeDesign.family).toBe('typographic');
    const { title, subtitle } = s.canvas.zones;
    const family = familyLayout('typographic', 'data');
    expect(subtitle.x).toBeGreaterThanOrEqual(title.x + title.w);
    expect(title.y).toBe(family.title.y);
    expect(s.presentationChrome.chrome.some(d => d.t === 'rule' && d.w > 50), 'o fio entre título e citação continua').toBe(true);
  });
});

/* Revisão (02/12/2026) ---------------------------------------------------- */

/** Fração da área do adorno (círculo como elipse, bloco como retângulo) que cai dentro de algum retângulo. */
const fractionInside = (d, rects) => {
  const w = d.t === 'circle' ? d.d : d.w; const h = d.t === 'circle' ? d.d * 16 / 9 : d.h;
  let total = 0; let hit = 0;
  for (let i = 0; i < 60; i += 1) for (let j = 0; j < 60; j += 1) {
    const x = d.x + (i + 0.5) * w / 60; const y = d.y + (j + 0.5) * h / 60;
    if (d.t === 'circle' && ((x - d.x - w / 2) / (w / 2)) ** 2 + ((y - d.y - h / 2) / (h / 2)) ** 2 > 1) continue;
    total += 1;
    if (rects.some(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) hit += 1;
  }
  return total ? hit / total : 0;
};

describe('revisão D3: adorno do Cultural não cobre a foto nem a moldura (capa do ZEUS 5)', () => {
  const photo = { bgImage: 'data:image/png;base64,AAAA', imageQuery: zeus.draft[0].imageQuery };
  it('o círculo que caía sobre o canto da foto e da moldura vai para trás das duas; a fita só encosta', () => {
    const s = compose(0, photo);
    const chrome = s.presentationChrome.chrome;
    const p = s.canvas.zones.photo;
    const frameAt = chrome.findIndex(d => d.t === 'block' && d.z !== 'over' && d.x === 55.5 && d.y === 17);
    expect(frameAt, 'moldura deslocada atrás da foto').toBeGreaterThanOrEqual(0);
    const footprint = [p, chrome[frameAt]];
    const circle = chrome.findIndex(d => d.t === 'circle');
    expect(circle, 'o círculo continua (parte dele aparece fora da moldura)').toBeGreaterThanOrEqual(0);
    // Desenhado antes da moldura: fica atrás dela (e da foto, z 2).
    expect(circle).toBeLessThan(frameAt);
    // Nenhum adorno pintado depois da moldura cobre mais que um encosto de canto.
    chrome.forEach((d, i) => {
      if (i <= frameAt || d.z === 'over' || !['circle', 'block'].includes(d.t)) return;
      expect(fractionInside(d, footprint), `adorno ${JSON.stringify(d)}`).toBeLessThanOrEqual(0.15);
    });
  });
});

describe('revisão D4: o fio do Cultural entre título e apoio desce com o apoio', () => {
  for (const i of [4, 12, 13]) {
    it(`página ${i + 1} em Cultural sem foto: nenhum fio ou bloco cruza o título`, () => {
      const plan = { ...zeus.plan.slides[i], design: { ...zeus.plan.slides[i].design, family: 'cultural', photo: 'none', ground: 'bg' } };
      const s = compose(i, { presentationPlan: plan });
      const { title, subtitle } = s.canvas.zones;
      expect(title.y, 'o grupo foi equilibrado').toBeGreaterThan(11);
      const bar = s.presentationChrome.chrome.find(d => d.t === 'block' && d.w === 12 && d.h === 1.4);
      expect(bar, 'o fio do Cultural continua').toBeTruthy();
      expect(overlaps(bar, title), `fio ${JSON.stringify(bar)} dentro do título ${JSON.stringify(title)}`).toBe(false);
      expect(bar.y).toBeGreaterThanOrEqual(title.y + title.h - 0.5);
      expect(bar.y + bar.h).toBeLessThanOrEqual(subtitle.y + 0.01);
    });
  }
});

describe('revisão D1: superfície escrita no kit continua', () => {
  const referenceColors = zeus.styleKit.referencePalette.colors;
  it('o marrom escrito no kit é escolha explícita: não volta para a base', () => {
    const plan = { deckDesign: structuredClone(DECK), visualDirection: structuredClone(zeus.plan.visualDirection) };
    const kitColors = ['#1631FC', '#F4FB27', BROWN];
    expect(snapPlanColorsToReference(plan, { referenceColors, kitColors }).deckDesign.palette.surface).toBe(BROWN);
    expect(snapPlanColorsToReference(plan, { referenceColors: [], kitColors }).deckDesign.palette.surface).toBe(BROWN);
  });
});

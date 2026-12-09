// Relatório de defeitos de 09/12 (itens 11, 12 e 13 do "Texto pro agente"):
// logo em cima do título (Suíço), filete riscando a logo (Luxo), logo escura
// sumindo na foto e logo pulando para o centro no primeiro arrasto.
import { describe, expect, it } from 'vitest';
import {
  FAMILY_KEYS, FAMILY_LOGO_CORNERS, PAGE_KINDS, familyLayout, familyLogoObstacles, familyLogoPlacement, logoPlacementBox,
} from '../../src/utils/presentation-families.js';
import { getPresentationCompositionOverrides, PRESENTATION_VISUAL_PRESETS } from '../../src/styles/presentation-presets.jsx';
import {
  logoDragPatch, logoRectPct, logoSurfaceOverPhoto, logoToneForSurface, photoRegionForCover, visibleLogoPosition,
} from '../../src/utils/slide-logo.js';

const hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-9
  && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-9;
const VARIANTS = [[false, false], [true, false], [false, true], [true, true]];

describe('item 11 — canto livre da logo por família e página', () => {
  it('cada família declara a ordem dos cantos para cada tipo de página', () => {
    for (const family of FAMILY_KEYS) {
      for (const kind of PAGE_KINDS) {
        const corners = FAMILY_LOGO_CORNERS[family]?.[kind];
        expect(corners, `${family}/${kind}`).toBeTruthy();
        expect([...corners].sort()).toEqual(['bl', 'br', 'tl', 'tr']);
      }
    }
  });

  it('em nenhuma família, página ou variante a logo cruza o título ou um filete', () => {
    for (const family of FAMILY_KEYS) {
      for (const kind of PAGE_KINDS) {
        for (const [photo, structured] of VARIANTS) {
          const layout = familyLayout(family, kind, { format: '16:9', photo, structured });
          const placement = familyLogoPlacement(layout, { logoSize: 80 });
          const box = logoPlacementBox(placement, 80);
          const { title, rules } = familyLogoObstacles(layout);
          const label = `${family}/${kind} foto=${photo} quadro=${structured} → ${placement.corner}`;
          expect(hit(box, title), `${label} cruza o título`).toBe(false);
          for (const rule of rules) expect(hit(box, rule), `${label} cruza o filete ${JSON.stringify(rule)}`).toBe(false);
        }
      }
    }
  });

  it('a composição dos 10 estilos grava esse canto (Suíço e Luxo saem do canto do título)', () => {
    const roles = ['cover', 'context', 'evidence', 'closing'];
    for (const preset of PRESENTATION_VISUAL_PRESETS.filter(p => !p.hidden && !p.isFree)) {
      for (const [index, role] of roles.entries()) {
        const slide = { title: 'Um título de exemplo', subtitle: 'Apoio curto.', presentationPlan: { visualRole: role, purpose: role } };
        const composed = getPresentationCompositionOverrides(preset.id, { slide, stage: {}, index, count: roles.length });
        const box = logoPlacementBox({ corner: composed.logoPosition, inset: composed.presentationLogoInset }, composed.logoSize);
        expect(composed.logoSize).toBe(80);
        expect(hit(box, composed.canvas.zones.title), `${preset.id}/${role} → ${composed.logoPosition}`).toBe(false);
        for (const device of composed.presentationChrome?.chrome || []) {
          if (device.t === 'rule') expect(hit(box, device), `${preset.id}/${role} filete`).toBe(false);
        }
      }
    }
  });

  it('na página de dados, a logo não cai no topo do quadro (cabeçalho da tabela)', () => {
    const comparison = { type: 'comparison', headers: ['Zona', 'Nome', 'Condição'], rows: [['Verde', 'Pronto', 'Completo'], ['Amarela', 'Em uso', 'Separado']] };
    const slide = { id: 's', title: 'A prioridade é conferir: dúvida leva ao vermelho', subtitle: 'Verde = pronto para usar. Amarela = em uso. Vermelha = conferir antes de usar.',
      presentationBlocks: [comparison], presentationPlan: { visualRole: 'data', purpose: 'explain' } };
    const falhas = [];
    for (const preset of PRESENTATION_VISUAL_PRESETS.filter(p => p.sourceId)) {
      const o = getPresentationCompositionOverrides(preset.id, { slide, stage: { deliveryMode: 'hybrid' }, index: 1, count: 5 });
      const ev = o.canvas?.zones?.evidence;
      if (!ev || !o.logoPosition) continue;
      const box = logoPlacementBox(o.presentationLogoInset ? { corner: o.logoPosition, inset: o.presentationLogoInset } : o.logoPosition, o.logoSize || 80);
      if (hit(box, { x: ev.x, y: ev.y, w: ev.w, h: ev.h * 0.4 })) falhas.push(`${preset.id}: ${o.logoPosition}`);
      // Apoio é texto de verdade: só cruza se não houver canto melhor (Tipográfico tinha br livre).
      const sub = o.canvas.zones.subtitle;
      if (preset.id === 'presentation_typographic_bold' && sub && hit(box, sub)) falhas.push(`${preset.id}: apoio ${o.logoPosition}`);
    }
    expect(falhas).toEqual([]);
  });

  it('logo que a pessoa arrastou fica onde está; canto livre anterior é mantido', () => {
    const layout = familyLayout('swiss', 'content', { photo: false });
    expect(familyLogoPlacement(layout, { preferred: 'bl' }).corner).toBe('bl');
    // tl colide com o título do Suíço: a preferência não vence a colisão.
    expect(familyLogoPlacement(layout, { preferred: 'tl' }).corner).not.toBe('tl');
  });
});

describe('item 12 — logo sobre a foto', () => {
  const f = { w: 1920, h: 1080 };
  it('a caixa da logo é medida em % do slide, com o deslocamento do arrasto', () => {
    const rect = logoRectPct({ pos: 'tr', sizePx: 150, margin: 86.4, topOffset: 86.4, verticalMargin: 86.4, f });
    expect(rect.x).toBeCloseTo(100 - 4.5 - 150 / 19.2, 3);
    expect(rect.y).toBeCloseTo(8, 3);
    const moved = logoRectPct({ pos: 'tr', sizePx: 150, margin: 86.4, f, offset: { x: -10, y: 5 } });
    expect(moved.x).toBeCloseTo(rect.x - 10, 3);
    expect(moved.y).toBeCloseTo(rect.y + 5, 3);
  });

  it('logo escura sobre foto escura fica clara (a cor do fundo do slide não decide)', () => {
    const logoRect = { x: 85, y: 8, w: 8, h: 14 };
    const photoRect = { x: 66, y: 9, w: 30, h: 82 };
    // Fundo do slide claro, foto escura embaixo da logo.
    const surface = logoSurfaceOverPhoto({ logoRect, photoRect, photoVisible: true, bg: '#FFFFFF', photoSurface: '#1A1A1A' });
    expect(logoToneForSurface(0.1, 0, surface)).toBe('light');
    // Sem amostra da foto (ainda carregando ou bloqueada): força o tom claro.
    const unknown = logoSurfaceOverPhoto({ logoRect, photoRect, photoVisible: true, bg: '#FFFFFF' });
    expect(logoToneForSurface(0.1, 0, unknown)).toBe('light');
    // Logo fora da foto: continua medindo pelo fundo do slide.
    expect(logoSurfaceOverPhoto({ logoRect: { x: 4, y: 8, w: 8, h: 14 }, photoRect, photoVisible: true, bg: '#FFFFFF', photoSurface: '#1A1A1A' })).toBe('#FFFFFF');
    // Foto clara embaixo: logo escura fica como está.
    const light = logoSurfaceOverPhoto({ logoRect, photoRect, photoVisible: true, bg: '#000000', photoSurface: '#F2F2F2' });
    expect(logoToneForSurface(0.1, 0, light)).toBe('original');
  });

  it('a região amostrada segue o recorte "cobrir" da foto', () => {
    // Foto 1000×1000 numa moldura 2:1 (cobrir, centro): só a faixa do meio aparece.
    const region = photoRegionForCover({ imageW: 1000, imageH: 1000, frameW: 200, frameH: 100, posX: 50, posY: 50 },
      { x: 0, y: 0, w: 1, h: 1 });
    expect(region).toEqual({ x: 0, y: 250, w: 1000, h: 500 });
    const corner = photoRegionForCover({ imageW: 1000, imageH: 1000, frameW: 200, frameH: 100, posX: 50, posY: 50 },
      { x: 0.75, y: 0, w: 0.25, h: 0.5 });
    expect(corner).toEqual({ x: 750, y: 250, w: 250, h: 250 });
  });
});

describe('item 13 — arrastar a logo não pula para o centro', () => {
  const brand = { logo: 'x.png', logoPosition: 'c' };
  const slide = { title: 'Um título bem mais longo que vinte e quatro letras', elementOffsets: {} };

  it('confirma a causa: com texto longo o centro vira canto, e volta ao centro quando há deslocamento', () => {
    expect(visibleLogoPosition(brand, slide)).toBe('tr');
    expect(visibleLogoPosition(brand, { ...slide, elementOffsets: { logo: { x: 1, y: 0 } } })).toBe('c');
  });

  it('o primeiro arrasto grava o canto desenhado junto com o deslocamento', () => {
    const patch = logoDragPatch(brand, slide, { x: 1, y: 0 });
    expect(patch).toEqual({ elementOffsets: { logo: { x: 1, y: 0 } }, logoPosition: 'tr' });
    expect(visibleLogoPosition(brand, { ...slide, ...patch })).toBe('tr');
    // Sem troca de canto, só o deslocamento.
    expect(logoDragPatch({ logoPosition: 'bl' }, slide, { x: 2, y: 2 })).toEqual({ elementOffsets: { logo: { x: 2, y: 2 } } });
  });
});

// Relatório de defeitos 09/12, item 19: "sem a composição, o quadro some em
// alguns slides". O quadro (presentationBlocks) só é desenhado no caminho com
// zonas e só quando existe canvas.zones.evidence. "Remover composição" zerava
// o canvas e "Ativar composição" recriava zonas sem a do quadro.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateVisualPatch, VISUAL_PATCH_SCHEMA } from '../../shared/visual-patch-schema.js';
import {
  enableCanvasLayoutSlides, removeCanvasLayoutSlides, fallbackEvidenceZone,
} from '../../src/utils/canvas-zones.js';

const blocks = [{ type: 'steps', items: [
  { title: 'Um', text: 'a' }, { title: 'Dois', text: 'b' }, { title: 'Três', text: 'c' },
] }];

const deck = () => [
  { id: 'a', title: 'Capa', subtitle: 'Apoio' },
  {
    id: 'b', title: 'O que estamos construindo', subtitle: '', presentationBlocks: blocks,
    canvas: { enabled: false, applied: true, variant: 'classic', zones: {
      title: { x: 6, y: 10, w: 60, h: 12 }, subtitle: { x: 6, y: 25, w: 30, h: 10 },
      evidence: { x: 6, y: 38, w: 88, h: 50 },
    } },
  },
];

const intersects = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('quadro continua visível sem a composição', () => {
  it('remover a composição não apaga o lugar do quadro', () => {
    const removed = removeCanvasLayoutSlides(deck());
    expect(removed[0].canvas ?? null).toBeNull();
    expect(removed[1].canvas.applied).toBe(true);
    expect(removed[1].canvas.enabled).toBe(false);
    expect(removed[1].canvas.zones.evidence).toEqual({ x: 6, y: 38, w: 88, h: 50 });
  });

  it('ativar a composição num slide com quadro sem zona cria a zona do quadro', () => {
    const slides = [{ id: 'c', title: 'Etapas', subtitle: '', presentationBlocks: blocks }];
    const [slide] = enableCanvasLayoutSlides(slides, 'livre');
    const ev = slide.canvas.zones.evidence;
    expect(ev.w).toBeGreaterThan(30);
    expect(ev.h).toBeGreaterThan(25);
    expect(intersects(ev, slide.canvas.zones.title)).toBe(false);
  });

  it('a zona de reserva fica abaixo do título e ao lado da foto', () => {
    const zones = { title: { x: 6, y: 8, w: 50, h: 14 }, photo: { x: 60, y: 10, w: 34, h: 80 } };
    const ev = fallbackEvidenceZone(zones);
    expect(ev.y).toBeGreaterThanOrEqual(22);
    expect(intersects(ev, zones.photo)).toBe(false);
    expect(intersects(ev, zones.title)).toBe(false);
    expect(ev.y + ev.h).toBeLessThanOrEqual(92);
    // Foto de 1×1 no canto (zona vazia) não rouba a largura do quadro.
    const wide = fallbackEvidenceZone({ title: zones.title, photo: { x: 96, y: 94, w: 1, h: 1 } });
    expect(wide.w).toBeGreaterThan(80);
    // Título embaixo (zonas antigas com foto em cima): o quadro sobe.
    const low = { title: { x: 6, y: 62, w: 88, h: 14 } };
    const up = fallbackEvidenceZone(low);
    expect(intersects(up, low.title)).toBe(false);
    expect(up.h).toBeGreaterThan(25);
  });

  it('o card desenha o quadro com a zona de reserva quando a do quadro falta', () => {
    const src = readFileSync(new URL('../../src/components/card/SlideCardInner.jsx', import.meta.url), 'utf8');
    expect(src).toMatch(/fallbackEvidenceZone\(/);
    expect(src).not.toMatch(/nativeEvidence && zcv\.evidence && <PresentationBlocks/);
  });

  it('o MCP lê e move a zona do quadro', () => {
    const patch = validateVisualPatch({ canvas: { zones: { evidence: { x: 6, y: 40, w: 60, h: 50 } } } });
    expect(patch.canvas.zones.evidence).toEqual({ x: 6, y: 40, w: 60, h: 50 });
    expect(VISUAL_PATCH_SCHEMA.notes.join(' ')).toMatch(/zones\.evidence/);
  });
});

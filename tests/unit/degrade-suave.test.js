import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { easedScrimStops, easedScrimGradient, scrimFadeLength } from '../../src/utils/scrim-ease.js';
import { sideScrimGradient } from '../../src/utils/image-composition.js';

const parse = (css) => [...css.matchAll(/rgba\([^)]*,\s*([\d.]+)\)\s+([\d.]+)%/g)].map(m => [Number(m[2]), Number(m[1])]);

describe('degradê de proteção sobre foto sem degrau (03/12)', () => {
  it('passa pelos pontos de controle e some até zero', () => {
    const stops = parse(easedScrimStops([[0, 0.9], [40, 0.66], [68, 0]]));
    expect(stops[0]).toEqual([0, 0.9]);
    expect(stops.find(([p]) => p === 40)[1]).toBeCloseTo(0.66, 3);
    expect(stops.at(-1)).toEqual([68, 0]);
  });

  it('o sumiço começa e termina devagar: nenhuma quina de inclinação', () => {
    const stops = parse(easedScrimStops([[0, 0.66], [30, 0]], [0, 0, 0], 8));
    const slopes = stops.slice(1).map(([p, a], i) => (stops[i][1] - a) / (p - stops[i][0]));
    // Primeiro e último trechos bem mais suaves que o do meio (curva, não reta cortada).
    const mid = Math.max(...slopes);
    expect(slopes[0]).toBeLessThan(mid * 0.25);
    expect(slopes.at(-1)).toBeLessThan(mid * 0.25);
    // Monotônico: nunca volta a escurecer no caminho.
    slopes.forEach(s => expect(s).toBeGreaterThanOrEqual(0));
  });

  it('sumiço acima do texto é longo o bastante para não marcar linha', () => {
    expect(scrimFadeLength(10)).toBe(18);
    expect(scrimFadeLength(41)).toBeCloseTo(24.6, 5);
    expect(scrimFadeLength(90)).toBe(28);
  });

  it('todos os degradês de foto do card usam a curva suave', () => {
    const card = readFileSync(new URL('../../src/components/card/SlideCardInner.jsx', import.meta.url), 'utf8');
    // Nenhum degradê preto "to top" com paradas retas e corte em transparent.
    expect(card).not.toMatch(/linear-gradient\(to top, rgba\(0,0,0/);
    expect(card).not.toMatch(/transparent \$\{round1\(fade\)\}%/);
    expect(easedScrimGradient('to top', [[0, 0.8], [50, 0]])).toMatch(/^linear-gradient\(to top, rgba\(0, 0, 0, 0.8\) 0%/);
    const side = parse(sideScrimGradient({ overlay: 70, overlayReach: 50, overlayColor: '#000000' }));
    expect(side.at(-1)[1]).toBe(0);
    expect(side.at(-1)[0] - 50).toBeGreaterThanOrEqual(18);
  });
});

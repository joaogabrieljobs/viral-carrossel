/**
 * Degradê de proteção sobre foto sem degrau visível.
 *
 * Um `linear-gradient` com poucas paradas muda de inclinação de uma vez em cada
 * parada; o olho lê essa quina como uma faixa (o "degradê grotesco" do 03/12).
 * Aqui cada trecho entre dois pontos de controle vira uma curva cosseno
 * amostrada: a inclinação é zero nas pontas de cada trecho, então os trechos se
 * emendam sem quina e o fim (transparente) chega devagar, sem linha de corte.
 *
 * Vale para todo degradê de foto do card (social, capa, lateral, arte do deck).
 */

const round2 = (n) => Math.round(n * 100) / 100;
const round3 = (n) => Math.round(n * 1000) / 1000;
const clamp01 = (n) => Math.max(0, Math.min(1, n));

/**
 * Paradas CSS ("rgba(r, g, b, a) p%") que passam pelos pontos `[pos%, alfa]`,
 * em ordem crescente de posição, com `steps` amostras por trecho.
 */
export function easedScrimStops(points, rgb = [0, 0, 0], steps = 6) {
  const [r, g, b] = rgb;
  const pts = (points || [])
    .map(([p, a]) => [Math.max(0, Math.min(100, Number(p) || 0)), clamp01(Number(a) || 0)])
    .filter((pt, i, arr) => i === 0 || pt[0] > arr[i - 1][0]);
  if (!pts.length) return '';
  const stop = (p, a) => `rgba(${r}, ${g}, ${b}, ${round3(a)}) ${round2(p)}%`;
  const out = [stop(pts[0][0], pts[0][1])];
  for (let i = 1; i < pts.length; i += 1) {
    const [p0, a0] = pts[i - 1];
    const [p1, a1] = pts[i];
    for (let s = 1; s <= steps; s += 1) {
      const u = s / steps;
      const e = (1 - Math.cos(Math.PI * u)) / 2;
      out.push(stop(p0 + (p1 - p0) * u, a0 + (a1 - a0) * e));
    }
  }
  return out.join(', ');
}

/** `linear-gradient(dir, …)` suave a partir dos pontos de controle. */
export function easedScrimGradient(direction, points, rgb = [0, 0, 0], steps = 6) {
  return `linear-gradient(${direction}, ${easedScrimStops(points, rgb, steps)})`;
}

/**
 * Comprimento do sumiço acima do texto (em % do card): longo o bastante para
 * não marcar linha, curto o bastante para não apagar a foto inteira.
 */
export function scrimFadeLength(covered, min = 18, max = 28) {
  return Math.max(min, Math.min(max, covered * 0.6));
}

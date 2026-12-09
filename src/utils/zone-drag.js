/**
 * Geometria das zonas do card (título, apoio, foto) em % do card. Funções puras.
 */
import { CANVAS_ZONE_MIN, clampRect } from './canvas-layout.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/**
 * Relatório 09/12 (item 21): a zona andava cerca de 20% do caminho do mouse.
 * Cada evento somava só o delta desde o evento anterior sobre a zona do último
 * render; vários eventos chegam antes do render e partiam todos da mesma
 * posição velha. A posição agora é absoluta: retângulo do início do gesto +
 * (mouse atual - mouse inicial) / (tamanho do card x escala da pré-visualização).
 *
 * `mode`: 'move' (arrastar) ou 'se' (canto inferior direito). Mover até a
 * borda não encolhe a zona: o limite é a posição, não a largura.
 */
export function zoneDragRect({ mode, start, startX, startY, clientX, clientY, frame, scale = 1 }) {
  const s = Math.max(0.05, Number(scale) || 1);
  const b = clampRect(start);
  const dx = ((clientX - startX) / (frame.w * s)) * 100;
  const dy = ((clientY - startY) / (frame.h * s)) * 100;
  if (mode === 'move') {
    return clampRect({ ...b, x: clamp(b.x + dx, 0, 100 - b.w), y: clamp(b.y + dy, 0, 100 - b.h) });
  }
  return clampRect({ ...b, w: b.w + dx, h: b.h + dy });
}

/**
 * Relatório 09/12 (item 22): largura da caixa do apoio pela borda direita, sem
 * ligar a composição. `delta` em pontos percentuais do card; a caixa não sai do
 * card nem fica mais estreita que 12% (uma caixa já menor que isso não encolhe).
 */
export const TEXT_ZONE_MIN_W = 12;
export function nudgeZoneWidth(rect, delta) {
  const b = clampRect(rect);
  const min = Math.max(CANVAS_ZONE_MIN.w, Math.min(b.w, TEXT_ZONE_MIN_W));
  return { ...b, w: clamp(b.w + (Number(delta) || 0), min, 100 - b.x) };
}

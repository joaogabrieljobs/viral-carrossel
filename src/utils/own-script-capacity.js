/**
 * Quanto texto cabe numa caixa do slide com a letra no piso de leitura
 * (teste real 03/12, "Já tenho o roteiro"): antes de mandar texto para as
 * notas, o slide reduz a letra até o piso e usa a caixa inteira. Estimativa
 * folgada (0,55 em por caractere, como a composição já usa), no slide de
 * 1920 × 1080 e com as zonas em porcentagem. Funções puras.
 */
import { PRESENTATION_TEXT_FLOOR_RATIO } from './presentation-quality.js';

const SLIDE_W = 1920;
const SLIDE_H = 1080;
/** Piso de leitura do deck, em px num slide de 1920 (24 px). */
export const OWN_SCRIPT_FLOOR_PX = Math.round(SLIDE_W * PRESENTATION_TEXT_FLOOR_RATIO);
const CHAR_EM = 0.55;
// Linhas não terminam cheias: um quinto do espaço fica nas quebras.
const WRAP_FILL = 0.8;

const zoneBox = zone => ({
  width: SLIDE_W * (Number(zone?.w) || 0) / 100 - 24,
  height: SLIDE_H * (Number(zone?.h) || 0) / 100 - 14,
});

/** Linhas que o texto ocupa numa caixa de `width` px com letra de `px`. */
function wrappedLines(text, width, px) {
  const perLine = Math.max(1, Math.floor(width / (CHAR_EM * px)));
  return String(text || '').replace(/\*\*/g, '').split('\n')
    .reduce((total, line) => total + Math.max(1, Math.ceil(Array.from(line.trim()).length / perLine)), 0);
}

/** Capacidade da caixa no piso: caracteres e linhas escritas. Zona inválida: null. */
export function zoneCapacityAtFloor(zone, { leading = 1.4, floorPx = OWN_SCRIPT_FLOOR_PX } = {}) {
  const { width, height } = zoneBox(zone);
  if (!(width > 0) || !(height > 0)) return null;
  const lines = Math.floor(height / (floorPx * (Number(leading) > 0 ? leading : 1.4)));
  const perLine = Math.floor(width / (CHAR_EM * floorPx));
  if (lines < 1 || perLine < 1) return null;
  return { maxChars: Math.floor(lines * perLine * WRAP_FILL), maxLines: lines };
}

/** O texto cabe na caixa com a letra no piso? */
export function copyFitsZoneAtFloor(text, zone, { leading = 1.4, floorPx = OWN_SCRIPT_FLOOR_PX } = {}) {
  const copy = String(text || '').trim();
  if (!copy) return true;
  const { width, height } = zoneBox(zone);
  if (!(width > 0) || !(height > 0)) return false;
  return wrappedLines(copy, width, floorPx) * floorPx * (Number(leading) > 0 ? leading : 1.4) <= height;
}

/**
 * Limites do roteiro próprio para uma página composta: os do contrato, ou a
 * capacidade da caixa de apoio no piso de leitura quando ela é maior. Título e
 * corpo ficam os do contrato.
 */
export function ownScriptCapacityLimits(limits = {}, composed = {}) {
  const zone = composed?.canvas?.zones?.subtitle;
  const leading = Number(composed?.subLeading) > 0 ? Number(composed.subLeading) / 100 : 1.4;
  const capacity = zoneCapacityAtFloor(zone, { leading });
  if (!capacity) return limits;
  const subtitle = limits.subtitle || {};
  return {
    ...limits,
    subtitle: {
      ...subtitle,
      maxChars: Math.max(Number(subtitle.maxChars) || 0, capacity.maxChars),
      maxLines: Math.max(Number(subtitle.maxLines) || 0, capacity.maxLines),
    },
  };
}

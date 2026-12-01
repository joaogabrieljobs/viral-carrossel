/**
 * Canto da logo no modo Livre da apresentação.
 *
 * ZEUS 5 (01/12/2026): toda página Livre saía com a logo no canto superior
 * esquerdo (herdado de presentation-composition), e o Livre põe o rótulo e o
 * título justamente ali, a partir de 13% da altura. O próprio Moont apontou
 * `logo-overlap` em 10 de 15 páginas. A logo é invariante da marca: ganha uma
 * área de proteção, e a página escolhe o canto onde ela não toca texto.
 *
 * Geometria igual à do renderer: caixa quadrada de `logoRenderPx`, afastada
 * 4,5% da largura das bordas (SlideCardInner, BrandLogoLayer). A caixa
 * inteira conta, porque aqui ainda não se sabe o formato da logo.
 */
const FRAME_W = 1920;
const FRAME_H = 1080;
// Mesmos limites de slide-logo.js (LOGO_SIZE_MIN/MAX); o teste confere contra logoRenderPx.
const LOGO_MIN = 48;
const LOGO_MAX = 900;
const GAP = 1.2;
const TEXT_WEIGHT = 10;
export const FREE_LOGO_CORNERS = Object.freeze(['tr', 'tl', 'br', 'bl']);

export function freeLogoBox(corner, logoSize = 80) {
  const t = Math.max(0, Math.min(1, ((Number(logoSize) || 80) - LOGO_MIN) / (LOGO_MAX - LOGO_MIN)));
  const px = FRAME_H * (0.12 + t * 0.5);
  const margin = FRAME_W * 0.045;
  const w = px / FRAME_W * 100;
  const h = px / FRAME_H * 100;
  const mx = margin / FRAME_W * 100;
  const my = margin / FRAME_H * 100;
  return {
    x: corner.endsWith('r') ? 100 - mx - w : mx,
    y: corner.startsWith('b') ? 100 - my - h : my,
    w, h,
  };
}

const area = (a, b) => {
  const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return dx > 0 && dy > 0 ? dx * dy : 0;
};
const grow = (r, by) => ({ x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by });
const isRect = r => r && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w >= 1 && r.h >= 1;

/**
 * Obstáculos: zonas de texto e dados (título, apoio, evidência, blocos), o
 * rótulo acima do título, os adornos de texto (fólio, eyebrow) e, com peso
 * menor, a foto. Moldura, grade e cor de fundo não contam.
 */
export function freeLogoObstacles({ zones = {}, devices = [], photoZone = null } = {}) {
  const text = [];
  for (const [key, zone] of Object.entries(zones || {})) {
    if (key === 'photo' || !isRect(zone)) continue;
    text.push(zone);
  }
  if (isRect(zones?.title)) text.push({ x: zones.title.x, y: Math.max(0, zones.title.y - 6), w: zones.title.w, h: 6 });
  for (const device of Array.isArray(devices) ? devices : []) {
    if (device?.t !== 'text' || !Number.isFinite(device.x) || !Number.isFinite(device.y)) continue;
    text.push({ x: device.x, y: device.y, w: Number.isFinite(device.w) ? device.w : 12, h: Number.isFinite(device.h) ? device.h : 4 });
  }
  const photo = isRect(photoZone) && photoZone.w >= 3 && photoZone.h >= 3 ? [photoZone] : [];
  return { text, photo };
}

/** O canto de menor conflito: texto pesa 10 vezes a foto; empate segue a ordem (canto superior direito primeiro). */
export function freeLogoCorner({ zones, devices, photoZone, logoSize = 80, order = FREE_LOGO_CORNERS } = {}) {
  const { text, photo } = freeLogoObstacles({ zones, devices, photoZone });
  let best = null;
  for (const corner of order) {
    const box = grow(freeLogoBox(corner, logoSize), GAP);
    const textHit = text.reduce((sum, r) => sum + area(box, r), 0);
    const photoHit = photo.reduce((sum, r) => sum + area(box, r), 0);
    const score = textHit * TEXT_WEIGHT + photoHit;
    if (!best || score < best.score - 1e-9) best = { corner, score };
  }
  return best?.corner || order[0];
}

/**
 * Reparo depois do render (ZEUS 5): a conferência no navegador mede as letras
 * de verdade. Para cada slide ainda com `logo-overlap`, propõe o próximo canto
 * não testado. Quando os quatro falham, a logo volta ao canto original.
 * Logo arrastada pela pessoa (elementOffsets.logo) nunca é movida.
 */
export function logoCornerRetryPatches(slides = [], issues = [], tried = new Map()) {
  const flagged = new Set((Array.isArray(issues) ? issues : []).filter(issue => issue?.code === 'logo-overlap').map(issue => issue.slideId));
  const patches = [];
  for (const slide of Array.isArray(slides) ? slides : []) {
    if (!slide?.id || !flagged.has(slide.id) || slide.elementOffsets?.logo) continue;
    const current = slide.logoPosition || 'tr';
    const record = tried.get(slide.id) || { original: current, corners: new Set([current]) };
    tried.set(slide.id, record);
    const next = FREE_LOGO_CORNERS.find(corner => !record.corners.has(corner));
    if (next) record.corners.add(next);
    const target = next || record.original;
    if (target === current) continue;
    patches.push({ slideId: slide.id, before: { logoPosition: slide.logoPosition }, patch: { logoPosition: target }, exhausted: !next });
  }
  return patches;
}

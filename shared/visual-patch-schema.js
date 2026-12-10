/**
 * Vocabulário dos ajustes visuais (só estilo, nunca texto ou imagem) e a
 * validação de um patch. Usado pelo agente (api/_lib/visual-patch.js) e pela
 * conversa do editor (src/utils/slide-chat-visual.js): o mesmo contrato nos dois.
 */
export const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
export const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const dangerous = key => ['__proto__', 'prototype', 'constructor'].includes(key);

const number = (min, max) => ({ type: 'number', min, max });
const choice = values => ({ type: 'enum', values });
const boolean = { type: 'boolean' };
const font = { type: 'font' };
const color = { type: 'color' };
const logoPosition = choice(['tl', 'tr', 'c', 'bl', 'br']);
/** Teto das camadas: as alças da foto (39) e o recorte (40) ficam por cima. Igual a card-layers.js. */
export const LAYER_Z_MAX = 38;

export const SLIDE_VISUAL_FIELDS = Object.freeze({
  layout: choice(['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br']),
  align: choice(['left', 'center', 'right', 'justify']),
  photoRegion: choice(['full', 'inset_h_top', 'inset_h_middle', 'inset_h_bottom', 'inset_h_narrow_mid']),
  bgFit: choice(['cover', 'contain']),
  bgX: number(0, 100), bgY: number(0, 100), bgZoom: number(50, 300),
  bgMirror: boolean, bgOpacity: number(0, 100), overlay: number(0, 100),
  textShadow: boolean, textBg: boolean, textBgOpacity: number(0, 100), textInset: number(0, 30),
  procedureLabelEmphasis: boolean,
  textBlockWidth: number(20, 90),
  titleSize: number(30, 250), subSize: number(30, 250), bodyAfterSize: number(30, 250),
  titleTracking: number(-20, 60), subTracking: number(-20, 60), bodyTracking: number(-20, 60),
  titleLeading: number(60, 250), subLeading: number(60, 250), bodyLeading: number(60, 250),
  titleWeight: number(100, 900), bodyWeight: number(100, 900),
  titleColor: color, subtitleColor: color,
  // Cor do fundo do card (área sem foto). Teste real 04/12: a conversa não
  // tinha este campo e trocava a cor do texto ou criava a caixa atrás dele.
  customBg: color,
  logoHidden: boolean, logoPosition,
  logoSize: number(48, 900), logoOpacity: number(0, 100),
  logoTone: choice(['original', 'dark']),
  elementsUnlocked: boolean,
  textFonts: { type: 'textFonts' }, elementOffsets: { type: 'elementOffsets' },
  canvas: { type: 'canvasZones' }, overlayStyles: { type: 'overlayStyles' },
  // Camadas e trava de posição (app em 08/12, MCP em 09/12): o mesmo formato
  // que o menu do botão direito grava no slide.
  elementLayers: { type: 'elementLayers', min: 0, max: LAYER_Z_MAX },
  lockedElements: { type: 'lockedElements' },
});

export const BRAND_VISUAL_FIELDS = Object.freeze({
  bg: color, bgAlternate: color, titleColor: color, subtitleColor: color,
  textColor: color, accent: color, titleFont: font, bodyFont: font, subtitleFont: font,
  logoPosition,
  logoSize: number(48, 900), logoOpacity: number(0, 100),
});

export const TEXT_FONT_KEYS = new Set([
  'title', 'subtitle', 'eyebrow', 'bodyAfterImage', 'offer', 'headerBar',
  'pageBadge', 'handleBadge', 'pill', 'footerBar',
]);
export const OFFSET_KEYS = new Set([
  'text', 'title', 'subtitle', 'eyebrow', 'bodyAfterImage', 'offer', 'photo',
  'headerBar', 'pageBadge', 'handleBadge', 'logo', 'star', 'pill', 'footerBar',
]);
export const ZONE_KEYS = new Set(['photo', 'title', 'subtitle', 'top', 'bottom', 'evidence']);
/** Participantes da pilha: os que se arrastam e os blocos da apresentação. */
export const LAYER_KEYS = new Set([...OFFSET_KEYS, 'blocks']);
const OVERLAY_KEY = /^ov_[A-Za-z0-9_-]{1,40}$/;
const isLayerKey = key => LAYER_KEYS.has(key) || OVERLAY_KEY.test(key);
export const OVERLAY_STYLE_FIELDS = Object.freeze({
  x: number(0, 100), y: number(0, 100), w: number(1, 100),
  color, bg: color, fg: color, border: color, fontFamily: font,
  size: number(1.5, 8), weight: number(100, 900),
  tracking: number(-2, 2), leading: number(0.5, 3),
  thickness: number(0.5, 8),
  align: choice(['left', 'center', 'right']),
  variant: choice(['filled', 'outline', 'glass']),
  uppercase: boolean, blur: boolean, arrow: boolean,
});
const CTA_COPY_STYLE_FIELDS = Object.freeze(Object.fromEntries(
  ['x', 'y', 'bg', 'fg', 'border', 'variant', 'uppercase', 'blur', 'arrow', 'fontFamily']
    .map(key => [key, OVERLAY_STYLE_FIELDS[key]]),
));

export const VISUAL_PATCH_SCHEMA = Object.freeze({
  slide: SLIDE_VISUAL_FIELDS,
  brand: BRAND_VISUAL_FIELDS,
  overlayStyles: OVERLAY_STYLE_FIELDS,
  copyCtaFrom: { slideId: 'ID do card de origem', overlayId: 'ID do botão CTA existente',
    style: CTA_COPY_STYLE_FIELDS },
  detachPhoto: { type: 'true', note: 'Solta a foto que ocupa o card: vira um elemento no meio do card (x 25, y 20, w 50, h 60) com recorte padrão, igual a "Soltar a foto do fundo" no app.' },
  duplicateOverlay: { overlayId: 'ID do elemento inserido do card', note: 'Copia o elemento logo acima do original, deslocado 3 pontos, com a mesma posição relativa e camada.' },
  layerKeys: [...LAYER_KEYS, 'ov_<overlayId>'],
  notes: [
    'A patch is a flat slide style object; patch.brand is an explicit project-wide style object.',
    'patch.brand requires brandScope="project" even when a subset of slideIds is selected.',
    'Text, image, logo asset and reference fields cannot be written by this API. The exceptions are copyCtaFrom and duplicateOverlay, which copy an existing element without changing other text.',
    'slide.canvas.zones.evidence is the area of the native board (table, steps, metrics, chart) on slides with presentation blocks; move or resize it like the other zones.',
    'slide.elementLayers sets the stacking order: { key: zIndex } with integers from 0 to 38, higher in front; null removes the stored value and the element returns to its default. Keys are layerKeys; inserted elements use ov_<overlayId>. Defaults differ by layout (background photo 1-2, text 4-7, inserted elements around 27), so set every element whose order matters. Order only changes among elements in the same container; in presentations and cards with zones, photo, text, blocks, logo and inserted elements share one container.',
    'slide.lockedElements replaces the list of elements that cannot be dragged in the editor (same keys as elementLayers); [] unlocks all.',
    'A locked element cannot be moved by this API either: changing its elementOffsets, its canvas zone (evidence follows blocks), its overlay x/y, or detachPhoto on a locked photo is refused with visual_element_locked (409) in preview and apply. Send patch.unlock=true only when the person explicitly asked to move it anyway; the lock stays on.',
    'patch.detachPhoto=true needs a card whose photo zone covers at least 95x95; patch.duplicateOverlay needs the overlay on every selected card.',
    'patch.copyCtaFrom copies one existing CTA from another card in this project to the selected cards; optional style sets shared CTA colors and position, and the source card is never changed.',
    'slide.titleColor and slide.subtitleColor override brand ink for selected cards, including photo cards.',
    'slide.textBlockWidth narrows the main full-bleed text group in percent of the available card width.',
    'slide.procedureLabelEmphasis highlights a leading uppercase category in that card subtitle without changing its stored text or other projects.',
    'A project is applied atomically. Repeat requestId to resume safely after a network failure.',
  ],
});

export function bad(path, message) {
  const detail = message || `Campo visual inválido: ${path}.`;
  throw Object.assign(new Error(detail), { code: 'visual_patch_invalid', path, status: 400 });
}

export function validatePrimitive(value, spec, path) {
  if (spec.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < spec.min || value > spec.max) bad(path);
  } else if (spec.type === 'boolean') {
    if (typeof value !== 'boolean') bad(path);
  } else if (spec.type === 'enum') {
    if (!spec.values.includes(value)) bad(path);
  } else if (spec.type === 'font') {
    if (typeof value !== 'string' || value.length > 80
      || /[()\\]|url\s*\(|[;{}<>\u0000-\u001f\u007f]/i.test(value)) {
      bad(path, `Fonte inválida em ${path}.`);
    }
  } else if (spec.type === 'color') {
    if (typeof value !== 'string' || value.length > 100 || !/^(?:#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s+-]+\)|transparent)$/.test(value)) bad(path);
  }
  return value;
}

function validateTextFonts(value, path) {
  if (!record(value)) bad(path);
  const out = {};
  for (const [key, fontValue] of Object.entries(value)) {
    if (dangerous(key) || !TEXT_FONT_KEYS.has(key)) bad(`${path}.${key}`);
    out[key] = validatePrimitive(fontValue, font, `${path}.${key}`);
  }
  if (!Object.keys(out).length) bad(path);
  return out;
}

function validateOffsets(value, path) {
  if (!record(value)) bad(path);
  const out = {};
  for (const [key, offset] of Object.entries(value)) {
    if (dangerous(key) || !(OFFSET_KEYS.has(key) || /^ov_[A-Za-z0-9_-]{1,40}$/.test(key))) bad(`${path}.${key}`);
    if (offset === null) { out[key] = null; continue; }
    if (!record(offset) || Object.keys(offset).sort().join(',') !== 'x,y') bad(`${path}.${key}`);
    out[key] = {
      x: validatePrimitive(offset.x, number(-60, 60), `${path}.${key}.x`),
      y: validatePrimitive(offset.y, number(-60, 60), `${path}.${key}.y`),
    };
  }
  if (!Object.keys(out).length) bad(path);
  return out;
}

function validateLayers(value, path) {
  if (!record(value)) bad(path);
  const out = {};
  for (const [key, z] of Object.entries(value)) {
    if (dangerous(key) || !isLayerKey(key)) bad(`${path}.${key}`);
    if (z === null) { out[key] = null; continue; }
    if (!Number.isInteger(z)) bad(`${path}.${key}`);
    out[key] = validatePrimitive(z, number(0, LAYER_Z_MAX), `${path}.${key}`);
  }
  if (!Object.keys(out).length) bad(path);
  return out;
}

function validateLocked(value, path) {
  if (!Array.isArray(value) || value.length > 60) bad(path);
  const seen = new Set();
  for (const key of value) {
    if (typeof key !== 'string' || dangerous(key) || !isLayerKey(key) || seen.has(key)) bad(path);
    seen.add(key);
  }
  return [...seen];
}

function validateDuplicateOverlay(value) {
  const path = 'patch.duplicateOverlay';
  if (!record(value) || Object.keys(value).join(',') !== 'overlayId'
    || typeof value.overlayId !== 'string' || dangerous(value.overlayId)
    || !/^[A-Za-z0-9_-]{1,40}$/.test(value.overlayId)) bad(path);
  return { overlayId: value.overlayId };
}

function validateCanvas(value, path) {
  if (!record(value) || Object.keys(value).some(key => key !== 'zones')) bad(path);
  if (!record(value.zones)) bad(`${path}.zones`);
  const zones = {};
  for (const [key, rect] of Object.entries(value.zones)) {
    if (dangerous(key) || !ZONE_KEYS.has(key) || !record(rect)
      || Object.keys(rect).sort().join(',') !== 'h,w,x,y') bad(`${path}.zones.${key}`);
    const clean = {};
    for (const axis of ['x', 'y', 'w', 'h']) clean[axis] = validatePrimitive(rect[axis], number(0, 100), `${path}.zones.${key}.${axis}`);
    if (clean.w <= 0 || clean.h <= 0 || clean.x + clean.w > 100 || clean.y + clean.h > 100) bad(`${path}.zones.${key}`);
    zones[key] = clean;
  }
  if (!Object.keys(zones).length) bad(`${path}.zones`);
  return { zones };
}

function validateOverlayStyles(value, path) {
  if (!record(value)) bad(path);
  const styles = {};
  for (const [overlayId, fields] of Object.entries(value)) {
    if (dangerous(overlayId) || !/^[A-Za-z0-9_-]{1,80}$/.test(overlayId) || !record(fields)) bad(`${path}.${overlayId}`);
    const clean = {};
    for (const [key, item] of Object.entries(fields)) {
      if (dangerous(key) || !own(OVERLAY_STYLE_FIELDS, key)) bad(`${path}.${overlayId}.${key}`);
      clean[key] = validatePrimitive(item, OVERLAY_STYLE_FIELDS[key], `${path}.${overlayId}.${key}`);
    }
    if (!Object.keys(clean).length) bad(`${path}.${overlayId}`);
    styles[overlayId] = clean;
  }
  if (!Object.keys(styles).length) bad(path);
  return styles;
}

function validateCopyCtaFrom(value) {
  const path = 'patch.copyCtaFrom';
  if (!record(value) || Object.keys(value).some(key => dangerous(key)
    || !['slideId', 'overlayId', 'style'].includes(key))) bad(path);
  for (const key of ['slideId', 'overlayId']) {
    if (typeof value[key] !== 'string' || dangerous(value[key])
      || !/^[A-Za-z0-9_-]{1,80}$/.test(value[key])) bad(`${path}.${key}`);
  }
  let style;
  if (own(value, 'style')) {
    if (!record(value.style) || !Object.keys(value.style).length) bad(path + '.style');
    style = {};
    for (const [key, item] of Object.entries(value.style)) {
      if (dangerous(key) || !own(CTA_COPY_STYLE_FIELDS, key)) bad(path + '.style.' + key);
      style[key] = validatePrimitive(item, CTA_COPY_STYLE_FIELDS[key], path + '.style.' + key);
    }
  }
  return { slideId: value.slideId, overlayId: value.overlayId, ...(style ? { style } : {}) };
}

export function validateVisualPatch(value, { brandScope } = {}) {
  if (!record(value)) bad('patch');
  const patch = {};
  for (const [key, item] of Object.entries(value)) {
    if (dangerous(key)) bad(`patch.${key}`);
    if (key === 'copyCtaFrom') {
      patch.copyCtaFrom = validateCopyCtaFrom(item);
      continue;
    }
    if (key === 'detachPhoto') {
      if (item !== true) bad('patch.detachPhoto');
      patch.detachPhoto = true;
      continue;
    }
    if (key === 'duplicateOverlay') {
      patch.duplicateOverlay = validateDuplicateOverlay(item);
      continue;
    }
    if (key === 'brand') {
      if (brandScope !== 'project' || !record(item)) bad('patch.brand', 'A alteração da marca exige brandScope="project".');
      const brand = {};
      for (const [field, fieldValue] of Object.entries(item)) {
        if (dangerous(field) || !own(BRAND_VISUAL_FIELDS, field)) bad(`patch.brand.${field}`);
        brand[field] = validatePrimitive(fieldValue, BRAND_VISUAL_FIELDS[field], `patch.brand.${field}`);
      }
      if (!Object.keys(brand).length) bad('patch.brand');
      patch.brand = brand;
      continue;
    }
    if (!own(SLIDE_VISUAL_FIELDS, key)) bad(`patch.${key}`);
    const type = SLIDE_VISUAL_FIELDS[key].type;
    patch[key] = type === 'textFonts' ? validateTextFonts(item, `patch.${key}`)
      : type === 'elementOffsets' ? validateOffsets(item, `patch.${key}`)
        : type === 'canvasZones' ? validateCanvas(item, `patch.${key}`)
          : type === 'overlayStyles' ? validateOverlayStyles(item, `patch.${key}`)
            : type === 'elementLayers' ? validateLayers(item, `patch.${key}`)
              : type === 'lockedElements' ? validateLocked(item, `patch.${key}`)
            : validatePrimitive(item, SLIDE_VISUAL_FIELDS[key], `patch.${key}`);
  }
  if (!Object.keys(patch).length) bad('patch');
  return patch;
}

export function validateSlideIds(value) {
  if (value == null) return null;
  if (!Array.isArray(value)) bad('slideIds');
  const ids = new Set();
  for (const id of value) {
    if (typeof id !== 'string' || !id || id.length > 500 || id.includes('\0') || ids.has(id)) bad('slideIds');
    ids.add(id);
  }
  if (!ids.size) bad('slideIds');
  return ids;
}


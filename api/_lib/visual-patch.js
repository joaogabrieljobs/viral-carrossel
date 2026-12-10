/** A small, explicit vocabulary for visual-only edits made by the Moont agent. */
import { createHash } from 'node:crypto';
import { MAX_CARD_OVERLAYS, duplicateOverlayPatch, normalizeOverlay, normalizeOverlays } from '../../src/utils/card-overlays.js';
import { slideBlockType, slideBlocksView } from '../../shared/content-patch.js';
import { settleBackgroundChange } from '../../src/utils/chat-background.js';
import { record, own, bad, TEXT_FONT_KEYS, OFFSET_KEYS, ZONE_KEYS, LAYER_KEYS, OVERLAY_STYLE_FIELDS, VISUAL_PATCH_SCHEMA, SLIDE_VISUAL_FIELDS, BRAND_VISUAL_FIELDS, validateVisualPatch, validateSlideIds } from '../../shared/visual-patch-schema.js';

export { VISUAL_PATCH_SCHEMA, SLIDE_VISUAL_FIELDS, BRAND_VISUAL_FIELDS, validateVisualPatch, validateSlideIds };

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Moldura da foto solta: a mesma do menu "Soltar a foto do fundo" do app. */
const DETACHED_PHOTO_ZONE = Object.freeze({ x: 25, y: 20, w: 50, h: 60 });

/**
 * MOONT-MCP-04 (decisão de 10/12): no app, elemento travado continua
 * selecionável, mas não anda — nem arrasto nem moldura da foto. O agente segue
 * a mesma trava: mover um elemento travado é recusado (409), salvo quando a
 * pessoa pediu e o patch traz `unlock: true`. Camada, cor e fonte não movem e
 * continuam livres. Zona do quadro (evidence) trava junto com `blocks`.
 */
const ZONE_LOCK_KEY = Object.freeze({ photo: 'photo', title: 'title', subtitle: 'subtitle', evidence: 'blocks' });
export function lockedElementHits(slide, patch) {
  const locked = new Set(Array.isArray(slide?.lockedElements) ? slide.lockedElements : []);
  if (!locked.size || !record(patch)) return [];
  const hits = new Set();
  const offsets = record(slide.elementOffsets) ? slide.elementOffsets : {};
  if (record(patch.elementOffsets)) {
    for (const [key, offset] of Object.entries(patch.elementOffsets)) {
      if (locked.has(key) && !same(offset ?? undefined, offsets[key])) hits.add(key);
    }
  }
  const zones = record(slide.canvas?.zones) ? slide.canvas.zones : {};
  if (record(patch.canvas?.zones)) {
    for (const [zone, rect] of Object.entries(patch.canvas.zones)) {
      const key = ZONE_LOCK_KEY[zone];
      if (key && locked.has(key) && !same(rect, zones[zone])) hits.add(key);
    }
  }
  if (patch.detachPhoto && locked.has('photo')) hits.add('photo');
  if (record(patch.overlayStyles)) {
    const overlays = Array.isArray(slide.overlays) ? slide.overlays : [];
    for (const [id, style] of Object.entries(patch.overlayStyles)) {
      if (!locked.has(`ov_${id}`) || !record(style)) continue;
      const current = overlays.find(item => record(item) && item.id === id) || {};
      if (['x', 'y'].some(axis => own(style, axis) && style[axis] !== current[axis])) hits.add(`ov_${id}`);
    }
  }
  return [...hits];
}

function applySlidePatch(slide, patch, sourceCta) {
  const next = { ...slide };
  const changes = [];
  if (sourceCta) {
    const id = `cta_${createHash('sha256')
      .update(`${patch.copyCtaFrom.slideId}\0${patch.copyCtaFrom.overlayId}\0${slide.id}`)
      .digest('hex').slice(0, 20)}`;
    const overlays = Array.isArray(slide.overlays) ? slide.overlays : [];
    const existing = overlays.find(item => record(item) && item.id === id);
    if (existing && existing.type !== 'cta') {
      bad('patch.copyCtaFrom', 'Este card já contém uma área com o ID reservado para o botão.');
    }
    // Keep an already copied (and possibly subsequently edited) CTA untouched on retries.
    const sameTextCta = overlays.some(item => record(item) && item.type === 'cta' && item.text === sourceCta.text);
    if (!existing && !sameTextCta) {
      if (overlays.length >= MAX_CARD_OVERLAYS) {
        bad('patch.copyCtaFrom', 'Um dos cards selecionados já atingiu o limite de áreas adicionais.');
      }
      next.overlays = [...overlays, normalizeOverlay({ ...sourceCta, ...patch.copyCtaFrom.style, id })];
      next.elementsUnlocked = true;
      const offsetKey = `ov_${id}`;
      if (record(slide.elementOffsets) && own(slide.elementOffsets, offsetKey)) {
        next.elementOffsets = { ...slide.elementOffsets };
        delete next.elementOffsets[offsetKey];
        changes.push('elementOffsets');
      }
      changes.push('copyCtaFrom');
    }
  }
  if (patch.detachPhoto) {
    // Igual a "Soltar a foto do fundo" no menu do app (ViralCarrossel.jsx):
    // a moldura sai do tamanho do card e o recorte volta ao padrão.
    const zone = slide.canvas?.zones?.photo;
    const hasPhoto = Boolean(slide.bgImageAssetId || slide.bgImageId || slide.bgImage);
    if (!hasPhoto || !record(slide.canvas) || !record(zone) || !(Number(zone.w) >= 95 && Number(zone.h) >= 95)) {
      throw Object.assign(new Error('Este card não tem uma foto que ocupa o card para soltar.'), {
        code: 'visual_photo_not_full', status: 409,
      });
    }
    next.canvas = { ...slide.canvas, zones: { ...slide.canvas.zones, photo: { ...DETACHED_PHOTO_ZONE } }, userEdited: true };
    Object.assign(next, { bgZoom: 100, bgX: 50, bgY: 50 });
    changes.push('detachPhoto');
  }
  if (patch.duplicateOverlay) {
    const { overlayId } = patch.duplicateOverlay;
    const list = normalizeOverlays(next.overlays || []);
    if (!list.some(item => item.id === overlayId)) bad('patch.duplicateOverlay', 'Elemento não encontrado em um dos cards selecionados.');
    if (list.length >= MAX_CARD_OVERLAYS) bad('patch.duplicateOverlay', 'Um dos cards selecionados já atingiu o limite de elementos.');
    const fixedId = `dup_${createHash('sha256').update(`${slide.id}\0${overlayId}\0${list.length}`).digest('hex').slice(0, 20)}`;
    const result = duplicateOverlayPatch(next, overlayId, 3, fixedId);
    Object.assign(next, result.patch);
    next.elementsUnlocked = true;
    changes.push('duplicateOverlay');
  }
  for (const [key, value] of Object.entries(patch)) {
    if (['brand', 'copyCtaFrom', 'detachPhoto', 'duplicateOverlay'].includes(key)) continue;
    if (key === 'textFonts') {
      const merged = { ...(record(slide.textFonts) ? slide.textFonts : {}) };
      for (const [slot, family] of Object.entries(value)) {
        if (family) merged[slot] = family;
        else delete merged[slot];
      }
      if (!same(merged, slide.textFonts || {})) { next.textFonts = merged; changes.push('textFonts'); }
    } else if (key === 'elementOffsets') {
      const merged = { ...(record(next.elementOffsets) ? next.elementOffsets : {}) };
      for (const [slot, offset] of Object.entries(value)) {
        if (offset) merged[slot] = offset;
        else delete merged[slot];
      }
      if (!same(merged, next.elementOffsets || {})) { next.elementOffsets = merged; changes.push('elementOffsets'); }
    } else if (key === 'elementLayers') {
      const merged = { ...(record(next.elementLayers) ? next.elementLayers : {}) };
      for (const [slot, z] of Object.entries(value)) {
        if (z === null) delete merged[slot];
        else merged[slot] = z;
      }
      if (!same(merged, next.elementLayers || {})) { next.elementLayers = merged; changes.push('elementLayers'); }
    } else if (key === 'canvas') {
      if (!record(slide.canvas) || (slide.canvas.enabled !== true && slide.canvas.applied !== true)
        || !record(slide.canvas.zones)) {
        throw Object.assign(new Error('Este card não usa zonas de canvas editáveis.'), {
          code: 'visual_canvas_unavailable', status: 409,
        });
      }
      // MOONT-MCP-05: com detachPhoto no mesmo patch, a moldura solta já está
      // em next.canvas. Partir do slide original a descartava em silêncio.
      const canvas = record(next.canvas) ? next.canvas : slide.canvas;
      const zones = { ...(record(canvas.zones) ? canvas.zones : {}), ...value.zones };
      const merged = { ...canvas, zones };
      if (!same(merged, canvas)) { next.canvas = merged; changes.push('canvas.zones'); }
    } else if (key === 'overlayStyles') {
      const seen = new Set();
      const overlays = Array.isArray(next.overlays) ? next.overlays.map(item => {
        if (!record(item) || !own(value, item.id)) return item;
        seen.add(item.id);
        const updated = { ...item, ...value[item.id] };
        return same(updated, item) ? item : updated;
      }) : [];
      if (seen.size !== Object.keys(value).length) bad('patch.overlayStyles', 'Área adicional não encontrada em um dos cards selecionados.');
      if (!same(overlays, next.overlays || [])) { next.overlays = overlays; changes.push('overlayStyles'); }
    } else if (!same(slide[key], value)) {
      next[key] = value;
      changes.push(key);
    }
  }
  return { slide: changes.length ? next : slide, changes };
}

export function applyVisualPatchToEntry(entry, rawPatch, slideIds, { brandScope } = {}) {
  if (!record(entry) || !record(entry.doc) || !Array.isArray(entry.doc.slides)) {
    throw Object.assign(new Error('Documento do projeto inválido.'), { code: 'visual_project_invalid', status: 409 });
  }
  let unlock = false;
  if (record(rawPatch) && own(rawPatch, 'unlock')) {
    if (rawPatch.unlock !== true) bad('patch.unlock', 'patch.unlock só aceita true.');
    unlock = true;
    rawPatch = Object.fromEntries(Object.entries(rawPatch).filter(([key]) => key !== 'unlock'));
  }
  const patch = validateVisualPatch(rawPatch, { brandScope });
  const selected = validateSlideIds(slideIds);
  const lockedHits = [];
  let sourceCta = null;
  if (patch.copyCtaFrom) {
    const sourceSlide = entry.doc.slides.find(slide => record(slide) && slide.id === patch.copyCtaFrom.slideId);
    const sourceOverlay = Array.isArray(sourceSlide?.overlays)
      ? sourceSlide.overlays.find(item => record(item) && item.id === patch.copyCtaFrom.overlayId) : null;
    if (!sourceOverlay || sourceOverlay.type !== 'cta'
      || typeof sourceOverlay.text !== 'string' || !sourceOverlay.text.trim()) {
      bad('patch.copyCtaFrom', 'O botão CTA de origem não foi encontrado neste projeto.');
    }
    sourceCta = normalizeOverlay({ ...sourceOverlay,
      ...(record(sourceOverlay.visual) ? sourceOverlay.visual : {}),
      type: 'cta', text: sourceOverlay.text });
  }
  const found = new Set();
  const changes = [];
  const slides = entry.doc.slides.map((slide, index) => {
    if (!record(slide) || (selected && !selected.has(slide.id))) return slide;
    if (selected) found.add(slide.id);
    if (sourceCta && slide.id === patch.copyCtaFrom.slideId) return slide;
    const hits = lockedElementHits(slide, patch);
    if (hits.length) lockedHits.push({ slideId: slide.id, index, elements: hits });
    const result = applySlidePatch(slide, patch, sourceCta);
    // Fundo trocado: tinta e superfície medidas contra a cor nova (reteste 21d1877, M1).
    let next = result.slide;
    if (result.changes.includes('customBg')) {
      next = settleBackgroundChange(slide, result.slide, { brand: entry.doc.brand, requested: patch });
      for (const key of Object.keys(next)) if (next[key] !== result.slide[key] && !result.changes.includes(key)) result.changes.push(key);
    }
    if (result.changes.length) changes.push({ slideId: slide.id, index, fields: result.changes });
    return next;
  });
  if (selected && found.size !== selected.size) {
    throw Object.assign(new Error('Um ou mais cards não existem neste projeto.'), { code: 'visual_slide_missing', status: 404 });
  }
  if (lockedHits.length && !unlock) {
    const where = lockedHits.map(hit => `card ${hit.index + 1} (${hit.elements.join(', ')})`).join('; ');
    throw Object.assign(new Error(`Elemento travado no app não pode ser movido: ${where}. Peça à pessoa para destravar no app, ou envie patch.unlock: true só se ela pediu para mover mesmo travado.`), {
      code: 'visual_element_locked', status: 409, lockedHits,
    });
  }
  const brandChanges = [];
  let brand = entry.doc.brand;
  if (patch.brand) {
    if (!record(brand)) {
      throw Object.assign(new Error('Marca do projeto indisponível.'), { code: 'visual_brand_missing', status: 409 });
    }
    brand = { ...brand };
    for (const [key, value] of Object.entries(patch.brand)) {
      if (!same(brand[key], value)) { brand[key] = value; brandChanges.push(key); }
    }
  }
  const changed = changes.length > 0 || brandChanges.length > 0;
  return {
    entry: changed ? { ...entry, doc: { ...entry.doc, slides, ...(brandChanges.length ? { brand } : {}) } } : entry,
    changes, brandChanges, selectedSlideCount: selected?.size ?? entry.doc.slides.length,
    ...(lockedHits.length ? { lockedOverrides: lockedHits } : {}),
  };
}

export function projectDesignView(project, { includeText = false, includeShare = false } = {}) {
  const entry = project?.entry || {};
  const doc = entry.doc || {};
  const shareCode = includeShare && typeof doc.shareCode === 'string'
    && /^[A-Z2-9]{8,12}$/.test(doc.shareCode.trim().toUpperCase())
    ? doc.shareCode.trim().toUpperCase()
    : '';
  const safeText = (value, maxLength = 500) => {
    if (typeof value !== 'string') return '';
    return value.replace(/data:[^\s"']+/gi, '[mídia]').slice(0, maxLength);
  };
  const safeValue = (key, value) => {
    if (key === 'canvas') {
      if (!record(value)) return undefined;
      const canvas = {};
      for (const field of ['enabled', 'applied', 'variant', 'preserveZones']) {
        if ((typeof value[field] === 'boolean' || typeof value[field] === 'string')
          && String(value[field]).length < 100) canvas[field] = value[field];
      }
      if (record(value.zones)) {
        canvas.zones = Object.fromEntries(Object.entries(value.zones)
          .filter(([zone, rect]) => ZONE_KEYS.has(zone) && record(rect))
          .map(([zone, rect]) => [zone, Object.fromEntries(['x', 'y', 'w', 'h']
            .filter(axis => typeof rect[axis] === 'number' && Number.isFinite(rect[axis]))
            .map(axis => [axis, rect[axis]]))]));
      }
      return canvas;
    }
    if (key === 'textFonts') {
      if (!record(value)) return undefined;
      return Object.fromEntries(Object.entries(value).filter(([slot, family]) =>
        TEXT_FONT_KEYS.has(slot) && typeof family === 'string' && family.length <= 300
        && !family.includes('data:')));
    }
    if (key === 'elementOffsets') {
      if (!record(value)) return undefined;
      return Object.fromEntries(Object.entries(value).filter(([slot, offset]) =>
        (OFFSET_KEYS.has(slot) || /^ov_[A-Za-z0-9_-]{1,40}$/.test(slot))
        && record(offset) && Number.isFinite(offset.x) && Number.isFinite(offset.y))
        .map(([slot, offset]) => [slot, { x: offset.x, y: offset.y }]));
    }
    if (key === 'elementLayers') {
      if (!record(value)) return undefined;
      return Object.fromEntries(Object.entries(value).filter(([slot, z]) =>
        (LAYER_KEYS.has(slot) || /^ov_[A-Za-z0-9_-]{1,40}$/.test(slot)) && Number.isFinite(z)));
    }
    if (key === 'lockedElements') {
      if (!Array.isArray(value)) return undefined;
      return value.filter(slot => typeof slot === 'string'
        && (LAYER_KEYS.has(slot) || /^ov_[A-Za-z0-9_-]{1,40}$/.test(slot)));
    }
    if (typeof value === 'string') return value.length <= 300 && !value.includes('data:') ? value : undefined;
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
    return typeof value === 'boolean' ? value : undefined;
  };
  const pickVisual = (source, schema) => Object.fromEntries(Object.keys(schema)
    .filter(key => own(source, key)).map(key => [key, safeValue(key, source[key])])
    .filter(([, value]) => value !== undefined));
  const brand = record(doc.brand) ? pickVisual(doc.brand, BRAND_VISUAL_FIELDS) : {};
  return {
    id: project.id, version: project.version, name: safeText(entry.name || entry.title, 160),
    format: safeText(doc.format || doc.formatId, 40),
    ...(shareCode ? {
      shareCode,
      shareUrl: `https://moont.ai/?share=${encodeURIComponent(shareCode)}&app=1`,
    } : {}),
    ...(includeText ? { caption: safeText(doc.caption, 10000) } : {}),
    slideCount: Array.isArray(doc.slides) ? doc.slides.length : 0,
    brand,
    slides: (Array.isArray(doc.slides) ? doc.slides : []).map((slide, index) => ({
      id: safeText(slide.id), index,
      ...(includeText ? {
        title: safeText(slide.title, 500),
        subtitle: safeText(slide.subtitle, 4000),
        bodyAfterImage: safeText(slide.bodyAfterImage, 6000),
        caption: safeText(slide.caption, 8000),
        imageQuery: safeText(slide.imageQuery, 1000),
        // Relato de 03/12: rótulo e quadro também são texto do slide; sem eles a
        // edição do apoio deixava o quadro antigo à vista.
        eyebrow: safeText(slide.eyebrow, 60),
        presentationBlocks: slideBlocksView(slide),
        blockType: slideBlockType(slide),
      } : {}),
      visual: pickVisual(slide, SLIDE_VISUAL_FIELDS),
      overlays: Array.isArray(slide.overlays) ? slide.overlays.map(overlay => ({
        id: safeText(overlay.id), type: safeText(overlay.type),
        ...(includeText ? { text: safeText(overlay.text, 2000) } : {}),
        visual: pickVisual(overlay, OVERLAY_STYLE_FIELDS),
      })) : [],
      hasPhoto: Boolean(slide.bgImageAssetId || slide.bgImageId || slide.bgImage),
      hasLogo: Boolean(slide.logoImageId || slide.logoImage || doc.brand?.logoImageId || doc.brand?.logo),
    })),
  };
}

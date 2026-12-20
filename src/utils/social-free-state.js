/** Transições explícitas para fora do modo Livre social, sem editar conteúdo. */
import { normalizePresentationBlocks } from './presentation-quality.js';

export const SOCIAL_FREE_STATE_FIELDS = Object.freeze([
  // O Livre grava estas tintas no card; ao sair, o novo estilo as define.
  'titleColor', 'subtitleColor', 'textColor',
  'socialFreeDesign', 'socialFreeDesignOverride', 'socialFreeTextSurfaces', 'socialFreeChromeGeometry',
  'socialDeckDesign', 'socialPlan', 'socialPresetId', 'socialVisualPresetId', 'socialSuppressPhoto',
  'socialComposition', 'socialCompositionVersion', 'socialArt', 'socialFunction', 'socialFamily', 'socialZoneAnchors',
  'presentationSuppressPhoto', 'presentationArtScrim', 'presentationPaletteOverrides', 'presentationNumericTypography',
  'presentationBlockAnchor', 'presentationArtDirectionVersion', 'presentationDesignFamily',
]);

export function hasSocialFreeState(slide) {
  return !!slide?.socialFreeDesign || slide?.socialPresetId === 'social_free'
    || slide?.socialVisualPresetId === 'social_free' || slide?.socialPlan?.kind === 'social_free'
    || String(slide?.socialComposition || '').startsWith('free:');
}

export function stripSocialFreeSlideFields(slide) {
  if (!hasSocialFreeState(slide)) return slide;
  const next = { ...slide };
  for (const key of SOCIAL_FREE_STATE_FIELDS) delete next[key];
  if (normalizePresentationBlocks(slide.presentationBlocks).length) {
    next.socialNativeBlocksFromFree = true;
    next.presentationArtDirectionVersion = 2;
  }
  return next;
}

/** Valores null também anulam o estado herdado do card canônico numa vista. */
export function socialFreeExitPatch(slide) {
  if (!hasSocialFreeState(slide)) return {};
  return { ...Object.fromEntries(SOCIAL_FREE_STATE_FIELDS.map(key => [key, null])),
    ...(normalizePresentationBlocks(slide.presentationBlocks).length ? { socialNativeBlocksFromFree: true, presentationArtDirectionVersion: 2 } : {}) };
}

export function clearSocialFreeDocumentState(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  let changed = !!(doc.socialPlan || doc.socialDeckDesign || doc.socialQuality);
  const slides = (doc.slides || []).map(slide => {
    const next = stripSocialFreeSlideFields(slide);
    if (next !== slide) changed = true;
    return next;
  });
  let formatViews = doc.formatViews;
  for (const [fmt, bucket] of Object.entries(doc.formatViews || {})) {
    if (!bucket?.slides || typeof bucket.slides !== 'object') continue;
    let entries = bucket.slides;
    for (const [id, entry] of Object.entries(bucket.slides)) {
      const next = stripSocialFreeSlideFields(entry);
      if (next === entry) continue;
      entries = { ...entries, [id]: next };
      changed = true;
    }
    if (entries !== bucket.slides) formatViews = { ...formatViews, [fmt]: { ...bucket, slides: entries } };
  }
  return changed ? { ...doc, slides, ...(formatViews ? { formatViews } : {}), socialPlan: null, socialDeckDesign: null, socialQuality: null } : doc;
}

/** Um bloco existente continua nativo mesmo quando o novo estilo é clássico. */
export function preserveSocialNativeBlockZone(slide, source = slide) {
  if (!(slide?.socialNativeBlocksFromFree || source?.socialNativeBlocksFromFree || hasSocialFreeState(source))
    || !normalizePresentationBlocks(source?.presentationBlocks).length) return slide;
  const next = { ...slide, presentationBlocks: source.presentationBlocks, socialNativeBlocksFromFree: true, presentationArtDirectionVersion: 2 };
  const canvas = next.canvas?.zones ? next.canvas : source.canvas;
  if (!canvas?.zones) return next;
  const zones = canvas.zones;
  if (zones.evidence?.w > 0 && zones.evidence?.h > 0) return { ...next, canvas };
  const area = zones.subtitle;
  if (!area || !(area.w > 0 && area.h > 0)) return next;
  const hasCopy = !!String(next.subtitle || next.bodyAfterImage || '').trim();
  const copyHeight = hasCopy ? Math.min(10, area.h * 0.3) : 0;
  const gap = hasCopy ? 1 : 0;
  return { ...next, canvas: { ...canvas, zones: { ...zones,
    ...(hasCopy ? { subtitle: { ...area, h: copyHeight } } : {}),
    evidence: { ...area, y: area.y + copyHeight + gap, h: Math.max(1, area.h - copyHeight - gap) },
  } } };
}

const movedOffsets = offsets => Object.values(offsets || {}).some(o => o && Object.values(o).some(n => Number(n) !== 0));
const crosses = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Moldura, fita, bloco ou fio da família desenhado na área da foto. Foto com
 * enfeite próprio mantém o recuo da família: de ponta a ponta, a moldura sairia
 * do card e o bloco ficaria solto no meio da imagem.
 */
export function photoHasDecoration(chrome, photo) {
  return (chrome || []).some(d => !['text', 'grid'].includes(d.t)
    && (d.x || 0) < photo.x + photo.w && (d.x || 0) + (d.w || d.d || 1) > photo.x
    && (d.y || 0) < photo.y + photo.h - 1 && (d.y || 0) + (d.h || d.d || 0.1) > photo.y);
}

/**
 * MO-14 (19/12): projeto nascido em Stories guarda a composição da geração, e
 * a foto acima do texto ficava na faixa recuada do Feed. Ao abrir, ela cresce
 * até o topo, de ponta a ponta, e termina onde terminava. Texto, tamanhos e
 * cores não mudam. Card com ajuste manual (no card ou na vista Stories) fica
 * como a pessoa deixou. Rodar de novo não muda nada.
 */
export function raiseStoriesPhoto(slide, formatViews) {
  const art = slide?.socialArt;
  const zones = slide?.canvas?.zones;
  const photo = zones?.photo;
  if (art?.formato !== 'stories' || !slide.socialFreeDesign || slide.socialFreeDesign.photo === 'none' || art.textOnPhoto || !photo || !zones.title) return slide;
  const view = formatViews?.stories?.slides?.[slide.id] || {};
  const manual = [slide, view].some(s => s.canvas?.userEdited || s.canvas?.enabled === true || movedOffsets(s.elementOffsets)
    || s.photoRegion && s.photoRegion !== 'full' || s.overlays?.length);
  if (manual || view.canvas || view.visualPresetId || view.socialFreeDesign === null
    || slide.visualPresetId && slide.visualPresetId !== slide.socialPresetId) return slide;
  const bottom = photo.y + photo.h;
  const texts = [zones.title, zones.subtitle, zones.evidence].filter(Boolean);
  if (photo.h < 5 || texts.some(z => z.y < bottom - 0.5)) return slide;
  const header = art.header?.stories;
  const top = header && header.y < bottom ? Math.round((header.y + header.h) * 100) / 100 : 0;
  if (photo.y < top || photo.x === 0 && photo.w === 100 && photo.y === top) return slide;
  const raised = { ...photo, x: 0, y: top, w: 100, h: Math.round((bottom - top) * 100) / 100 };
  if (photoHasDecoration(art.chrome, raised)) return slide;
  // Texto decorativo que passaria a ficar sobre a foto: mantém o card como está.
  if ((art.chrome || []).some(d => {
    const r = { x: d.x || 0, y: d.y || 0, w: d.w || 30, h: 2 };
    return d.t === 'text' && crosses(raised, r) && !crosses(photo, r);
  })) return slide;
  return { ...slide, canvas: { ...slide.canvas, zones: { ...zones, photo: raised } } };
}

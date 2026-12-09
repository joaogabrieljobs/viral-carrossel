/**
 * Fotos extras do card (João, 09/12): além da foto principal (`bgImage`), o
 * card aceita outras fotos como elementos soltos em `slide.overlays[]`, com
 * `type: 'image'`. Cada uma segue o mesmo caminho da foto principal:
 *
 * - `imageId`: o que fica gravado; os bytes vivem no IndexedDB (image-store).
 * - `imageAssetId`: o arquivo na nuvem (hash do conteúdo), gravado no push.
 * - `imageSrc`: endereço de uso nesta aba (object URL) ou data URL legado;
 *   nunca vai para o localStorage nem para a nuvem.
 */

import { MAX_CARD_OVERLAYS, normalizeOverlay, normalizeOverlays } from './card-overlays.js';

const uid = () => Math.random().toString(36).slice(2, 9);

/** Quantas fotos extras cabem num card (as demais vagas ficam para textos e CTAs). */
export const MAX_CARD_PHOTOS = 8;

export const isPhotoOverlay = (overlay) => overlay?.type === 'image';

export function cardPhotoOverlays(slide) {
  return (Array.isArray(slide?.overlays) ? slide.overlays : []).filter(isPhotoOverlay);
}

/** Vagas para novas fotos neste card. */
export function cardPhotoRoom(slide) {
  const overlays = normalizeOverlays(slide?.overlays);
  const photos = overlays.filter(isPhotoOverlay).length;
  return Math.max(0, Math.min(MAX_CARD_PHOTOS - photos, MAX_CARD_OVERLAYS - overlays.length));
}

/**
 * Nova foto extra. `order` escalona as fotos inseridas de uma vez para que
 * não fiquem exatamente uma sobre a outra.
 */
export function makePhotoOverlay({ imageSrc = null, imageId = null, aspect = 1, order = 0 } = {}) {
  const ratio = Number.isFinite(Number(aspect)) && Number(aspect) > 0 ? Number(aspect) : 1;
  // Fotos em pé ficam mais estreitas para caber na altura do card.
  const w = ratio > 1.2 ? 32 : 42;
  const step = (order % 5) * 6;
  return normalizeOverlay({
    id: uid(),
    type: 'image',
    x: 12 + step,
    y: 14 + step,
    w,
    aspect: ratio,
    radius: 0,
    imageSrc,
    imageId,
  });
}

/** IDs de IndexedDB usados pelas fotos extras (a limpeza de órfãos precisa deles). */
export function cardPhotoImageIds(slide) {
  return cardPhotoOverlays(slide).map((o) => o.imageId).filter(Boolean);
}

/**
 * Tira o que é só desta aba. Object URL nunca sobrevive ao reload; o data URL
 * sai quando os bytes já estão no IndexedDB. Sem `imageId`, o data URL legado
 * fica: é a única cópia.
 */
export function stripCardPhotoRuntime(slide) {
  if (!Array.isArray(slide?.overlays)) return slide;
  let changed = false;
  const overlays = slide.overlays.map((o) => {
    if (!isPhotoOverlay(o)) return o;
    const src = typeof o.imageSrc === 'string' ? o.imageSrc : '';
    const runtime = src.startsWith('blob:') || (!!o.imageId && src.startsWith('data:'));
    if (!runtime) return o;
    changed = true;
    const next = { ...o };
    delete next.imageSrc;
    return next;
  });
  return changed ? { ...slide, overlays } : slide;
}

/** Fotos extras com bytes gravados mas sem endereço de uso nesta aba. */
export function cardPhotosToHydrate(slide) {
  return cardPhotoOverlays(slide).filter((o) => o.imageId && !o.imageSrc).map((o) => o.imageId);
}

/** Aplica os endereços lidos do IndexedDB (`urls`: Map imageId → object URL). */
export function applyCardPhotoUrls(slide, urls) {
  if (!Array.isArray(slide?.overlays) || !urls?.size) return slide;
  let changed = false;
  const overlays = slide.overlays.map((o) => {
    if (!isPhotoOverlay(o) || o.imageSrc || !o.imageId || !urls.has(o.imageId)) return o;
    changed = true;
    return { ...o, imageSrc: urls.get(o.imageId) };
  });
  return changed ? { ...slide, overlays } : slide;
}

/**
 * Pacote para a nuvem: cada foto extra vira `imageAssetId` (o hash do conteúdo
 * envia a mesma imagem uma vez só). `collect(dataUrl)` devolve o asset;
 * `readImage(imageId)` devolve o data URL gravado neste navegador.
 */
export async function packCardPhotosForCloud(slide, { collect, readImage }) {
  if (!Array.isArray(slide?.overlays) || !slide.overlays.some(isPhotoOverlay)) return slide;
  const overlays = [];
  for (const o of slide.overlays) {
    if (!isPhotoOverlay(o)) { overlays.push(o); continue; }
    let dataUrl = typeof o.imageSrc === 'string' && o.imageSrc.startsWith('data:image/') ? o.imageSrc : null;
    if (!dataUrl && o.imageId) {
      try { dataUrl = await readImage(o.imageId); } catch { /* mantém o asset já conhecido */ }
    }
    const assetId = (dataUrl ? await collect(dataUrl) : null) || o.imageAssetId || null;
    const next = { ...o };
    delete next.imageSrc;
    if (assetId) next.imageAssetId = assetId;
    overlays.push(next);
  }
  return { ...slide, overlays };
}

/**
 * Volta da nuvem: baixa cada foto extra e grava no IndexedDB deste
 * navegador. Se o download falhar, reaproveita a cópia local da mesma foto.
 * `resolve(assetId)` devolve o data URL; `store(dataUrl, { id })` devolve
 * `{ bgImage, bgImageId }` como guardarImagemDoSlide.
 */
export async function hydrateCardPhotosFromCloud(slide, localSlide, { resolve, store }) {
  if (!Array.isArray(slide?.overlays) || !slide.overlays.some(isPhotoOverlay)) return slide;
  const localById = new Map(cardPhotoOverlays(localSlide).map((o) => [o.id, o]));
  const overlays = [];
  for (const o of slide.overlays) {
    if (!isPhotoOverlay(o) || !o.imageAssetId) { overlays.push(o); continue; }
    const local = localById.get(o.id);
    const sameLocal = local?.imageAssetId === o.imageAssetId && local?.imageId;
    let next = { ...o };
    try {
      const dataUrl = await resolve(o.imageAssetId);
      if (dataUrl) {
        const saved = await store(dataUrl, { id: (sameLocal && local.imageId) || o.imageAssetId });
        next = { ...next, imageId: saved.bgImageId || null, imageSrc: saved.bgImage || null };
      } else if (sameLocal) {
        next = { ...next, imageId: local.imageId, imageSrc: local.imageSrc || null };
      }
    } catch {
      if (sameLocal) next = { ...next, imageId: local.imageId, imageSrc: local.imageSrc || null };
    }
    overlays.push(next);
  }
  return { ...slide, overlays };
}

/** Backup em arquivo: as fotos extras voltam embutidas em data URL. */
export async function embedCardPhotosForBackup(slide, readImage) {
  if (!Array.isArray(slide?.overlays) || !slide.overlays.some(isPhotoOverlay)) return { slide, missing: 0 };
  let missing = 0;
  const overlays = [];
  for (const o of slide.overlays) {
    if (!isPhotoOverlay(o)) { overlays.push(o); continue; }
    if (typeof o.imageSrc === 'string' && o.imageSrc.startsWith('data:image/')) { overlays.push(o); continue; }
    let dataUrl = null;
    if (o.imageId) {
      try { dataUrl = await readImage(o.imageId); } catch { /* conta como ausente */ }
    }
    if (dataUrl) overlays.push({ ...o, imageSrc: dataUrl });
    else { missing += 1; overlays.push(o); }
  }
  return { slide: { ...slide, overlays }, missing };
}

/** Importação do backup: cada data URL vai para o IndexedDB deste navegador. */
export async function importCardPhotosFromBackup(slide, store) {
  if (!Array.isArray(slide?.overlays) || !slide.overlays.some(isPhotoOverlay)) return slide;
  const overlays = [];
  for (const o of slide.overlays) {
    if (!isPhotoOverlay(o) || typeof o.imageSrc !== 'string' || !o.imageSrc.startsWith('data:image/')) {
      overlays.push(o);
      continue;
    }
    try {
      const saved = await store(o.imageSrc);
      overlays.push({ ...o, imageId: saved.bgImageId || null, imageSrc: saved.bgImage || o.imageSrc });
    } catch { overlays.push(o); }
  }
  return { ...slide, overlays };
}

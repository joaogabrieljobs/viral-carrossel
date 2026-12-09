/**
 * "Área da foto" em slide com zonas (relatório 09/12, item 15).
 *
 * O renderer só lê `photoRegion` no layout clássico sem zonas; slide de
 * apresentação (e todo slide com `canvas.applied`) desenha a foto pela zona
 * `canvas.zones.photo`, então FAIXA TOPO/MEIO/BASE não mudavam nada. Aqui os
 * botões movem a zona da foto:
 *
 * - a faixa ocupa a largura da página (margens do próprio slide);
 * - título, apoio e quadro descem ou sobem para o espaço que sobra, na mesma
 *   ordem e proporção; o que estava ao lado da foto antiga ganha a largura;
 * - MEIO e FINA põem a foto entre o título e o resto;
 * - "Do estilo" volta às zonas que o slide tinha antes da primeira faixa.
 */
const BAND_REGIONS = new Set(['inset_h_top', 'inset_h_middle', 'inset_h_bottom', 'inset_h_narrow_mid']);
const TEXT_KEYS = ['title', 'subtitle', 'evidence'];
const GAP = 3;
const MARGIN = 4;

const round2 = value => Math.round(value * 100) / 100;
const valid = zone => !!zone && ['x', 'y', 'w', 'h'].every(key => Number.isFinite(Number(zone[key]))) && zone.w > 1 && zone.h > 1;
const overlapY = (a, b) => Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;
const overlapX = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5;
const hasPhoto = slide => !!(slide?.bgImage || slide?.bgImageId || slide?.bgImageAssetId);

/** O slide desenha a foto pela zona do canvas (apresentação, estilos com zonas, modo canvas). */
export function slideUsesPhotoZones(slide) {
  const canvas = slide?.canvas;
  return !!(canvas?.zones && (canvas.enabled || canvas.applied));
}

/** Botão ativo no painel para slide com zonas; 'full' = desenho do estilo. */
export function activeZonePhotoRegion(slide) {
  return slide?.canvas?.zonesBeforePhotoRegion && BAND_REGIONS.has(slide.photoRegion) ? slide.photoRegion : 'full';
}

/** Leva as zonas do intervalo [from, to] (em y) para [a, b], mantendo ordem e proporção. */
function mapInto(zones, keys, a, b) {
  if (!keys.length) return {};
  const from = Math.min(...keys.map(k => zones[k].y));
  const to = Math.max(...keys.map(k => zones[k].y + zones[k].h));
  const k = (b - a) / Math.max(1, to - from);
  return Object.fromEntries(keys.map((key) => {
    const z = zones[key];
    return [key, { ...z, y: round2(a + (z.y - from) * k), h: round2(Math.max(1, z.h * k)) }];
  }));
}

/** Texto que estava ao lado da foto antiga ocupa a largura que ela liberou. */
function widenBesideOldPhoto(moved, oldPhoto, left, right) {
  if (!valid(oldPhoto)) return moved;
  const out = { ...moved };
  for (const [key, z] of Object.entries(moved)) {
    const others = Object.entries(out).filter(([k, o]) => k !== key && overlapY(o, z)).map(([, o]) => o);
    if (overlapY(z, oldPhoto) || overlapX(z, oldPhoto)) {
      if (oldPhoto.x >= z.x + z.w - 0.5) {
        const limit = Math.min(right, ...others.filter(o => o.x >= z.x + z.w - 0.5).map(o => o.x - GAP));
        if (limit > z.x + z.w) out[key] = { ...z, w: round2(limit - z.x) };
      } else if (oldPhoto.x + oldPhoto.w <= z.x + 0.5) {
        const limit = Math.max(left, ...others.filter(o => o.x + o.w <= z.x + 0.5).map(o => o.x + o.w + GAP));
        if (limit < z.x) out[key] = { ...z, x: round2(limit), w: round2(z.x + z.w - limit) };
      }
    }
  }
  return out;
}

/**
 * Patch do slide para a área de foto escolhida, ou null quando o slide não
 * desenha a foto por zonas clássicas (o painel então usa `photoRegion`).
 */
export function photoRegionZonePatch(slide, region) {
  if (!slideUsesPhotoZones(slide) || (region !== 'full' && !BAND_REGIONS.has(region))) return null;
  const canvas = slide.canvas;
  if (canvas.variant && canvas.variant !== 'classic') return null;
  const saved = canvas.zonesBeforePhotoRegion;
  if (region === 'full') {
    if (!saved) return { photoRegion: 'full' };
    const { zonesBeforePhotoRegion, ...rest } = canvas;
    void zonesBeforePhotoRegion;
    return {
      photoRegion: 'full',
      presentationSuppressPhoto: saved.suppress,
      canvas: { ...rest, zones: saved.zones, userEdited: saved.userEdited },
    };
  }
  const original = saved?.zones || canvas.zones;
  const keys = TEXT_KEYS.filter(key => valid(original[key])).sort((a, b) => original[a].y - original[b].y);
  if (!keys.length) return null;
  const oldPhoto = valid(original.photo) ? original.photo : null;
  const frame = [...keys.map(k => original[k]), ...(oldPhoto ? [oldPhoto] : [])];
  const left = Math.max(MARGIN, Math.min(...frame.map(z => z.x)));
  const right = Math.min(100 - MARGIN, Math.max(...frame.map(z => z.x + z.w)));
  const top = Math.max(MARGIN, Math.min(...keys.map(k => original[k].y)));
  const bottom = Math.min(100 - MARGIN, Math.max(...frame.map(z => z.y + z.h)));
  const usable = bottom - top;
  const bandH = round2(usable * (region === 'inset_h_narrow_mid' ? 0.28 : 0.38));
  let bandY;
  let moved;
  if (region === 'inset_h_top') {
    bandY = top;
    moved = mapInto(original, keys, top + bandH + GAP, bottom);
  } else if (region === 'inset_h_bottom') {
    bandY = round2(bottom - bandH);
    moved = mapInto(original, keys, top, bandY - GAP);
  } else {
    // Meio: o título fica acima da foto; apoio e quadro, abaixo.
    const above = keys.includes('title') && keys.length > 1 ? ['title'] : [];
    const below = keys.filter(k => !above.includes(k));
    bandY = round2(above.length ? top + (usable - bandH) * 0.4 : top);
    moved = {
      ...mapInto(original, above, top, bandY - GAP),
      ...mapInto(original, below, bandY + bandH + GAP, bottom),
    };
  }
  moved = widenBesideOldPhoto(moved, oldPhoto, left, right);
  const photo = { x: round2(left), y: round2(bandY), w: round2(right - left), h: bandH };
  return {
    photoRegion: region,
    ...(hasPhoto(slide) ? { presentationSuppressPhoto: false } : {}),
    canvas: {
      ...canvas,
      userEdited: true,
      zonesBeforePhotoRegion: saved || { zones: canvas.zones, suppress: slide.presentationSuppressPhoto, userEdited: canvas.userEdited },
      zones: { ...canvas.zones, ...moved, photo },
    },
  };
}

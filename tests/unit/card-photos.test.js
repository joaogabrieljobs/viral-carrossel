import { describe, expect, it } from 'vitest';
import { normalizeOverlay, normalizeOverlays, duplicateOverlayPatch, MAX_CARD_OVERLAYS } from '../../src/utils/card-overlays.js';
import {
  MAX_CARD_PHOTOS,
  applyCardPhotoUrls,
  cardPhotoImageIds,
  cardPhotoRoom,
  cardPhotosToHydrate,
  embedCardPhotosForBackup,
  hydrateCardPhotosFromCloud,
  importCardPhotosFromBackup,
  makePhotoOverlay,
  packCardPhotosForCloud,
  stripCardPhotoRuntime,
} from '../../src/utils/card-photos.js';
import { idsDeImagemEmUso, semImagensDeRuntime } from '../../src/utils/image-store.js';

const DATA = 'data:image/png;base64,iVBORw0KGgo=';
const photo = (extra = {}) => normalizeOverlay({ id: 'p1', type: 'image', imageId: 'img_1', imageSrc: 'blob:x', ...extra });

describe('fotos extras do card', () => {
  it('o elemento foto sobrevive à normalização com seus campos', () => {
    const ov = photo({ w: 30, aspect: 1.5, radius: 12, imageAssetId: 'asset_1' });
    expect(ov).toMatchObject({ type: 'image', w: 30, aspect: 1.5, radius: 12, imageId: 'img_1', imageAssetId: 'asset_1', imageSrc: 'blob:x' });
    expect(normalizeOverlays([ov, { type: 'cta' }])).toHaveLength(2);
  });

  it('cria a foto com proporção e escalona várias inseridas de uma vez', () => {
    const a = makePhotoOverlay({ imageSrc: 'blob:a', imageId: 'a', aspect: 1.5, order: 0 });
    const b = makePhotoOverlay({ imageSrc: 'blob:b', imageId: 'b', aspect: 0.5, order: 1 });
    expect(a.w).toBeLessThan(b.w);
    expect(b.x).toBeGreaterThan(a.x);
    expect(a.id).not.toBe(b.id);
  });

  it('respeita o limite de fotos e de elementos do card', () => {
    const fotos = Array.from({ length: MAX_CARD_PHOTOS }, (_, i) => photo({ id: `p${i}` }));
    expect(cardPhotoRoom({ overlays: fotos })).toBe(0);
    const cheio = Array.from({ length: MAX_CARD_OVERLAYS }, (_, i) => ({ id: `t${i}`, type: 'text', text: 'x' }));
    expect(cardPhotoRoom({ overlays: cheio })).toBe(0);
    expect(cardPhotoRoom({ overlays: [] })).toBe(MAX_CARD_PHOTOS);
  });

  it('o endereço da aba nunca vai para o armazenamento; o data URL sem id fica', () => {
    const slide = { overlays: [photo(), photo({ id: 'p2', imageId: null, imageSrc: DATA }), { id: 't', type: 'text' }] };
    const out = stripCardPhotoRuntime(slide);
    expect(out.overlays[0].imageSrc).toBeUndefined();
    expect(out.overlays[0].imageId).toBe('img_1');
    expect(out.overlays[1].imageSrc).toBe(DATA);
    expect(stripCardPhotoRuntime({ overlays: [out.overlays[1]] }).overlays[0]).toBe(out.overlays[1]);
    const lib = semImagensDeRuntime([{ id: 'e', doc: { slides: [slide] } }]);
    expect(lib[0].doc.slides[0].overlays[0].imageSrc).toBeUndefined();
  });

  it('a limpeza de órfãos enxerga as fotos extras', () => {
    const lib = [{ doc: { slides: [{ overlays: [photo(), photo({ id: 'p2', imageId: 'img_2' })] }] } }];
    expect(cardPhotoImageIds(lib[0].doc.slides[0])).toEqual(['img_1', 'img_2']);
    expect(idsDeImagemEmUso(lib)).toEqual(expect.arrayContaining(['img_1', 'img_2']));
  });

  it('ao abrir, refaz o endereço a partir do IndexedDB', () => {
    const slide = { overlays: [photo({ imageSrc: undefined })] };
    expect(cardPhotosToHydrate(slide)).toEqual(['img_1']);
    const out = applyCardPhotoUrls(slide, new Map([['img_1', 'blob:novo']]));
    expect(out.overlays[0].imageSrc).toBe('blob:novo');
    expect(applyCardPhotoUrls(out, new Map([['img_1', 'blob:outro']]))).toBe(out);
  });

  it('vai para a nuvem como asset e volta gravada no navegador', async () => {
    const slide = { overlays: [photo({ imageSrc: 'blob:x' }), { id: 't', type: 'text' }] };
    const packed = await packCardPhotosForCloud(slide, {
      readImage: async (id) => (id === 'img_1' ? DATA : null),
      collect: async (dataUrl) => (dataUrl === DATA ? 'asset_1' : null),
    });
    expect(packed.overlays[0]).toMatchObject({ imageAssetId: 'asset_1', imageId: 'img_1' });
    expect(packed.overlays[0].imageSrc).toBeUndefined();

    const stored = [];
    const back = await hydrateCardPhotosFromCloud(packed, null, {
      resolve: async () => DATA,
      store: async (dataUrl, meta) => { stored.push(meta.id); return { bgImage: 'blob:local', bgImageId: meta.id }; },
    });
    expect(stored).toEqual(['asset_1']);
    expect(back.overlays[0]).toMatchObject({ imageSrc: 'blob:local', imageId: 'asset_1', imageAssetId: 'asset_1' });
  });

  it('sem os bytes, mantém o asset conhecido e reaproveita a cópia local', async () => {
    const slide = { overlays: [photo({ imageSrc: undefined, imageAssetId: 'asset_1' })] };
    const packed = await packCardPhotosForCloud(slide, { readImage: async () => null, collect: async () => null });
    expect(packed.overlays[0].imageAssetId).toBe('asset_1');
    const local = { overlays: [photo({ imageAssetId: 'asset_1', imageId: 'img_local', imageSrc: 'blob:l' })] };
    const back = await hydrateCardPhotosFromCloud(packed, local, { resolve: async () => null, store: async () => ({}) });
    expect(back.overlays[0]).toMatchObject({ imageId: 'img_local', imageSrc: 'blob:l' });
  });

  it('backup em arquivo leva as fotos embutidas e a importação as grava', async () => {
    const slide = { overlays: [photo(), photo({ id: 'p2', imageId: 'sumiu' })] };
    const { slide: embedded, missing } = await embedCardPhotosForBackup(slide, async (id) => (id === 'img_1' ? DATA : null));
    expect(embedded.overlays[0].imageSrc).toBe(DATA);
    expect(missing).toBe(1);
    const imported = await importCardPhotosFromBackup(embedded, async () => ({ bgImage: 'blob:n', bgImageId: 'novo' }));
    expect(imported.overlays[0]).toMatchObject({ imageId: 'novo', imageSrc: 'blob:n' });
  });

  it('duplicar a foto copia a mesma imagem', () => {
    const slide = { overlays: [photo()] };
    const { patch } = duplicateOverlayPatch(slide, 'p1');
    expect(patch.overlays).toHaveLength(2);
    expect(patch.overlays[1]).toMatchObject({ type: 'image', imageId: 'img_1' });
  });
});

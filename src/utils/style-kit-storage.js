import { normalizeStyleKit, MAX_REF_IMAGES } from './style-kit.js';
import { imageGet, imagePut, newImageId, blobParaDataUrl, dataUrlParaBlob, imagemComoDataUrl } from './image-store.js';
import { vcImageFileToStorageDataUrl } from './image-storage.js';
import { storeSlideLogo, projectLogoFromStored } from './slide-logo.js';
import { resolveSlideImageReferences } from './slide-reference.js';

export async function storeProjectReference(file) {
  const dataUrl = await vcImageFileToStorageDataUrl(file);
  const blob = dataUrlParaBlob(dataUrl);
  if (!blob) throw new Error('Não foi possível ler esta imagem.');
  const imageId = newImageId();
  await imagePut(imageId, blob);
  // Teste real 03/12: a referência sumia depois e só aparecia "Reenvie" no
  // editor. Confere na hora que os bytes ficaram neste navegador.
  const saved = await imageGet(imageId).catch(() => null);
  if (!saved?.blob) {
    throw Object.assign(new Error('A referência não ficou guardada neste navegador. Libere espaço ou tente enviar de novo.'), { code: 'reference_not_stored' });
  }
  return { id: imageId, imageId, name: file.name || 'Referência' };
}

/**
 * Separa as referências do kit que têm bytes neste navegador das que faltam.
 * Teste real 03/12: uma referência ausente derrubava a criação inteira e cada
 * imagem do lote; a geração passa a seguir só com as presentes e avisa.
 * Sem falta, devolve o mesmo kit (a leitura gravada da referência continua presa a ele).
 */
export async function splitAvailableKitReferences(kit) {
  const refs = normalizeStyleKit(kit).refImages.slice(0, MAX_REF_IMAGES);
  const missing = [];
  const available = [];
  for (const ref of refs) {
    if (ref.dataUrl) { available.push(ref); continue; }
    const entry = ref.imageId ? await imageGet(ref.imageId) : null;
    if (entry?.blob) available.push(ref);
    else missing.push(ref);
  }
  if (!missing.length) return { kit, missing };
  return { kit: { ...kit, refImages: available }, missing };
}

/** Aviso único para referências do kit que a geração vai deixar de fora. */
export function missingKitReferencesMessage(missing = []) {
  const names = missing.map(ref => `“${ref?.name || 'referência'}”`);
  if (!names.length) return '';
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
  return names.length === 1
    ? `A referência ${list} não está neste navegador. A geração segue sem ela; reenvie a imagem no passo Marca (ou no painel do projeto) para usá-la.`
    : `As referências ${list} não estão neste navegador. A geração segue sem elas; reenvie as imagens no passo Marca (ou no painel do projeto) para usá-las.`;
}

export async function migrateProjectReferences(kit) {
  const k = normalizeStyleKit(kit);
  if (k.logo?.dataUrl) {
    const stored = await storeSlideLogo(dataUrlParaBlob(k.logo.dataUrl));
    if (stored.logoImageId) URL.revokeObjectURL(stored.logoImage);
    k.logo = projectLogoFromStored(stored, k.logo.name);
  }
  const refImages = await Promise.all(k.refImages.map(async r => {
    if (r.imageId || !r.dataUrl) return r;
    const blob = dataUrlParaBlob(r.dataUrl);
    if (!blob) return r;
    const imageId = newImageId();
    await imagePut(imageId, blob);
    const { dataUrl, ...rest } = r;
    return { ...rest, imageId };
  }));
  return { ...k, refImages };
}

export async function exportProjectReferences(kit) {
  const k = normalizeStyleKit(kit);
  if (k.logo?.imageId) {
    const dataUrl = await imagemComoDataUrl(k.logo.imageId);
    if (!dataUrl) throw new Error('A logo do projeto não está disponível para o backup. Reimporte o PNG.');
    k.logo = { dataUrl, name: k.logo.name };
  }
  return { ...k, refImages: await Promise.all(k.refImages.map(async r => {
    if (!r.imageId) return r;
    const dataUrl = await imagemComoDataUrl(r.imageId);
    if (!dataUrl) throw new Error(`Referência indisponível no backup: ${r.name}`);
    const { imageId, ...rest } = r;
    return { ...rest, dataUrl };
  })) };
}

/** Todas as refs do projeto; referências específicas do card substituem o moodboard. */
export async function resolveImageReferences(kit, slideRef = null, slideRefImageId = null, slideRefs = []) {
  const specific = await resolveSlideImageReferences({
    refImage:slideRef,
    refImageId:slideRefImageId,
    imageReferences:slideRefs,
  });
  if (specific.length) return specific;
  return Promise.all(normalizeStyleKit(kit).refImages.slice(0, MAX_REF_IMAGES).map(async r => {
    if (r.dataUrl) return r.dataUrl;
    const entry = await imageGet(r.imageId);
    if (!entry?.blob) throw new Error(`Reenvie a referência “${r.name}”: o arquivo não está neste navegador.`);
    return blobParaDataUrl(entry.blob);
  }));
}

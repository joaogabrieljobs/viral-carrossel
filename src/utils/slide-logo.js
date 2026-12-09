import { imagePut, newImageId, imagemComoDataUrl, dataUrlParaBlob, blobParaDataUrl } from './image-store.js';
import { vcHexToRgb, vcNormalizeHex, vcRelLuminance01 } from './brand-visuals.js';

/** Tamanho em px na escala 1080 (caixa da logo no card). */
export const LOGO_SIZE_MIN = 48;
/** Quase a largura do card — logos com muito padding no PNG ainda ficam legíveis. */
export const LOGO_SIZE_MAX = 900;
/** Default antigo (120) saía minúsculo no preview Stories / Feed. */
export const LOGO_SIZE_DEFAULT = 260;
/** Tamanho de todo import novo. Reteste 22/11: 300 cobria foto e texto. */
export const LOGO_SIZE_IMPORT = 180;

/** Foto própria entra com escurecimento mais leve que o das fotos geradas. */
export const OWN_PHOTO_OVERLAY = 40;
export function ownPhotoOverlay(current) {
  const value = Number(current);
  return Number.isFinite(value) && value < OWN_PHOTO_OVERLAY ? value : OWN_PHOTO_OVERLAY;
}
/** Limita o custo do PNG portátil quando o IndexedDB está indisponível. */
export const LOGO_INLINE_MAX_BYTES = 256 * 1024;

/**
 * Retângulo clicável da logo dentro do quadrado do slider.
 * A caixa segue o desenho (e o recorte opaco, se houver), não o PNG inteiro.
 */
export function logoContainHitRect(box, naturalW, naturalH, ink) {
  const side = Math.max(1, Number(box) || 1);
  const imgW = Math.max(1, Number(naturalW) || 1);
  const imgH = Math.max(1, Number(naturalH) || 1);
  const bounds = ink && ink.w > 0 && ink.h > 0 ? ink : { x: 0, y: 0, w: 1, h: 1 };
  const fit = Math.min(side / imgW, side / imgH);
  const renderedW = imgW * fit;
  const renderedH = imgH * fit;
  const offsetX = (side - renderedW) / 2;
  const offsetY = (side - renderedH) / 2;
  const raw = {
    left: offsetX + bounds.x * renderedW,
    top: offsetY + bounds.y * renderedH,
    width: Math.max(1, bounds.w * renderedW),
    height: Math.max(1, bounds.h * renderedH),
  };
  const pad = Math.min(12, Math.max(4, Math.min(raw.width, raw.height) * 0.08));
  const left = Math.max(0, raw.left - pad);
  const top = Math.max(0, raw.top - pad);
  const right = Math.min(side, raw.left + raw.width + pad);
  const bottom = Math.min(side, raw.top + raw.height + pad);
  return {
    left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top),
  };
}

/**
 * Resolve a URL da logo a inserir em todos os cards. A logo específica do
 * projeto substitui a do perfil de marca; ambas vivem no IndexedDB.
 */
export async function resolveLogoDataUrl(brand = {}, styleKit = {}) {
  if (styleKit?.logo?.imageId) return imagemComoDataUrl(styleKit.logo.imageId);
  if (styleKit?.logo?.dataUrl) return styleKit.logo.dataUrl;
  if (brand?.logoImageId) return imagemComoDataUrl(brand.logoImageId);
  if (brand?.logo && typeof brand.logo === 'string') return brand.logo;
  return null;
}

/** Substituição explícita da logo da marca: o arquivo anterior deixa de ser fallback. */
export function brandLogoReplacementPatch(stored = {}, brand = {}) {
  return {
    logo: stored.logoImage || null,
    logoImageId: stored.logoImageId || null,
    logoAssetId: null,
    logoForeign: false,
    ...logoImportControls(brand),
  };
}

/**
 * Troca só o arquivo da logo da marca: posição, tamanho e opacidade padrão
 * ficam (ao contrário de importar do zero, que volta ao tamanho de importação).
 */
export function brandLogoFileSwapPatch(stored = {}) {
  return {
    logo: stored.logoImage || null,
    logoImageId: stored.logoImageId || null,
    logoAssetId: null,
    logoForeign: false,
  };
}

/** Mesmo arquivo novo na logo do projeto, mantendo o nome; o envio à nuvem refaz o asset. */
export function projectLogoFileSwap(logo, stored = {}) {
  if (!logo || typeof logo !== 'object') return logo;
  const { assetId: _asset, imageId: _id, dataUrl: _data, ...rest } = logo;
  return stored.logoImageId
    ? { ...rest, imageId: stored.logoImageId }
    : { ...rest, dataUrl: stored.logoImage || null };
}

/** ID e imagem são inseparáveis: nunca completar um PNG de card/projeto com
 * o ID de outra logo herdada da marca. */
export function resolveLogoAssetSource(brand = {}, styleKit = {}, slide = {}) {
  if (slide?.logoImageId || slide?.logoImage) {
    return { source: 'slide', logoImageId: slide.logoImageId || null, logoImage: slide.logoImage || null };
  }
  if (styleKit?.logo?.imageId || styleKit?.logo?.dataUrl) {
    return { source: 'project', logoImageId: styleKit.logo.imageId || null, logoImage: styleKit.logo.dataUrl || null };
  }
  if (brand?.logoImageId || brand?.logo) {
    return { source: 'brand', logoImageId: brand.logoImageId || null, logoImage: brand.logo || null };
  }
  return null;
}

/**
 * Controles seguros após importar um ficheiro: tamanho legível + posição estável.
 * Não reutiliza logoSize antigo (ex.: 40–120) que fazia a marca “sumir” do card.
 */
export function logoImportControls(brand = {}) {
  return {
    logoSize: LOGO_SIZE_IMPORT,
    logoOpacity: brand.logoOpacity ?? 90,
    logoPosition: brand.logoPosition || 'tr',
  };
}

/** Remove arrasto da logo (evita ficar fora da área após import). */
export function clearLogoOffsetOnSlide(slide = {}) {
  if (!slide?.elementOffsets || !Object.prototype.hasOwnProperty.call(slide.elementOffsets, 'logo')) {
    return slide;
  }
  const elementOffsets = { ...slide.elementOffsets };
  delete elementOffsets.logo;
  return { ...slide, elementOffsets };
}

export function clearLogoOffsetOnSlides(slides = []) {
  return (slides || []).map(clearLogoOffsetOnSlide);
}

/** Patch de marca para logo visível em todos os cards (overlay). */
export function brandLogoInsertPatch(logoDataUrl, brand = {}) {
  return {
    logo: logoDataUrl,
    ...logoImportControls(brand),
  };
}

/**
 * Garante que cada slide mostra a logo da marca (desoculta; não apaga override PNG).
 * Usado pelo botão “Inserir logo em todos os cards” e após gerar carrossel.
 * @param {object[]} slides
 * @param {string[]|null} onlyIds — se definido, só estes ids de slide
 */
export function stampLogoVisibleOnSlides(slides = [], onlyIds = null) {
  const filter = onlyIds ? new Set(onlyIds) : null;
  return (slides || []).map((s) => {
    if (filter && !filter.has(s?.id)) return s;
    return s?.logoHidden ? { ...s, logoHidden: false } : s;
  });
}

/**
 * Oculta a logo nos cards (logoHidden). Não remove a logo da marca.
 * @param {object[]} slides
 * @param {string[]|null} onlyIds — se definido, só estes ids; senão todos
 */
export function hideLogoOnSlides(slides = [], onlyIds = null) {
  const filter = onlyIds ? new Set(onlyIds) : null;
  return (slides || []).map((s) => {
    if (filter && !filter.has(s?.id)) return s;
    return s?.logoHidden ? s : { ...s, logoHidden: true };
  });
}

/**
 * Grava uma logo como camada própria do card, sem promover o arquivo para a
 * identidade global da marca. Quando `hideUnselected` está ativo, a operação
 * “só nos selecionados” também impede que a logo herdada apareça nos demais.
 */
export function applyLogoAssetToSlides(slides = [], {
  ids = null,
  logoImageId = null,
  logoImage = null,
  hideUnselected = false,
} = {}) {
  const filter = ids ? new Set(ids) : null;
  return (slides || []).map((slide) => {
    const selected = !filter || filter.has(slide?.id);
    if (!selected) {
      if (!hideUnselected || slide?.logoHidden) return slide;
      return { ...slide, logoHidden: true };
    }
    return {
      ...slide,
      ...((logoImageId || logoImage) ? { logoImageId, logoImage } : {}),
      logoHidden: false,
    };
  });
}

/**
 * Replica em outros cards a aparência exata da logo do card de origem.
 * Inclui o deslocamento feito por arrasto livre, além de posição, tamanho e
 * opacidade. Se a origem não tem deslocamento, remove o deslocamento antigo do
 * destino para que todos terminem realmente iguais.
 */
export function applyLogoLayoutToSlides(slides = [], {
  sourceSlide = {},
  brand = {},
  ids = null,
} = {}) {
  const filter = ids ? new Set(ids) : null;
  const controls = resolveLogoControls(brand, sourceSlide);
  const sourceLogoOffset = sourceSlide?.elementOffsets?.logo;
  return (slides || []).map((target) => {
    if (filter && !filter.has(target?.id)) return target;
    const elementOffsets = { ...(target?.elementOffsets || {}) };
    if (sourceLogoOffset && typeof sourceLogoOffset === 'object') {
      elementOffsets.logo = { ...sourceLogoOffset };
    } else {
      delete elementOffsets.logo;
    }
    return {
      ...target,
      ...controls,
      // Tamanho copiado também é escolha da pessoa: sem a marca, a logo
      // pequena voltava a 260 ao reabrir ou duplicar o projeto.
      logoSizeChosen: true,
      logoHidden: false,
      elementOffsets,
    };
  });
}

/** Política única para novos cards: desligado oculta; logo do projeto vira
 * camada por card; logo do perfil continua herdada sem alterar a identidade. */
export function applyGenerationLogoPolicy(slides = [], {
  enabled = true,
  projectLogoAsset = null,
  hasBrandLogo = false,
} = {}) {
  if (!enabled) return hideLogoOnSlides(slides);
  if (projectLogoAsset) {
    const stamped = applyLogoAssetToSlides(slides, projectLogoAsset);
    if (hasBrandLogo) return stamped;
    // Logo só do projeto: a marca não tem logo, então o tamanho dela é o de
    // fábrica (260), que ninguém escolheu. A logo entra no tamanho de
    // importação, como em Marca → Logo.
    return stamped.map((slide) => (slide.logoSize == null ? { ...slide, logoSize: LOGO_SIZE_IMPORT } : slide));
  }
  if (hasBrandLogo) return stampLogoVisibleOnSlides(slides);
  return slides;
}

/** Aplica ou remove logo nos ids indicados (Fatia 3 — ações em massa). */
export function applyLogoVisibilityOnSlides(slides = [], { ids = null, hidden = false } = {}) {
  return hidden
    ? hideLogoOnSlides(slides, ids)
    : stampLogoVisibleOnSlides(slides, ids);
}

/** JPEG/WebP viram PNG no navegador. Sem canvas, a logo continua no formato original. */
export async function ensurePngDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return dataUrl;
  if (dataUrl.startsWith('data:image/png;')) return dataUrl;
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return dataUrl;
  const blob = dataUrlParaBlob(dataUrl);
  if (!blob) return dataUrl;
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, bitmap.width);
    canvas.height = Math.max(1, bitmap.height);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
    const png = canvas.toDataURL('image/png');
    return png?.startsWith('data:image/png;') ? png : dataUrl;
  } finally {
    bitmap.close?.();
  }
}

async function rasterFileToPng(file) {
  const dataUrl = await blobParaDataUrl(file);
  const png = await ensurePngDataUrl(dataUrl);
  if (!png?.startsWith('data:image/png;')) {
    throw new Error('Escolha uma logo em PNG (fundo transparente) para máxima qualidade.');
  }
  const blob = dataUrlParaBlob(png);
  if (!blob) throw new Error('Escolha uma logo em PNG (fundo transparente) para máxima qualidade.');
  return new File([blob], 'logo.png', { type: 'image/png' });
}

export async function storeSlideLogo(file) {
  if (file?.type === 'image/jpeg' || file?.type === 'image/webp') {
    file = await rasterFileToPng(file);
  }
  if (file.type !== 'image/png') throw new Error('Escolha uma logo em PNG (fundo transparente) para máxima qualidade.');
  if (file.size > 5 * 1024 * 1024) throw new Error('A logo deve ter no máximo 5 MB.');
  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if ([137, 80, 78, 71, 13, 10, 26, 10].some((value, i) => signature[i] !== value)) throw new Error('Este arquivo não é um PNG válido.');
  let logoLowRes = false;
  try {
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(file);
      logoLowRes = Math.max(bmp.width, bmp.height) < 600;
      bmp.close?.();
    }
  } catch { /* ignore */ }
  const logoImageId = newImageId();
  try {
    await imagePut(logoImageId, file);
  } catch {
    if (file.size > LOGO_INLINE_MAX_BYTES) {
      throw new Error('O armazenamento de imagens está temporariamente indisponível. Tente novamente ou use um PNG de até 256 KB.');
    }
    // Bytes originais: mantém transparência e sobrevive a reload/backup. Não
    // publicar ID antes de gravá-lo, nem object URL que só existe nesta aba.
    return { logoImageId: null, logoImage: await blobParaDataUrl(file), logoHidden: false, logoLowRes };
  }
  return {
    logoImageId,
    logoImage: URL.createObjectURL(file),
    logoHidden: false,
    logoLowRes,
  };
}

/** O kit guarda um ID confirmado ou o PNG portátil do modo de contingência. */
export function projectLogoFromStored(stored, name = 'Logo do projeto') {
  return stored.logoImageId
    ? { imageId: stored.logoImageId, name }
    : { dataUrl: stored.logoImage, name };
}

/**
 * Lê uma amostra RGBA e decide se a logo é uma placa branca, um desenho
 * transparente ou um quadrado vazio. `data` é Uint8ClampedArray ou array.
 */
export function classifyLogoPixels(data) {
  const px = data || [];
  const total = Math.floor(px.length / 4);
  if (!total) return { hide: false, punchWhite: false, inkLuminance: 1, chroma: 0 };
  let opaque = 0;
  let nearWhite = 0;
  let ink = 0;
  let lum = 0;
  let chroma = 0;
  let sumR = 0; let sumG = 0; let sumB = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 16) continue;
    opaque += 1;
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    if (r >= 245 && g >= 245 && b >= 245) {
      nearWhite += 1;
      continue;
    }
    ink += 1;
    sumR += r; sumG += g; sumB += b;
    lum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    chroma += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  }
  const plate = opaque / total > 0.72 && nearWhite / Math.max(1, opaque) > 0.85;
  return {
    hide: plate && ink === 0,
    punchWhite: plate && ink > 0,
    inkLuminance: ink ? lum / ink : 1,
    chroma: ink ? chroma / ink : 0,
    ...(ink ? { inkRgb: [sumR / ink, sumG / ink, sumB / ink].map(Math.round) } : {}),
  };
}

/**
 * Logo escura em fundo escuro fica clara, e o inverso. Cor com matiz fica como
 * está, a não ser que some no fundo (ZEUS 9, 03/12: logo azul sobre o azul da
 * marca): sem contraste mínimo, vira clara em fundo escuro e escura em claro.
 */
export function logoToneForSurface(inkLuminance, chroma, surfaceHex, explicitTone, inkRgb = null) {
  if (explicitTone === 'dark' || explicitTone === 'light') return explicitTone;
  const rgb = vcHexToRgb(vcNormalizeHex(surfaceHex) || '');
  if (!rgb) return 'original';
  const L = vcRelLuminance01(rgb);
  if ((chroma || 0) > 0.12) {
    if (!Array.isArray(inkRgb) || inkRgb.length !== 3) return 'original';
    const inkL = vcRelLuminance01({ r: inkRgb[0], g: inkRgb[1], b: inkRgb[2] });
    const contrast = (Math.max(L, inkL) + 0.05) / (Math.min(L, inkL) + 0.05);
    const near = Math.hypot(rgb.r - inkRgb[0], rgb.g - inkRgb[1], rgb.b - inkRgb[2]) < 90;
    if (contrast >= 1.6 && !near) return 'original';
    return L < 0.45 ? 'light' : 'dark';
  }
  if (L <= 0.45 && inkLuminance < 0.55) return 'light';
  if (L >= 0.7 && inkLuminance > 0.75) return 'dark';
  return 'original';
}

/** Logo no centro de um card com texto cobre a frase. Sem arrasto, fica no canto. */
export function visibleLogoPosition(brand = {}, slide = {}) {
  const pos = slide.logoPosition || brand.logoPosition || 'tr';
  if (slide.elementOffsets?.logo) return pos;
  if (pos !== 'c') return pos;
  const text = `${slide.title || ''} ${slide.subtitle || ''} ${slide.bodyAfterImage || ''}`.trim();
  return text.length > 24 ? 'tr' : pos;
}

/**
 * Arrasto da logo (defeitos 09/12, item 13). Com texto longo a logo no centro
 * é desenhada no canto (acima), mas ao existir deslocamento a base voltava ao
 * centro e a logo pulava no primeiro arrasto. O arrasto grava o canto
 * desenhado junto com o deslocamento: a logo anda a partir de onde está.
 */
export function logoDragPatch(brand = {}, slide = {}, offset = { x: 0, y: 0 }) {
  const stored = slide.logoPosition || brand.logoPosition || 'tr';
  const drawn = visibleLogoPosition(brand, slide);
  return {
    elementOffsets: { logo: offset },
    ...(drawn !== stored ? { logoPosition: drawn } : {}),
  };
}

/**
 * Caixa da logo em % do card, com a mesma conta de `vcApplyLogoPosition`
 * (SlideCardInner) e o deslocamento do arrasto (em %).
 */
export function logoRectPct({ pos = 'tr', sizePx = 0, margin = 0, topOffset, verticalMargin, f = { w: 1, h: 1 }, offset = null } = {}) {
  const W = Math.max(1, Number(f?.w) || 1);
  const H = Math.max(1, Number(f?.h) || 1);
  const top = topOffset ?? margin;
  const vertical = verticalMargin ?? margin;
  let left;
  let y;
  if (pos === 'c') { left = (W - sizePx) / 2; y = (H - sizePx) / 2; } else {
    left = pos.endsWith('l') ? margin : W - margin - sizePx;
    y = pos === 'tr' ? top : pos === 'tl' ? vertical : H - vertical - sizePx;
  }
  return {
    x: left / W * 100 + (Number(offset?.x) || 0),
    y: y / H * 100 + (Number(offset?.y) || 0),
    w: sizePx / W * 100,
    h: sizePx / H * 100,
  };
}

const overlapPct = (a, b) => {
  const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return dx > 0 && dy > 0 ? dx * dy : 0;
};

/**
 * Superfície que decide o tom da logo (defeitos 09/12, item 12). O tom era
 * medido contra o fundo do slide mesmo com a logo sobre a foto: logo escura em
 * foto escura sumia. Com a maior parte da logo sobre a foto, vale a cor média
 * da foto embaixo dela; sem amostra (foto carregando ou de outro domínio), o
 * tom claro é forçado.
 */
export function logoSurfaceOverPhoto({ logoRect, photoRect, photoVisible = false, bg = '', photoSurface = '' } = {}) {
  if (!photoVisible || !logoRect || !photoRect) return bg;
  const area = Math.max(1e-9, logoRect.w * logoRect.h);
  if (overlapPct(logoRect, photoRect) / area < 0.5) return bg;
  return photoSurface || '#000000';
}

/**
 * Região da imagem (px) que aparece em `rel` (fração da moldura) quando a foto
 * preenche a moldura em "cobrir" com `background-position` em %.
 */
export function photoRegionForCover({ imageW, imageH, frameW, frameH, posX = 50, posY = 50 }, rel = { x: 0, y: 0, w: 1, h: 1 }) {
  const scale = Math.max(frameW / imageW, frameH / imageH);
  const vw = frameW / scale;
  const vh = frameH / scale;
  const ox = (imageW - vw) * (posX / 100);
  const oy = (imageH - vh) * (posY / 100);
  return {
    x: Math.round(ox + rel.x * vw), y: Math.round(oy + rel.y * vh),
    w: Math.max(1, Math.round(rel.w * vw)), h: Math.max(1, Math.round(rel.h * vh)),
  };
}

/** Controles efetivos (card override → marca → default). */
export function resolveLogoControls(brand = {}, slide = {}) {
  return {
    logoPosition: slide.logoPosition || brand.logoPosition || 'tr',
    logoSize: slide.logoSize ?? brand.logoSize ?? LOGO_SIZE_DEFAULT,
    logoOpacity: slide.logoOpacity ?? brand.logoOpacity ?? 90,
  };
}

/**
 * Merge marca + overrides do card.
 * - logoHidden: esconde neste card (mantém a marca nos outros)
 * - logoImage / logoImageId: PNG só deste card; enquanto o blob hidrata, não
 *   mostra uma logo global diferente no lugar
 * - logoSize / position / opacity no slide: override mesmo com logo da marca
 */
export function brandWithSlideLogo(brand, slide = {}) {
  if (slide.logoHidden) {
    return { ...brand, logo: null, ...resolveLogoControls(brand, slide) };
  }
  const ctrl = resolveLogoControls(brand, slide);
  const hasSlideAsset = !!(slide.logoImageId || slide.logoImage);
  const logo = hasSlideAsset
    ? (slide.logoImage || null)
    : (brand?.logo || null);
  const hasCtrlOverride = slide.logoPosition != null
    || slide.logoSize != null
    || slide.logoOpacity != null
    || hasSlideAsset;
  if (!hasCtrlOverride && logo === brand?.logo) return brand;
  return { ...brand, logo, ...ctrl };
}

/** Limpa overrides de layout do card (volta a herdar a marca). */
export function clearSlideLogoLayout() {
  return { logoPosition: undefined, logoSize: undefined, logoOpacity: undefined };
}

export async function exportSlideLogo(slide) {
  if (!slide?.logoImageId) return slide;
  const dataUrl = await imagemComoDataUrl(slide.logoImageId);
  if (!dataUrl) throw new Error('A logo de um card não está disponível para o backup. Reimporte o PNG.');
  const { logoImageId, ...rest } = slide;
  return { ...rest, logoImage: dataUrl };
}

export async function importSlideLogo(slide) {
  if (!slide?.logoImage?.startsWith('data:image/png;base64,')) return slide;
  const blob = dataUrlParaBlob(slide.logoImage);
  return { ...slide, ...(await storeSlideLogo(blob)) };
}

/** Torna a logo global portátil no JSON, sem carregar o ID local para outro navegador. */
export async function exportBrandLogo(brand = {}) {
  if (!brand?.logoImageId) return brand;
  const dataUrl = await imagemComoDataUrl(brand.logoImageId);
  if (!dataUrl) throw new Error('A logo da marca não está disponível para o backup. Reimporte o PNG.');
  const { logoImageId, ...rest } = brand;
  return { ...rest, logo: dataUrl };
}

/** Guarda no IndexedDB a logo global embutida por um backup antigo/portátil. */
export async function importBrandLogo(brand = {}) {
  if (!brand?.logo?.startsWith('data:image/png;base64,')) return brand;
  const blob = dataUrlParaBlob(brand.logo);
  if (!blob) return brand;
  const stored = await storeSlideLogo(blob);
  return { ...brand, logo: stored.logoImage, logoImageId: stored.logoImageId };
}

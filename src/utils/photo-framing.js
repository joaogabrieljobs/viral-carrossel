import smartcrop from 'smartcrop';
import { FORMATS } from './formats.js';

const cache = new Map();
const MAX_CACHE = 80;
const clamp = value => Math.max(0, Math.min(100, value));

function hasManualPhotoOffset(slide) {
  const offset = slide?.elementOffsets?.photo;
  return !!(offset && (Number(offset.x) !== 0 || Number(offset.y) !== 0));
}

/**
 * Projetos antigos não tinham `photoFraming`. Se a foto continua no recorte
 * central padrão, ela nunca foi posicionada pelo usuário e pode receber o
 * enquadramento inteligente com segurança. Qualquer ajuste legado é manual.
 */
export function usesAutomaticPhotoFraming(slide) {
  if (!slide || slide.photoFraming === 'manual') return false;
  if (slide.photoFraming === 'auto') return true;
  return (slide.bgX ?? 50) === 50
    && (slide.bgY ?? 50) === 50
    && (slide.bgZoom ?? 100) === 100
    && !hasManualPhotoOffset(slide);
}

/** Uma foto nova não deve herdar o recorte manual da imagem anterior. */
export function automaticPhotoFramingPatch(patch = {}, currentSlide = null) {
  const previousOffsets = currentSlide?.elementOffsets || patch.elementOffsets || {};
  return {
    ...patch,
    photoFraming: 'auto',
    bgFit: 'cover',
    bgX: 50,
    bgY: 50,
    bgZoom: 100,
    bgMirror: false,
    presentationImgAdjust: undefined,
    elementOffsets: { ...previousOffsets, photo: { x: 0, y: 0 } },
  };
}

/** CSS background-position é relativo à sobra do recorte, não ao centro da foto. */
export function cropToBackgroundPosition(crop, width, height) {
  if (!crop || !width || !height) return { bgX: 50, bgY: 50 };
  return {
    bgX: width - crop.width > 1 ? clamp(crop.x / (width - crop.width) * 100) : 50,
    bgY: height - crop.height > 1 ? clamp(crop.y / (height - crop.height) * 100) : 50,
  };
}

/**
 * Ponto da foto retrato (fração da altura, de cima para baixo) que o recorte
 * automático mantém no meio da zona. Em retrato o rosto fica no terço de cima:
 * com 0,22 a cabeça inteira aparece nos retratos de teste com o rosto a 15%,
 * 22% e 25% da altura, nas zonas de foto do Feed, do Quadrado e do Stories
 * (tests/unit/rt24-carrossel-8.test.js). Com 0,25 a 0,30 a janela desce e corta
 * o alto da cabeça quando o rosto está a 15%.
 */
export const PORTRAIT_FOCUS_Y = 0.22;

/**
 * Foto retrato numa zona paisagem (ou quadrada): o corte é só em altura, e o
 * recorte automático enquadra pelo topo em vez de procurar a região de mais
 * detalhe, que em retrato costuma ser tronco e mãos (reteste 24/11: cabeça
 * cortada, e a detecção por cor de pele não vê pele escura, sombra nem P&B).
 * A janela fica centrada em `PORTRAIT_FOCUS_Y` e nunca sobe além do topo.
 *
 * Devolve `null` quando não se aplica: foto paisagem, zona retrato, ou foto
 * que cabe inteira. Recorte feito pela pessoa nem chega aqui
 * (`photoFramingRequest` só pede enquadramento automático).
 */
export function portraitTopAnchor(imgWidth, imgHeight, zoneWidth, zoneHeight) {
  if (!(imgWidth > 0) || !(imgHeight > imgWidth) || !(zoneHeight > 0) || !(zoneWidth >= zoneHeight)) return null;
  const visible = (zoneHeight / zoneWidth) / (imgHeight / imgWidth);
  if (!(visible < 1)) return null;
  const top = Math.max(0, Math.min(1 - visible, PORTRAIT_FOCUS_Y - visible / 2));
  return { bgX: 50, bgY: Math.round(clamp((top / (1 - visible)) * 100) * 100) / 100 };
}

export function photoFramingRequest(slide, fmt) {
  if (!slide?.bgImage || !usesAutomaticPhotoFraming(slide) || slide.bgFit !== 'cover') return null;
  const f = FORMATS[fmt] || FORMATS.carrossel;
  const photo = (slide.canvas?.enabled || slide.canvas?.applied) && slide.canvas?.zones?.photo;
  const width = f.w * (photo ? photo.w / 100 : 1);
  const height = f.h * (photo ? photo.h / 100 : 1);
  if (!(width > 0 && height > 0)) return null;
  return { src: slide.bgImage, width, height, key: `${width / height}|${slide.bgImage}` };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const finish = (error) => {
      clearTimeout(timer);
      img.onload = img.onerror = null;
      if (error) reject(error);
      else resolve(img);
    };
    const timer = setTimeout(() => finish(new Error('Imagem indisponível para enquadramento.')), 5000);
    img.onload = () => finish();
    img.onerror = () => finish(new Error('Imagem indisponível para enquadramento.'));
    img.crossOrigin = 'anonymous';
    img.src = src;
  });
}

async function faceBoosts(canvas) {
  // Melhoria progressiva: navegadores sem detector usam detalhe, contraste e
  // tons de pele. Nenhuma foto sai do navegador para realizar a análise.
  if (typeof globalThis.FaceDetector !== 'function') return [];
  let timer;
  try {
    const faces = await Promise.race([
      new globalThis.FaceDetector({ fastMode: true, maxDetectedFaces: 8 }).detect(canvas),
      new Promise(resolve => { timer = setTimeout(() => resolve([]), 500); }),
    ]);
    return faces.map(({ boundingBox: b }) => ({
      x: Math.max(0, b.x - b.width * 0.2),
      y: Math.max(0, b.y - b.height * 0.3),
      width: b.width * 1.4, height: b.height * 1.5, weight: 1,
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reteste 22/11: sem FaceDetector (a maioria dos navegadores), o smartcrop
 * escolhia a região de mais detalhe (mãos) e cortava a cabeça ao trocar de
 * formato. A pele mais alta da foto, em geral o rosto, vira reforço.
 */
const isSkin = (r, g, b) => r > 95 && g > 40 && b > 20 && r > g && r > b
  && (Math.max(r, g, b) - Math.min(r, g, b)) > 15 && Math.abs(r - g) > 15;

export function topSkinRegion(data, width, height) {
  if (!data || !(width > 0) || !(height > 0)) return null;
  const minRow = Math.max(2, Math.round(width * 0.04));
  let top = -1;
  for (let y = 0; y < height && top < 0; y += 1) {
    let count = 0;
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (isSkin(data[i], data[i + 1], data[i + 2])) count += 1;
    }
    if (count >= minRow) top = y;
  }
  if (top < 0) return null;
  // Faixa abaixo do topo da pele, do tamanho de um rosto (até 18% da altura).
  const bottom = Math.min(height, top + Math.max(4, Math.round(height * 0.18)));
  let left = width; let right = -1;
  for (let y = top; y < bottom; y += 1) for (let x = 0; x < width; x += 1) {
    const i = (y * width + x) * 4;
    if (isSkin(data[i], data[i + 1], data[i + 2])) { left = Math.min(left, x); right = Math.max(right, x); }
  }
  if (right < left) return null;
  const pad = Math.round((right - left + 1) * 0.3);
  return {
    x: Math.max(0, left - pad), y: Math.max(0, top - pad),
    width: Math.min(width, right - left + 1 + pad * 2), height: Math.min(height, bottom - top + pad * 2), weight: 0.8,
  };
}

/**
 * Pessoa sobre fundo liso (ZEUS 9, 03/12: capa com recortes de calendário,
 * copo e sacola sobre azul). A sacola kraft e o copo passavam por pele e o
 * recorte do Stories mirava no calendário; a pessoa sumia. Aqui o fundo é a
 * cor que domina a borda da foto; o que difere dele forma manchas, e a maior
 * mancha alta (≥ 35% da altura) é a pessoa. Devolve o recorte (em px da
 * amostra) com a cabeça no centro horizontal e perto do topo, ou null quando o
 * fundo não é liso ou nenhuma mancha parece uma pessoa.
 */
export function flatBackgroundSubjectCrop(data, width, height, cropWidth, cropHeight) {
  if (!data || !(width > 8) || !(height > 8) || !(cropWidth > 0) || !(cropHeight > 0)) return null;
  const step = Math.max(1, Math.round(Math.max(width, height) / 128));
  const gw = Math.floor(width / step); const gh = Math.floor(height / step);
  const at = (gx, gy) => { const i = ((gy * step) * width + gx * step) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  // Fundo: mediana das bordas de cima, da esquerda e da direita (a de baixo costuma ter o corpo).
  const border = [];
  for (let gx = 0; gx < gw; gx += 1) border.push(at(gx, 0));
  for (let gy = 0; gy < gh; gy += 1) { border.push(at(0, gy)); border.push(at(gw - 1, gy)); }
  const median = k => border.map(c => c[k]).sort((a, b) => a - b)[Math.floor(border.length / 2)];
  const bg = [median(0), median(1), median(2)];
  const far = c => Math.hypot(c[0] - bg[0], c[1] - bg[1], c[2] - bg[2]) > 70;
  if (border.filter(c => !far(c)).length < border.length * 0.6) return null;
  const mask = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy += 1) for (let gx = 0; gx < gw; gx += 1) if (far(at(gx, gy))) mask[gy * gw + gx] = 1;
  const seen = new Int32Array(gw * gh).fill(-1);
  let best = null;
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start] >= 0) continue;
    const stack = [start]; seen[start] = start;
    let area = 0; let x0 = gw; let x1 = -1; let y0 = gh; let y1 = -1;
    const cells = [];
    while (stack.length) {
      const cell = stack.pop(); const cx = cell % gw; const cy = (cell - cx) / gw;
      area += 1; cells.push(cell);
      x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
      for (const next of [cell - 1, cell + 1, cell - gw, cell + gw]) {
        if (next < 0 || next >= mask.length || !mask[next] || seen[next] >= 0) continue;
        if ((next === cell - 1 && cx === 0) || (next === cell + 1 && cx === gw - 1)) continue;
        seen[next] = start; stack.push(next);
      }
    }
    if (!best || area > best.area) best = { area, x0, x1, y0, y1, cells };
  }
  if (!best || best.area < gw * gh * 0.04 || (best.y1 - best.y0 + 1) < gh * 0.35 || (best.x1 - best.x0 + 1) > gw * 0.9) return null;
  // Cabeça: centro das células da mancha na faixa de cima (18% da altura dela).
  const headBottom = best.y0 + Math.max(1, Math.round((best.y1 - best.y0 + 1) * 0.18));
  const head = best.cells.filter(cell => Math.floor(cell / gw) <= headBottom);
  const headX = (head.reduce((sum, cell) => sum + (cell % gw), 0) / head.length + 0.5) * step;
  const headY = (best.y0 + (headBottom - best.y0) / 2 + 0.5) * step;
  const w = Math.min(width, cropWidth); const h = Math.min(height, cropHeight);
  const x = Math.max(0, Math.min(width - w, headX - w / 2));
  const y = Math.max(0, Math.min(height - h, headY - h * PORTRAIT_FOCUS_Y));
  return { x, y, width: w, height: h };
}

async function analyze({ src, width, height }) {
  const img = await loadImage(src);
  const scale = Math.min(1, 384 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  try {
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const faces = await faceBoosts(canvas);
    let boost = faces;
    // Sem detector de rosto, retrato em zona paisagem enquadra pelo topo.
    const anchor = faces.length ? null : portraitTopAnchor(img.naturalWidth, img.naturalHeight, width, height);
    if (anchor) return anchor;
    if (!faces.length) {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      // Recorte do tamanho da zona, na escala da amostra.
      const fit = Math.min(canvas.width / width, canvas.height / height);
      const subject = flatBackgroundSubjectCrop(pixels, canvas.width, canvas.height, width * fit, height * fit);
      if (subject) return cropToBackgroundPosition(subject, canvas.width, canvas.height);
      const head = topSkinRegion(pixels, canvas.width, canvas.height);
      boost = head ? [head] : [];
    }
    const result = await smartcrop.crop(canvas, {
      width, height, minScale: 1, maxScale: 1, prescale: false, boost,
    });
    return cropToBackgroundPosition(result.topCrop, canvas.width, canvas.height);
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export function cachedPhotoFraming(request) {
  return request ? cache.get(request.key) : undefined;
}

export function requestPhotoFraming(request) {
  if (!request) return Promise.resolve(null);
  const existing = cache.get(request.key);
  if (existing) return existing.promise;
  // Uma análise por foto/proporção compartilhada por preview, tela cheia e export.
  const entry = { ready: false, position: null, promise: null };
  entry.promise = analyze(request).catch(() => null).then(position => {
    entry.position = position;
    entry.ready = true;
    return position;
  });
  cache.set(request.key, entry);
  if (cache.size > MAX_CACHE) {
    for (const [key, value] of cache) {
      if (value.ready) cache.delete(key);
      if (cache.size <= MAX_CACHE) break;
    }
  }
  return entry.promise;
}

/** Export só captura depois de o enquadramento calculado chegar ao DOM. */
export async function waitForPhotoFraming(roots, { timeoutMs = 7000 } = {}) {
  const started = Date.now();
  while ((roots || []).some(root => root?.getAttribute?.('data-vc-framing-pending') === 'true'
    || root?.closest?.('[data-vc-framing-pending="true"]'))) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('O enquadramento das fotos ainda está sendo preparado. Tente exportar novamente.');
    }
    await new Promise(resolve => setTimeout(resolve, 30));
  }
}

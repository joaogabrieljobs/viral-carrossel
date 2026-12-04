import { canvasToPngBlob } from './image-storage.js';
import { exportFilteredPhotoSource } from './export-photo-filter.js';
// Extraído de ViralCarrossel.jsx pelo extrator AST (scripts/extract-module.mjs).

/** Geometria explícita: html2canvas ignora object-fit e reduz backgrounds antes do scale. */
export function vcExportImageGeometry(imageWidth, imageHeight, boxWidth, boxHeight, size = 'cover', position = '50% 50%') {
  if (![imageWidth, imageHeight, boxWidth, boxHeight].every(value => Number.isFinite(value) && value > 0)) return null;
  const length = (value, total) => /^-?[\d.]+%$/.test(value) ? parseFloat(value) * total / 100
    : /^-?[\d.]+(?:px)?$/.test(value) ? parseFloat(value) : null;
  let width;
  let height;
  if (size === 'cover' || size === 'contain' || size === 'scale-down') {
    const fit = size === 'cover' ? Math.max(boxWidth / imageWidth, boxHeight / imageHeight)
      : Math.min(boxWidth / imageWidth, boxHeight / imageHeight, size === 'scale-down' ? 1 : Infinity);
    width = imageWidth * fit; height = imageHeight * fit;
  } else {
    const parts = (size === 'fill' ? '100% 100%' : size === 'none' ? 'auto auto' : size).trim().split(/\s+/);
    if (parts.length > 2) return null;
    const [horizontal = 'auto', vertical = 'auto'] = parts;
    width = horizontal === 'auto' ? null : length(horizontal, boxWidth);
    height = vertical === 'auto' ? null : length(vertical, boxHeight);
    if ((horizontal !== 'auto' && width == null) || (vertical !== 'auto' && height == null)) return null;
    if (width == null && height == null) { width = imageWidth; height = imageHeight; }
    else if (width == null) width = height * imageWidth / imageHeight;
    else if (height == null) height = width * imageHeight / imageWidth;
  }
  const positions = position.trim().split(/\s+/);
  if (positions.length > 2) return null;
  let [horizontal, vertical = '50%'] = positions;
  if (positions.length === 1 && ['top', 'bottom'].includes(horizontal)) [horizontal, vertical] = ['50%', horizontal];
  const keywords = { left: '0%', top: '0%', center: '50%', right: '100%', bottom: '100%' };
  const x = length(keywords[horizontal] || horizontal, boxWidth - width);
  const y = length(keywords[vertical] || vertical, boxHeight - height);
  return width > 0 && height > 0 && x != null && y != null ? { x, y, width, height } : null;
}

function exportImageSource(clonedDoc, src) {
  return new Promise((resolve, reject) => {
    const image = new clonedDoc.defaultView.Image();
    const timer = setTimeout(() => finish(new Error('A imagem não carregou a tempo para exportar.')), 15000);
    const finish = (error) => {
      clearTimeout(timer);
      image.onload = null; image.onerror = null;
      if (error) reject(error); else resolve(image);
    };
    image.onload = () => finish();
    image.onerror = () => finish(new Error('Não foi possível carregar a imagem para exportar.'));
    if (/^https?:/i.test(src)) image.crossOrigin = 'anonymous';
    image.src = src;
    if (image.complete && image.naturalWidth) finish();
  });
}

function positionedExportImage(clonedDoc, src, geometry) {
  const image = clonedDoc.createElement('img');
  image.src = src;
  Object.assign(image.style, {
    position: 'absolute', left: `${geometry.x}px`, top: `${geometry.y}px`,
    width: `${geometry.width}px`, height: `${geometry.height}px`, maxWidth: 'none', maxHeight: 'none',
    margin: '0', padding: '0', border: '0', display: 'block', objectFit: 'fill', pointerEvents: 'none',
  });
  return image;
}

/**
 * html2canvas lê `naturalWidth` do <img> logo depois do `onclone` e pula a
 * imagem se ainda for 0. O WebKit (Safari do iPhone) carrega `data:` de forma
 * assíncrona, então a foto tratada e a logo escura, que são `data:` novos,
 * sumiam do PNG. O clone só volta ao html2canvas com o <img> carregado.
 */
function exportImageElementReady(image) {
  if (image.complete && image.naturalWidth) return Promise.resolve(image);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('A imagem não carregou a tempo para exportar.')), 15000);
    const onLoad = () => finish();
    const onError = () => finish(new Error('Não foi possível carregar a imagem para exportar.'));
    const finish = (error) => {
      clearTimeout(timer);
      image.removeEventListener('load', onLoad); image.removeEventListener('error', onError);
      if (error) reject(error); else resolve(image);
    };
    image.addEventListener('load', onLoad); image.addEventListener('error', onError);
  });
}

/**
 * html2canvas 1.4 ignora `filter` (`brightness(0)` da logo escura e
 * `brightness(0) invert(1)` da clara). Desenha a imagem original em resolução
 * nativa e troca apenas o RGB por preto ou branco, mantendo cada pixel de
 * alfa. O bitmap original e a árvore do editor não são modificados.
 *
 * Teste real 03/12: só a logo escura era tratada; a logo escura que o editor
 * clareava sobre fundo escuro saía no PDF/PNG na cor original e sumia no fundo.
 */
const LOGO_TONE_FILL = { dark: '#000000', light: '#ffffff' };
function tonedLogoSource(clonedDoc, source, tone) {
  const canvas = clonedDoc.createElement('canvas');
  canvas.width = source.naturalWidth;
  canvas.height = source.naturalHeight;
  const ctx = canvas.getContext('2d');
  const label = tone === 'light' ? 'clara' : 'escura';
  if (!ctx) throw new Error(`Não foi possível preparar a logo ${label} para exportar.`);
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = LOGO_TONE_FILL[tone];
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  try {
    return canvas.toDataURL('image/png');
  } catch {
    throw new Error(`Não foi possível preparar a logo ${label} para exportar. Verifique o acesso à imagem da logo.`);
  }
}

/** Resolve object-fit no clone sem converter logos/fotos em um background de baixa resolução. */
async function vcFixHtml2CanvasImages(clonedDoc, clonedSlideRoot) {
  if (!clonedSlideRoot?.querySelectorAll) return;
  const view = clonedDoc.defaultView;
  if (!view?.getComputedStyle) return;
  const list = Array.from(clonedSlideRoot.querySelectorAll('img'));
  await Promise.all(list.map(async (img) => {
    const src = img.getAttribute('src');
    if (!src) return;
    const parent = img.parentElement;
    if (!parent) return;

    const computed = view.getComputedStyle(img);
    const source = await exportImageSource(clonedDoc, src);
    const tone = img.getAttribute('data-vc-logo-tone');
    const renderSrc = tone === 'dark' || tone === 'light' ? tonedLogoSource(clonedDoc, source, tone) : src;
    const geometry = vcExportImageGeometry(source.naturalWidth, source.naturalHeight,
      parseFloat(computed.width), parseFloat(computed.height),
      (computed.objectFit || 'fill').trim(), computed.objectPosition || '50% 50%');
    if (!geometry) return;

    const stub = clonedDoc.createElement('div');
    stub.setAttribute('data-vc-html2canvas-img', '');
    stub.style.position = computed.position === 'static' ? 'relative' : computed.position;
    stub.style.top = computed.top;
    stub.style.left = computed.left;
    stub.style.right = computed.right;
    stub.style.bottom = computed.bottom;
    stub.style.width = computed.width;
    stub.style.height = computed.height;
    stub.style.margin = computed.margin;
    stub.style.padding = computed.padding;
    stub.style.border = computed.border;
    stub.style.boxSizing = computed.boxSizing || 'border-box';
    stub.style.display = computed.display === 'inline' ? 'inline-block' : computed.display;
    stub.style.verticalAlign = computed.verticalAlign;
    stub.style.zIndex = computed.zIndex;
    stub.style.transform = computed.transform;
    stub.style.transformOrigin = computed.transformOrigin;
    stub.style.filter = computed.filter;
    stub.style.opacity = computed.opacity;
    stub.style.borderRadius = computed.borderRadius;
    stub.style.pointerEvents = 'none';
    stub.style.overflow = 'hidden';
    const exported = positionedExportImage(clonedDoc, renderSrc, geometry);
    stub.appendChild(exported);
    parent.replaceChild(stub, img);
    await exportImageElementReady(exported);
  }));
}

/**
 * html2canvas 1.4.x faz resize do background para pixels CSS antes de ampliar
 * o resultado. Camadas de foto isoladas viram img com crop explícito: o bitmap
 * original só é reamostrado ao desenhar no canvas final (3×).
 * Gradientes, texturas repetidas e backgrounds compostos seguem intactos.
 */
async function vcFixHtml2CanvasBackgroundImages(clonedDoc, clonedSlideRoot) {
  const view = clonedDoc.defaultView;
  if (!view?.getComputedStyle || !clonedSlideRoot?.querySelectorAll) return;
  await Promise.all([clonedSlideRoot, ...clonedSlideRoot.querySelectorAll('*')].map(async (node) => {
    if (node.tagName === 'IMG' || node.children.length || node.textContent?.trim()) return;
    const computed = view.getComputedStyle(node);
    const match = String(computed.backgroundImage || '').match(/^url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)$/);
    if (!match || computed.backgroundRepeat !== 'no-repeat') return;
    // As camadas de foto do renderer não têm borda nem padding. Outros fundos
    // usam a semântica nativa para não alterar background-origin/clip.
    if (['borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
      'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'].some(key => parseFloat(computed[key]) > 0)) return;
    const src = match[1] ?? match[2] ?? match[3];
    const source = await exportImageSource(clonedDoc, src);
    const geometry = vcExportImageGeometry(source.naturalWidth, source.naturalHeight,
      parseFloat(computed.width), parseFloat(computed.height), computed.backgroundSize, computed.backgroundPosition);
    if (!geometry) return;
    const filtered = exportFilteredPhotoSource(clonedDoc, source, computed.filter);
    if (computed.position === 'static') node.style.position = 'relative';
    if (filtered) node.style.filter = 'none';
    node.style.backgroundImage = 'none';
    node.style.overflow = 'hidden';
    node.setAttribute('data-vc-html2canvas-photo', '');
    const exported = positionedExportImage(clonedDoc, filtered || src, geometry);
    node.appendChild(exported);
    await exportImageElementReady(exported);
  }));
}

/**
 * html2canvas corta letras com `backdrop-filter`, `overflow:hidden` apertado e
 * `position:relative; top` (overshoot). No clone de export: remove blur, abre
 * overflow nas zonas de texto e troca o shift por padding real.
 */
function vcFixHtml2CanvasTextClip(clonedDoc, clonedSlideRoot) {
  if (!clonedSlideRoot?.querySelectorAll) return;
  const view = clonedDoc.defaultView;
  if (!view?.getComputedStyle) return;

  const all = Array.from(clonedSlideRoot.querySelectorAll('*'));
  all.forEach((el) => {
    const cs = view.getComputedStyle(el);
    const bf = cs.backdropFilter || cs.webkitBackdropFilter || '';
    if (bf && bf !== 'none') {
      el.style.backdropFilter = 'none';
      el.style.webkitBackdropFilter = 'none';
    }
  });

  // Zonas de texto (flex absoluto a cobrir o card): não clipar no PNG.
  all.forEach((el) => {
    const cs = view.getComputedStyle(el);
    if (cs.position !== 'absolute') return;
    if (cs.display !== 'flex' && cs.display !== 'inline-flex') return;
    if (cs.flexDirection !== 'column') return;
    // inset ~0 → zona de texto do slide
    const top = parseFloat(cs.top);
    const left = parseFloat(cs.left);
    if (!Number.isFinite(top) || !Number.isFinite(left)) return;
    if (Math.abs(top) > 2 || Math.abs(left) > 2) return;
    el.style.overflow = 'visible';
  });

  // Biblioteca 2.0: o arquivo precisa ter a mesma composição do preview.
  const keepTitlePosition = !!clonedSlideRoot.querySelector?.('[data-vc-presentation-art]');
  clonedSlideRoot.querySelectorAll('h1').forEach((h1) => {
    const cs = view.getComputedStyle(h1);
    const fs = parseFloat(cs.fontSize) || 48;
    const existing = parseFloat(cs.paddingTop) || 0;
    const pad = Math.max(existing, Math.round(fs * 0.14), 8);
    const relativeTop = cs.position === 'relative' ? parseFloat(cs.top) || 0 : 0;
    const existingBottom = parseFloat(cs.paddingBottom) || 0;
    const padBottom = Math.max(existingBottom, Math.round(pad * 0.4));
    // Anula o `top` de overshoot (html2canvas mede mal) e garante padding de layout.
    h1.style.top = '0';
    h1.style.position = 'relative';
    h1.style.paddingTop = `${pad}px`;
    h1.style.paddingBottom = `${padBottom}px`;
    h1.style.overflow = 'visible';
    h1.style.lineHeight = cs.lineHeight;
    if (keepTitlePosition) {
      // A folga do html2canvas não pode mover o título nem o apoio: margens
      // negativas devolvem o espaço acrescentado e o deslocamento anulado.
      h1.style.marginTop = `${(parseFloat(cs.marginTop) || 0) - (pad - existing) + relativeTop}px`;
      h1.style.marginBottom = `${(parseFloat(cs.marginBottom) || 0) - (padBottom - existingBottom) - relativeTop}px`;
    }
  });

  // Caixas com fundo de texto: um pouco mais de padding vertical no export.
  all.forEach((el) => {
    const cs = view.getComputedStyle(el);
    if (cs.display !== 'inline-flex' && cs.display !== 'flex') return;
    // Gráficos nativos: as caixas do gráfico são transparentes e de medida
    // exata; a folga extra empurrava a linha de base e os pontos no arquivo.
    if (el.closest?.('[data-vc-chart]')) return;
    const bg = cs.backgroundColor || '';
    if (!/rgba?\(/i.test(bg)) return;
    // Só caixas semi-transparentes escuras (placa de texto)
    const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/i);
    if (!m) return;
    // Fundo transparente (rgba(0,0,0,0)) não é placa: na biblioteca 2.0 o
    // padding extra empurrava título e apoio ~26 px no arquivo.
    if (keepTitlePosition && m[4] != null && Number(m[4]) === 0) return;
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    if (r + g + b > 80) return;
    const pt = parseFloat(cs.paddingTop) || 0;
    const pb = parseFloat(cs.paddingBottom) || 0;
    // Folga extra no PNG: display fonts + line-height apertado.
    el.style.paddingTop = `${Math.max(pt + 6, 16)}px`;
    el.style.paddingBottom = `${Math.max(pb + 6, 16)}px`;
    el.style.overflow = 'visible';
  });
}

/**
 * Texto movido no card sumia ou saía cortado no arquivo exportado no iPhone
 * (João, 28/11, Apoteose 10). A caixa movida leva `transform: translate` e
 * `overflow: hidden`; no Safari do iOS o html2canvas recorta a caixa no lugar
 * original e desenha o texto no lugar deslocado. Na cópia que vira arquivo, o
 * deslocamento puro (sem escala nem giro) vira left/top, que ele desenha certo.
 */
function vcFlattenTranslateTransforms(clonedDoc, clonedSlideRoot) {
  const view = clonedDoc?.defaultView;
  if (!clonedSlideRoot?.querySelectorAll || !view?.getComputedStyle) return;
  const px = (value) => `${Math.round(value * 100) / 100}px`;
  const num = (value) => (Number.isFinite(parseFloat(value)) ? parseFloat(value) : null);
  for (const el of Array.from(clonedSlideRoot.querySelectorAll('*'))) {
    const cs = view.getComputedStyle(el);
    const m = String(cs?.transform || '').match(/^matrix\(\s*([^)]+)\)$/);
    if (!m) continue;
    const [a, b, c, d, tx, ty] = m[1].split(',').map((v) => Number(v.trim()));
    if (![a, b, c, d, tx, ty].every(Number.isFinite)) continue;
    if (Math.abs(a - 1) > 1e-6 || Math.abs(d - 1) > 1e-6 || Math.abs(b) > 1e-6 || Math.abs(c) > 1e-6) continue;
    if (Math.abs(tx) < 0.01 && Math.abs(ty) < 0.01) continue;
    if (cs.position === 'fixed' || cs.position === 'sticky') continue;
    if (cs.position === 'absolute') {
      if (num(cs.left) != null) el.style.left = px(num(cs.left) + tx);
      else if (num(cs.right) != null) el.style.right = px(num(cs.right) - tx);
      else continue;
      if (num(cs.top) != null) el.style.top = px(num(cs.top) + ty);
      else if (num(cs.bottom) != null) el.style.bottom = px(num(cs.bottom) - ty);
      else continue;
    } else {
      if (cs.position !== 'relative') el.style.position = 'relative';
      el.style.left = px((cs.position === 'relative' ? num(cs.left) || 0 : 0) + tx);
      el.style.top = px((cs.position === 'relative' ? num(cs.top) || 0 : 0) + ty);
    }
    el.style.transform = 'none';
  }
}

async function vcPrepareHtml2CanvasClone(clonedDoc, clonedSlideRoot) {
  await vcFixHtml2CanvasImages(clonedDoc, clonedSlideRoot);
  await vcFixHtml2CanvasBackgroundImages(clonedDoc, clonedSlideRoot);
  vcFixHtml2CanvasTextClip(clonedDoc, clonedSlideRoot);
  // Por último: o ajuste do título acima zera `top` do h1 e leria o valor novo.
  vcFlattenTranslateTransforms(clonedDoc, clonedSlideRoot);
}

/** Telemóveis / Safari: após awaits o gesto já não abre âncoras — Web Share API (ficheiro) costuma funcionar. */
function vcPreferFileShareForDownloads() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
  try {
    if ((navigator.maxTouchPoints ?? 0) > 0 && window.matchMedia('(max-width: 768px)').matches)
      return true;
  } catch { /* ignore */ }
  return false;
}

/** Texto do aviso que pede o toque para salvar, pelo tipo do arquivo. */
function saveFileTapLabels(filename) {
  const ext = String(filename || '').split('.').pop().toLowerCase();
  if (ext === 'pdf') return { message: 'PDF pronto.', action: 'Salvar PDF' };
  if (ext === 'zip') return { message: 'ZIP pronto.', action: 'Salvar ZIP' };
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return { message: 'Imagem pronta.', action: 'Salvar imagem' };
  if (['mp4', 'webm', 'mov', 'quicktime'].includes(ext)) return { message: 'Vídeo pronto.', action: 'Salvar vídeo' };
  return { message: 'Arquivo pronto.', action: 'Salvar arquivo' };
}

/** Sem a API userActivation não dá para saber: tenta o share e trata a recusa. */
function vcHasTransientActivation() {
  const ua = typeof navigator !== 'undefined' ? navigator.userActivation : null;
  return ua ? ua.isActive !== false : true;
}

/**
 * Aviso com botão para salvar: o toque nele é uma ativação nova, e o share é
 * chamado dentro do próprio clique. Usa as classes do ToastStack para ter a
 * mesma cara dos outros avisos. Devolve true (salvo), false (fechado/cancelado)
 * ou rejeita quando o share falha de outro jeito.
 */
function vcAskTapToSave({ labels, share }) {
  return new Promise((resolve, reject) => {
    const stack = document.createElement('div');
    stack.className = 'toast-stack';
    stack.setAttribute('data-vc-save-file', '');
    stack.style.zIndex = '2147483000';
    const item = document.createElement('div');
    item.className = 'toast-item toast-success';
    item.setAttribute('role', 'dialog');
    item.setAttribute('aria-label', labels.message);
    const text = document.createElement('span');
    text.style.flex = '1';
    text.style.alignSelf = 'center';
    text.textContent = labels.message;
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'toast-action';
    save.textContent = labels.action;
    const close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Fechar sem salvar');
    close.textContent = '×';
    close.style.fontSize = '20px';
    close.style.lineHeight = '1';
    item.append(text, save, close);
    stack.append(item);
    let done = false;
    const finish = (fn, value) => { if (done) return; done = true; stack.remove(); fn(value); };
    close.addEventListener('click', () => finish(resolve, false));
    save.addEventListener('click', () => {
      // Nada de await antes do share: ele precisa da ativação deste toque.
      let pending;
      try { pending = share(); } catch (e) { pending = Promise.reject(e); }
      stack.remove();
      Promise.resolve(pending).then((value) => finish(resolve, value), (e) => finish(reject, e));
    });
    document.body.appendChild(stack);
    try { save.focus({ preventScroll: true }); } catch { /* foco é só conveniência */ }
  });
}

/** Share do toque novo: fechar a folha é cancelamento; outro erro vira mensagem. */
async function vcShareFile(data) {
  try {
    await navigator.share(data);
    return true;
  } catch (e) {
    if (e?.name === 'AbortError') return false;
    throw Object.assign(new Error('Não deu para abrir a opção de salvar. Tente de novo.'), { code: 'export_share_failed', cause: e });
  }
}

/**
 * Descarga um Blob. No computador usa `<a download>`. No celular entrega o
 * arquivo pela folha de compartilhar ("Salvar em Arquivos"), só com o arquivo,
 * sem title: no iPhone, quando o arquivo fica pronto depois que a ativação do
 * toque expirou (~5 s, comum no PDF), o share é recusado e a âncora blob:
 * tirava a pessoa do app mostrando só o PDF. Nesse caso pede um toque novo.
 * @param {{ askForTap?: (o: { filename: string, labels: { message: string, action: string }, share: () => Promise<boolean> }) => Promise<boolean> }} [options]
 * @returns {Promise<boolean>} false quando a pessoa fecha a folha ou o aviso (MOO-27).
 */
async function downloadBlob(blob, filename, { askForTap = vcAskTapToSave } = {}) {
  const mime = blob.type || 'application/octet-stream';
  const tryShare =
    vcPreferFileShareForDownloads() &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined' &&
    typeof navigator.canShare === 'function';

  if (tryShare) {
    const file = new File([blob], filename, { type: mime });
    const data = { files: [file] };
    let canShare = false;
    try { canShare = navigator.canShare(data); } catch { canShare = false; }
    if (canShare) {
      if (vcHasTransientActivation()) {
        try {
          await navigator.share(data);
          return true;
        } catch (e) {
          if (e?.name === 'AbortError') return false;
          /* ativação recusada (NotAllowedError) ou outra falha: pede um toque novo */
        }
      }
      return askForTap({ filename, labels: saveFileTapLabels(filename), share: () => vcShareFile(data) });
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  return true;
}

export {
  vcFixHtml2CanvasImages,
  vcFixHtml2CanvasBackgroundImages,
  vcFixHtml2CanvasTextClip,
  vcFlattenTranslateTransforms,
  vcPrepareHtml2CanvasClone,
  vcPreferFileShareForDownloads,
  saveFileTapLabels,
  downloadBlob,
};

/** canvas → PNG baixado (usa canvasToPngBlob + downloadBlob). */
export async function downloadCanvasPng(canvas, filename) {
  const blob = await canvasToPngBlob(canvas);
  return downloadBlob(blob, filename);
}

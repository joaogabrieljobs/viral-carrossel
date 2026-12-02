// Exportar card com vídeo como vídeo (02/12/2026). Antes o export de um card
// com vídeo baixava só o vídeo bruto, sem fundo, textos nem logo. Agora o card
// inteiro vira um vídeo: camada de baixo (card sem o vídeo), o vídeo desenhado
// com o mesmo enquadramento do editor e, por cima, tudo o que fica acima dele
// (escurecimento, textos, logo, selos), com a transparência preservada.
//
// A camada de cima sai de dois renders do mesmo card: um com a área do vídeo
// pintada de preto e outro de branco. Onde nada cobre o vídeo, a diferença é
// total (transparente); onde há texto, é zero (opaco); num escurecimento
// semitransparente, fica no meio. É o "difference matting".

export const VIDEO_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

/** Primeiro formato que o MediaRecorder deste navegador grava. */
export function pickRecorderMime(isTypeSupported) {
  if (typeof isTypeSupported !== 'function') return null;
  for (const mime of VIDEO_MIME_CANDIDATES) {
    try { if (isTypeSupported(mime)) return mime; } catch { /* navegador sem suporte ao teste */ }
  }
  return null;
}

export function extensionForMime(mime) {
  return /mp4/i.test(String(mime || '')) ? 'mp4' : 'webm';
}

/**
 * Junta os dois renders (área do vídeo em preto e em branco) numa camada RGBA.
 * `black` e `white` são arrays RGBA do mesmo tamanho; devolve um novo array.
 */
export function matteFromPasses(black, white) {
  const out = new globalThis.Uint8ClampedArray(black.length);
  for (let i = 0; i < black.length; i += 4) {
    const diff = ((white[i] - black[i]) + (white[i + 1] - black[i + 1]) + (white[i + 2] - black[i + 2])) / 3;
    const alpha = Math.max(0, Math.min(1, 1 - diff / 255));
    if (alpha <= 0.002) { out[i + 3] = 0; continue; }
    out[i] = Math.min(255, Math.round(black[i] / alpha));
    out[i + 1] = Math.min(255, Math.round(black[i + 1] / alpha));
    out[i + 2] = Math.min(255, Math.round(black[i + 2] / alpha));
    out[i + 3] = Math.round(alpha * 255);
  }
  return out;
}

function parsePositionToken(token, free) {
  const t = String(token || '').trim();
  if (t.endsWith('%')) return free * (parseFloat(t) / 100);
  if (t.endsWith('px')) return parseFloat(t);
  if (t === 'left' || t === 'top') return 0;
  if (t === 'right' || t === 'bottom') return free;
  return free / 2;
}

/**
 * Retângulo do conteúdo do vídeo dentro da caixa, como `object-fit` e
 * `object-position` do CSS fazem (só cover e contain, os dois que o card usa).
 */
export function objectFitRect(box, media, fit = 'cover', position = '50% 50%') {
  const mw = Math.max(1, media.width), mh = Math.max(1, media.height);
  const scale = fit === 'contain' ? Math.min(box.width / mw, box.height / mh) : Math.max(box.width / mw, box.height / mh);
  const width = mw * scale, height = mh * scale;
  const [px, py = px] = String(position || '50% 50%').trim().split(/\s+/);
  return {
    x: box.x + parsePositionToken(px, box.width - width),
    y: box.y + parsePositionToken(py, box.height - height),
    width, height,
  };
}

function parseMatrix(transform) {
  const m = String(transform || '').match(/matrix\(([^)]+)\)/);
  if (!m) return [1, 0, 0, 1, 0, 0];
  const v = m[1].split(',').map(Number);
  return v.length === 6 && v.every(Number.isFinite) ? v : [1, 0, 0, 1, 0, 0];
}

/**
 * Onde e como o vídeo aparece no card, em px CSS relativos ao card. Lê o
 * elemento real (não recalcula o layout): caixa do vídeo, recorte dos
 * ancestrais com overflow escondido, enquadramento, transformação e filtro.
 */
export function readVideoPlacement(cardEl, videoEl) {
  const cardRect = cardEl.getBoundingClientRect();
  const ratio = cardRect.width / Math.max(1, cardEl.offsetWidth || cardRect.width);
  const rel = (r) => ({
    x: (r.left - cardRect.left) / ratio, y: (r.top - cardRect.top) / ratio,
    width: r.width / ratio, height: r.height / ratio,
  });
  const cs = getComputedStyle(videoEl);
  // Caixa sem transformação: medidas de layout (offset*) a partir do pai
  // posicionado; getBoundingClientRect do vídeo já viria com o zoom aplicado.
  const anchor = videoEl.offsetParent || videoEl.parentElement || cardEl;
  const anchorRect = rel(anchor.getBoundingClientRect());
  const box = {
    x: anchorRect.x + videoEl.offsetLeft, y: anchorRect.y + videoEl.offsetTop,
    width: videoEl.offsetWidth || anchorRect.width, height: videoEl.offsetHeight || anchorRect.height,
  };
  let clip = rel(cardRect);
  for (let node = videoEl.parentElement; node && node !== cardEl.parentElement; node = node.parentElement) {
    const ns = getComputedStyle(node);
    if (ns.overflow !== 'visible' || ns.overflowX !== 'visible' || ns.overflowY !== 'visible' || node === cardEl) {
      const r = rel(node.getBoundingClientRect());
      const x = Math.max(clip.x, r.x), y = Math.max(clip.y, r.y);
      clip = { x, y, width: Math.max(0, Math.min(clip.x + clip.width, r.x + r.width) - x), height: Math.max(0, Math.min(clip.y + clip.height, r.y + r.height) - y) };
    }
    if (node === cardEl) break;
  }
  const [ox, oy] = String(cs.transformOrigin || '').split(/\s+/).map(parseFloat);
  return {
    box, clip,
    fit: cs.objectFit === 'contain' ? 'contain' : 'cover',
    position: cs.objectPosition || '50% 50%',
    matrix: parseMatrix(cs.transform),
    origin: { x: Number.isFinite(ox) ? ox : box.width / 2, y: Number.isFinite(oy) ? oy : box.height / 2 },
    opacity: Number.isFinite(parseFloat(cs.opacity)) ? parseFloat(cs.opacity) : 1,
    filter: cs.filter && cs.filter !== 'none' ? cs.filter : '',
  };
}

/** Desenha um quadro do vídeo no contexto, em px CSS (o chamador já escalou). */
export function drawVideoFrame(ctx, video, placement) {
  const { box, clip, fit, position, matrix, origin, opacity, filter } = placement;
  const media = { width: video.videoWidth || box.width, height: video.videoHeight || box.height };
  ctx.save();
  ctx.beginPath(); ctx.rect(clip.x, clip.y, clip.width, clip.height); ctx.clip();
  ctx.globalAlpha = opacity;
  if (filter && 'filter' in ctx) ctx.filter = filter;
  ctx.translate(box.x + origin.x, box.y + origin.y);
  ctx.transform(...matrix);
  ctx.translate(-origin.x, -origin.y);
  ctx.beginPath(); ctx.rect(0, 0, box.width, box.height); ctx.clip();
  const r = objectFitRect({ x: 0, y: 0, width: box.width, height: box.height }, media, fit, position);
  ctx.drawImage(video, r.x, r.y, r.width, r.height);
  ctx.restore();
}

/**
 * Prepara o vídeo de origem dentro do clique do usuário: o navegador só deixa
 * tocar com som enquanto o gesto vale, e os renders do card levam segundos.
 */
export async function prepareVideoSource(blob) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.src = url; video.playsInline = true; video.preload = 'auto'; video.muted = false; video.crossOrigin = 'anonymous';
  let audioCtx = null, audioStream = null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      audioCtx = new AC();
      const source = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(dest);
      audioStream = dest.stream;
      audioCtx.resume?.().catch(() => {});
    }
  } catch { audioCtx = null; audioStream = null; }
  let withSound = true;
  try { await video.play(); video.pause(); } catch {
    withSound = false; video.muted = true;
    try { await video.play(); video.pause(); } catch { /* toca mais tarde */ }
  }
  if (video.readyState < 2) {
    await new Promise((resolve, reject) => {
      video.addEventListener('loadeddata', resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('Não foi possível ler o vídeo do card.')), { once: true });
    });
  }
  const dispose = () => {
    try { video.pause(); } catch { /* nada */ }
    try { audioCtx?.close(); } catch { /* nada */ }
    URL.revokeObjectURL(url);
  };
  return { video, audioStream: withSound ? audioStream : null, withSound, dispose };
}

/**
 * Grava o card com o vídeo. `base` e `overlay` são canvases do tamanho final;
 * `scale` converte px CSS do card em px do canvas.
 */
export async function recordVideoCard({ source, base, overlay, placement, scale, mime, isCancelled = () => false, onTick }) {
  const { video, audioStream } = source;
  const canvas = document.createElement('canvas');
  canvas.width = base.width; canvas.height = base.height;
  const ctx = canvas.getContext('2d');
  const paint = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawVideoFrame(ctx, video, placement);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(overlay, 0, 0);
  };
  video.loop = false;
  video.currentTime = 0;
  await new Promise((resolve) => {
    if (video.readyState >= 2 && !video.seeking) { resolve(); return; }
    video.addEventListener('seeked', resolve, { once: true });
    setTimeout(resolve, 1500);
  });
  paint();
  const stream = canvas.captureStream(30);
  for (const track of audioStream?.getAudioTracks?.() || []) stream.addTrack(track);
  const pixels = canvas.width * canvas.height;
  const recorder = new globalThis.MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: pixels > 1_600_000 ? 12_000_000 : 8_000_000 });
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  const stopped = new Promise((resolve) => { recorder.onstop = resolve; });

  let done = false, cancelled = false;
  const loop = () => {
    if (done) return;
    if (isCancelled()) { cancelled = true; finish(); return; }
    paint();
    onTick?.(video.currentTime, video.duration);
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop);
    else requestAnimationFrame(loop);
  };
  const finish = () => {
    if (done) return;
    done = true;
    try { paint(); } catch { /* último quadro */ }
    setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, 120);
    try { video.pause(); } catch { /* nada */ }
  };
  video.addEventListener('ended', finish, { once: true });
  recorder.start(250);
  await video.play();
  loop();
  // Rede de segurança: vídeo que não dispara `ended`.
  const limitMs = (Number.isFinite(video.duration) ? video.duration * 1000 : 60_000) + 4000;
  const guard = setTimeout(finish, limitMs);
  await stopped;
  clearTimeout(guard);
  for (const track of stream.getTracks()) track.stop();
  if (cancelled) throw Object.assign(new Error('Exportação cancelada.'), { code: 'export_cancelled' });
  const type = mime.split(';')[0];
  return new Blob(chunks, { type });
}

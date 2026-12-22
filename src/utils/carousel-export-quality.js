/**
 * Conferência do card de carrossel exportado (MO-16, MODOS 1312, 15/12).
 *
 * auditRenderedPresentationLayout (presentation-quality.js) só olha
 * [data-vc-presentation="true"]; o card de carrossel saía sem conferência.
 * Aqui a árvore de exportação já renderizada vira uma foto em dados
 * (collectCarouselCardSnapshot) e a auditoria (auditCarouselSnapshots) é pura,
 * para ser testada sem layout.
 *
 * Itens conferidos (todos barram a exportação do Livre social):
 * - MO-08 texto abaixo do piso (28 px num card de 1080) e cinza sem contraste;
 * - MO-09 título do miolo com escala diferente dos outros cards do miolo;
 * - MO-10 texto sobre foto sem faixa, sombra ou véu;
 * - MO-11 número repetido no mesmo item (selo "01" + "01 Junte o material");
 * - MO-13 card que pede foto e saiu sem imagem; faixa vazia grande sem intenção;
 * - MO-14 Stories: o mesmo vazio medido na altura de 1920.
 * MO-12 (grafismo sem função) não tem como ser medido aqui: é corrigido na
 * renderização do card.
 */

/** Piso de leitura do carrossel: 28 px num card de 1080 (contrato do Livre). */
export const CAROUSEL_TEXT_FLOOR_RATIO = 28 / 1080;
/** Contraste mínimo do texto sobre fundo liso (WCAG AA, texto normal). */
export const CAROUSEL_MIN_CONTRAST = 4.5;
/** Títulos do miolo: diferença máxima entre o maior e o menor. */
export const CAROUSEL_TITLE_SCALE_TOLERANCE = 1.15;
/** Faixa vertical vazia, sem nada desenhado, como fração da altura do card. */
export const CAROUSEL_EMPTY_BAND_RATIO = 0.34;
/** Chave da trava: com false, a conferência volta a só registrar. */
export const CAROUSEL_EXPORT_GATE = true;

const MESSAGES = {
  'carousel-text-below-floor': 'Há texto pequeno demais para ler no feed. Aumente o tamanho ou encurte o texto.',
  'carousel-text-contrast': 'Há texto com pouco contraste com o fundo. Escureça ou clareie a cor do texto.',
  'carousel-title-scale': 'O título deste card está numa escala diferente dos outros cards do meio. Use o mesmo tamanho.',
  'carousel-text-over-photo': 'Há texto em cima da foto sem faixa ou área própria. Mova o texto ou ponha uma faixa atrás dele.',
  'carousel-duplicate-number': 'O mesmo número aparece duas vezes no item. Deixe só um.',
  'carousel-missing-image': 'O card pede foto e saiu sem imagem. Gere a imagem ou mude o layout para sem foto.',
  'carousel-empty-area': 'Uma parte grande do card ficou vazia. Aumente a foto ou distribua o conteúdo.',
};

const area = box => Math.max(0, box.right - box.left) * Math.max(0, box.bottom - box.top);
const overlapArea = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
  * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

export function parseColor(value) {
  const match = String(value || '').match(/^rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (!match) return null;
  let alpha = match[4] == null ? 1 : Number.parseFloat(match[4]);
  if (String(match[4] || '').endsWith('%')) alpha /= 100;
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: alpha };
}

function luminance({ r, g, b }) {
  const [R, G, B] = [r, g, b].map(n => n / 255).map(n => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  return R * 0.2126 + G * 0.7152 + B * 0.0722;
}

export function contrastRatio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Cor do texto composta sobre o fundo (texto semitransparente vira cinza). */
function over(top, back) {
  const a = top.a ?? 1;
  return { r: top.r * a + back.r * (1 - a), g: top.g * a + back.g * (1 - a), b: top.b * a + back.b * (1 - a), a: 1 };
}

/**
 * Auditoria pura. Cada foto: { index, count, width, height, cover?, closing?,
 * texts: [{ zone, box, fontPx, color, background, shielded }], photos: [box],
 * blocks: [box], missingImage, numbers: [{ value, siblingTexts }] }.
 * `background` é a cor lisa atrás do texto, ou null quando há imagem ou
 * gradiente no caminho (o contraste então não é medido aqui).
 */
export function auditCarouselSnapshots(snapshots) {
  const issues = [];
  const list = (Array.isArray(snapshots) ? snapshots : []).filter(Boolean);
  const add = (snap, code, extra = {}) => issues.push({ code, severity: 'error', message: MESSAGES[code], slideIndex: snap.index, ...extra });

  for (const snap of list) {
    const width = Number(snap.width) || 0;
    const height = Number(snap.height) || 0;
    const texts = Array.isArray(snap.texts) ? snap.texts : [];
    const photos = Array.isArray(snap.photos) ? snap.photos : [];
    const floor = width * CAROUSEL_TEXT_FLOOR_RATIO;
    // MO-08: piso proporcional à largura e contraste do texto sobre fundo liso.
    if (floor > 0 && texts.some(text => text.fontPx > 0 && text.fontPx < floor - 0.5)) add(snap, 'carousel-text-below-floor');
    if (texts.some(text => text.color && text.background && contrastRatio(over(text.color, text.background), text.background) < CAROUSEL_MIN_CONTRAST)) {
      add(snap, 'carousel-text-contrast');
    }
    // MO-10: texto sobre foto só com faixa, sombra ou véu.
    const overPhoto = texts.some(text => !text.shielded && area(text.box) > 0
      && photos.some(photo => overlapArea(text.box, photo) > area(text.box) * 0.15));
    if (overPhoto) add(snap, 'carousel-text-over-photo');
    // MO-11: o mesmo número no selo e no começo do texto do item.
    const repeated = (Array.isArray(snap.numbers) ? snap.numbers : []).some(({ value, siblingTexts }) => {
      const n = Number.parseInt(value, 10);
      return Number.isFinite(n) && (siblingTexts || []).some(text => {
        const lead = String(text || '').trim().match(/^(?:passo\s+|etapa\s+|step\s+)?0*(\d{1,2})(?=\b|[.):·-])/i);
        return lead && Number.parseInt(lead[1], 10) === n;
      });
    });
    if (repeated) add(snap, 'carousel-duplicate-number');
    // MO-13: foto pedida que não veio.
    if (snap.missingImage) add(snap, 'carousel-missing-image');
    // MO-13/MO-14: faixa vertical vazia grande (Stories incluído).
    // Com arte de fundo desenhada no card inteiro não há faixa vazia.
    if (height > 0 && !snap.deckArt) {
      // Zona de foto reservada e sem imagem (carrossel gerado só com texto) é
      // espaço do layout, não vazio sem intenção: foto pedida que não veio é
      // conferida por missingImage.
      const reserved = Array.isArray(snap.reservedPhotoZones) ? snap.reservedPhotoZones : [];
      const spans = [...texts.map(text => text.box), ...photos, ...reserved, ...(Array.isArray(snap.blocks) ? snap.blocks : [])]
        .filter(box => box && area(box) > 0)
        .map(box => [Math.max(0, box.top), Math.min(height, box.bottom)])
        .filter(([a, b]) => b > a)
        .sort((x, y) => x[0] - y[0]);
      if (spans.length) {
        let gap = spans[0][0];
        let reach = spans[0][1];
        for (const [a, b] of spans.slice(1)) {
          gap = Math.max(gap, a - reach);
          reach = Math.max(reach, b);
        }
        gap = Math.max(gap, height - reach);
        // Card sem foto com o conteúdo no meio (margens parecidas em cima e
        // embaixo) é a composição só de texto, não vazio sem intenção.
        const content = [...texts.map(text => text.box), ...(Array.isArray(snap.blocks) ? snap.blocks : [])]
          .filter(box => box && area(box) > 0);
        const centeredTextOnly = !photos.length && content.length > 0 && (() => {
          const top = Math.max(0, Math.min(...content.map(box => box.top)));
          const bottom = Math.min(height, Math.max(...content.map(box => box.bottom)));
          return Math.abs(top - (height - bottom)) <= height * 0.08;
        })();
        if (gap > height * CAROUSEL_EMPTY_BAND_RATIO && !centeredTextOnly) add(snap, 'carousel-empty-area');
      }
    }
  }

  // MO-09: títulos do miolo na mesma escala.
  // Só entre cards do mesmo papel (passo com passo): abertura e
  // desenvolvimento têm escalas próprias (aceite 16/12, modo 8).
  const byRole = new Map();
  list.filter(snap => !snap.cover && !snap.closing)
    .map(snap => ({ snap, size: Math.max(0, ...(snap.texts || []).filter(text => text.zone === 'title').map(text => text.fontPx || 0)) }))
    .filter(item => item.size > 0)
    .forEach(item => { const role = item.snap.role || ''; byRole.set(role, [...(byRole.get(role) || []), item]); });
  for (const middle of byRole.values()) {
  if (middle.length >= 2) {
    const sizes = middle.map(item => item.size);
    const max = Math.max(...sizes);
    const min = Math.min(...sizes);
    if (max / min > CAROUSEL_TITLE_SCALE_TOLERANCE) {
      const sorted = [...sizes].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      for (const item of middle) {
        if (Math.abs(item.size - median) / median > (CAROUSEL_TITLE_SCALE_TOLERANCE - 1) / 2) add(item.snap, 'carousel-title-scale');
      }
    }
  }
  }
  return { ok: !issues.some(issue => issue.severity === 'error'), issues };
}

const relBox = (box, frame, sx = 1, sy = 1) => ({
  left: (box.left - frame.left) / sx, top: (box.top - frame.top) / sy,
  right: (box.right - frame.left) / sx, bottom: (box.bottom - frame.top) / sy,
});

/** Caixa das linhas desenhadas (não a do bloco, que ocupa a largura toda). */
function inkBox(el) {
  try {
    const doc = el.ownerDocument;
    const rects = Array.from(el.childNodes || []).filter(n => n.nodeType === 3 && n.textContent.trim()).flatMap(node => {
      const range = doc.createRange();
      range.selectNodeContents(node);
      const list = Array.from(range.getClientRects?.() || []).filter(r => r.width > 0.5 && r.height > 0.5);
      range.detach?.();
      return list;
    });
    if (!rects.length) return null;
    return { left: Math.min(...rects.map(r => r.left)), top: Math.min(...rects.map(r => r.top)),
      right: Math.max(...rects.map(r => r.right)), bottom: Math.max(...rects.map(r => r.bottom)) };
  } catch {
    return null;
  }
}

const ownText = el => Array.from(el?.childNodes || []).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();

/**
 * Lê o card já renderizado na árvore de exportação. Medidas em px do layout
 * do card (sem a escala da tela), para valerem contra 1080.
 */
export function collectCarouselCardSnapshot(surface, { index = 0, count = 1, getStyle = globalThis.getComputedStyle } = {}) {
  if (!surface || typeof getStyle !== 'function') return null;
  const frame = surface.getBoundingClientRect?.();
  const width = surface.clientWidth || frame?.width || 0;
  const height = surface.clientHeight || frame?.height || 0;
  if (!frame?.width || !width) return null;
  const sx = frame.width / width;
  const sy = frame.height / (height || frame.height);
  const inside = el => el && el !== surface && surface.contains?.(el);
  const zoneNodes = Array.from(surface.querySelectorAll?.('[data-vc-photo-zone]') || []);
  // A foto vem em <img> ou como background-image num filho da zona.
  const hasPhoto = node => node.querySelector?.('img, video, canvas')
    || [node, ...Array.from(node.querySelectorAll?.('*') || [])].some(el => /url\(/.test(getStyle(el)?.backgroundImage || ''));
  const photos = zoneNodes.filter(hasPhoto).map(node => relBox(node.getBoundingClientRect(), frame, sx, sy));
  const reservedPhotoZones = zoneNodes.filter(node => !hasPhoto(node)).map(node => relBox(node.getBoundingClientRect(), frame, sx, sy));
  // Véu ou gradiente sobre a foto: conta como área própria do texto.
  const scrims = Array.from(surface.querySelectorAll?.('*') || [])
    .filter(el => /gradient/.test(getStyle(el)?.backgroundImage || '') && !el.closest?.('[data-vc-zone]'))
    .map(el => relBox(el.getBoundingClientRect(), frame, sx, sy));
  const texts = [];
  const zones = Array.from(surface.querySelectorAll?.('[data-vc-zone="title"], [data-vc-zone="subtitle"], [data-vc-support-text]') || []);
  for (const zone of zones) {
    if (!zone.textContent?.trim()) continue;
    const zoneName = zone.getAttribute?.('data-vc-zone') || 'support';
    const leaves = [zone, ...Array.from(zone.querySelectorAll?.('*') || [])].filter(el => ownText(el));
    for (const leaf of leaves) {
      const style = getStyle(leaf) || {};
      const box = relBox(inkBox(leaf) || leaf.getBoundingClientRect(), frame, sx, sy);
      if (!area(box)) continue;
      // Fundo liso atrás do texto: primeiro ancestral com cor opaca; imagem ou
      // gradiente no caminho deixa o contraste sem medir.
      let background = null;
      let shielded = !!leaf.closest?.('[data-vc-text-glass]') || (style.textShadow && style.textShadow !== 'none');
      for (let el = leaf; el && inside(el) || el === surface; el = el.parentElement) {
        const s = getStyle(el) || {};
        if ((s.backgroundImage || 'none') !== 'none') { if (el !== surface && /gradient/.test(s.backgroundImage)) shielded = true; break; }
        const color = parseColor(s.backgroundColor);
        if (color && color.a >= 0.6) {
          // Faixa é um fundo menor que o card; a camada de fundo do card inteiro não conta.
          const own = el !== surface ? el.getBoundingClientRect?.() : null;
          if (own && own.width * own.height < frame.width * frame.height * 0.7) shielded = true;
          if (color.a >= 0.99) background = color;
          break;
        }
        if (el === surface) break;
      }
      if (!shielded && scrims.some(scrim => overlapArea(box, scrim) > area(box) * 0.8)) shielded = true;
      const overPhoto = photos.some(photo => overlapArea(box, photo) > area(box) * 0.15);
      texts.push({
        zone: zoneName,
        box,
        fontPx: Number.parseFloat(style.fontSize) || 0,
        color: parseColor(style.color),
        background: overPhoto ? null : background,
        shielded,
      });
    }
  }
  const numbers = Array.from(surface.querySelectorAll?.('*') || [])
    .filter(el => /^0?\d{1,2}[.)]?$/.test(ownText(el)) && !el.children?.length)
    .map(el => {
      const item = el.parentElement?.parentElement || el.parentElement;
      const siblingTexts = Array.from(item?.querySelectorAll?.('*') || []).filter(other => other !== el && ownText(other)).map(ownText);
      return { value: ownText(el), siblingTexts };
    });
  const blocks = Array.from(surface.querySelectorAll?.('[data-vc-presentation-block], [data-vc-quality-zone="evidence"]') || [])
    .map(el => relBox(el.getBoundingClientRect(), frame, sx, sy));
  const missingImage = Array.from(surface.querySelectorAll?.('[data-vc-photo-placeholder]') || [])
    .some(el => el.getBoundingClientRect?.().width > 0);
  const deckArt = !!surface.querySelector?.('[data-vc-deck-art]');
  const role = surface.querySelector?.('[data-vc-social-function]')?.getAttribute?.('data-vc-social-function') || '';
  return { index, count, role, cover: index === 0, closing: index === count - 1 && count > 1, width, height, texts, photos, reservedPhotoZones, blocks, numbers, missingImage, deckArt };
}

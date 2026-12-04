/**
 * Cor do fundo trocada depois da composição (conversa do editor e agente).
 *
 * Reteste 21d1877 (04/12, M1): "muda o BG para azul marinho" num card de texto
 * escuro deixava título e apoio em rgb(43,36,32) sobre #1B2A4A (1,07:1). O
 * pedido mudava só `customBg`; a tinta do texto e a superfície gravada pela
 * composição (`socialFreeTextSurfaces`, contra a qual o card mede a tinta)
 * continuavam as do fundo antigo. A miniatura media contra `customBg` e trocava
 * para branco, por isso só ela ficava legível.
 *
 * Regra para todo card: quando a cor do fundo muda, o que está em cima dela
 * passa a ser medido contra a cor nova, pela mesma régua da composição
 * (4,5:1). A tinta que ainda lê fica, seja ela automática ou escolhida pela
 * pessoa; a que não lê troca pela primeira legível da paleta do card (a cor do
 * fundo antigo costuma ser a tinta clara/escura da própria paleta). Cor de
 * texto pedida no mesmo pedido fica como a pessoa pediu. Texto sobre foto não
 * está sobre o fundo e não muda.
 *
 * Função pura; sem React e sem DOM.
 */
import { needsLightPhotoText } from './style-kit-design.js';
import { readableInk } from './social-chrome.js';
import { wcagContrast } from './wcag.js';

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const hex = value => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!HEX.test(text)) return null;
  const body = text.slice(1);
  return `#${(body.length === 3 ? body.split('').map(c => c + c).join('') : body).toUpperCase()}`;
};
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const BACKGROUND_READING_MIN = 4.5;

/** Tintas do card: campo do slide, de onde ele herda na marca, e a cor da paleta que a composição usaria. */
const INK_FIELDS = Object.freeze([
  { key: 'titleColor', brand: ['titleColor'], palette: 'ink' },
  { key: 'subtitleColor', brand: ['subtitleColor', 'textColor'], palette: 'ink' },
  { key: 'textColor', brand: ['textColor'], palette: 'muted' },
]);

/** O texto do card fica sobre a foto (e a proteção dela), não sobre o fundo. */
function textOnPhoto(slide) {
  if (slide?.socialFreeDesign) return slide.socialArt?.textOnPhoto === true || slide.socialFreeDesign.ground === 'photo';
  if (slide?.presentationFreeDesign) return slide.presentationFreeDesign.ground === 'photo';
  return needsLightPhotoText(slide);
}

const paletteOf = slide => (slide?.socialDeckDesign || slide?.presentationDeckDesign)?.palette || {};

/**
 * Acerta o card depois de `customBg` mudar de `before` para `after`.
 * `requested` é o patch pedido: campo de cor dele fica como veio.
 * Devolve o mesmo objeto quando nada precisa mudar.
 */
/**
 * Revisão 04/12 (P2): página da família com fundo próprio (inverso, acento,
 * superfície) é pintada pela camada da família; customBg não aparece nela.
 * Mesma condição do SlideCardInner (familyGround).
 */
export function familyGroundCovers(slide) {
  return slide?.presentationArtDirectionVersion === 2 && !!slide?.presentationChrome?.family
    && !!slide.presentationChrome.ground && slide.presentationChrome.ground !== 'bg';
}

export function settleBackgroundChange(before, after, { brand = {}, requested = {} } = {}) {
  const bg = hex(after?.customBg);
  if (!bg || bg === hex(before?.customBg)) return after;
  if (textOnPhoto(after)) return after;
  // A cor nova não aparece (fundo da família) ou o texto fica sobre a caixa
  // atrás dele: medir a tinta contra customBg escureceria texto que lê bem.
  if (familyGroundCovers(after) || after?.textBg === true) return after;
  const next = { ...after };
  const palette = paletteOf(after);
  const oldBg = hex(before?.customBg);
  const changed = [];
  const set = (key, value) => { if (JSON.stringify(next[key]) !== JSON.stringify(value)) { next[key] = value; changed.push(key); } };

  for (const field of INK_FIELDS) {
    if (Object.hasOwn(requested, field.key)) continue;
    const current = hex(after[field.key]) || field.brand.map(key => hex(brand?.[key])).find(Boolean) || null;
    // Sem tinta conhecida (nem no card nem na marca) não há o que medir.
    if (!current || wcagContrast(current, bg) >= BACKGROUND_READING_MIN) continue;
    const candidates = [hex(palette[field.palette]), hex(palette.ink), hex(palette.inverseInk), oldBg, hex(palette.bg)]
      .filter(Boolean);
    set(field.key, readableInk(bg, candidates, BACKGROUND_READING_MIN));
  }

  // Reteste 21d1877 (M2): na página de arte, a proteção sobre a imagem foi
  // calculada na cor do fundo antigo (creme a 81-90%) e cobre o lado do texto;
  // a cor nova ficava por baixo dela. A proteção passa a ser a cor pedida,
  // opaca até o alcance do texto; o grafismo da arte continua na borda.
  if (isRecord(after.presentationArtScrim)) {
    set('presentationArtScrim', { ...after.presentationArtScrim, color: bg, opacity: 100, surface: bg });
  }

  // A composição mede a tinta contra a superfície gravada; ela passa a ser o fundo novo.
  for (const key of ['socialFreeTextSurfaces', 'presentationFreeTextSurfaces']) {
    const surfaces = after[key];
    if (!isRecord(surfaces)) continue;
    set(key, Object.fromEntries(Object.keys(surfaces).map(slot => [slot, bg])));
  }

  // Desenho do card (sobretítulo, número, fios) que sumiria no fundo novo.
  const chrome = after.socialArt?.chrome;
  if (Array.isArray(chrome)) {
    const ink = next.titleColor && hex(next.titleColor) ? next.titleColor : readableInk(bg, [hex(palette.ink), hex(palette.inverseInk)]);
    let touched = false;
    // Reteste real 04/12 (M2): no Livre social fios, blocos e molduras também
    // têm a cor gravada em hex; abaixo de 3:1 (contraste de elemento gráfico)
    // eles sumiam no fundo novo e passam para a mesma tinta do texto.
    const recolored = chrome.map((item) => {
      const color = hex(item?.color);
      if (!color) return item;
      const min = item.t === 'text' ? BACKGROUND_READING_MIN : 3;
      if (wcagContrast(color, bg) >= min) return item;
      touched = true;
      return { ...item, color: ink };
    });
    if (touched) set('socialArt', { ...after.socialArt, chrome: recolored });
  }

  return changed.length ? next : after;
}

/**
 * A foto cobre o card inteiro, opaca: a cor do fundo não aparece em lugar
 * nenhum. A conversa avisa em vez de dizer que o fundo mudou (M2).
 */
export function backgroundCoveredByPhoto(slide) {
  const photo = !!(slide?.bgImage || slide?.bgImageId || slide?.bgImageAssetId) && !slide?.bgImageFailed && slide?.presentationSuppressPhoto !== true;
  if (!photo || (slide.bgOpacity ?? 100) < 100) return false;
  if (slide.socialFreeDesign) return slide.socialFreeDesign.photo === 'full';
  const zone = slide.canvas?.zones?.photo;
  return (slide.photoRegion == null || slide.photoRegion === 'full') && (!zone || (zone.w >= 99 && zone.h >= 99));
}
export const BACKGROUND_COVERED_LINE = 'a foto cobre o fundo inteiro; a cor nova só aparece se a foto sair ou ficar menor.';
export const BACKGROUND_FAMILY_LINE = 'o fundo desta página vem do estilo da apresentação; a cor nova não aparece aqui.';
/** Por que a cor nova do fundo não aparece: 'photo', 'family' ou null. */
export function backgroundHiddenReason(slide) {
  if (backgroundCoveredByPhoto(slide)) return 'photo';
  if (familyGroundCovers(slide)) return 'family';
  return null;
}

/**
 * Reteste 21d1877 (04/12, M3): card 4 laranja (#C25B3F), sem área branca.
 * "pinta a área branca de vinho" pintava o fundo inteiro e a resposta dizia
 * "Pintei a área branca de vinho". Regra no código, sem depender da IA dizer
 * certo: quando o pedido fala de área/parte branca ou clara e o fundo que
 * mudou não era claro, a resposta diz o que foi feito de verdade.
 * `changes`: [{ index, before, after }] com a cor do fundo antes e depois.
 * Devolve null quando a resposta da conversa pode ficar.
 */
const fold = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Revisão 04/12 (P2): "fundo branco" é o pedido de uma cor, não de uma área.
const WHITE_AREA_WORDS = /\b(?:area|parte|regiao|faixa)\s+(?:branca|clara)\b/u;
/** Luminância relativa a partir da qual o fundo é "branco/claro" para quem olha (creme #F5F0EB ≈ 0,87). */
export const LIGHT_BACKGROUND_LUMINANCE = 0.5;
const luminance = color => {
  const value = hex(color);
  if (!value) return null;
  const ch = i => { const v = parseInt(value.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
};
export function backgroundAreaReply({ instruction = '', changes = [], label = 'Card' } = {}) {
  if (!WHITE_AREA_WORDS.test(fold(instruction))) return null;
  const dark = changes.filter(item => hex(item?.after) && hex(item?.before) && hex(item.before) !== hex(item.after)
    && luminance(item.before) < LIGHT_BACKGROUND_LUMINANCE);
  if (!dark.length) return null;
  const noun = String(label || 'Card').toLowerCase();
  return dark.map(item => `O ${noun} ${item.index + 1} não tem área branca: mudei o fundo inteiro de ${hex(item.before)} para ${hex(item.after)}.`).join(' ');
}

/**
 * Reteste real 04/12: com a foto cheia (ou o fundo da família) a cor nova não
 * aparece, mas a resposta da IA abria com "Fundo do card alterado para…". Quando
 * a resposta fala do fundo e nenhuma cor nova ficou visível, a abertura diz o
 * que aconteceu de fato; o motivo vem na linha de aviso de cada card.
 * `hidden`: [{ index, color }] dos cards em que a cor foi gravada sem aparecer.
 */
export function backgroundHiddenReply(reply = '', { hidden = [], label = 'Card', visibleChange = false } = {}) {
  if (!hidden.length || visibleChange || !/\b(?:fundo|bg|background)\b/u.test(fold(reply))) return reply;
  const noun = String(label || 'Card').toLowerCase();
  const color = hex(hidden[0].color) || hidden[0].color;
  if (hidden.length === 1) return `A cor ${color} ficou gravada no fundo do ${noun} ${hidden[0].index + 1}, mas não aparece agora.`;
  return `A cor nova ficou gravada no fundo dos ${noun}s ${hidden.map(item => item.index + 1).join(', ')}, mas não aparece agora.`;
}

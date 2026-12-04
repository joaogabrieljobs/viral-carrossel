/**
 * Ajustes visuais pela conversa (pedido do João em 03/12/2026: "qualquer
 * ajuste pode ser feito pela conversa", depois do degradê azul da capa do
 * ZEUS 9 que a conversa não conseguia tirar). Usa o mesmo vocabulário validado
 * do agente (shared/visual-patch-schema.js), só com os campos de estilo que a
 * pessoa nomeia em português. Funções puras; o monólito grava com desfazer.
 */
import { SLIDE_VISUAL_FIELDS, validateVisualPatch } from '../../shared/visual-patch-schema.js';
import { settleBackgroundChange } from './chat-background.js';

/** Campo → como a pessoa chama. A ordem é a do pedido à IA. */
export const CHAT_VISUAL_FIELDS = Object.freeze({
  overlay: 'escurecimento ou degradê sobre a foto, 0 a 100 (0 tira o degradê)',
  bgOpacity: 'opacidade da foto, 0 a 100',
  bgZoom: 'zoom da foto, 50 a 300 (100 é o tamanho normal)',
  bgX: 'ponto de foco horizontal da foto, 0 a 100 (50 é o centro)',
  bgY: 'ponto de foco vertical da foto, 0 a 100 (50 é o centro)',
  bgMirror: 'espelhar a foto (true ou false)',
  photoRegion: 'área da foto: full (tela cheia), inset_h_top, inset_h_middle, inset_h_bottom ou inset_h_narrow_mid',
  customBg: 'cor do fundo do card, a área sem foto (#RRGGBB); é o que a pessoa chama de fundo, BG, background ou área branca/vazia',
  layout: 'posição do texto: tl, tc, tr, ml, mc, mr, bl, bc, br (t topo, m meio, b base; l esquerda, c centro, r direita)',
  align: 'alinhamento do texto: left, center, right ou justify',
  textBlockWidth: 'largura do bloco de texto em %, 20 a 90',
  titleSize: 'tamanho do título em %, 30 a 250 (100 é o normal)',
  subSize: 'tamanho do apoio em %, 30 a 250',
  bodyAfterSize: 'tamanho do texto abaixo em %, 30 a 250',
  titleWeight: 'peso do título, 100 a 900',
  bodyWeight: 'peso do texto, 100 a 900',
  titleColor: 'cor do título (#RRGGBB)',
  subtitleColor: 'cor do apoio (#RRGGBB)',
  textShadow: 'sombra no texto (true ou false)',
  textBg: 'caixa atrás do texto (true ou false)',
  textBgOpacity: 'opacidade da caixa atrás do texto, 0 a 100',
  logoHidden: 'esconder o logo (true ou false)',
  logoPosition: 'posição do logo: tl, tr, c, bl, br',
  logoSize: 'tamanho do logo, 48 a 900',
  logoOpacity: 'opacidade do logo, 0 a 100',
  textFonts: 'fontes por texto: {"title":"família","subtitle":"família"}',
});
const KEYS = Object.keys(CHAT_VISUAL_FIELDS).filter(key => Object.hasOwn(SLIDE_VISUAL_FIELDS, key));
export const CHAT_VISUAL_KEYS = Object.freeze([...KEYS]);

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = message => Object.assign(new Error(message), { code: 'slide_chat_invalid' });

/** Valores atuais dos campos da conversa; ausente fica de fora. */
export function chatVisualState(slide, keys = KEYS) {
  return Object.fromEntries(keys.filter(key => slide?.[key] !== undefined && slide?.[key] !== null).map(key => [key, slide[key]]));
}

// Card social sobre foto: o degradê tem um piso de leitura gravado pela composição.
const CAROUSEL_FIELD_TEXT = Object.freeze({
  overlay: 'degradê sobre a foto, 0 a 100 (0 tira o degradê; acima de 0 o card mantém o mínimo para o texto ler sobre a foto)',
});

/**
 * Sem opções, o bloco da apresentação de sempre. No carrossel (`carousel`),
 * fala em cards e diz que cada card só aceita os campos de "visualFields".
 */
export function chatVisualPromptBlock({ keys = KEYS, carousel = false } = {}) {
  if (!carousel) {
    return `AJUSTES VISUAIS: para pedidos de aparência (degradê ou escurecimento da foto, enquadramento, posição e tamanho do texto, cores, fontes, logo), devolva em "visual" um item por slide com "patch" só dos campos que mudam:
${keys.map(key => `- ${key}: ${CHAT_VISUAL_FIELDS[key]}`).join('\n')}
O estado atual de cada slide está em "visual" de SLIDES DESTE PEDIDO. Pedido de fundo, BG, background ou área branca/vazia muda só customBg: não troque a cor do texto, não ligue a caixa atrás do texto nem mexa no degradê para atender esse pedido. Se nenhum campo faz o que a pessoa pediu, devolva outOfScope "visual" e diga isso na resposta, sem trocar por outro ajuste. Mudança visual não mexe no texto: edits fica [] quando o pedido é só visual.`;
  }
  return `AJUSTES VISUAIS: para pedidos de aparência (degradê ou escurecimento da foto, enquadramento, tamanho do texto, cores, fontes, logo), devolva em "visual" um item por card com "patch" só dos campos que mudam:
${keys.map(key => `- ${key}: ${CAROUSEL_FIELD_TEXT[key] || CHAT_VISUAL_FIELDS[key]}`).join('\n')}
Cada card aceita só os campos listados em "visualFields" dele; o estado atual está em "visual". Área da foto, posição e largura do texto de um card com estilo aplicado ficam na aba Layout: se o pedido for só isso, devolva outOfScope "visual". Pedido de fundo, BG, background ou área branca/vazia muda só customBg: não troque a cor do texto, não ligue a caixa atrás do texto nem mexa no degradê para atender esse pedido. Se nenhum campo faz o que a pessoa pediu, devolva outOfScope "visual" e diga isso na resposta, sem trocar por outro ajuste. Mudança visual não mexe no texto: edits fica [] quando o pedido é só visual.`;
}

/** Confere cada item: slide do pedido, um por slide, e patch só com campos da conversa e valores válidos. */
export function validateChatVisual(value, targetIds = [], { keysFor = null } = {}) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw fail('Ajuste visual fora do formato.');
  const targets = new Set(targetIds);
  const seen = new Set();
  return value.map((item) => {
    if (!isRecord(item) || Object.keys(item).some(key => !['slideId', 'patch'].includes(key))
      || !targets.has(item.slideId) || seen.has(item.slideId) || !isRecord(item.patch)) throw fail('Ajuste visual fora do pedido.');
    seen.add(item.slideId);
    const allowed = keysFor ? keysFor(item.slideId) : KEYS;
    if (Object.keys(item.patch).some(key => !allowed.includes(key))) throw fail('Ajuste visual fora do pedido.');
    let patch;
    try { patch = validateVisualPatch(item.patch); } catch { throw fail('Ajuste visual com valor inválido.'); }
    return { slideId: item.slideId, patch };
  });
}

/**
 * Aplica os ajustes; slide sem mudança volta igual (mesma referência).
 * Fundo trocado: o que fica em cima dele é medido contra a cor nova
 * (reteste 21d1877, M1; ver chat-background.js). `brand` é a marca do projeto,
 * de onde o card herda a tinta quando não tem a própria.
 */
export function applyChatVisual(slides = [], visual = [], { brand = {} } = {}) {
  const bySlide = new Map(visual.map(item => [item.slideId, item.patch]));
  return slides.map((slide) => {
    const patch = bySlide.get(slide?.id);
    if (!patch) return slide;
    const next = { ...slide };
    let changed = false;
    for (const [key, value] of Object.entries(patch)) {
      if (key === 'textFonts') {
        const merged = { ...(isRecord(slide.textFonts) ? slide.textFonts : {}), ...value };
        if (JSON.stringify(merged) !== JSON.stringify(slide.textFonts || {})) { next.textFonts = merged; changed = true; }
      } else if (JSON.stringify(slide[key]) !== JSON.stringify(value)) {
        next[key] = value;
        changed = true;
      }
    }
    if (!changed) return slide;
    return Object.hasOwn(patch, 'customBg') ? settleBackgroundChange(slide, next, { brand, requested: patch }) : next;
  });
}

const LABELS = Object.freeze({
  overlay: 'degradê da foto', bgOpacity: 'opacidade da foto', bgZoom: 'zoom da foto', bgX: 'foco horizontal da foto', bgY: 'foco vertical da foto',
  bgMirror: 'foto espelhada', photoRegion: 'área da foto', layout: 'posição do texto', align: 'alinhamento', textBlockWidth: 'largura do texto',
  titleSize: 'tamanho do título', subSize: 'tamanho do apoio', bodyAfterSize: 'tamanho do texto abaixo', titleWeight: 'peso do título',
  bodyWeight: 'peso do texto', titleColor: 'cor do título', subtitleColor: 'cor do apoio', textShadow: 'sombra no texto', textBg: 'caixa atrás do texto',
  textBgOpacity: 'opacidade da caixa', logoHidden: 'logo escondido', logoPosition: 'posição do logo', logoSize: 'tamanho do logo', logoOpacity: 'opacidade do logo',
  textFonts: 'fontes', customBg: 'cor do fundo',
});
const show = value => (value === undefined || value === null ? '—' : typeof value === 'boolean' ? (value ? 'sim' : 'não')
  : isRecord(value) ? Object.values(value).join(', ').replace(/"/g, '').replace(/,\s*sans-serif|,\s*serif/g, '') : String(value));

/** Uma linha por slide com os ajustes visuais (antes → depois). */
export function summarizeChatVisual(beforeSlides = [], afterSlides = [], { label = 'Slide' } = {}) {
  const before = new Map(beforeSlides.map(slide => [slide?.id, slide]));
  return afterSlides.flatMap((slide, index) => {
    const old = before.get(slide?.id);
    if (!old || old === slide) return [];
    const parts = KEYS.filter(key => JSON.stringify(old[key]) !== JSON.stringify(slide[key]))
      .map(key => `${LABELS[key]} ${show(old[key])} → ${show(slide[key])}`);
    return parts.length ? [`${label} ${index + 1}: ${parts.join('; ')}.`] : [];
  });
}

/**
 * Teste real 04/12: "deixe o fundo marrom", "deixe o BG marrom" e "deixe a
 * area branca marrom" viraram cor do título, degradê 100 e caixa cinza atrás
 * do texto. Pedido que só fala do fundo (sem citar texto, caixa, degradê, foto,
 * logo ou sombra) só pode mudar a cor do fundo.
 */
const fold = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const BACKGROUND_WORDS = /\b(?:fundo|bg|background|area\s+(?:branca|vazia|livre|clara|sem\s+foto))\b/u;
const OTHER_TARGET_WORDS = /\b(?:texto|titulo|letra|letras|fonte|apoio|caixa|degrade|escurec\w*|clare\w*|foto|imagem|logo|logotipo|sombra|legenda)\b/u;
export function isBackgroundOnlyRequest(instruction) {
  const textValue = fold(instruction);
  return BACKGROUND_WORDS.test(textValue) && !OTHER_TARGET_WORDS.test(textValue);
}
export const BACKGROUND_ONLY_KEYS = Object.freeze(['customBg']);
export const BACKGROUND_NOT_APPLIED_REPLY = 'Não mudei nada: não consegui aplicar a cor no fundo deste card. Diga qual parte quer mudar (fundo, texto ou caixa atrás do texto).';


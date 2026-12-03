/**
 * Editar por conversa no carrossel (pedido do João em 03/12/2026: levar a
 * conversa da apresentação para os cards). O que muda em relação à
 * apresentação, sempre como regra para todos os carrosseis:
 * - limites: os do contrato social (densidade do projeto), não os da
 *   composição de apresentação;
 * - excesso: carrossel não tem notas do apresentador; o texto que sai do card
 *   vai para a legenda do post (a mesma do campo "Legenda da publicação");
 * - quadro: só nos cards do Livre social, que desenham o quadro nativo; a
 *   recomposição é a do diretor do Livre social;
 * - aparência: área da foto, posição e largura do texto vêm do estilo do card
 *   quando ele tem zonas gravadas, e ficam fora da conversa.
 * Funções puras.
 */
import { bodyAllowed } from './editorial-review.js';
import { normalizePresentationBlocks } from './presentation-quality.js';
import { isFreeSocialSlide, SOCIAL_FREE_PRESET_ID, socialFreeBlockPatch, socialFreeSlideLocked } from './social-free-design.js';
import { socialTextLimits, visibleSocialText } from './social-generation.js';

const text = value => (typeof value === 'string' ? value : '');
const chars = value => Array.from(visibleSocialText(value)).length;
const wordCount = value => (visibleSocialText(value) ? visibleSocialText(value).split(/\s+/u).filter(Boolean).length : 0);
const lineCount = value => (text(value).trim() ? text(value).trim().split(/\r\n|\r|\n/).length : 0);
const fold = value => text(value).normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/gu, ' ').trim().toLowerCase();
const fail = (message, field) => Object.assign(new Error(message), { code: 'slide_chat_limits', ...(field ? { field } : {}) });

/** Capa do Livre social: até 8 palavras no título (auditSocialFreeTextContract). */
export const SOCIAL_FREE_COVER_WORDS = 8;
/** Mesma folga de 10% da apresentação para uma frase que não dá para dividir. */
const SINGLE_SENTENCE_SLACK = 1.1;

/** O card desenha quadro nativo: Livre social sem outro estilo escolhido à mão. */
export function socialChatBlocksAllowed(slide) {
  return isFreeSocialSlide(slide) && !(slide.visualPresetId && slide.visualPresetId !== SOCIAL_FREE_PRESET_ID);
}

/** Zonas gravadas pelo estilo decidem área da foto, posição e largura do texto. */
const hasSavedZones = slide => !!(slide?.canvas?.zones && (slide.canvas.applied || slide.canvas.enabled));
export const SOCIAL_CHAT_ZONE_VISUAL_KEYS = Object.freeze(['photoRegion', 'layout', 'textBlockWidth']);

/** Campos visuais que a conversa pode mudar neste card. */
export function socialChatVisualKeys(slide, keys) {
  return hasSavedZones(slide) ? keys.filter(key => !SOCIAL_CHAT_ZONE_VISUAL_KEYS.includes(key)) : keys;
}

/** O que o card aceita: corpo abaixo da imagem, quadro e teto de palavras da capa. */
export function socialChatCardRules(slide, index, count, config = {}) {
  const free = isFreeSocialSlide(slide);
  return {
    body: bodyAllowed(index, count, config.presetId, config.densityId, free || config.socialFree === true) || !!text(slide?.bodyAfterImage).trim(),
    blocks: socialChatBlocksAllowed(slide),
    coverWords: free && index === 0 ? SOCIAL_FREE_COVER_WORDS : null,
  };
}

/** Limites de texto dos cards do pedido, no contrato social da densidade do projeto. */
export function buildSocialChatLimitsBlock(slides = [], indexes = [], config = {}) {
  const limits = socialTextLimits(config);
  const rows = indexes.filter(index => slides[index]).map((index) => {
    const slide = slides[index];
    const rules = socialChatCardRules(slide, index, slides.length, config);
    const title = `title até ${limits.title} caracteres e ${rules.coverWords ? Math.min(rules.coverWords, limits.titleWords) : limits.titleWords} palavras`;
    const body = rules.body ? `bodyAfterImage até ${limits.bodyAfterImage} caracteres; subtitle + bodyAfterImage até ${limits.support}` : 'este card não tem bodyAfterImage: deixe vazio';
    return `- Card ${index + 1} (slideId ${slide.id}): ${title}; subtitle até ${limits.subtitle} caracteres; ${body}; até ${limits.maxLines} linhas por campo. Quadro: ${rules.blocks ? 'permitido' : 'não existe neste card, não envie presentationBlocks'}.`;
  });
  if (!rows.length) return '';
  return `LIMITES DO CARROSSEL (densidade ${limits.label}), por card:
${rows.join('\n')}
São tetos, não metas. O que passar deles o app guarda na legenda do post; não corte fatos, condições nem números para caber.`;
}

/** Divide em frases sem perder as quebras de linha; cada peça guarda o separador que vem antes. */
function pieces(value) {
  const parts = text(value).trim().split(/((?<=[.!?…])[ \t]+|\s*\n+\s*)/u);
  const out = [];
  for (let i = 0; i < parts.length; i += 2) {
    if (parts[i] && parts[i].trim()) out.push({ sep: out.length ? parts[i - 1] || ' ' : '', text: parts[i].trim() });
  }
  return out;
}
const join = list => list.map((piece, index) => (index ? piece.sep : '') + piece.text).join('');

/**
 * Tira frases do fim até o campo caber em `max` caracteres e `maxLines`
 * linhas. Devolve o texto que fica e as frases que saem (na ordem).
 */
function trimToFit(value, max, maxLines, field) {
  let list = pieces(value);
  const moved = [];
  while (list.length > (max === 0 ? 0 : 1) && (chars(join(list)) > max || lineCount(join(list)) > maxLines)) moved.unshift(list.pop().text);
  const kept = join(list);
  if (chars(kept) > max * SINGLE_SENTENCE_SLACK) throw fail('Texto longo demais para o card.', field);
  return { kept, moved };
}

/**
 * Confere o card alterado pela conversa contra os limites do carrossel. Só os
 * campos que a conversa mudou são acomodados: o texto que a pessoa já tinha
 * não sai do card sem ela pedir. Título que não cabe é recusado; apoio e
 * corpo que passam perdem frases do fim, que vão para a legenda do post.
 */
export function fitSocialChatSlide(before, after, { index = 0, count = 1, config = {} } = {}) {
  const limits = socialTextLimits(config);
  const rules = socialChatCardRules(before, index, count, config);
  const changed = field => text(before?.[field]) !== text(after?.[field]);
  if (changed('title')) {
    const words = wordCount(after.title);
    const maxWords = rules.coverWords ? Math.min(rules.coverWords, limits.titleWords) : limits.titleWords;
    if (chars(after.title) > limits.title || words > maxWords) throw fail('Título longo demais para o card.');
  }
  const slide = { ...after };
  const overflow = [];
  const bodyMax = rules.body ? limits.bodyAfterImage : 0;
  for (const [field, max] of [['subtitle', limits.subtitle], ['bodyAfterImage', bodyMax]]) {
    if (!changed(field) || !text(slide[field]).trim()) continue;
    if (chars(slide[field]) <= max && lineCount(slide[field]) <= limits.maxLines) continue;
    const { kept, moved } = trimToFit(slide[field], max, limits.maxLines, field);
    slide[field] = kept;
    overflow.push(...moved);
  }
  // Apoio e corpo juntos: sai primeiro o corpo, depois o apoio (só o que mudou).
  const support = () => chars([slide.subtitle, slide.bodyAfterImage].map(text).filter(value => value.trim()).join(' '));
  for (const field of ['bodyAfterImage', 'subtitle']) {
    if (support() <= limits.support || !changed(field)) continue;
    const list = pieces(slide[field]);
    const moved = [];
    // O apoio fica com ao menos uma frase; o corpo pode sair inteiro.
    while (list.length > (field === 'subtitle' ? 1 : 0) && support() > limits.support) {
      moved.unshift(list.pop().text);
      slide[field] = join(list);
    }
    overflow.push(...moved);
  }
  if ((changed('subtitle') || changed('bodyAfterImage')) && support() > limits.support * SINGLE_SENTENCE_SLACK) throw fail('Texto longo demais para o card.', 'subtitle');
  return { slide, overflow: overflow.map(visibleSocialText).filter(Boolean) };
}

const blockType = slide => normalizePresentationBlocks(slide?.presentationBlocks)[0]?.type || 'none';

/**
 * O quadro entrou, saiu ou mudou de tipo num card do Livre social: recompõe
 * pelo diretor do Livre social. Card organizado à mão pede o sim da pessoa;
 * com o sim, as posições manuais saem. As cores e fontes do card ficam quando
 * o fundo continua o mesmo.
 */
export function socialChatRecompose(before, after, { force = false } = {}) {
  if (blockType(before) === blockType(after) || !isFreeSocialSlide(after)) return { slide: after, recomposed: false, needsConfirm: false };
  if (socialFreeSlideLocked(before) && !force) return { slide: after, recomposed: false, needsConfirm: true };
  const patch = socialFreeBlockPatch(after);
  const sameGround = patch.socialFreeDesign?.ground === after.socialFreeDesign?.ground;
  const keep = sameGround ? Object.fromEntries(['customBg', 'titleColor', 'subtitleColor', 'textColor', 'textFonts']
    .filter(key => after[key] !== undefined).map(key => [key, after[key]])) : {};
  return { slide: { ...after, ...patch, ...keep, ...(force ? { elementOffsets: {} } : {}) }, recomposed: true, needsConfirm: false };
}

/**
 * Acrescenta à legenda do post o texto que saiu dos cards, antes do bloco
 * final de hashtags. Trecho que a legenda já tem não se repete.
 */
export function appendToPostCaption(caption, additions = []) {
  const current = text(caption).trim();
  const fresh = [];
  for (const item of additions.map(value => text(value).trim()).filter(Boolean)) {
    if (!fold(current).includes(fold(item)) && !fresh.some(other => fold(other) === fold(item))) fresh.push(item);
  }
  if (!fresh.length) return text(caption);
  const block = fresh.join(' ');
  if (!current) return block;
  const paragraphs = current.split(/\n\s*\n/u);
  const last = paragraphs[paragraphs.length - 1];
  const hashtagsOnly = paragraphs.length > 1 && /^(?:#[\p{L}\p{N}_]+\s*)+$/u.test(last.trim());
  return hashtagsOnly
    ? [...paragraphs.slice(0, -1), block, last].join('\n\n')
    : `${current}\n\n${block}`;
}

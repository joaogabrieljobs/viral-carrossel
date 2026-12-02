/**
 * Editar por conversa: quando a conversa põe ou tira um quadro, o slide é
 * recomposto pela mesma função de composição do deck, com o texto, o quadro, a
 * mídia, as cores escolhidas e a família do slide preservados. Slide que a
 * pessoa organizou à mão não é recomposto sem o sim dela.
 */
import { getPresentationCompositionOverrides } from '../styles/presentation-presets.jsx';
import { hasBlocks, manuallyPositioned } from './presentation-composition.js';
import { FREE_PRESENTATION_PRESET_ID } from './presentation-families.js';
import { moveOverflowToSpeakerNotes, presentationTextLimitsFromSlides } from './editorial-review.js';

const blockType = slide => (hasBlocks(slide) ? slide.presentationBlocks[0]?.type : 'none');

/** O quadro entrou, saiu ou mudou de tipo. */
export function blockPresenceChanged(before, after) {
  return hasBlocks(before || {}) !== hasBlocks(after || {}) || blockType(before || {}) !== blockType(after || {});
}

function compose(before, after, ctx) {
  let slide = after;
  // Livre: a intenção do slide (design.block) é o que o diretor do Livre lê.
  if (after.presentationPresetId === FREE_PRESENTATION_PRESET_ID && after.presentationPlan?.design) {
    slide = { ...after, presentationPlan: { ...after.presentationPlan, design: { ...after.presentationPlan.design, block: blockType(after) } } };
  }
  const { presetId, stage = {}, index = 0, count = 1, previous = null, next = null, deckDesign = null } = ctx || {};
  const overrides = getPresentationCompositionOverrides(presetId, { slide, stage, index, count, previous, next, ...(deckDesign ? { deckDesign } : {}) });
  // A composição decide geometria; texto, quadro, mídia e escolhas do slide ficam.
  const keep = ['title', 'subtitle', 'bodyAfterImage', 'eyebrow', 'caption', 'presentationBlocks', 'bgImage', 'bgImageId', 'bgImageAssetId', 'imageQuery', 'presentationDesignFamily'];
  const kept = Object.fromEntries(keep.filter(key => Object.prototype.hasOwnProperty.call(slide, key)).map(key => [key, slide[key]]));
  return { ...slide, ...overrides, ...kept };
}

/** Recompõe quando o quadro muda; pede confirmação quando o slide foi organizado à mão. */
export function recomposeAfterBlockChange(before, after, ctx) {
  if (!blockPresenceChanged(before, after)) return { slide: after, recomposed: false, needsConfirm: false };
  if (manuallyPositioned(before)) return { slide: after, recomposed: false, needsConfirm: true };
  return { slide: compose(before, after, ctx), recomposed: true, needsConfirm: false };
}

/** O mesmo, ignorando a posição manual (depois do sim da pessoa). */
export function forceRecompose(before, after, ctx) {
  if (!blockPresenceChanged(before, after)) return { slide: after, recomposed: false, needsConfirm: false };
  return { slide: compose(before, after, ctx), recomposed: true, needsConfirm: false };
}

/**
 * Confere o slide recomposto contra os limites da composição nova: excesso de
 * apoio e corpo vai para as notas; título que não cabe é recusado.
 */
export function fitSlideToLimits(slide) {
  const limits = presentationTextLimitsFromSlides([slide])[0] || {};
  const titleMax = limits.title?.maxChars;
  if (titleMax > 0 && String(slide.title || '').trim().length > titleMax) {
    throw Object.assign(new Error('Título longo demais para o slide.'), { code: 'slide_chat_limits' });
  }
  const working = { ...slide, speakerNotes: String(slide.caption || '') };
  const moved = moveOverflowToSpeakerNotes([working], [limits]);
  const { speakerNotes, ...rest } = moved.slides[0];
  // Frase única que não dá para dividir e passa do limite (com a mesma folga
  // de 10% da geração): recusada, como o título.
  for (const field of ['subtitle', 'bodyAfterImage']) {
    const max = limits[field]?.maxChars;
    if (max > 0 && String(rest[field] || '').trim().length > max * 1.1) {
      throw Object.assign(new Error('Texto longo demais para o slide.'), { code: 'slide_chat_limits', field });
    }
  }
  if (!moved.fits.length) return { slide, moved: false };
  return { slide: { ...rest, caption: speakerNotes }, moved: true };
}

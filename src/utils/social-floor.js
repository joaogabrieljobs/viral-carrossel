/**
 * Piso visual do carrossel (pedido do João, 29/12/2026): nenhuma rota de
 * criação entrega card sem desenho, e o Livre só fica no Livre quando passa
 * na própria conferência. Quem reprova sai no preset base, com o mesmo texto.
 *
 * O piso é o que o diretor do Livre já mede: letra de 28 px ou mais em 1080,
 * contraste de 4,5:1, texto dentro da área segura e inteiro, sem três cards
 * seguidos iguais.
 */
import { socialFreeDeckViolations, socialFreeSlideLocked } from './social-free-design.js';
import { stripSocialFreeSlideFields } from './social-free-state.js';
import { restyleSocialSlides, usesSocialLibrary } from './social-visual-composition.js';

/** Defeito de desenho. Título longo na capa e fecho vazio são de texto: trocar o preset não resolve. */
const BLOCKING = new Set([
  'social_free_contrast', 'social_free_art_limit', 'social_free_rhythm_geometry',
  'social_free_safe_zone', 'social_free_reading_floor', 'social_free_text_overflow',
]);

export function socialFreeFloorFailures(slides, { formato } = {}) {
  return socialFreeDeckViolations(slides, { formato }).filter((v) => BLOCKING.has(v.code));
}

/**
 * Livre reprovado vira o preset base. Card com ajuste manual é da pessoa e
 * impede a troca: misturar dois desenhos no mesmo carrossel seria pior.
 */
export function enforceSocialFreeFloor(slides, { preset, brand = null, formato = 'carrossel', overrides = {}, narrative = 'editorial' } = {}) {
  const failures = Array.isArray(slides) ? socialFreeFloorFailures(slides, { formato }) : [];
  if (!failures.length || !usesSocialLibrary(preset) || slides.some(socialFreeSlideLocked)) {
    return { slides, failures, replaced: false };
  }
  return {
    slides: restyleSocialSlides(slides.map(stripSocialFreeSlideFields), { preset, brand, formato, overrides, narrative }),
    failures, replaced: true,
  };
}

/**
 * Cards montados fora da geração (texto importado, template pronto): os
 * `count` primeiros recebem o desenho do preset. Os demais não são tocados.
 */
export function composeImportedSlides(slides, { preset, brand = null, formato = 'carrossel', overrides = {}, count = slides?.length } = {}) {
  if (!Array.isArray(slides) || !usesSocialLibrary(preset)) return slides;
  const designed = restyleSocialSlides(slides, { preset, brand, formato, overrides });
  return slides.map((slide, i) => (i < count ? designed[i] : slide));
}

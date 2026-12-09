/**
 * Tratamento da foto do estilo × filtro escolhido no painel (relatório 09/12,
 * item 17).
 *
 * Alguns estilos tratam a foto (Tipográfico e Suíço são preto e branco). O
 * filtro "Neutro" do painel só limpava o ajuste manual e o render devolvia o
 * tratamento do estilo: o rótulo dizia "Sem filtro" e a foto seguia P&B.
 *
 * - "Neutro" grava a cor original: `presentationPhotoTreatment: 'none'` (ou
 *   `socialPhotoTreatment` no carrossel da biblioteca v4) e limpa o ajuste.
 * - "Do estilo" volta ao tratamento do estilo e limpa o ajuste.
 * - Projeto salvo continua com o visual de antes até a pessoa escolher.
 */
import { familyPhotoFilter } from './presentation-families.js';
import { FREE_PHOTO_TREATMENT } from './free-design.js';
import { SOCIAL_FAMILIES } from './social-families.js';
import { presentationAdjustIsNeutral } from '../components/card/FullscreenViewer.jsx';

export const PHOTO_TREATMENT_NONE = 'none';
const SAFE_FILTER = /^((grayscale|sepia|saturate|contrast|brightness)\(\d*\.?\d+\)\s*)+$/;

const isSocialLibrary = slide => Number(slide?.socialCompositionVersion) >= 4;

/** Campo que guarda o tratamento da foto neste slide. */
export function photoTreatmentField(slide) {
  return isSocialLibrary(slide) ? 'socialPhotoTreatment' : 'presentationPhotoTreatment';
}

/** Tratamento que o estilo dá à foto deste slide ('' quando o estilo não trata a foto). */
export function slideStyleTreatment(slide) {
  const stored = String(slide?.[photoTreatmentField(slide)] || '').trim();
  if (stored && stored !== PHOTO_TREATMENT_NONE && SAFE_FILTER.test(stored)) return stored;
  if (isSocialLibrary(slide)) return SOCIAL_FAMILIES[slide.socialFamily]?.photo?.filter || '';
  if (slide?.presentationArtDirectionVersion !== 2) return '';
  if (slide.presentationFreeDesign) return FREE_PHOTO_TREATMENT;
  return slide.presentationDesignFamily ? familyPhotoFilter(slide.presentationDesignFamily) : '';
}

/** Patch do botão de filtro: 'neutro' (cor original), 'estilo' ou um ajuste pronto (`vals`). */
export function photoFilterPresetPatch(slide, id, vals = null) {
  const field = photoTreatmentField(slide);
  if (id === 'neutro') return { presentationImgAdjust: undefined, [field]: PHOTO_TREATMENT_NONE };
  if (id === 'estilo') return { presentationImgAdjust: undefined, [field]: slideStyleTreatment(slide) };
  return { presentationImgAdjust: { ...(vals || {}) } };
}

/**
 * Botão marcado quando não há ajuste manual: 'estilo' se o estilo trata a foto
 * e a pessoa não escolheu a cor original; senão 'neutro'. Com ajuste manual,
 * null (o painel compara com os ajustes prontos).
 */
export function activePhotoFilterPreset(slide) {
  if (!presentationAdjustIsNeutral(slide?.presentationImgAdjust)) return null;
  const stored = String(slide?.[photoTreatmentField(slide)] || '').trim();
  if (stored === PHOTO_TREATMENT_NONE) return 'neutro';
  return slideStyleTreatment(slide) ? 'estilo' : 'neutro';
}

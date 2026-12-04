/**
 * Projeto aberto pela criação e ainda sem nada da pessoa nem da geração.
 * Teste real 03/12: uma criação que falhou deixava na biblioteca um projeto
 * com o card inicial vazio. A logo aplicada ao card não conta como conteúdo.
 */
import { projectHasCarouselContent } from './context-status.js';

const hasMedia = slide => !!(slide?.bgImage || slide?.bgImageId || slide?.bgImageAssetId || slide?.videoId);
const hasBlocks = slide => Array.isArray(slide?.presentationBlocks) && slide.presentationBlocks.length > 0;

export function isEmptyCreationProject(doc) {
  if (!doc || typeof doc !== 'object') return false;
  // Roteiro esperando revisão é trabalho da criação: o projeto fica.
  if (doc.presentationPlanReview) return false;
  const slides = Array.isArray(doc.slides) ? doc.slides : [];
  if (slides.some(slide => hasMedia(slide) || hasBlocks(slide))) return false;
  const withoutLogo = slides.map(slide => {
    if (!slide || typeof slide !== 'object') return slide;
    const { logoImageId: _logo, ...rest } = slide;
    return rest;
  });
  return !projectHasCarouselContent(withoutLogo);
}

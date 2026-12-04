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
  // Revisão independente (03/12): material colado (inclusive "Já tenho o
  // roteiro"), contexto, pedido rápido, referências e logo do kit são trabalho
  // da pessoa. Com qualquer um deles o projeto fica, para tentar de novo.
  const filled = value => typeof value === 'string' && value.trim().length > 0;
  if (filled(doc.material) || filled(doc.contextMd) || filled(doc.quickPromptDraft)) return false;
  const kit = doc.styleKit && typeof doc.styleKit === 'object' ? doc.styleKit : null;
  if (kit && ((Array.isArray(kit.refImages) && kit.refImages.length) || kit.logo)) return false;
  const slides = Array.isArray(doc.slides) ? doc.slides : [];
  if (slides.some(slide => hasMedia(slide) || hasBlocks(slide))) return false;
  const withoutLogo = slides.map(slide => {
    if (!slide || typeof slide !== 'object') return slide;
    const { logoImageId: _logo, ...rest } = slide;
    return rest;
  });
  return !projectHasCarouselContent(withoutLogo);
}

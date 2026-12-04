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
  // Revisão independente (03/12): texto de apoio colado (inclusive o roteiro
  // de "Já tenho o roteiro"), links e fontes, contexto do projeto,
  // referências e logo do kit são trabalho da pessoa: com qualquer um deles o
  // projeto fica, para tentar de novo. O tema de uma linha (quickPromptDraft)
  // e o contexto que vem da marca não seguram o projeto.
  const filled = value => typeof value === 'string' && value.trim().length > 0;
  const material = doc.material && typeof doc.material === 'object' ? doc.material : { content: doc.material };
  if (filled(material.content) || filled(material.sources) || filled(doc.contextMd)) return false;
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

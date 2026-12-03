// Revisão do roteiro pela pessoa: lógica pura (sem React, sem I/O).
// O draft é uma visão enxuta do roteiro; cena, design e evidências ficam no
// roteiro original e voltam ao slide de mesma `key` em applyPlanReview.

export const PLAN_REVIEW_LIMITS = { question: 180, keyMessage: 400, thesis: 180, minSlides: 5 };
// Roteiro do carrossel (03/12): mesmo editor, com a ideia de cada card no lugar
// de pergunta e mensagem. Mínimo de 3 cards: capa, um card do meio e fecho.
export const CAROUSEL_PLAN_REVIEW_MIN_CARDS = 3;
export const CAROUSEL_PLAN_KIND = 'carousel_plan';

/** Roteiro de carrossel (plano gravado) ou o draft dele. */
export const isCarouselPlanReview = value => value?.kind === CAROUSEL_PLAN_KIND || value?.kind === 'carousel';
/** Mínimo de posições do roteiro revisado: 5 slides na apresentação, 3 cards no carrossel. */
export const planReviewMinSlides = value => (isCarouselPlanReview(value) ? CAROUSEL_PLAN_REVIEW_MIN_CARDS : PLAN_REVIEW_LIMITS.minSlides);

// Mesma regra do clip de coercePresentationPlanShape.
const clip = (text, limit) => {
  const str = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (str.length <= limit) return str;
  const cut = str.slice(0, limit);
  return (cut.lastIndexOf(' ') > limit * 0.6 ? cut.slice(0, cut.lastIndexOf(' ')) : cut).trim();
};

const invalid = message => Object.assign(new Error(message), { code: 'plan_review_invalid' });

const slidesOf = plan => (Array.isArray(plan?.slides) ? plan.slides : []);

export function planReviewDraft(plan) {
  if (isCarouselPlanReview(plan)) {
    return {
      kind: 'carousel',
      thesis: String(plan?.thesis ?? ''),
      // `role` só mostra o papel do card na tela; o papel gravado é o do roteiro original.
      slides: slidesOf(plan).map(slide => ({
        key: String(slide.index),
        role: String(slide.role ?? ''),
        question: '',
        keyMessage: String(slide.keyMessage ?? '')
      }))
    };
  }
  return {
    thesis: String(plan?.thesis ?? ''),
    slides: slidesOf(plan).map(slide => ({
      key: String(slide.index),
      question: String(slide.question ?? ''),
      keyMessage: String(slide.keyMessage ?? '')
    }))
  };
}

const positionOf = (draft, key) => draft.slides.findIndex(slide => slide.key === key);

// Capa é a primeira posição e fecho a última: nenhum dos dois se move nem troca.
export function canMovePlanSlide(draft, key, direction) {
  const at = positionOf(draft, key);
  if (at < 1 || at > draft.slides.length - 2) return false;
  const target = at + direction;
  return (direction === -1 || direction === 1) && target >= 1 && target <= draft.slides.length - 2;
}

export function canRemovePlanSlide(draft, key) {
  const at = positionOf(draft, key);
  return at >= 1 && at <= draft.slides.length - 2 && draft.slides.length > planReviewMinSlides(draft);
}

export function movePlanSlide(draft, key, direction) {
  if (!canMovePlanSlide(draft, key, direction)) return draft;
  const at = positionOf(draft, key);
  const slides = [...draft.slides];
  [slides[at], slides[at + direction]] = [slides[at + direction], slides[at]];
  return { ...draft, slides };
}

export function removePlanSlide(draft, key) {
  if (!canRemovePlanSlide(draft, key)) return draft;
  return { ...draft, slides: draft.slides.filter(slide => slide.key !== key) };
}

// Posição (a partir de zero) do primeiro slide sem pergunta ou sem mensagem; -1 quando
// todos estão preenchidos. A tela usa para avisar antes de escrever; applyPlanReview recusa o mesmo caso.
export function planReviewIncompleteSlide(draft) {
  // Carrossel: só a ideia do card é obrigatória (não há pergunta por card).
  const carousel = isCarouselPlanReview(draft);
  return (Array.isArray(draft?.slides) ? draft.slides : [])
    .findIndex(slide => (!carousel && !String(slide?.question ?? '').trim()) || !String(slide?.keyMessage ?? '').trim());
}

export function applyPlanReview(originalPlan, draft) {
  const original = slidesOf(originalPlan);
  const byKey = new Map(original.map(slide => [String(slide.index), slide]));
  const slides = Array.isArray(draft?.slides) ? draft.slides : [];
  const carousel = isCarouselPlanReview(originalPlan);
  const unit = carousel ? 'card' : 'slide';
  const minSlides = planReviewMinSlides(originalPlan);
  if (slides.length < minSlides) throw invalid(`Roteiro com menos de ${minSlides} ${unit}s.`);
  const seen = new Set();
  for (const item of slides) {
    if (!byKey.has(item?.key)) throw invalid(`${carousel ? 'Card' : 'Slide'} desconhecido no roteiro revisado.`);
    if (seen.has(item.key)) throw invalid(`${carousel ? 'Card' : 'Slide'} repetido no roteiro revisado.`);
    seen.add(item.key);
  }
  if (slides[0].key !== String(original[0].index) || slides[slides.length - 1].key !== String(original[original.length - 1].index)) {
    throw invalid('Capa e fecho precisam ficar no lugar.');
  }

  const edited = [];
  const note = (next, before) => { if (next !== before) edited.push(next); };

  const thesis = clip(draft.thesis, PLAN_REVIEW_LIMITS.thesis) || clip(originalPlan.thesis, PLAN_REVIEW_LIMITS.thesis);
  note(thesis, clip(originalPlan.thesis, PLAN_REVIEW_LIMITS.thesis));

  const finalSlides = slides.map((item, i) => {
    const base = byKey.get(item.key);
    // Carrossel: o card não tem pergunta; fica a do roteiro original (vazia).
    const question = carousel ? clip(base.question, PLAN_REVIEW_LIMITS.question) : clip(item.question, PLAN_REVIEW_LIMITS.question);
    const keyMessage = clip(item.keyMessage, PLAN_REVIEW_LIMITS.keyMessage);
    if (carousel && !keyMessage) throw invalid('A ideia do card não pode ficar vazia.');
    if (!carousel && (!question || !keyMessage)) throw invalid('Pergunta e mensagem não podem ficar vazias.');
    note(question, clip(base.question, PLAN_REVIEW_LIMITS.question));
    note(keyMessage, clip(base.keyMessage, PLAN_REVIEW_LIMITS.keyMessage));
    // Quadro pela quantidade de itens (01/12): a contagem foi declarada para a
    // mensagem proposta. Editada a pergunta ou a mensagem, ela deixa de valer;
    // o quadro escolhido continua.
    const rewritten = question !== clip(base.question, PLAN_REVIEW_LIMITS.question) || keyMessage !== clip(base.keyMessage, PLAN_REVIEW_LIMITS.keyMessage);
    const design = rewritten && base.design && typeof base.design === 'object' && base.design.items ? { ...base.design, items: 0 } : base.design;
    return { ...base, index: i + 1, question, keyMessage, ...(design !== base.design ? { design } : {}) };
  });

  const reordered = slides.length !== original.length || slides.some((item, i) => item.key !== String(original[i].index));
  const editedText = edited.join('\n');
  return {
    plan: { ...originalPlan, thesis, slides: finalSlides },
    editedText,
    changed: reordered || edited.length > 0
  };
}

/**
 * Quadro pela quantidade de itens (01/12): as trocas de quadro do roteiro
 * proposto, com a posição de cada uma no roteiro revisado (reordenado ou com
 * slides excluídos). Troca de slide excluído sai da lista.
 */
export function remapPlanBlockFits(fits, originalPlan, draft) {
  const original = slidesOf(originalPlan);
  const keys = (Array.isArray(draft?.slides) ? draft.slides : []).map(item => item?.key);
  return (Array.isArray(fits) ? fits : []).flatMap(fit => {
    const key = original[fit?.slideIndex] ? String(original[fit.slideIndex].index) : null;
    const slideIndex = key === null ? -1 : keys.indexOf(key);
    return slideIndex < 0 ? [] : [{ ...fit, slideIndex }];
  });
}

export function planReviewSource(editedText) {
  const text = String(editedText ?? '').trim();
  return text ? { id: 'roteiro_revisado', title: 'Roteiro revisado pela pessoa', text } : null;
}

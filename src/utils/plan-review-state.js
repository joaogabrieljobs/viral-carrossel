// Estado do roteiro à espera de revisão, gravado no projeto (doc.presentationPlanReview).
// Tudo aqui é JSON puro: o registro sincroniza com a nuvem e volta após recarregar
// ou em outro aparelho. Lógica pura, sem React e sem I/O.
import { isCarouselPlanReview, planReviewDraft, planReviewMinSlides } from './plan-review.js';
import { isFreePresentationPreset } from './free-design.js';
import { projectHasCarouselContent } from './context-status.js';

export const PLAN_REVIEW_STATUSES = ['awaiting', 'writing'];
export const PLAN_REVIEW_SOURCE_LIMITS = { perSource: 60000, total: 250000 };

// Passa por JSON: some função, `undefined` e referência circular não entram no registro.
const jsonClean = (value, fallback) => {
  if (value === undefined) return fallback;
  try {
    const out = JSON.parse(JSON.stringify(value));
    return out === undefined ? fallback : out;
  } catch {
    return fallback;
  }
};

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const text = value => (typeof value === 'string' ? value : value == null ? '' : String(value));

// Guarda só id, título e texto (sem chunks). Corta cada texto e depois o total corrido.
function trimSources(sources) {
  let left = PLAN_REVIEW_SOURCE_LIMITS.total;
  const out = [];
  for (const source of Array.isArray(sources) ? sources : []) {
    if (!source || typeof source !== 'object') continue;
    if (left <= 0) break;
    const body = text(source.text).slice(0, Math.min(PLAN_REVIEW_SOURCE_LIMITS.perSource, left));
    left -= body.length;
    out.push({ id: text(source.id), title: text(source.title), text: body });
  }
  return out;
}

function normalizeDraft(raw, originalPlan) {
  const valid = isObject(raw) && Array.isArray(raw.slides) && raw.slides.every(isObject);
  if (!valid) return planReviewDraft(originalPlan);
  // Carrossel: o tipo vem do roteiro gravado; o papel de cada card só aparece na tela.
  if (isCarouselPlanReview(originalPlan)) {
    return {
      kind: 'carousel',
      thesis: text(raw.thesis),
      slides: raw.slides.map(slide => ({
        key: text(slide.key),
        role: text(slide.role),
        question: '',
        keyMessage: text(slide.keyMessage)
      }))
    };
  }
  return {
    thesis: text(raw.thesis),
    slides: raw.slides.map(slide => ({
      key: text(slide.key),
      question: text(slide.question),
      keyMessage: text(slide.keyMessage)
    }))
  };
}

function normalizeContext(raw) {
  const ctx = isObject(raw) ? raw : {};
  const list = value => (Array.isArray(value) ? jsonClean(value, []) : []);
  return {
    generation: isObject(ctx.generation) ? jsonClean(ctx.generation, {}) : {},
    sources: trimSources(ctx.sources),
    referenceVisualRecord: jsonClean(ctx.referenceVisualRecord, null),
    planningBrief: jsonClean(ctx.planningBrief, ''),
    userInstructions: jsonClean(ctx.userInstructions, ''),
    kitColors: list(ctx.kitColors),
    referenceColors: list(ctx.referenceColors),
    kitReferenceWithoutText: ctx.kitReferenceWithoutText === true,
    // Quadro pela quantidade de itens: troca feita no roteiro, levada até a escrita.
    ...(list(ctx.planBlockFits).length ? { planBlockFits: list(ctx.planBlockFits) } : {})
  };
}

// Devolve o registro limpo ou null quando a forma não serve (a tela então ignora o resto).
export function normalizePlanReviewRecord(raw) {
  if (!isObject(raw) || !PLAN_REVIEW_STATUSES.includes(raw.status)) return null;
  if (!isObject(raw.originalPlan) || !Array.isArray(raw.originalPlan.slides)
    || raw.originalPlan.slides.length < planReviewMinSlides(raw.originalPlan)) return null;
  const originalPlan = jsonClean(raw.originalPlan, null);
  if (!originalPlan) return null;
  return {
    status: raw.status,
    version: 1,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
    originalPlan,
    draft: normalizeDraft(raw.draft, originalPlan),
    context: normalizeContext(raw.context)
  };
}

export function planReviewRecord({
  plan, generation, sources, referenceVisualRecord, planningBrief, userInstructions,
  kitColors, referenceColors, kitReferenceWithoutText, planBlockFits = []
}) {
  return normalizePlanReviewRecord({
    status: 'awaiting',
    version: 1,
    createdAt: new Date().toISOString(),
    originalPlan: plan,
    draft: planReviewDraft(plan),
    context: {
      generation, sources, referenceVisualRecord, planningBrief, userInstructions,
      kitColors, referenceColors, kitReferenceWithoutText, planBlockFits
    }
  });
}

export function withPlanReviewDraft(record, draft) {
  if (!record) return record;
  return { ...record, draft: normalizeDraft(draft, record.originalPlan) };
}

export function withPlanReviewStatus(record, status) {
  if (!record || !PLAN_REVIEW_STATUSES.includes(status)) return record;
  return { ...record, status };
}

// Roteiro a retomar quando a pessoa abre o projeto. Só existe retomada em projeto
// ainda sem slides com conteúdo: com slides, o projeto abre no editor e o registro
// que tenha sobrado por baixo não devolve ninguém ao assistente. `writing` gravado
// sem geração em curso é escrita interrompida (aba fechada) e volta a esperar.
export function planReviewToResume(doc, { hasContent = false } = {}) {
  if (hasContent) return null;
  const record = normalizePlanReviewRecord(doc?.presentationPlanReview);
  return record ? withPlanReviewStatus(record, 'awaiting') : null;
}

// Selo "Roteiro para revisar" da biblioteca: a mesma regra da retomada ao abrir o
// projeto (roteiro esperando ou em escrita, e nenhum slide com conteúdo). O
// resultado fica guardado por documento, porque a lista é redesenhada muitas vezes.
const awaitingByDoc = new WeakMap();
export function projectAwaitsPlanReview(doc) {
  if (!isObject(doc) || !doc.presentationPlanReview) return false;
  if (!awaitingByDoc.has(doc)) {
    awaitingByDoc.set(doc, !!planReviewToResume(doc, { hasContent: projectHasCarouselContent(doc.slides) }));
  }
  return awaitingByDoc.get(doc);
}

/**
 * Fontes da escrita do roteiro revisado: as gravadas com o roteiro, com o
 * pedido ('request') remontado das escolhas atuais (reteste 37ef9da, N6).
 * Material e tema mudados invalidam o roteiro; tom e marca só trocam o pedido.
 */
export function reviewedPlanSources(sources, planningBrief) {
  const list = (Array.isArray(sources) ? sources : []).filter(Boolean);
  const text = String(planningBrief || '');
  const hasRequest = list.some(source => source.id === 'request');
  const next = list.map(source => (source.id === 'request' ? { ...source, text } : source));
  return hasRequest || !text ? next : [{ id: 'request', title: 'Pedido atual e marca', kind: 'brief', text }, ...next];
}

const same = value => String(value ?? '').trim();

/**
 * Produto do roteiro gravado: o mesmo campo (doc.presentationPlanReview) guarda
 * o roteiro da apresentação e, desde 03/12, o do carrossel (originalPlan.kind
 * 'carousel_plan'). O nome do campo ficou o mesmo para a sincronização.
 */
export function planReviewProductKind(record) {
  return isCarouselPlanReview(record?.originalPlan) ? 'carrossel' : 'apresentacao';
}

// Só o que muda o roteiro invalida: tema, quantidade, caminho, Livre x fixo e o material.
// Tom, marca e cores não mexem na pergunta de cada página.
export function planReviewInvalidatedBy(record, nextGeneration, nextMaterial, prevMaterial) {
  const prev = record?.context?.generation || {};
  const next = nextGeneration || {};
  // Quantidade ausente dos dois lados é a mesma escolha (NaN nunca é igual a NaN).
  const countOf = value => (Number.isFinite(Number(value)) ? Number(value) : null);
  if (countOf(next.count) !== countOf(prev.count)) return true;
  if (same(next.topic) !== same(prev.topic)) return true;
  if (same(next.presentationPath) !== same(prev.presentationPath)) return true;
  if (isFreePresentationPreset(next.visualPreset) !== isFreePresentationPreset(prev.visualPreset)) return true;
  // Já tenho o roteiro não passa pela revisão do roteiro: escolhê-lo descarta o que esperava.
  if ((next.scriptMode === 'own') !== (prev.scriptMode === 'own')) return true;
  // Carrossel: a narrativa (modo, pacote e objetivo) muda a sequência de cards.
  if (planReviewProductKind(record) === 'carrossel'
    && ['mode', 'creativePreset', 'contentObjective'].some(field => same(next[field]) !== same(prev[field]))) return true;
  return ['content', 'sources', 'context'].some(field => same(nextMaterial?.[field]) !== same(prevMaterial?.[field]));
}

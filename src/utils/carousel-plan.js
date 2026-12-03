// Roteiro do carrossel (03/12): a etapa opcional "revisar o roteiro antes" do
// modo carrossel. Uma chamada de IA propõe a sequência de cards (papel e ideia
// de cada um); a pessoa revisa no mesmo editor da apresentação; a redação de
// sempre roda depois, presa à ordem, à quantidade e às ideias aprovadas.
// Lógica pura (sem React); a chamada de IA chega por parâmetro.
import { isGenerationCancelled, throwIfGenerationCancelled } from './generation-control.js';
import { CAROUSEL_PLAN_KIND, CAROUSEL_PLAN_REVIEW_MIN_CARDS, PLAN_REVIEW_LIMITS } from './plan-review.js';

export const CAROUSEL_PLAN_VERSION = 1;
export const CAROUSEL_PLAN_MIN_CARDS = CAROUSEL_PLAN_REVIEW_MIN_CARDS;
export const CAROUSEL_PLAN_MAX_GAPS = 4;
// Capa (gancho) abre, fecho (CTA) fecha; no meio, desenvolvimento, prova e virada.
export const CAROUSEL_PLAN_ROLES = Object.freeze(['cover', 'development', 'proof', 'turn', 'closing']);
export const CAROUSEL_PLAN_ROLE_LABELS = Object.freeze({
  cover: 'Capa', development: 'Desenvolvimento', proof: 'Prova', turn: 'Virada', closing: 'Fecho',
});
// Papel visual no vocabulário da apresentação (PRESENTATION_VISUAL_ROLES), para
// quem lê o roteiro depois (diretor criativo): capa, fecho e conteúdo.
const VISUAL_ROLE = { cover: 'cover', closing: 'closing', development: 'content', proof: 'content', turn: 'content' };

export const CAROUSEL_PLAN_SYSTEM_PROMPT = 'Você é o roteirista de carrossel do Moont. Sua única entrega é o roteiro JSON da sequência de cards pedida: o papel e a ideia central de cada card, sem escrever os cards. Use só fatos do pedido e do material; não invente números, nomes, preços, prazos, resultados nem casos.';

const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
// Mesma regra de corte do roteiro da apresentação (plan-review.js).
const clip = (value, limit) => {
  const str = clean(value);
  if (str.length <= limit) return str;
  const cut = str.slice(0, limit);
  return (cut.lastIndexOf(' ') > limit * 0.6 ? cut.slice(0, cut.lastIndexOf(' ')) : cut).trim();
};
const invalid = (message, extra = {}) => Object.assign(new Error(message), { code: 'carousel_plan_invalid', stage: 'carousel_plan', ...extra });

/** Pedido do roteiro: o mesmo contexto da redação, sem o contrato dos cards. */
export function buildCarouselPlanPrompt(promptBody, { count, factualBlock = '' } = {}) {
  const total = Number(count) || 0;
  return `${String(promptBody || '').trim()}
${factualBlock ? `\n${factualBlock}\n` : ''}
ETAPA DE ROTEIRO — NÃO ESCREVA OS CARDS AGORA.
Planeje a sequência dos ${total} cards deste carrossel a partir do pedido e do material acima. A pessoa vai revisar este roteiro (reordenar, excluir, reescrever ideias) antes de o texto ser escrito.
- Exatamente ${total} cards, em ordem de leitura.
- role de cada card: "cover" (capa e gancho; sempre o card 1), "development" (desenvolve uma parte do assunto), "proof" (dado, exemplo ou caso que está no material), "turn" (virada: contraste, erro comum ou mudança de perspectiva), "closing" (fecho e chamada para ação; sempre o último card).
- idea: a ideia central do card em 1 ou 2 frases curtas (até ${PLAN_REVIEW_LIMITS.keyMessage} caracteres), escrita para a pessoa revisar. Não é o texto final do card. Cada card avança a sequência; nada de dois cards com a mesma ideia.
- Use só fatos do pedido e do material. Sem número, nome, preço, prazo, resultado ou caso ausente. Um card "proof" só existe quando o material traz a prova; sem prova, use "development".
- thesis: a ideia central do carrossel em uma frase (até ${PLAN_REVIEW_LIMITS.thesis} caracteres).
- gaps: até ${CAROUSEL_PLAN_MAX_GAPS} informações que este carrossel pediria e o material não traz (lista vazia quando não faltar nada). Não preencha lacuna com suposição.
JSON exato a retornar (sem mais nada):
{"thesis":"ideia central do carrossel","cards":[{"role":"cover","idea":"ideia do card 1"},{"role":"development","idea":"ideia do card 2"},{"role":"closing","idea":"ideia do último card"}],"gaps":[]}`;
}

const rawCards = raw => {
  const value = raw && typeof raw === 'object' ? raw : {};
  const list = Array.isArray(value.cards) ? value.cards : Array.isArray(value.slides) ? value.slides : [];
  return list.filter(card => card && typeof card === 'object');
};

/**
 * Roteiro limpo, na forma gravada no projeto. Capa no card 1 e fecho no último,
 * sempre; papel desconhecido ou capa/fecho no meio viram desenvolvimento. Card
 * sem ideia sai. Mais cards que o pedido: ficam os primeiros e o fecho.
 */
export function normalizeCarouselPlan(raw, { count } = {}) {
  const total = Number(count) || 0;
  let cards = rawCards(raw)
    .map(card => ({ role: clean(card.role).toLowerCase(), keyMessage: clip(card.idea ?? card.keyMessage, PLAN_REVIEW_LIMITS.keyMessage) }))
    .filter(card => card.keyMessage);
  if (total > 0 && cards.length > total) cards = [...cards.slice(0, total - 1), cards.at(-1)];
  const slides = cards.map((card, index) => {
    const role = index === 0 ? 'cover' : index === cards.length - 1 ? 'closing'
      : CAROUSEL_PLAN_ROLES.includes(card.role) && !['cover', 'closing'].includes(card.role) ? card.role : 'development';
    return { index: index + 1, role, visualRole: VISUAL_ROLE[role], question: '', keyMessage: card.keyMessage };
  });
  const gaps = (Array.isArray(raw?.gaps) ? raw.gaps : [])
    .map(gap => clip(gap, 240)).filter(Boolean).slice(0, CAROUSEL_PLAN_MAX_GAPS);
  return {
    kind: CAROUSEL_PLAN_KIND,
    version: CAROUSEL_PLAN_VERSION,
    thesis: clip(raw?.thesis, PLAN_REVIEW_LIMITS.thesis),
    slides,
    gaps,
  };
}

/**
 * Faz o roteiro do carrossel. Uma chamada (teto de saída comum, conta 1 pedido
 * de texto); uma segunda só quando o roteiro volta com menos cards que o pedido,
 * como o reparo do roteiro da apresentação. Nunca escreve os cards.
 */
export async function generateCarouselPlan({ prompt, count, aiOptions = {} }, callAI) {
  const total = Number(count) || 0;
  if (total < CAROUSEL_PLAN_MIN_CARDS) throw invalid(`O roteiro revisado precisa de pelo menos ${CAROUSEL_PLAN_MIN_CARDS} cards.`);
  const { maxTokens: _ignored, ...rest } = aiOptions || {};
  const options = {
    ...rest,
    json: true,
    thinking: 'disabled',
    systemPrompt: CAROUSEL_PLAN_SYSTEM_PROMPT,
    // Abaixo de 8192: o pedido conta 1 na cota diária de texto (api/ai/compatible.js).
    maxTokens: Math.min(8192, 1536 + total * 256),
  };
  let plan = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    throwIfGenerationCancelled(aiOptions?.signal);
    const ask = attempt === 0 ? prompt
      : `${prompt}\n\nCORREÇÃO: o roteiro anterior trouxe ${plan?.slides?.length || 0} cards com ideia. Devolva exatamente ${total} cards, cada um com role e idea preenchidos.`;
    let raw;
    try {
      raw = await callAI(ask, options);
    } catch (error) {
      if (isGenerationCancelled(error) || aiOptions?.signal?.aborted) throw error;
      throw Object.assign(error instanceof Error ? error : new Error(String(error)), { stage: error?.stage || 'carousel_plan' });
    }
    throwIfGenerationCancelled(aiOptions?.signal);
    plan = normalizeCarouselPlan(raw, { count: total });
    if (plan.slides.length === total) return { plan };
  }
  throw invalid(`O roteiro veio com ${plan?.slides?.length || 0} de ${total} cards. Tente criar o roteiro de novo.`);
}

/**
 * Bloco do roteiro aprovado no pedido da redação. A ideia orienta o card; o
 * texto escrito pela pessoa no roteiro vale como fonte (entra também na fonte
 * factual da geração). Prevalece sobre a sequência do modo narrativo.
 */
export function buildApprovedCarouselPlanBlock(plan) {
  const slides = Array.isArray(plan?.slides) ? plan.slides : [];
  if (!slides.length) return '';
  const cards = slides.map((slide, index) => ({
    card: index + 1,
    papel: CAROUSEL_PLAN_ROLE_LABELS[slide.role] || CAROUSEL_PLAN_ROLE_LABELS.development,
    ideia: clean(slide.keyMessage),
  }));
  const thesis = clean(plan?.thesis);
  return `
ROTEIRO APROVADO PELA PESSOA — PRIORIDADE MÁXIMA DO PEDIDO ATUAL:
- Gere exatamente ${slides.length} cards, nesta ordem. O CARD N cumpre o papel e desenvolve a ideia do item N. Não funda, troque, antecipe, omita nem crie cards extras.
- A ideia orienta o conteúdo do card; escreva o card para o público final, com título, apoio e corpo de sempre. Não copie "papel" nem "ideia" como rótulo.
- Fatos, números e nomes escritos no roteiro pela pessoa valem como fonte. Não acrescente dado que nem o roteiro nem o material trazem.
- Se um modo narrativo, pacote ou estilo sugerir outra sequência, este roteiro prevalece.
${thesis ? `IDEIA CENTRAL DO CARROSSEL: ${thesis}\n` : ''}CARDS DO ROTEIRO APROVADO: ${JSON.stringify(cards)}
`;
}

/** Texto que a pessoa mudou no roteiro, como fonte factual da redação. */
export function carouselPlanFactualSource(editedText) {
  const text = String(editedText ?? '').trim();
  return text ? `Roteiro revisado pela pessoa (fatos e números escritos por ela):\n${text}` : '';
}

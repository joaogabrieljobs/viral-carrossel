/**
 * Quantidade de imagens do carrossel (03/12/2026). Antes era tudo ou nada:
 * com "Gerar texto e imagens", todo card com cena pedia uma imagem. A
 * apresentação já tinha a escolha (presentation-image-density.js); o
 * carrossel ganha a sua, com regra própria decidida em código:
 *
 * - `all` (padrão, "Em todos os cards"): o comportamento de antes, sem mudança.
 * - `most` ("Na maioria dos cards"): até n − ⌊n/3⌋ imagens. Capa sempre; fecho;
 *   depois os cards de cena ou exemplo e, se sobrar, os de lista, etapas,
 *   ícones ou citação. Tabela, gráfico, métricas e número grande ficam sem foto.
 * - `auto` ("Só onde ajudam"): até 2 + ⌊(n − 2)/3⌋ imagens. Capa, fecho e só
 *   cards de cena ou exemplo; lista, etapas, ícones, citação e dados sem foto.
 *
 * Card que fica sem imagem perde o pedido (imageQuery, scene) e, no Livre
 * social, passa a `photo: none`: a composição escolhe o desenho sem foto. No
 * Livre, a arte de fundo do deck (que a composição dá ao card sem foto e sem
 * quadro) ocupa uma vaga do teto. O
 * código nunca inventa cena para o miolo; só a capa ganha uma cena de
 * rascunho quando a IA a deixou sem foto. O teto é o número que o assistente
 * mostra em créditos ("até N créditos de imagem").
 */
import { normalizePresentationBlocks } from './presentation-quality.js';
import { textListItems } from './social-sequence.js';

export const CAROUSEL_IMAGE_DENSITIES = Object.freeze(['all', 'most', 'auto']);
export const DEFAULT_CAROUSEL_IMAGE_DENSITY = 'all';
export const CAROUSEL_IMAGE_DENSITY_LABELS = Object.freeze({ all: 'em todos os cards', most: 'na maioria dos cards', auto: 'só onde ajudam' });

export function normalizeCarouselImageDensity(value) {
  return CAROUSEL_IMAGE_DENSITIES.includes(value) ? value : DEFAULT_CAROUSEL_IMAGE_DENSITY;
}

/** Teto de imagens de cards para `count` cards: é o número de créditos do assistente. */
export function carouselImageBudget(density, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const d = normalizeCarouselImageDensity(density);
  if (d === 'all' || n <= 2) return n;
  if (d === 'most') return n - Math.floor(n / 3);
  return Math.min(n, 2 + Math.floor((n - 2) / 3));
}

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const clip = (value, limit) => String(value ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, limit).trim();
const DATA_BLOCKS = new Set(['comparison', 'metrics', 'bignumber']);
const STRUCTURED_BLOCKS = new Set(['steps', 'icons', 'quote', 'list']);

function designOf(slide) {
  return isObject(slide?.design) ? slide.design : isObject(slide?.socialFreeDesign) ? slide.socialFreeDesign : null;
}

/**
 * Papel do card para a regra: `cover`, `closing`, `data` (tabela, gráfico,
 * métricas, número grande), `art` (fundo de arte do Livre, sempre sem foto),
 * `list` (etapas, ícones, citação ou 3+ itens em linha) ou `scene`.
 */
export function carouselImageRole(slide, index, count) {
  if (index === 0) return 'cover';
  if (count > 1 && index === count - 1) return 'closing';
  const design = designOf(slide);
  if (design?.ground === 'art') return 'art';
  const blocks = normalizePresentationBlocks(Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : slide?.socialBlocks);
  const type = blocks[0]?.type || (design?.block && design.block !== 'none' ? design.block : '');
  if (DATA_BLOCKS.has(type)) return 'data';
  if (STRUCTURED_BLOCKS.has(type) || textListItems(slide).length >= 3) return 'list';
  return 'scene';
}

/** O card pede imagem: cena ou imageQuery, e o desenho do Livre não diz "sem foto". */
export function carouselSlideWantsImage(slide) {
  const design = designOf(slide);
  if (design && (design.photo === 'none' || design.ground === 'art')) return false;
  return !!String(slide?.imageQuery || '').trim() || (isObject(slide?.scene) && !!String(slide.scene.subject || '').trim());
}

/** `k` posições espalhadas pela lista (nada de três fotos seguidas e o resto vazio). */
function spread(list, k) {
  if (k >= list.length) return list;
  if (k <= 0) return [];
  return Array.from({ length: k }, (_, i) => list[Math.floor((i * list.length) / k + list.length / (2 * k))]);
}

/**
 * Índices dos cards que ficam com imagem. `reserve` desconta a arte de fundo
 * compartilhada; `required` são posições cujo desenho do estilo não existe
 * sem foto (capa e fecho do Tendência/Cultura, os dois primeiros do Perso
 * Hybrid): ficam com imagem, como a capa, e contam no teto.
 */
export function carouselImageSelection(slides, density, { reserve = 0, required = [] } = {}) {
  const list = Array.isArray(slides) ? slides : [];
  const n = list.length;
  const d = normalizeCarouselImageDensity(density);
  const wants = list.map(carouselSlideWantsImage);
  if (d === 'all') return list.flatMap((_, index) => (wants[index] ? [index] : []));
  const budget = Math.max(n ? 1 : 0, carouselImageBudget(d, n) - Math.max(0, reserve));
  const roles = list.map((slide, index) => carouselImageRole(slide, index, n));
  const chosen = n ? [...new Set([0, ...required.filter(index => Number.isInteger(index) && index > 0 && index < n)])] : [];
  if (n > 1 && wants[n - 1] && !chosen.includes(n - 1) && chosen.length < budget) chosen.push(n - 1);
  const tiers = d === 'most' ? [['scene'], ['list']] : [['scene']];
  for (const tier of tiers) {
    const candidates = roles.flatMap((role, index) => (tier.includes(role) && wants[index] && !chosen.includes(index) ? [index] : []));
    chosen.push(...spread(candidates, budget - chosen.length));
  }
  return chosen.sort((a, b) => a - b);
}

function coverScene(slide) {
  const idea = clip([slide?.title, slide?.subtitle].filter(Boolean).join(' — '), 200);
  return { subject: clip(`Conceptual editorial image that expresses: ${idea}`, 240), wardrobe: '', action: '', expression: '', setting: '', light: '', graphics: '', shot: 'medium' };
}

function withImage(slide, { socialFree }) {
  if (carouselSlideWantsImage(slide)) return slide;
  if (socialFree) {
    const design = designOf(slide) || {};
    const blocked = design.block && design.block !== 'none';
    const photo = blocked ? 'small' : 'full';
    const scene = isObject(slide.scene) && String(slide.scene.subject || '').trim() ? slide.scene : coverScene(slide);
    return { ...slide, scene, design: { ...design, photo, ground: photo === 'full' ? 'photo' : design.ground === 'art' ? 'bg' : (design.ground || 'bg') } };
  }
  const seed = clip(`${slide?.title || ''} ${slide?.subtitle || ''}`, 120);
  return seed ? { ...slide, imageQuery: `editorial photo illustrating: ${seed} — cinematic, documentary mood, natural lighting` } : slide;
}

function withoutImage(slide) {
  if (!carouselSlideWantsImage(slide)) return slide;
  const next = { ...slide, imageQuery: '', ...(Object.hasOwn(slide, 'scene') ? { scene: null } : {}) };
  const design = designOf(slide);
  if (design) {
    const key = isObject(slide.design) ? 'design' : 'socialFreeDesign';
    next[key] = { ...design, photo: 'none', ground: design.ground === 'photo' ? 'bg' : design.ground };
  }
  return next;
}

/**
 * Aplica a escolha ao rascunho do carrossel. Com `all`, devolve o mesmo
 * objeto. `summary` vai para o diagnóstico da geração.
 */
export function applyCarouselImageDensity(draft, density, { socialFree = false, required = [] } = {}) {
  const d = normalizeCarouselImageDensity(density);
  const slides = Array.isArray(draft?.slides) ? draft.slides : null;
  if (d === 'all' || !slides?.length) return { draft, summary: null };
  // Livre: a arte de fundo compartilhada também é uma imagem paga. Ela é pedida
  // quando a IA pede fundo de arte ou quando sobra um card do miolo sem foto e
  // sem quadro (a composição do Livre dá a ele a arte do deck).
  const needsArt = keep => slides.some((slide, index) => designOf(slide)?.ground === 'art'
    || (index > 0 && !keep.includes(index) && !normalizePresentationBlocks(Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : slide?.socialBlocks).length));
  let reserve = 0;
  let selection = carouselImageSelection(slides, d, { required });
  if (socialFree && needsArt(selection)) {
    reserve = 1;
    selection = carouselImageSelection(slides, d, { reserve, required });
  }
  const keep = new Set(selection);
  const mustHave = new Set([0, ...required]);
  const removed = [];
  const next = slides.map((slide, index) => {
    if (!isObject(slide)) return slide;
    if (keep.has(index)) return mustHave.has(index) ? withImage(slide, { socialFree }) : slide;
    if (carouselSlideWantsImage(slide)) removed.push(index);
    return withoutImage(slide);
  });
  return {
    draft: { ...draft, slides: next },
    summary: { density: d, budget: carouselImageBudget(d, slides.length), reserve, kept: [...keep], removed },
  };
}

/** Linha do pedido de redação; vazia em `all`, para o pedido ficar como era. */
export function carouselImageDensityPrompt(density, count) {
  const d = normalizeCarouselImageDensity(density);
  if (d === 'all') return '';
  const budget = carouselImageBudget(d, count);
  return d === 'most'
    ? `QUANTIDADE DE IMAGENS (escolha da pessoa): imagem na maioria dos cards, até ${budget} de ${count}. A capa sempre tem imagem. Card de tabela, gráfico, métricas ou número grande fica sem foto (imageQuery "" e scene null); escreva esse card para funcionar só com texto.`
    : `QUANTIDADE DE IMAGENS (escolha da pessoa): imagem só onde ajuda, até ${budget} de ${count}: a capa, o fecho e cards de cena ou exemplo. Card de lista, etapas, tabela, gráfico ou dados fica sem foto (imageQuery "" e scene null); escreva esse card para funcionar só com texto.`;
}

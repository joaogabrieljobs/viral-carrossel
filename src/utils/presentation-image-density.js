/**
 * Quantidade de imagens da apresentação (pedido do João em 02/12/2026, depois
 * do ZEUS 7: 15 slides e só 6 imagens). Antes a IA do roteiro decidia sozinha,
 * página por página, se havia foto, sem mínimo nenhum.
 *
 * - `auto` (padrão): comportamento de antes. Foto só onde a IA julga que ajuda.
 * - `most`: imagem na maioria dos slides. O roteiro recebe o pedido e o código
 *   garante o piso no modo livre: toda página fica com foto, menos tabela ou
 *   gráfico (block comparison) e fundo de arte. Página sem cena ganha uma cena
 *   de rascunho que o diretor criativo reescreve com o texto final. O layout
 *   continua decidindo: se nenhuma família desenha a foto naquela página, ela
 *   sai sem foto e nenhuma imagem é pedida (nenhum crédito gasto à toa).
 */
export const PRESENTATION_IMAGE_DENSITIES = Object.freeze(['auto', 'most']);
export const DEFAULT_PRESENTATION_IMAGE_DENSITY = 'auto';

export function normalizePresentationImageDensity(value) {
  return PRESENTATION_IMAGE_DENSITIES.includes(value) ? value : DEFAULT_PRESENTATION_IMAGE_DENSITY;
}

/** Linha do pedido do roteiro; vazia no padrão, para o prompt ficar como era. */
export function presentationImageDensityPrompt(density, { freeDesign = false } = {}) {
  if (normalizePresentationImageDensity(density) !== 'most') return '';
  return freeDesign
    ? '- QUANTIDADE DE IMAGENS (escolha da pessoa): imagem na maioria dos slides. Dê scene e photo small, half ou full a todas as posições, menos a de tabela ou gráfico (block comparison) e a de ground art. Com bloco nativo (icons, steps, metrics, quote, bignumber), use photo small como apoio; sem bloco, half ou full.'
    : '- QUANTIDADE DE IMAGENS (escolha da pessoa): imagem na maioria dos slides. Dê scene a todas as posições, menos as de gráfico, tabela ou dados.';
}

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const clip = (value, limit) => String(value ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, limit).trim();

/** Cena de rascunho para página sem cena: o diretor criativo a reescreve com o texto final. */
function draftScene(entry) {
  const idea = clip(entry.keyMessage || entry.question, 200);
  return {
    subject: clip(`Conceptual editorial image that expresses: ${idea}`, 240),
    wardrobe: '', action: '', expression: '', setting: '', light: '', graphics: '', shot: 'medium',
  };
}

/** Página que fica sem foto mesmo com `most`: tabela/gráfico e fundo de arte. */
function keepsWithoutPhoto(design) {
  return isObject(design) && (design.block === 'comparison' || design.ground === 'art');
}

/**
 * Piso de imagens do modo livre (roteiro v3). Devolve o mesmo roteiro quando
 * nada muda; senão um roteiro novo com `imageDensity` registrado no topo.
 */
export function applyPresentationImageDensity(plan, density) {
  if (normalizePresentationImageDensity(density) !== 'most' || !isObject(plan) || !Array.isArray(plan.slides)) return plan;
  let raised = 0;
  let drafted = 0;
  const slides = plan.slides.map((entry) => {
    if (!isObject(entry)) return entry;
    const design = isObject(entry.design) ? entry.design : null;
    if (keepsWithoutPhoto(design)) return entry;
    const needsPhoto = design && design.photo === 'none';
    const needsScene = !isObject(entry.scene);
    if (!needsPhoto && !needsScene) return entry;
    const next = { ...entry };
    if (needsPhoto) {
      next.design = { ...design, photo: design.block && design.block !== 'none' ? 'small' : 'half' };
      raised += 1;
    }
    if (needsScene) {
      next.scene = draftScene(entry);
      drafted += 1;
    }
    return next;
  });
  // Sem mudança, o roteiro já marcado fica como está; o não marcado ganha a
  // marca, que a composição lê para abrir espaço de foto ao lado dos blocos.
  if (!raised && !drafted) return plan.imageDensity?.density === 'most' ? plan : { ...plan, imageDensity: { density: 'most', raised: 0, drafted: 0 } };
  return { ...plan, slides, imageDensity: { density: 'most', raised, drafted } };
}

/**
 * Páginas em foto de tela cheia com o texto por cima (pedido do João em
 * 02/12/2026, com a capa do ZEUS como exemplo): no Livre com imagens, a
 * primeira, a do meio e a última. O roteiro recebe o pedido; o código marca a
 * página quando o roteiro a deixou sem bloco. A do meio é a página sem bloco
 * mais perto do meio do deck. Página com bloco (citação, tabela, etapas) não é
 * forçada: a foto cheia não tem lugar para o bloco e o conteúdo não se perde.
 */
export function fullPhotoPositions(count) {
  const n = Math.max(0, Number(count) || 0);
  if (!n) return [];
  return [...new Set([0, Math.floor((n - 1) / 2), n - 1])];
}

const withoutBlock = entry => isObject(entry) && (!isObject(entry.design) || !entry.design.block || entry.design.block === 'none');

function middlePosition(slides) {
  const n = slides.length;
  const target = Math.floor((n - 1) / 2);
  if (n < 3) return target;
  const free = slides.map((entry, position) => ({ entry, position }))
    .filter(({ entry, position }) => position > 0 && position < n - 1 && withoutBlock(entry));
  if (!free.length) return null;
  return free.sort((a, b) => Math.abs(a.position - target) - Math.abs(b.position - target) || a.position - b.position)[0].position;
}

/**
 * Marca as páginas de foto cheia no roteiro: `photo: full`, `ground: photo`,
 * sem bloco, cena de rascunho quando falta, e `fullPhotoPages` (posições a
 * partir de 0), que `attachPresentationPlan` leva a cada slide.
 */
export function applyFullPhotoPages(plan) {
  if (!isObject(plan) || !Array.isArray(plan.slides) || !plan.slides.length) return plan;
  const n = plan.slides.length;
  const positions = [...new Set([0, middlePosition(plan.slides), n - 1])]
    .filter(position => position != null && withoutBlock(plan.slides[position])).sort((a, b) => a - b);
  if (!positions.length) return plan;
  const ready = Array.isArray(plan.fullPhotoPages) && plan.fullPhotoPages.join() === positions.join()
    && positions.every((position) => {
      const entry = plan.slides[position];
      return entry?.fullPhoto === 'full' && isObject(entry?.scene) && (!isObject(entry.design) || (entry.design.photo === 'full' && entry.design.ground === 'photo' && entry.design.block === 'none'));
    });
  if (ready) return plan;
  const slides = plan.slides.map((entry, position) => {
    if (!positions.includes(position) || !isObject(entry)) return entry;
    // A marca fica na própria posição: a redação em lotes recorta o roteiro e
    // a posição no lote não é a posição no deck.
    const next = { ...entry, fullPhoto: 'full' };
    // O desenho planejado fica guardado: se o texto não couber na foto cheia,
    // a composição volta a ele (Teste 8: o público caía para foto pequena).
    if (isObject(entry.design)) next.design = { ...entry.design, photo: 'full', ground: 'photo',
      fullPhotoFrom: entry.design.fullPhotoFrom || { photo: entry.design.photo, ground: entry.design.ground } };
    if (!isObject(entry.scene)) next.scene = draftScene(entry);
    return next;
  });
  return { ...plan, fullPhotoPages: positions, slides };
}

/** Linha do pedido do roteiro (Livre com imagens): quais posições são de foto cheia. */
export function fullPhotoPagesPrompt(count) {
  const positions = fullPhotoPositions(count).map(position => position + 1);
  if (!positions.length) return '';
  const middle = positions.length === 3 ? positions[1] : null;
  return `- PÁGINAS DE FOTO CHEIA (padrão do Moont Livre com imagens): as posições ${positions.join(', ')} levam photo full, ground photo, block none e scene com espaço calmo para o texto por cima. Texto curto nelas: título de até 9 palavras e uma frase de apoio.${middle ? ` A posição ${middle}, no meio do deck, é uma pausa visual sobre o produto (purpose vision), sem dados, tabela ou etapas; reorganize o argumento para que ela caiba ali.` : ''}`;
}

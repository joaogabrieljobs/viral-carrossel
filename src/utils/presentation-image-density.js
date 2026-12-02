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
  if (!raised && !drafted) return plan;
  return { ...plan, slides, imageDensity: { density: 'most', raised, drafted } };
}

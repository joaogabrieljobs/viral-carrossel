/**
 * Ordem das camadas no card (pedido do João, 08/12): trazer para frente,
 * enviar para trás, trazer para o topo e enviar para o fundo.
 *
 * A pilha é lida do próprio card: só elementos irmãos (mesmo contêiner)
 * disputam a frente entre si. Na apresentação e no carrossel com zonas, foto,
 * título, subtítulo, blocos, logo e elementos inseridos são irmãos. Nos
 * layouts em que a foto e o texto vivem em contêineres separados, só os irmãos
 * daquele contêiner trocam de lugar.
 *
 * A nova ordem vira `slide.elementLayers = { chave: zIndex }`. Os valores
 * reaproveitam os zIndex que os elementos já tinham, para nada sair de baixo
 * do fundo nem passar por cima do cabeçalho e das alças de edição.
 */

import { LAYER_Z_MAX } from '../../shared/visual-patch-schema.js';

export const LAYER_ACTIONS = Object.freeze(['forward', 'backward', 'front', 'back']);

/** Atributo dos participantes que não são selecionáveis (blocos da apresentação). */
export const LAYER_ATTR = 'data-vc-layer';
export const MOVABLE_ATTR = 'data-vc-movable';

/** Teto das camadas: as alças da foto (39) e o recorte (40) ficam por cima. Mesmo valor que o MCP valida. */
export { LAYER_Z_MAX };

export function layerKeyOf(node) {
  if (!node?.getAttribute) return null;
  return node.getAttribute(MOVABLE_ATTR) || node.getAttribute(LAYER_ATTR) || null;
}

function zNumber(value) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Pilha de irmãos do elemento `key`, de trás para frente.
 * `getZ(node)` devolve o zIndex efetivo (no navegador, o computado).
 */
export function readLayerStack(cardRoot, key, getZ = defaultZ) {
  if (!cardRoot?.querySelector || !key) return [];
  const own = findLayerNode(cardRoot, key);
  const parent = own?.parentElement;
  if (!parent) return [];
  const seen = new Set();
  const stack = [];
  [...parent.children].forEach((child, index) => {
    const childKey = layerKeyOf(child);
    if (!childKey || seen.has(childKey)) return;
    if (child.style?.display === 'none') return;
    seen.add(childKey);
    stack.push({ key: childKey, z: zNumber(getZ(child)), index });
  });
  return stack.sort((a, b) => (a.z - b.z) || (a.index - b.index));
}

export function findLayerNode(cardRoot, key) {
  const nodes = cardRoot.querySelectorAll(`[${MOVABLE_ATTR}], [${LAYER_ATTR}]`);
  return [...nodes].find((node) => layerKeyOf(node) === key) || null;
}

function defaultZ(node) {
  if (typeof window !== 'undefined' && window.getComputedStyle) {
    return window.getComputedStyle(node).zIndex;
  }
  return node?.style?.zIndex;
}

/** Nova ordem (de trás para frente) depois do comando. */
export function moveInStack(keys, key, action) {
  const from = keys.indexOf(key);
  if (from < 0) return keys.slice();
  const to = action === 'forward' ? Math.min(keys.length - 1, from + 1)
    : action === 'backward' ? Math.max(0, from - 1)
      : action === 'front' ? keys.length - 1
        : action === 'back' ? 0
          : from;
  if (to === from) return keys.slice();
  const next = keys.slice();
  next.splice(from, 1);
  next.splice(to, 0, key);
  return next;
}

/**
 * zIndex para cada chave na nova ordem: os mesmos valores de antes, em ordem
 * crescente, e estritamente crescentes para o empate não deixar a ordem por
 * conta da posição no HTML.
 */
export function layerZValues(stack, order) {
  const base = stack.map((item) => item.z).sort((a, b) => a - b);
  const out = {};
  let prev = -Infinity;
  order.forEach((key, i) => {
    const z = Math.min(LAYER_Z_MAX, Math.max(base[i] ?? prev + 1, prev + 1));
    out[key] = z;
    prev = z;
  });
  return out;
}

/**
 * Patch do slide para o comando, ou `null` quando nada muda (já está na frente
 * ao trazer para frente, ou o elemento não tem irmãos).
 */
export function layerPatch(slide, stack, key, action) {
  if (!LAYER_ACTIONS.includes(action)) return null;
  const keys = stack.map((item) => item.key);
  if (keys.length < 2 || !keys.includes(key)) return null;
  const order = moveInStack(keys, key, action);
  if (order.every((k, i) => k === keys[i])) return null;
  const values = layerZValues(stack, order);
  return { elementLayers: { ...(slide?.elementLayers || {}), ...values } };
}

/** O que o menu pode oferecer para o elemento na pilha atual. */
export function layerAvailability(stack, key) {
  const keys = stack.map((item) => item.key);
  const i = keys.indexOf(key);
  const canUp = i >= 0 && i < keys.length - 1;
  const canDown = i > 0;
  return { forward: canUp, front: canUp, backward: canDown, back: canDown };
}

/** zIndex gravado para a chave, ou `undefined`. */
export function storedLayerZ(slide, key) {
  const z = slide?.elementLayers?.[key];
  return Number.isFinite(z) ? z : undefined;
}

export function isElementLocked(slide, key) {
  return Array.isArray(slide?.lockedElements) && slide.lockedElements.includes(key);
}

export function toggleLockPatch(slide, key) {
  const list = Array.isArray(slide?.lockedElements) ? slide.lockedElements : [];
  return {
    lockedElements: list.includes(key) ? list.filter((k) => k !== key) : [...list, key],
  };
}

/** Atalho de camada: ⌘] / ⌘[ e, com Option (Alt), topo e fundo. */
export function layerActionForKey(ev) {
  if (!ev || !(ev.metaKey || ev.ctrlKey) || ev.shiftKey) return null;
  const code = ev.code || '';
  const key = ev.key || '';
  const up = code === 'BracketRight' || key === ']';
  const down = code === 'BracketLeft' || key === '[';
  if (!up && !down) return null;
  if (ev.altKey) return up ? 'front' : 'back';
  return up ? 'forward' : 'backward';
}

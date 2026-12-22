/**
 * Imagens já pagas que ainda não chegaram à pessoa (BE-02).
 *
 * Quando o download falha ou a espera estoura, o servidor mantém a reserva e
 * recolhe a mesma imagem se o pedido voltar com o mesmo operationId. Guardamos
 * esse id por pedido, em memória: ao recarregar a página ele se perde e o
 * reconciliador do servidor devolve o crédito.
 */
const pending = new Map();
const MAX_PENDING = 100;

/** Hash curto (cyrb53): as referências são data URLs grandes demais para guardar. */
function hash(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Só o mesmo pedido (projeto, card, texto, proporção e anexos) recolhe a imagem. */
export function pendingImageKey({ usageContext, prompt, aspectRatio, refs = [] }) {
  return JSON.stringify([
    usageContext?.projectId || '', usageContext?.cardId || '', aspectRatio || '',
    hash(String(prompt || '')), refs.map(ref => hash(typeof ref === 'string' ? ref : JSON.stringify(ref))),
  ]);
}

/** O servidor ainda guarda a reserva: repetir o mesmo pedido pode entregar a imagem. */
export function isImageAwaitingDelivery(error) {
  return error?.code === 'sjinn_download_failed' || error?.code === 'sjinn_pending'
    || (error?.code === 'image_operation_replayed' && error?.pending === true);
}

export const pendingImageOperation = key => pending.get(key) || null;

export function rememberPendingImageOperation(key, operationId) {
  pending.delete(key);
  pending.set(key, operationId);
  if (pending.size > MAX_PENDING) pending.delete(pending.keys().next().value);
}

export function forgetPendingImageOperation(key) { pending.delete(key); }

/** Há imagem já paga a receber neste card, mesmo sem saldo para uma nova. */
export function hasPendingImageForCard(cardId) {
  return !!cardId && [...pending.keys()].some(key => JSON.parse(key)[1] === cardId);
}

export function resetPendingImageOperations() { pending.clear(); }

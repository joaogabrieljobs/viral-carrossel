/**
 * Ordem das páginas (cards e slides): inserir em qualquer posição e mover.
 * A numeração `num` acompanha a posição; os ajustes por proporção e os
 * vínculos do projeto seguem o `id`, que não muda.
 */

const renumber = (list) => list.map((slide, i) => ({ ...slide, num: i + 1 }));

/** Posição de inserção limitada ao intervalo [0, length]. */
export function clampInsertIndex(length, index) {
  const n = Number(index);
  if (!Number.isFinite(n)) return length;
  return Math.max(0, Math.min(length, Math.trunc(n)));
}

/** Insere `slide` antes da página `index` (index = length acrescenta no fim). */
export function insertSlideAt(slides, index, slide) {
  const list = Array.isArray(slides) ? slides : [];
  if (!slide) return renumber(list);
  const at = clampInsertIndex(list.length, index);
  return renumber([...list.slice(0, at), slide, ...list.slice(at)]);
}

/** Leva a página `from` para a posição `to`. Fora do intervalo, nada muda. */
export function moveSlideTo(slides, from, to) {
  const list = Array.isArray(slides) ? slides : [];
  if (!Number.isInteger(from) || !Number.isInteger(to)) return list;
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return renumber(next);
}

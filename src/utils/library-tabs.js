/**
 * Duas abas da mesma conta grátis (FE-60).
 *
 * No plano grátis os projetos só existem neste navegador e cada aba grava a
 * lista inteira. Uma aba antiga apagava o que outra tinha acabado de criar ou
 * editar. Antes de gravar, a aba compara três versões: a do disco agora, a do
 * disco quando ela leu ou gravou pela última vez, e a que está em memória.
 */
const byId = list => new Map((Array.isArray(list) ? list : []).filter(item => item?.id).map(item => [item.id, item]));

/**
 * @param mine      lista em memória, já com a edição aberta no editor
 * @param mineBase  lista em memória na última leitura ou gravação desta aba
 * @param disk      lista no disco agora
 * @param diskBase  lista no disco na última leitura ou gravação desta aba
 * @param fingerprint conteúdo do item, sem data nem dados de cache
 * @param isDeleted  exclusão confirmada pela pessoa em outra aba. Sem ela, sumir do disco basta.
 * @param copy       cria a cópia quando as duas abas mudaram o mesmo item. Sem ela, vale esta aba.
 * @param shape      normaliza o item lido do disco
 * @returns mudanças a aplicar nesta aba; `null` quando não há nada a trazer
 */
export function diffOtherTab({
  mine, mineBase, disk, diskBase, fingerprint, isDeleted = null, copy = null, shape = item => item,
}) {
  const mineById = byId(mine);
  const mineBaseById = byId(mineBase);
  const diskById = byId(disk);
  const diskBaseById = byId(diskBase);
  const known = id => mineBaseById.has(id) || diskBaseById.has(id);
  const changedHere = item => fingerprint(item) !== fingerprint(mineBaseById.get(item.id));
  const patch = { add: [], replace: new Map(), drop: new Set(), movedTo: new Map() };

  for (const [id, stored] of diskById) {
    const own = mineById.get(id);
    if (!own) {
      if (!known(id)) {
        if (!isDeleted?.(id)) patch.add.push(shape(stored));
      } else if (copy && diskBaseById.has(id) && fingerprint(stored) !== fingerprint(diskBaseById.get(id))) {
        // Excluído aqui sem ver a edição feita lá: ela continua, com outro id.
        patch.add.push(copy(shape(stored)));
      }
      continue;
    }
    if (diskBaseById.has(id) && fingerprint(stored) === fingerprint(diskBaseById.get(id))) continue;
    const incoming = shape(stored);
    if (fingerprint(incoming) === fingerprint(own)) continue;
    if (mineBaseById.has(id) && !changedHere(own)) patch.replace.set(id, incoming);
    else if (copy) patch.add.push(copy(incoming));
  }

  for (const [id, own] of mineById) {
    if (diskById.has(id) || !known(id)) continue;
    if (isDeleted ? !isDeleted(id) : changedHere(own)) continue;
    patch.drop.add(id);
    // Excluído lá e editado aqui: a edição continua, com outro id.
    if (copy && changedHere(own)) {
      const kept = copy(own);
      patch.add.push(kept);
      patch.movedTo.set(id, kept.id);
    }
  }
  return patch.add.length || patch.replace.size || patch.drop.size ? patch : null;
}

/** Aplica sem recriar a lista a partir de um retrato antigo; repetir não duplica. */
export function applyOtherTab(list, patch) {
  if (!patch) return list;
  const current = Array.isArray(list) ? list : [];
  const present = new Set(current.map(item => item?.id));
  return [
    ...patch.add.filter(item => !present.has(item.id)),
    ...current.filter(item => !patch.drop.has(item?.id)).map(item => patch.replace.get(item?.id) || item),
  ];
}

/**
 * A lista em memória que corresponde ao disco depois de recebida a mudança. Sem
 * avançar esta base, a mesma mudança seria lida de novo como conflito.
 */
export function rebaseOtherTab({ mineBase, disk, diskBase, fingerprint, shape = item => item }) {
  const mineBaseById = byId(mineBase);
  const diskBaseById = byId(diskBase);
  return [...byId(disk).values()].map(stored => (
    mineBaseById.has(stored.id) && diskBaseById.has(stored.id)
      && fingerprint(stored) === fingerprint(diskBaseById.get(stored.id))
      ? mineBaseById.get(stored.id) : shape(stored)
  ));
}

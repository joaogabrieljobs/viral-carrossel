/**
 * Proteção das imagens que ainda não estão num projeto salvo.
 *
 * Teste real 03/12: com duas abas, a limpeza de órfãs da aba nova apagava a
 * logo e as referências do assistente aberto na outra (o kit só vive no estado
 * do assistente até "Criar") e as fotos de uma geração em curso que ainda não
 * tinham chegado à biblioteca gravada. Cada aba publica aqui os IDs que só ela
 * conhece; toda limpeza, em qualquer aba, lê o registro antes de apagar.
 *
 * O registro fica no localStorage (todas as abas da origem leem) com carimbo
 * de tempo por aba. Aba fechada sem aviso deixa a entrada até expirar; uma
 * entrada velha só protege a mais, nunca apaga nada.
 */
import { SK } from './storage.js';
import { idsDeImagemEmUso } from './image-store.js';

export const LIVE_IMAGE_REFS_KEY = 'vc_image_live_refs';
/** Entrada de aba sem renovação deixa de valer depois deste tempo. */
export const LIVE_IMAGE_REFS_TTL_MS = 24 * 60 * 60_000;
/** Renovação do carimbo enquanto a aba tem IDs registrados. */
export const LIVE_IMAGE_REFS_HEARTBEAT_MS = 10 * 60_000;

function newTabId() {
  try {
    if (globalThis.crypto?.randomUUID) return `tab:${globalThis.crypto.randomUUID()}`;
  } catch { /* fallback abaixo */ }
  return `tab:${Date.now().toString(36)}:${Math.random().toString(36).slice(2)}`;
}

function cleanIds(values) {
  const ids = new Set();
  for (const value of values || []) {
    const id = typeof value === 'string' ? value.trim() : '';
    if (id) ids.add(id);
  }
  return ids;
}

function readRegistry(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(LIVE_IMAGE_REFS_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
}

/**
 * Factory exportada para testar duas abas com o mesmo storage em memória.
 * `storage` é o localStorage da origem; `now` permite simular o relógio.
 */
export function createLiveImageRegistry({
  storage = (typeof localStorage !== 'undefined' ? localStorage : null),
  tabId = newTabId(),
  now = () => Date.now(),
  ttlMs = LIVE_IMAGE_REFS_TTL_MS,
} = {}) {
  const scopes = new Map();
  let lastPublished = '';

  const localIds = () => {
    const ids = new Set();
    for (const set of scopes.values()) for (const id of set) ids.add(id);
    return ids;
  };

  const publish = ({ force = false } = {}) => {
    if (!storage) return false;
    const ids = [...localIds()].sort();
    const key = ids.join('|');
    if (!force && key === lastPublished) return true;
    try {
      const at = now();
      const registry = readRegistry(storage);
      // Entradas vencidas de abas fechadas saem na próxima escrita de qualquer aba.
      for (const [tab, entry] of Object.entries(registry)) {
        if (!entry || !(Number(entry.at) > at - ttlMs)) delete registry[tab];
      }
      if (ids.length) registry[tabId] = { at, ids };
      else delete registry[tabId];
      if (Object.keys(registry).length) storage.setItem(LIVE_IMAGE_REFS_KEY, JSON.stringify(registry));
      else storage.removeItem(LIVE_IMAGE_REFS_KEY);
      lastPublished = key;
      return true;
    } catch {
      // Storage cheio: a carência de horas do imageCleanupOrphans continua
      // protegendo os blobs recentes desta aba.
      return false;
    }
  };

  /** Substitui os IDs de um escopo desta aba (ex.: assistente, editor). */
  const set = (scope, values) => {
    const ids = cleanIds(values);
    if (ids.size) scopes.set(String(scope), ids);
    else scopes.delete(String(scope));
    return publish();
  };

  const clear = scope => set(scope, []);

  /** IDs registrados por todas as abas com carimbo dentro do prazo. */
  const read = () => {
    const ids = localIds();
    const at = now();
    for (const entry of Object.values(readRegistry(storage))) {
      if (!entry || !(Number(entry.at) > at - ttlMs)) continue;
      for (const id of cleanIds(entry.ids)) ids.add(id);
    }
    return ids;
  };

  const heartbeat = () => (scopes.size ? publish({ force: true }) : true);

  /** Ao fechar a aba, a entrada dela sai; o que ela salvou já está no projeto. */
  const dispose = () => {
    scopes.clear();
    lastPublished = '';
    if (!storage) return;
    try {
      const registry = readRegistry(storage);
      if (!(tabId in registry)) return;
      delete registry[tabId];
      if (Object.keys(registry).length) storage.setItem(LIVE_IMAGE_REFS_KEY, JSON.stringify(registry));
      else storage.removeItem(LIVE_IMAGE_REFS_KEY);
    } catch { /* a entrada expira sozinha */ }
  };

  return { tabId, set, clear, read, heartbeat, dispose, localIds };
}

let defaultRegistry = null;
let heartbeatTimer = null;

function registry() {
  if (!defaultRegistry) {
    defaultRegistry = createLiveImageRegistry();
    try {
      if (typeof window !== 'undefined') {
        // Página guardada no cache do navegador (bfcache) pode voltar: mantém o
        // registro; o carimbo de tempo expira se ela não voltar.
        window.addEventListener('pagehide', (event) => { if (!event?.persisted) defaultRegistry?.dispose(); });
      }
    } catch { /* ambiente sem window */ }
  }
  return defaultRegistry;
}

function ensureHeartbeat() {
  if (heartbeatTimer || typeof setInterval !== 'function') return;
  heartbeatTimer = setInterval(() => {
    const current = registry();
    if (!current.localIds().size) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
      return;
    }
    current.heartbeat();
  }, LIVE_IMAGE_REFS_HEARTBEAT_MS);
}

/** Registra os IDs de imagem que só esta aba conhece (escopo substituível). */
export function setLiveImageIds(scope, ids) {
  const ok = registry().set(scope, ids);
  if (registry().localIds().size) ensureHeartbeat();
  return ok;
}

export function clearLiveImageIds(scope) {
  return registry().clear(scope);
}

/** IDs de imagem do kit e da marca de um rascunho (assistente de criação). */
export function draftImageIds({ styleKit, brand } = {}) {
  return idsDeImagemEmUso([{ doc: { styleKit, brand } }], []);
}

function persistedList(storage, key) {
  try {
    const parsed = JSON.parse(storage?.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

/**
 * Tudo que a limpeza de órfãs desta aba não pode apagar: a biblioteca e as
 * marcas em memória, o documento do editor, o cofre da conta, a biblioteca e
 * as marcas gravadas por qualquer aba e os IDs vivos registrados pelas abas.
 */
export function imageIdsProtectedFromCleanup({
  library = [], brands = [], editorDoc = null, vaultIds = [],
  storage = (typeof localStorage !== 'undefined' ? localStorage : null),
  liveIds = null,
} = {}) {
  const ids = new Set(idsDeImagemEmUso(library, brands));
  if (editorDoc) for (const id of idsDeImagemEmUso([{ doc: editorDoc }], [])) ids.add(id);
  for (const id of cleanIds(vaultIds)) ids.add(id);
  // Outra aba pode ter criado e gravado projetos depois que esta carregou.
  for (const id of idsDeImagemEmUso(persistedList(storage, SK.library), persistedList(storage, SK.brands))) ids.add(id);
  const live = liveIds || (storage ? createLiveImageRegistry({ storage }).read() : new Set());
  for (const id of live) ids.add(id);
  if (!liveIds && defaultRegistry) for (const id of defaultRegistry.localIds()) ids.add(id);
  return [...ids];
}

// Teste real 03/12 (item 1): com duas abas, a limpeza de imagens órfãs da aba
// nova apagava a logo e as referências do assistente de criação aberto na
// outra, 5 minutos depois do envio. O kit ainda não estava em nenhum projeto
// gravado; a geração em curso também não.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// Registro sem IndexedDB: importado direto para os testes síncronos.
import * as gcModule from '../../src/utils/image-gc-protection.js';

function memoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(index) { return [...map.keys()][index] ?? null; },
    getItem(key) { return map.get(key) ?? null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  };
}

// Mesmo IndexedDB simulado de account-media-isolation.test.js: transação mínima
// para put/get/getAllKeys/delete, compartilhada pelas "abas" do teste.
function mediaIndexedDB() {
  const databases = new Map();
  const open = vi.fn((name) => {
    const request = {};
    queueMicrotask(() => {
      let data = databases.get(name);
      const fresh = !data;
      if (!data) { data = { stores: new Map() }; databases.set(name, data); }
      const db = {
        objectStoreNames: { contains: (store) => data.stores.has(store) },
        createObjectStore: (store) => { data.stores.set(store, new Map()); },
        close: vi.fn(),
        transaction: (store) => {
          const tx = {};
          let pending = 0;
          const rows = data.stores.get(store);
          tx.objectStore = () => {
            const run = (operation) => {
              const req = {};
              pending += 1;
              queueMicrotask(() => {
                req.result = operation();
                req.onsuccess?.();
                pending -= 1;
                if (pending === 0) queueMicrotask(() => tx.oncomplete?.());
              });
              return req;
            };
            return {
              put: (entry) => run(() => { rows.set(entry.id, entry); return entry.id; }),
              get: (id) => run(() => rows.get(id)),
              getAll: () => run(() => [...rows.values()]),
              getAllKeys: () => run(() => [...rows.keys()]),
              delete: (id) => run(() => rows.delete(id)),
            };
          };
          return tx;
        },
      };
      request.result = db;
      if (fresh) request.onupgradeneeded?.({ target: { result: db } });
      request.onsuccess?.();
    });
    return request;
  });
  return { open, deleteDatabase: vi.fn(), databases };
}

const owner = JSON.stringify('email:criadora@example.test');
const photo = () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
const MIN = 60_000;
const HOUR = 60 * MIN;

describe('Teste real 03/12: limpeza de órfãs não apaga mídia em uso em outra aba', () => {
  let local;
  let idb;

  beforeEach(() => {
    vi.resetModules();
    local = memoryStorage();
    idb = mediaIndexedDB();
    vi.stubGlobal('localStorage', local);
    vi.stubGlobal('sessionStorage', memoryStorage());
    vi.stubGlobal('indexedDB', idb);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  const rows = () => idb.databases.get('viral-carrossel-img').stores.get('images');
  const age = (id, ms) => { rows().get(id).savedAt = Date.now() - ms; };

  it('aba A com assistente e kit enviado há 6 min; aba B abre e limpa: o kit continua', async () => {
    const { SK } = await import('../../src/utils/storage.js');
    local.setItem(SK.dataOwner, owner);
    local.setItem(SK.library, JSON.stringify([]));
    const images = await import('../../src/utils/image-store.js');
    const gc = await import('../../src/utils/image-gc-protection.js');

    // Aba A: logo e referência só no estado do assistente.
    await images.imagePut('logo-do-kit', photo());
    await images.imagePut('ref-do-kit', photo());
    age('logo-do-kit', 6 * MIN);
    age('ref-do-kit', 6 * MIN);
    const tabA = gc.createLiveImageRegistry({ storage: local, tabId: 'aba-a' });
    tabA.set('creation-draft', gc.draftImageIds({
      styleKit: { logo: { imageId: 'logo-do-kit' }, refImages: [{ id: 'r1', imageId: 'ref-do-kit' }] },
      brand: {},
    }));

    // Aba B: biblioteca vazia na memória, sem editor com o kit.
    const inUse = gc.imageIdsProtectedFromCleanup({ library: [], brands: [], editorDoc: null, storage: local });
    expect(await images.imageCleanupOrphans(inUse)).toBe(0);
    expect(rows().has('logo-do-kit')).toBe(true);
    expect(rows().has('ref-do-kit')).toBe(true);
  });

  it('mesmo sem o registro, blob recente (menos de horas) não é apagado; órfão antigo sai', async () => {
    const { SK } = await import('../../src/utils/storage.js');
    local.setItem(SK.dataOwner, owner);
    const images = await import('../../src/utils/image-store.js');
    await images.imagePut('kit-recente', photo());
    await images.imagePut('orfa-antiga', photo());
    age('kit-recente', 6 * MIN);
    age('orfa-antiga', images.IMAGE_ORPHAN_GRACE_MS + HOUR);
    expect(await images.imageCleanupOrphans([])).toBe(1);
    expect(rows().has('kit-recente')).toBe(true);
    expect(rows().has('orfa-antiga')).toBe(false);
  });

  it('geração em curso na aba A (fotos no editor, fora da biblioteca gravada) fica protegida', async () => {
    const { SK } = await import('../../src/utils/storage.js');
    local.setItem(SK.dataOwner, owner);
    const images = await import('../../src/utils/image-store.js');
    const gc = await import('../../src/utils/image-gc-protection.js');
    await images.imagePut('foto-card-1', photo());
    age('foto-card-1', images.IMAGE_ORPHAN_GRACE_MS + HOUR);
    const tabA = gc.createLiveImageRegistry({ storage: local, tabId: 'aba-a' });
    tabA.set('editor', images.idsDeImagemEmUso([{ doc: { slides: [{ id: 's1', bgImageId: 'foto-card-1' }] } }], []));
    const inUse = gc.imageIdsProtectedFromCleanup({ library: [], storage: local });
    expect(await images.imageCleanupOrphans(inUse)).toBe(0);
    expect(rows().has('foto-card-1')).toBe(true);
  });

  it('projeto gravado por outra aba depois que esta carregou também conta como em uso', async () => {
    const { SK } = await import('../../src/utils/storage.js');
    local.setItem(SK.dataOwner, owner);
    const images = await import('../../src/utils/image-store.js');
    const gc = await import('../../src/utils/image-gc-protection.js');
    await images.imagePut('ref-projeto-novo', photo());
    age('ref-projeto-novo', images.IMAGE_ORPHAN_GRACE_MS + HOUR);
    local.setItem(SK.library, JSON.stringify([{ id: 'novo', doc: { slides: [], styleKit: { refImages: [{ id: 'r', imageId: 'ref-projeto-novo' }] } } }]));
    const inUse = gc.imageIdsProtectedFromCleanup({ library: [], storage: local });
    expect(inUse).toContain('ref-projeto-novo');
    expect(await images.imageCleanupOrphans(inUse)).toBe(0);
  });
});

describe('registro de IDs vivos entre abas', () => {
  it('cada aba substitui só o próprio escopo; outra aba lê a união', () => {
    const storage = memoryStorage();
    const { createLiveImageRegistry } = gcModule;
    const a = createLiveImageRegistry({ storage, tabId: 'a' });
    const b = createLiveImageRegistry({ storage, tabId: 'b' });
    a.set('creation-draft', ['logo', 'ref']);
    b.set('editor', ['foto']);
    expect([...createLiveImageRegistry({ storage, tabId: 'c' }).read()].sort()).toEqual(['foto', 'logo', 'ref']);
    a.set('creation-draft', ['ref']);
    expect([...b.read()].sort()).toEqual(['foto', 'ref']);
    a.clear('creation-draft');
    expect([...b.read()]).toEqual(['foto']);
  });

  it('entrada de aba fechada sem aviso expira; dispose remove na hora', () => {
    const storage = memoryStorage();
    let clock = 1_000_000;
    const { createLiveImageRegistry, LIVE_IMAGE_REFS_TTL_MS, LIVE_IMAGE_REFS_KEY } = gcModule;
    const a = createLiveImageRegistry({ storage, tabId: 'a', now: () => clock });
    const reader = createLiveImageRegistry({ storage, tabId: 'r', now: () => clock });
    a.set('editor', ['x']);
    expect(reader.read().has('x')).toBe(true);
    clock += LIVE_IMAGE_REFS_TTL_MS + 1;
    expect(reader.read().has('x')).toBe(false);
    clock = 1_000_000;
    a.dispose();
    expect(storage.getItem(LIVE_IMAGE_REFS_KEY)).toBeNull();
  });

  it('storage cheio não derruba o registro: a carência de horas segue protegendo', () => {
    const storage = { getItem: () => null, setItem: () => { throw new DOMException('cheio', 'QuotaExceededError'); }, removeItem: () => {} };
    const { createLiveImageRegistry } = gcModule;
    const a = createLiveImageRegistry({ storage, tabId: 'a' });
    expect(a.set('editor', ['x'])).toBe(false);
    expect(a.read().has('x')).toBe(true);
  });
});

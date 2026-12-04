// Teste real 03/12 (item 2): referências do passo Marca não persistiam. No
// editor aparecia "Reenvie a imagem" e a criação falhava com "o arquivo não
// está neste navegador", terminando sem imagens. Regras: gravação que falha
// avisa na hora; referência ausente na geração fica de fora com aviso.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/utils/image-storage.js', () => ({
  vcImageFileToStorageDataUrl: async () => 'data:image/png;base64,AQID',
}));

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

/** IndexedDB simulado; `mode` controla a gravação: ok, quota ou perde os bytes. */
function mediaIndexedDB(state) {
  const rows = new Map();
  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => {},
    close: () => {},
    transaction: () => {
      const tx = {};
      let pending = 0;
      tx.objectStore = () => {
        const run = (operation) => {
          const req = {};
          pending += 1;
          queueMicrotask(() => {
            try {
              req.result = operation();
              req.onsuccess?.();
            } catch (error) {
              req.error = error;
              req.onerror?.();
              tx.error = error;
              queueMicrotask(() => tx.onabort?.());
              return;
            }
            pending -= 1;
            if (pending === 0) queueMicrotask(() => tx.oncomplete?.());
          });
          return req;
        };
        return {
          put: (entry) => run(() => {
            if (state.mode === 'quota') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
            if (state.mode !== 'lose') rows.set(entry.id, entry);
            return entry.id;
          }),
          get: (id) => run(() => rows.get(id)),
          getAllKeys: () => run(() => [...rows.keys()]),
          delete: (id) => run(() => rows.delete(id)),
        };
      };
      return tx;
    },
  };
  return {
    rows,
    open: () => {
      const request = { result: db };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
    deleteDatabase: vi.fn(),
  };
}

const owner = JSON.stringify('email:marca@example.test');
const file = () => new File([new Uint8Array([1, 2, 3])], 'referencia.png', { type: 'image/png' });

describe('Teste real 03/12: referências do passo Marca', () => {
  let state;
  let idb;

  beforeEach(async () => {
    vi.resetModules();
    state = { mode: 'ok' };
    idb = mediaIndexedDB(state);
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    vi.stubGlobal('indexedDB', idb);
    // Ambiente node: leitura de Blob para data URL como o navegador faz.
    vi.stubGlobal('FileReader', class {
      readAsDataURL(blob) {
        blob.arrayBuffer().then((buffer) => {
          this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString('base64')}`;
          this.onload?.();
        });
      }
    });
    const { SK } = await import('../../src/utils/storage.js');
    localStorage.setItem(SK.dataOwner, owner);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('envio normal grava e confere os bytes', async () => {
    const { storeProjectReference } = await import('../../src/utils/style-kit-storage.js');
    const ref = await storeProjectReference(file());
    expect(ref).toMatchObject({ name: 'referencia.png' });
    expect(idb.rows.get(ref.imageId)?.blob).toBeTruthy();
  });

  it('navegador cheio: o envio falha na hora com mensagem em português e código próprio', async () => {
    state.mode = 'quota';
    const { storeProjectReference } = await import('../../src/utils/style-kit-storage.js');
    await expect(storeProjectReference(file())).rejects.toMatchObject({
      code: 'storage_quota', message: expect.stringMatching(/sem espaço para guardar imagens/),
    });
  });

  it('gravação que "termina" sem guardar os bytes também avisa na hora', async () => {
    state.mode = 'lose';
    const { storeProjectReference } = await import('../../src/utils/style-kit-storage.js');
    await expect(storeProjectReference(file())).rejects.toMatchObject({ code: 'reference_not_stored' });
  });

  it('geração separa referência ausente: segue com as presentes e monta o aviso', async () => {
    const images = await import('../../src/utils/image-store.js');
    await images.imagePut('ref-presente', new Blob([new Uint8Array([1])], { type: 'image/png' }));
    const { splitAvailableKitReferences, missingKitReferencesMessage, resolveImageReferences } = await import('../../src/utils/style-kit-storage.js');
    const kit = { refImages: [
      { id: 'a', imageId: 'ref-presente', name: 'Produto' },
      { id: 'b', imageId: 'ref-apagada', name: 'Ambiente' },
    ] };
    // Antes: a referência ausente derrubava toda a resolução.
    await expect(resolveImageReferences(kit)).rejects.toThrow(/não está neste navegador/);
    const { kit: available, missing } = await splitAvailableKitReferences(kit);
    expect(missing.map(ref => ref.name)).toEqual(['Ambiente']);
    expect(available.refImages.map(ref => ref.id)).toEqual(['a']);
    const sources = await resolveImageReferences(available);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatch(/^data:image\/png;base64,/);
    expect(missingKitReferencesMessage(missing)).toMatch(/“Ambiente” não está neste navegador\. A geração segue sem ela/);
  });

  it('sem nada ausente devolve o mesmo kit (a leitura gravada continua presa a ele)', async () => {
    const images = await import('../../src/utils/image-store.js');
    await images.imagePut('ref-ok', new Blob([new Uint8Array([1])], { type: 'image/png' }));
    const { splitAvailableKitReferences } = await import('../../src/utils/style-kit-storage.js');
    const kit = { refImages: [{ id: 'a', imageId: 'ref-ok', name: 'Produto' }] };
    const result = await splitAvailableKitReferences(kit);
    expect(result.kit).toBe(kit);
    expect(result.missing).toEqual([]);
  });

  it('todas ausentes: a geração segue sem referência (lista vazia), nunca falha', async () => {
    const { splitAvailableKitReferences, resolveImageReferences, missingKitReferencesMessage } = await import('../../src/utils/style-kit-storage.js');
    const { kit, missing } = await splitAvailableKitReferences({ refImages: [
      { id: 'a', imageId: 'sumiu-1', name: 'Um' }, { id: 'b', imageId: 'sumiu-2', name: 'Dois' },
    ] });
    expect(kit.refImages).toEqual([]);
    expect(await resolveImageReferences(kit)).toEqual([]);
    expect(missingKitReferencesMessage(missing)).toMatch(/As referências “Um” e “Dois” não estão/);
  });
});

describe('erro de cota do armazenamento', () => {
  it('reconhece QuotaExceededError e variações', async () => {
    const { isStorageQuotaError } = await import('../../src/utils/image-store.js');
    expect(isStorageQuotaError(new DOMException('x', 'QuotaExceededError'))).toBe(true);
    expect(isStorageQuotaError({ code: 22 })).toBe(true);
    expect(isStorageQuotaError(new Error('Quota exceeded for origin'))).toBe(true);
    expect(isStorageQuotaError(new Error('Falha qualquer'))).toBe(false);
  });
});

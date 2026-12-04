// Teste real 03/12 (item 4): com a referência do kit apagada deste navegador,
// o salvamento na conta travava o projeto inteiro (packingFailed) para sempre.
// Regra: bytes que o IndexedDB confirma não existir não travam o save; a
// referência vai marcada como ausente e quem salva avisa. Falha transitória
// de leitura (IndexedDB bloqueado) continua travando para tentar de novo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindAccountDataWriteOwner, SK, unlockAccountDataWrites } from '../../src/utils/storage.js';

const imageMocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('../../src/utils/image-store.js', async (importOriginal) => ({
  ...(await importOriginal()),
  imagemComoDataUrl: imageMocks.read,
}));

import { packLibraryForCloud } from '../../src/utils/library-sync.js';
import { prepareProjectCloudPayload } from '../../src/utils/projects-cloud-sync.js';

const OWNER = 'email:alice@example.test';
const PRESENT = 'data:image/png;base64,AQID';

function storage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: (key) => { values.delete(key); },
    key: (index) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

const project = () => ({
  id: 'projeto-com-ref', name: 'Campanha', updatedAt: 1,
  doc: {
    slides: [{ id: 's1', title: 'Texto que precisa ir para a conta' }],
    styleKit: { refImages: [
      { id: 'r1', imageId: 'ref-presente', name: 'Produto', mention: 'produto' },
      { id: 'r2', imageId: 'ref-apagada', name: 'Ambiente' },
    ] },
  },
});

beforeEach(() => {
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
  localStorage.setItem(SK.dataOwner, JSON.stringify(OWNER));
  bindAccountDataWriteOwner(OWNER, { switchedHere: true });
  unlockAccountDataWrites();
  imageMocks.read.mockReset().mockImplementation(async (id) => (id === 'ref-presente' ? PRESENT : null));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('Teste real 03/12: referência ausente não trava o salvamento do projeto', () => {
  it('pacote segue: referência ausente marcada, nome e @menção preservados, sem packingFailed', async () => {
    const packed = await packLibraryForCloud({ library: [project()], brandRoster: [], libraryFolders: [] });
    expect(packed.packingFailed).toBe(0);
    expect(packed.missingReferences).toEqual(['Ambiente']);
    const refs = packed.manifest.docs[0].doc.styleKit.refImages;
    expect(refs[0]).toMatchObject({ id: 'r1', name: 'Produto', mention: 'produto', assetId: expect.any(String) });
    expect(refs[1]).toEqual({ id: 'r2', name: 'Ambiente', missing: true });
    expect(packed.assets.size).toBe(1);
  });

  it('save por projeto prepara o resto e devolve a lista para o aviso', async () => {
    const prepared = await prepareProjectCloudPayload(project(), { ownerId: OWNER, snapshot: {} });
    expect(prepared.entry.doc.slides[0].title).toBe('Texto que precisa ir para a conta');
    expect(prepared.missingReferences).toEqual(['Ambiente']);
  });

  it('IndexedDB bloqueado (leitura falha) continua travando para tentar de novo', async () => {
    imageMocks.read.mockImplementation(async (id) => {
      if (id === 'ref-apagada') throw new Error('IndexedDB bloqueado');
      return PRESENT;
    });
    await expect(prepareProjectCloudPayload(project(), { ownerId: OWNER, snapshot: {} }))
      .rejects.toMatchObject({ code: 'project_asset_too_large' });
  });

  it('referência de card (@menção) ausente também não trava e fica marcada', async () => {
    const entry = { id: 'p2', name: 'Cards', doc: { slides: [{ id: 's1', imageReferences: [
      { id: 'c1', imageId: 'ref-apagada', name: 'Mascote', mention: 'mascote' },
    ] }] } };
    const packed = await packLibraryForCloud({ library: [entry], brandRoster: [], libraryFolders: [] });
    expect(packed.packingFailed).toBe(0);
    expect(packed.manifest.docs[0].doc.slides[0].imageReferences).toEqual([
      { id: 'c1', name: 'Mascote', mention: 'mascote', missing: true },
    ]);
  });

  it('revisão 03/12: referência que voltou da nuvem já marcada como ausente salva de novo sem travar', async () => {
    const roundTrip = { id: 'projeto-volta', name: 'Volta', updatedAt: 2, doc: {
      slides: [{ id: 's1', title: 'Editado em outro aparelho' }],
      styleKit: { refImages: [{ id: 'r2', name: 'Ambiente', missing: true }] },
    } };
    const packed = await packLibraryForCloud({ library: [roundTrip], brandRoster: [], libraryFolders: [] });
    expect(packed.packingFailed).toBe(0);
    expect(packed.manifest.docs[0].doc.styleKit.refImages).toEqual([{ id: 'r2', name: 'Ambiente', missing: true }]);
  });
});

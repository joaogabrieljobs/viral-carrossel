// Versão nova no ar (03/12, ZEUS 8): a aba aberta antes da publicação gerou
// com as regras antigas. Antes de gerar, o app compara o pacote carregado com
// o publicado.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isNewVersionAvailable, loadedBundle, publishedBundle, resetVersionCheckForTests, declineNewVersion, newVersionDeclined } from '../../src/utils/app-version.js';

const doc = src => ({ querySelectorAll: () => [{ getAttribute: () => src }] });
const html = bundle => `<html><head><script type="module" crossorigin src="${bundle}"></script></head></html>`;
const ok = body => vi.fn(async () => ({ ok: true, text: async () => body }));

beforeEach(() => resetVersionCheckForTests());

describe('versão nova no ar', () => {
  it('lê o pacote carregado e o publicado', () => {
    expect(loadedBundle(doc('/assets/index-BYtg53GG.js'))).toBe('/assets/index-BYtg53GG.js');
    expect(loadedBundle(doc('/src/main.jsx'))).toBe('');
    expect(publishedBundle(html('/assets/index-DUJPTMuL.js'))).toBe('/assets/index-DUJPTMuL.js');
  });

  it('pacote publicado diferente do carregado: versão nova', async () => {
    const fetchImpl = ok(html('/assets/index-DUJPTMuL.js'));
    expect(await isNewVersionAvailable({ fetchImpl, doc: doc('/assets/index-BYtg53GG.js'), now: 1000 })).toBe(true);
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  });

  it('mesmo pacote, desenvolvimento, sem rede ou resposta sem pacote: nada bloqueia', async () => {
    expect(await isNewVersionAvailable({ fetchImpl: ok(html('/assets/index-BYtg53GG.js')), doc: doc('/assets/index-BYtg53GG.js'), now: 1000 })).toBe(false);
    resetVersionCheckForTests();
    const devFetch = ok(html('/assets/index-X.js'));
    expect(await isNewVersionAvailable({ fetchImpl: devFetch, doc: doc('/src/main.jsx'), now: 1000 })).toBe(false);
    expect(devFetch).not.toHaveBeenCalled();
    expect(await isNewVersionAvailable({ fetchImpl: vi.fn(async () => { throw new Error('offline'); }), doc: doc('/assets/index-A.js'), now: 1000 })).toBe(false);
    expect(await isNewVersionAvailable({ fetchImpl: vi.fn(async () => ({ ok: false })), doc: doc('/assets/index-A.js'), now: 1000 })).toBe(false);
    expect(await isNewVersionAvailable({ fetchImpl: ok('<html></html>'), doc: doc('/assets/index-A.js'), now: 1000 })).toBe(false);
  });

  it('a resposta vale por um minuto; Cancelar vale para a aba', async () => {
    const fetchImpl = ok(html('/assets/index-NEW.js'));
    await isNewVersionAvailable({ fetchImpl, doc: doc('/assets/index-OLD.js'), now: 1000 });
    expect(await isNewVersionAvailable({ fetchImpl, doc: doc('/assets/index-OLD.js'), now: 30_000 })).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(newVersionDeclined()).toBe(false);
    declineNewVersion();
    expect(newVersionDeclined()).toBe(true);
  });

  it('a geração confere a versão antes de qualquer pedido', () => {
    const source = readFileSync(new URL('../../ViralCarrossel.jsx', import.meta.url), 'utf8');
    const start = source.indexOf('const handleGenerate = async ({');
    const body = source.slice(start, start + 4000);
    expect(body.indexOf('confirmLatestVersion()')).toBeGreaterThan(0);
    expect(body.indexOf('confirmLatestVersion()')).toBeLessThan(body.indexOf('startAIJob()') < 0 ? Infinity : body.indexOf('startAIJob()'));
  });
});

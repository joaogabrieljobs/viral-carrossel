// MOONT-0912-03: teto de imagens da biblioteca e de partilhas por conta.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeReq, makeRes } from '../helpers/http.js';

const auth = vi.hoisted(() => ({ customerId: 'cus_cheia' }));
vi.mock('../../api/_lib/require-access.js', () => ({
  requireActiveSubscription: async () => ({ customerId: auth.customerId, email: 'dona@teste.exemplo' }),
}));
// A revogação do dono lê a sessão direto (MOONT-0912-06), sem exigir plano.
vi.mock('../../api/_lib/access.js', async (original) => ({
  ...await original(), readCurrentAccessCookie: async () => ({ customerId: auth.customerId }),
}));
vi.mock('../../api/_lib/rate-limit.js', () => ({ consumeRateLimit: async () => null, rateLimitResponse: vi.fn() }));

import librarySync from '../../api/library-sync.js';
import projectShare from '../../api/project-share.js';
import { resetLibrarySyncStoreForTests } from '../../api/_lib/library-sync-store.js';
import { resetShareMemory } from '../../api/_lib/project-share-store.js';

// PNG 1x1 válido (67 bytes).
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const PNG_BYTES = Buffer.from(PNG.split(',')[1], 'base64').length;

async function call(handler, body) {
  const res = makeRes();
  await handler(makeReq({ method: 'POST', body }), res);
  return res;
}

beforeEach(() => {
  resetLibrarySyncStoreForTests();
  resetShareMemory();
  auth.customerId = 'cus_cheia';
});
afterEach(() => vi.unstubAllEnvs());

describe('MOONT-0912-03 teto de imagens por conta', () => {
  it('1000 assetIds: aceita até o teto e recusa o resto com 413', async () => {
    vi.stubEnv('LIBRARY_ASSET_BYTES_MAX_PER_ACCOUNT', String(PNG_BYTES * 500));
    const status = [];
    for (let i = 0; i < 1000; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const res = await call(librarySync, { action: 'putAsset', assetId: `img_${i}`, dataUrl: PNG });
      status.push(res.statusCode);
    }
    expect(status.filter((s) => s === 200)).toHaveLength(500);
    expect(status.filter((s) => s === 413)).toHaveLength(500);
    expect(status.slice(500).every((s) => s === 413)).toBe(true);
  });

  it('reenviar a mesma imagem não soma; outra conta tem teto próprio', async () => {
    vi.stubEnv('LIBRARY_ASSET_BYTES_MAX_PER_ACCOUNT', String(PNG_BYTES * 2));
    for (let i = 0; i < 5; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      expect((await call(librarySync, { action: 'putAsset', assetId: 'img_mesma', dataUrl: PNG })).statusCode).toBe(200);
    }
    expect((await call(librarySync, { action: 'putAsset', assetId: 'img_2', dataUrl: PNG })).statusCode).toBe(200);
    const cheia = await call(librarySync, { action: 'putAsset', assetId: 'img_3', dataUrl: PNG });
    expect(cheia.statusCode).toBe(413);
    expect(cheia.body.code).toBe('library_account_storage_full');
    auth.customerId = 'cus_outra';
    expect((await call(librarySync, { action: 'putAsset', assetId: 'img_3', dataUrl: PNG })).statusCode).toBe(200);
  });
});

describe('MOONT-0912-03 teto de partilhas por conta', () => {
  const criar = () => call(projectShare, { action: 'create', name: 'Equipe', doc: { slides: [{ title: 'x' }] } });

  it('recusa com 413 acima do número de partilhas ativas e libera ao revogar', async () => {
    vi.stubEnv('SHARE_ACTIVE_MAX_PER_ACCOUNT', '3');
    const codes = [];
    for (let i = 0; i < 3; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const res = await criar();
      expect(res.statusCode).toBe(201);
      codes.push(res.body.code);
    }
    expect((await criar()).statusCode).toBe(413);
    expect((await call(projectShare, { action: 'revoke', code: codes[0] })).statusCode).toBe(200);
    expect((await criar()).statusCode).toBe(201);
  });

  it('recusa com 413 acima do teto de bytes de partilhas', async () => {
    vi.stubEnv('SHARE_BYTES_MAX_PER_ACCOUNT', '5000');
    const grande = { slides: [{ title: 'x'.repeat(3000) }] };
    expect((await call(projectShare, { action: 'create', name: 'A', doc: grande })).statusCode).toBe(201);
    expect((await call(projectShare, { action: 'create', name: 'B', doc: grande })).statusCode).toBe(413);
  });
});

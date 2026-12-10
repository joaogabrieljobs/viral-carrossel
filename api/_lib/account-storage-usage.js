/**
 * Teto de armazenamento por conta (MOONT-0912-03).
 *
 * Projetos já têm teto no Postgres (100 MB). Imagens da biblioteca (Blob) e
 * partilhas não tinham: um assinante podia encher o Blob limitado só pelo
 * rate limit por IP. Aqui fica um livro-razão leve por conta:
 *   { assets: { chave: bytes }, shares: { código: { bytes, expiresAt } } }
 * Reenviar a mesma chave substitui o valor anterior (não soma duas vezes).
 *
 * Armazenamento: Upstash quando configurado, senão Blob privado, senão memória
 * (só dev/test). Leitura que falha recusa a gravação (503): nunca libera
 * espaço com base num total que não foi lido.
 *
 * Limite conhecido: duas gravações simultâneas da mesma conta podem passar o
 * teto por uma imagem (último a escrever vence). Para um teto rígido, mover o
 * livro-razão para uma linha no Postgres com UPDATE condicional.
 */
import { put, get } from '@vercel/blob';
import { isUpstashDisabled } from './upstash-config.js';

const KEY_PREFIX = 'vc:account-storage:';
const BLOB_PREFIX = 'account-storage/';
const memory = new Map();

export const DEFAULT_LIBRARY_ASSET_BYTES_MAX = 500_000_000;
export const DEFAULT_SHARE_ACTIVE_MAX = 50;
export const DEFAULT_SHARE_BYTES_MAX = 200_000_000;

function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export function storageLimits(env = process.env) {
  return {
    libraryAssetBytes: positiveInt(env.LIBRARY_ASSET_BYTES_MAX_PER_ACCOUNT, DEFAULT_LIBRARY_ASSET_BYTES_MAX),
    activeShares: positiveInt(env.SHARE_ACTIVE_MAX_PER_ACCOUNT, DEFAULT_SHARE_ACTIVE_MAX),
    shareBytes: positiveInt(env.SHARE_BYTES_MAX_PER_ACCOUNT, DEFAULT_SHARE_BYTES_MAX),
  };
}

const inTest = () => process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
const allowMemory = () => inTest() || process.env.NODE_ENV === 'development';

function hasUpstash() {
  if (inTest() || isUpstashDisabled()) return false;
  return !!(process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim());
}

function hasBlob() {
  if (inTest()) return false;
  return !!(process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN));
}

async function upstash(command) {
  const base = process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '');
  const res = await fetch(base, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN.trim()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`Upstash ${res.status}`);
  return (await res.json())?.result;
}

function unavailable() {
  return Object.assign(new Error('Não foi possível conferir o espaço usado pela conta. Tente novamente em instantes.'), {
    code: 'account_storage_unavailable',
  });
}

function emptyLedger() { return { assets: {}, shares: {} }; }

function normalize(raw) {
  const ledger = raw && typeof raw === 'object' ? raw : {};
  return {
    assets: ledger.assets && typeof ledger.assets === 'object' ? ledger.assets : {},
    shares: ledger.shares && typeof ledger.shares === 'object' ? ledger.shares : {},
  };
}

/** null = sem armazenamento algum (produção mal configurada): a gravação principal já falha. */
async function readLedger(ownerId) {
  try {
    if (hasUpstash()) {
      const value = await upstash(['GET', `${KEY_PREFIX}${ownerId}`]);
      return normalize(value ? JSON.parse(value) : null);
    }
    if (hasBlob()) {
      const result = await get(`${BLOB_PREFIX}${ownerId}.json`, { access: 'private', useCache: false });
      if (result === null) return emptyLedger();
      const text = await new Response(result.stream).text();
      return normalize(JSON.parse(text));
    }
  } catch {
    throw unavailable();
  }
  if (allowMemory()) return normalize(memory.has(ownerId) ? JSON.parse(memory.get(ownerId)) : null);
  return null;
}

async function writeLedger(ownerId, ledger) {
  const serialized = JSON.stringify(ledger);
  try {
    if (hasUpstash()) {
      if (await upstash(['SET', `${KEY_PREFIX}${ownerId}`, serialized]) !== 'OK') throw new Error('sem OK');
      return;
    }
    if (hasBlob()) {
      await put(`${BLOB_PREFIX}${ownerId}.json`, serialized, {
        access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json',
      });
      return;
    }
  } catch {
    throw unavailable();
  }
  if (allowMemory()) memory.set(ownerId, serialized);
}

const sum = (values) => values.reduce((total, n) => total + (Number(n) || 0), 0);

/**
 * Reserva `bytes` para a imagem `key` da conta. Recusa com
 * `library_account_storage_full` (413) se passar do teto.
 */
export async function reserveLibraryAssetBytes(ownerId, key, bytes, env = process.env) {
  if (!ownerId || !key) return;
  const ledger = await readLedger(ownerId);
  if (!ledger) return;
  const { libraryAssetBytes } = storageLimits(env);
  const current = sum(Object.values(ledger.assets)) - (Number(ledger.assets[key]) || 0);
  if (current + bytes > libraryAssetBytes) {
    throw Object.assign(new Error(
      // Imagens da biblioteca não são apagadas da nuvem quando o projeto sai
      // (endereçadas por conteúdo), então apagar projeto não libera espaço.
      'Sua conta chegou ao limite de imagens guardadas na nuvem. As imagens novas continuam neste aparelho. Para ampliar o espaço, escreva para contato@elevessytech.com.br.',
    ), { code: 'library_account_storage_full', usedBytes: current, limitBytes: libraryAssetBytes });
  }
  if (ledger.assets[key] === bytes) return;
  ledger.assets[key] = bytes;
  await writeLedger(ownerId, ledger);
}

/**
 * Registra (ou atualiza) a partilha `code` da conta dona. Partilha vencida
 * sai da conta. Recusa com `share_account_limit` ou `share_account_too_large`.
 */
export async function reserveShare(ownerId, code, bytes, expiresAt, env = process.env, now = Date.now()) {
  if (!ownerId || !code) return;
  const ledger = await readLedger(ownerId);
  if (!ledger) return;
  const { activeShares, shareBytes } = storageLimits(env);
  for (const [c, entry] of Object.entries(ledger.shares)) {
    if (!(Number(entry?.expiresAt) > now)) delete ledger.shares[c];
  }
  const others = Object.entries(ledger.shares).filter(([c]) => c !== code);
  if (!ledger.shares[code] && others.length >= activeShares) {
    throw Object.assign(new Error(
      `Sua conta já tem ${activeShares} partilhas ativas. Revogue uma antes de criar outra.`,
    ), { code: 'share_account_limit' });
  }
  if (sum(others.map(([, e]) => e.bytes)) + bytes > shareBytes) {
    throw Object.assign(new Error(
      'As partilhas desta conta chegaram ao limite de espaço. Revogue partilhas antigas ou reduza as imagens.',
    ), { code: 'share_account_too_large' });
  }
  ledger.shares[code] = { bytes, expiresAt };
  await writeLedger(ownerId, ledger);
}

export async function releaseShare(ownerId, code) {
  if (!ownerId || !code) return;
  const ledger = await readLedger(ownerId);
  if (!ledger || !ledger.shares[code]) return;
  delete ledger.shares[code];
  await writeLedger(ownerId, ledger);
}

export function resetAccountStorageUsageForTests() {
  memory.clear();
}

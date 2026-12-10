/**
 * Sync da biblioteca por conta autenticada (multiutilizador).
 * GET  → meta ou manifesto completo (?full=1) ou asset (?asset=id)
 * POST → action: push | putAsset | putAssetChunk | status
 */
import { applyCors } from './_lib/cors.js';
import { publicErrorBody } from './_lib/public-error.js';
import { requireActiveSubscription } from './_lib/require-access.js';
import { consumeRateLimit, rateLimitResponse } from './_lib/rate-limit.js';
import {
  getLibrarySyncMeta as getLegacyLibrarySyncMeta,
  getLibraryManifest as getLegacyLibraryManifest,
  putLibraryManifest as putLegacyLibraryManifest,
  putLibraryAsset,
  putLibraryAssetChunk,
  getLibraryAsset,
  resolveLibraryOwnerId,
} from './_lib/library-sync-store.js';
import {
  getLibrarySyncMeta as getPostgresLibrarySyncMeta,
  getLibraryManifest as getPostgresLibraryManifest,
  putLibraryManifest as putPostgresLibraryManifest,
} from './_lib/library-sync-postgres.js';

export const config = { maxDuration: 60 };

// DB-06: a resposta de uma função da Vercel tem teto de 4,5 MB e o boot ainda
// lê a biblioteca inteira de uma vez. Enquanto a leitura em páginas não chega,
// o tamanho fica no log para sabermos quão perto a maior conta está.
export const FULL_MANIFEST_LOG_BYTES = 1_000_000;
export const FULL_MANIFEST_WARN_BYTES = 3_500_000;

function logFullManifestSize(payload) {
  try {
    const bytes = Buffer.byteLength(JSON.stringify(payload));
    if (bytes < FULL_MANIFEST_LOG_BYTES) return;
    const projects = Array.isArray(payload.manifest?.docs) ? payload.manifest.docs.length : null;
    if (bytes >= FULL_MANIFEST_WARN_BYTES) {
      console.warn('[library-sync] full_manifest_near_limit', bytes, 'projects', projects);
    } else {
      console.info('[library-sync] full_manifest_bytes', bytes, 'projects', projects);
    }
  } catch { /* medir nunca pode impedir a leitura da biblioteca */ }
}

function parseBody(req) {
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return req.body && typeof req.body === 'object' ? req.body : {};
}

function ownerId(access) {
  return resolveLibraryOwnerId(access || {});
}

function libraryMetadataStore() {
  if (process.env.LIBRARY_SYNC_BACKEND === 'postgres') {
    return {
      getLibrarySyncMeta: getPostgresLibrarySyncMeta,
      getLibraryManifest: getPostgresLibraryManifest,
      putLibraryManifest: putPostgresLibraryManifest,
    };
  }
  return {
    getLibrarySyncMeta: getLegacyLibrarySyncMeta,
    getLibraryManifest: getLegacyLibraryManifest,
    putLibraryManifest: putLegacyLibraryManifest,
  };
}

function mapStoreError(e) {
  const code = e?.code || '';
  if (code === 'library_asset_incomplete') {
    return { status: 409, body: { error: e.message, code } };
  }
  if (code === 'library_conflict') {
    return {
      status: 409,
      body: {
        error: e.message,
        code,
        cloudRevision: e.cloudRevision,
        cloudUpdatedAt: e.cloudUpdatedAt,
      },
    };
  }
  if (code === 'library_too_large' || code === 'library_asset_too_large'
    || code === 'project_account_limit' || code === 'project_account_too_large'
    || code === 'library_account_storage_full') {
    return { status: 413, body: { error: e.message, code } };
  }
  if (code === 'library_storage_unconfigured' || code === 'library_storage_unavailable'
    || code === 'account_storage_unavailable') {
    return { status: 503, body: { error: e.message, code } };
  }
  if (code === 'library_bad_owner' || code === 'library_bad_manifest' || code === 'library_bad_asset') {
    return { status: 400, body: { error: e.message, code } };
  }
  // MOONT-0912-12: erro de biblioteca externa (pg, rede, Blob) não chega cru ao usuário.
  return { status: 500, body: publicErrorBody(e, 'library_sync_error',
    'Não foi possível sincronizar a biblioteca agora. Seus projetos continuam neste aparelho; tente novamente em instantes.') };
}

export default async function handler(req, res) {
  applyCors(req, res, { credentials: true });
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (!['GET', 'POST'].includes(req.method)) {
    return res.status(405).json({ error: 'Use GET ou POST' });
  }

  const limited = await consumeRateLimit(req, {
    limit: 180,
    windowMs: 60_000,
    keyPrefix: 'library-sync',
  });
  if (limited) return rateLimitResponse(res, limited.retryAfterSec);

  const access = await requireActiveSubscription(req, res, { asJson: true });
  if (!access) return;

  const customerId = ownerId(access);
  if (!customerId) {
    return res.status(401).json({ error: 'Sessão sem identificador de conta.' });
  }

  try {
    const { getLibrarySyncMeta, getLibraryManifest, putLibraryManifest } = libraryMetadataStore();
    if (req.method === 'GET') {
      const assetId = req.query?.asset || req.query?.a || '';
      if (assetId) {
        const rawPart = req.query?.part;
        if (rawPart !== undefined && (typeof rawPart !== 'string' || !/^\d{1,2}$/.test(rawPart))) {
          return res.status(400).json({ error: 'Índice da parte inválido.', code: 'library_bad_asset' });
        }
        const asset = await getLibraryAsset(customerId, assetId, {
          part: rawPart === undefined ? undefined : Number(rawPart),
        });
        if (!asset) return res.status(404).json({ error: 'Asset não encontrado.' });
        return res.status(200).json({ ok: true, asset });
      }
      const full = req.query?.full === '1' || req.query?.full === 'true';
      if (full) {
        const manifest = await getLibraryManifest(customerId);
        if (!manifest) {
          return res.status(404).json({ error: 'Nenhuma biblioteca na nuvem para esta conta.', empty: true });
        }
        const payload = { ok: true, manifest };
        logFullManifestSize(payload);
        return res.status(200).json(payload);
      }
      const meta = await getLibrarySyncMeta(customerId);
      if (!meta) {
        return res.status(200).json({ ok: true, empty: true, meta: null });
      }
      return res.status(200).json({ ok: true, empty: false, meta });
    }

    const body = parseBody(req);
    const action = String(body.action || 'status').toLowerCase();

    if (action === 'status') {
      const meta = await getLibrarySyncMeta(customerId);
      return res.status(200).json({
        ok: true,
        empty: !meta,
        meta: meta || null,
        customerId,
        email: access.email || null,
      });
    }

    // action já vem em minúsculas (putAsset → putasset)
    if (action === 'putassetchunk') {
      const saved = await putLibraryAssetChunk(customerId, body.assetId, {
        index: body.index, total: body.total, totalChars: body.totalChars, data: body.data,
      });
      return res.status(200).json({ ok: true, ...saved });
    }

    if (action === 'putasset') {
      const saved = await putLibraryAsset(customerId, body.assetId, {
        dataUrl: body.dataUrl,
        contentType: body.contentType,
      });
      return res.status(200).json({ ok: true, ...saved });
    }

    if (action === 'push') {
      if (process.env.LIBRARY_SYNC_BACKEND === 'postgres') {
        // MOO-22: com Postgres a interface V2 grava cada projeto por
        // /api/projects, com versão por linha. O push legado aceitava force e
        // ausência de baseRevision e decidia pelo relógio do cliente, então um
        // bundle antigo podia desfazer uma edição mais nova de outro aparelho.
        // Recusar sem gravar: o bundle antigo mostra a mensagem e os dados
        // continuam no navegador até a página ser atualizada.
        return res.status(410).json({
          error: 'Esta versão do Moont está desatualizada. Atualize a página para salvar seus projetos na nuvem.',
          code: 'library_push_retired',
        });
      }
      const { manifest, meta } = await putLibraryManifest(
        customerId,
        {
          ...(body.manifest && typeof body.manifest === 'object' ? body.manifest : {}),
          email: access.email || body.manifest?.email || null,
        },
        {
          baseRevision: body.baseRevision,
          force: body.force === true,
          // replace=true só quando o cliente pede encolher de propósito.
          replace: body.replace === true || body.allowShrink === true,
        },
      );
      return res.status(200).json({
        ok: true,
        revision: meta.revision,
        updatedAt: meta.updatedAt,
        projectCount: meta.projectCount,
        assetIds: meta.assetIds,
        manifestRevision: manifest.revision,
      });
    }

    return res.status(400).json({ error: 'Ação inválida. Use status, putAsset, putAssetChunk ou push.' });
  } catch (e) {
    const mapped = mapStoreError(e);
    if (mapped.status >= 500) {
      console.error('[library-sync]', e?.code || 'library_error',
        e?.storageDiagnostics ? JSON.stringify(e.storageDiagnostics) : e?.message || 'Falha no sync');
    }
    return res.status(mapped.status).json(mapped.body);
  }
}

import { createHash, randomBytes } from 'node:crypto';
import { getCurrentAgentSecurityContext } from './agent-token-store.js';
import { getPostgresConnection } from './postgres-connection.js';
import { AGENT_SCOPES } from '../../shared/agent-scopes.js';

const RESOURCE = 'https://moont.ai/mcp';
const SCOPES = new Set(AGENT_SCOPES);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash = value => createHash('sha256').update(String(value)).digest('hex');
const secret = prefix => `${prefix}${randomBytes(32).toString('base64url')}`;
export const oauthResource = RESOURCE;

// Claude still supports both the 2025-03-26 and 2025-06-18 MCP auth
// specifications. The older flow does not send RFC 8707 `resource`, so the
// only resource served by this authorization server is the safe default.
export function normalizeOAuthResource(value) {
  if (value == null || value === '') return RESOURCE;
  if (value !== RESOURCE) fail('invalid_target', 'Recurso OAuth inválido.');
  return RESOURCE;
}

function fail(code, message, status = 400) { throw Object.assign(new Error(message), { code, status }); }
export function normalizeScopes(value) {
  const list = String(value || 'projects:read').split(/\s+/).filter(Boolean);
  if (!list.length || list.some(item => !SCOPES.has(item))) fail('invalid_scope', 'Permissões inválidas.');
  return [...new Set(list)];
}
export function normalizeOAuthRedirectUri(value) {
  try {
    const url = new URL(value);
    const loopback = url.protocol === 'http:'
      && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !loopback) || url.username || url.password || url.hash) throw new Error();
    return url.toString();
  } catch { fail('invalid_redirect_uri', 'Endereço de retorno inválido.'); }
}
const redirect = normalizeOAuthRedirectUri;

export async function registerOAuthClient(input) {
  let redirectUris = input?.redirect_uris;
  if (typeof redirectUris === 'string') {
    try { redirectUris = JSON.parse(redirectUris); }
    catch { redirectUris = redirectUris.split(/\s+/).filter(Boolean); }
  }
  const uris = Array.isArray(redirectUris) ? [...new Set(redirectUris.map(redirect))] : [];
  if (!uris.length || uris.length > 50) fail('invalid_client_metadata', 'Informe os endereços de retorno.');
  const name = String(input?.client_name || 'Cliente MCP').trim().slice(0, 100);
  const rows = await getPostgresConnection().unsafe(
    `INSERT INTO moont.oauth_clients (client_name, redirect_uris) VALUES ($1, $2::text[])
     RETURNING client_id, client_name, redirect_uris`, [name, uris],
  );
  return { client_id: rows[0].client_id, client_name: rows[0].client_name, redirect_uris: rows[0].redirect_uris,
    client_id_issued_at: Math.floor(Date.now() / 1000), token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] };
}

export async function validateOAuthRequest({ clientId, redirectUri, resource, scope }) {
  normalizeOAuthResource(resource);
  if (!UUID.test(String(clientId || ''))) fail('invalid_request', 'Cliente inválido.');
  const rows = await getPostgresConnection().unsafe(
    `SELECT client_id, client_name, redirect_uris FROM moont.oauth_clients WHERE client_id = $1::uuid`, [clientId],
  );
  const cleanRedirect = redirect(redirectUri);
  if (!rows[0] || !rows[0].redirect_uris.includes(cleanRedirect)) fail('invalid_request', 'Cliente ou retorno não autorizado.');
  return { client: rows[0], redirectUri: cleanRedirect, scopes: normalizeScopes(scope) };
}

export async function createAuthorizationCode({ clientId, ownerId, redirectUri, scopes, codeChallenge }) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(String(codeChallenge || ''))) fail('invalid_request', 'PKCE S256 obrigatório.');
  const code = secret('moont_code_');
  const identity = await getCurrentAgentSecurityContext(ownerId);
  await getPostgresConnection().unsafe(
    `INSERT INTO moont.oauth_codes
      (code_hash, client_id, owner_id, redirect_uri, resource, scopes, code_challenge,
       agent_epoch, account_id, expires_at)
     VALUES ($1, $2::uuid, $3, $4, $5, $6::text[], $7, $8, $9::uuid, now() + interval '5 minutes')`,
    [hash(code), clientId, ownerId, redirectUri, RESOURCE, scopes, codeChallenge,
      identity.agentEpoch, identity.accountId],
  );
  return code;
}

export async function consumeAuthorizationCode({ code, clientId, redirectUri, resource, verifier }) {
  normalizeOAuthResource(resource);
  if (!UUID.test(String(clientId || '')) || !/^[A-Za-z0-9._~-]{43,128}$/.test(String(verifier || ''))) fail('invalid_grant', 'Código inválido.');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const sql = getPostgresConnection();
  const ownerRows = await sql.unsafe(
    `SELECT owner_id FROM moont.oauth_codes
     WHERE code_hash = $1 AND used_at IS NULL AND expires_at > now()`,
    [hash(code)],
  );
  const ownerId = ownerRows[0]?.owner_id;
  if (!ownerId) fail('invalid_grant', 'Código inválido ou expirado.');
  const identity = await getCurrentAgentSecurityContext(ownerId);
  return sql.begin(async tx => {
    const rows = await tx.unsafe(
      `SELECT c.*, client.client_name
       FROM moont.oauth_codes c
       JOIN moont.oauth_clients client ON client.client_id = c.client_id
       WHERE c.code_hash = $1 FOR UPDATE OF c`, [hash(code)],
    );
    const row = rows[0];
    if (!row || row.used_at || Date.parse(row.expires_at) <= Date.now() || row.client_id !== clientId
      || row.redirect_uri !== redirect(redirectUri) || row.resource !== RESOURCE || row.code_challenge !== challenge) {
      fail('invalid_grant', 'Código inválido ou expirado.');
    }
    if (row.agent_epoch == null
      || String(row.agent_epoch || '') !== String(identity.agentEpoch || '')
      || String(row.account_id || '') !== String(identity.accountId || '')) {
      fail('invalid_grant', 'Código encerrado após uma alteração de segurança.');
    }
    await tx.unsafe(`UPDATE moont.oauth_codes SET used_at = now() WHERE code_hash = $1`, [hash(code)]);
    return { ownerId: row.owner_id, scopes: row.scopes, clientName: row.client_name,
      securitySnapshot:identity };
  });
}

export async function createRefreshToken({ clientId, ownerId, scopes }, {
  connection = null, identity: knownIdentity = null,
} = {}) {
  const token = secret('moont_refresh_');
  const identity = knownIdentity || await getCurrentAgentSecurityContext(ownerId);
  const sql = connection || getPostgresConnection();
  try {
    await sql.unsafe(
      `INSERT INTO moont.oauth_refresh_tokens
        (token_hash, client_id, owner_id, resource, scopes, agent_epoch, account_id, expires_at)
       VALUES ($1, $2::uuid, $3, $4, $5::text[], $6, $7::uuid, now() + interval '30 days')`,
      [hash(token), clientId, ownerId, RESOURCE, scopes, identity.agentEpoch, identity.accountId],
    );
  } catch (error) {
    // Compatibilidade durante a implantação: mesmo antes da migração, o
    // `created_at` é comparado com `session_revoked_before` na renovação.
    // Dentro de uma transação Postgres, a primeira falha já aborta o bloco;
    // nesse caso deixe tudo fazer rollback (inclusive o refresh antigo).
    if (error?.code !== '42703' || connection) throw error;
    await sql.unsafe(
      `INSERT INTO moont.oauth_refresh_tokens
        (token_hash, client_id, owner_id, resource, scopes, expires_at)
       VALUES ($1, $2::uuid, $3, $4, $5::text[], now() + interval '30 days')`,
      [hash(token), clientId, ownerId, RESOURCE, scopes],
    );
  }
  return token;
}

/** Revoga a credencial recém-emitida ou, apó mudança de segurança, toda a família. */
export async function revokeRefreshToken({ token, ownerId, revokeFamily = false, clientId = null }) {
  if (typeof ownerId !== 'string' || !ownerId || ownerId.length > 255) return false;
  const sql = getPostgresConnection();
  if (clientId != null && !UUID.test(String(clientId))) return false;
  const rows = revokeFamily
    ? await sql.unsafe(
      `UPDATE moont.oauth_refresh_tokens SET revoked_at = now()
       WHERE owner_id = $1
         AND ($2::uuid IS NULL OR client_id = $2::uuid)
         AND revoked_at IS NULL RETURNING token_hash`, [ownerId, clientId],
    )
    : await sql.unsafe(
      `UPDATE moont.oauth_refresh_tokens SET revoked_at = now()
       WHERE owner_id = $1 AND token_hash = $2 AND revoked_at IS NULL RETURNING token_hash`,
      [ownerId, hash(token)],
    );
  return rows.length > 0;
}

const REFRESH_REUSE_GRACE_MS = 10_000;

async function revokeOAuthConnection(sql, ownerId, clientId) {
  await sql.unsafe(
    `UPDATE moont.oauth_refresh_tokens SET revoked_at = now()
     WHERE owner_id = $1 AND client_id = $2::uuid AND revoked_at IS NULL`, [ownerId, clientId]);
  await sql.unsafe(
    `UPDATE moont.agent_tokens SET revoked_at = now()
     WHERE owner_id = $1 AND oauth_client_id = $2::uuid AND revoked_at IS NULL`, [ownerId, clientId]);
}

/** Nova autorização do mesmo cliente encerra os refresh anteriores (MOO-04). */
export async function revokeSupersededRefreshTokens(ownerId, clientId, keepToken) {
  if (typeof ownerId !== 'string' || !ownerId || !UUID.test(String(clientId || ''))) return 0;
  const rows = await getPostgresConnection().unsafe(
    `UPDATE moont.oauth_refresh_tokens SET revoked_at = now()
     WHERE owner_id = $1 AND client_id = $2::uuid AND token_hash <> $3 AND revoked_at IS NULL
     RETURNING token_hash`, [ownerId, clientId, hash(keepToken)]);
  return rows.length;
}

export async function rotateRefreshToken({ token, clientId, resource, issue = null }) {
  normalizeOAuthResource(resource);
  if (!UUID.test(String(clientId || ''))) fail('invalid_grant', 'Renovação inválida.');
  const sql = getPostgresConnection();
  // Resolva o contexto da conta antes de abrir a transação. A consulta de
  // identidade também usa o pool Postgres; executá-la com a linha de refresh
  // bloqueada pode esgotar um pool pequeno quando duas renovações concorrem.
  const ownerRows = await sql.unsafe(
    `SELECT owner_id, revoked_at FROM moont.oauth_refresh_tokens
     WHERE token_hash = $1 AND client_id = $2::uuid AND resource = $3
       AND expires_at > now()`,
    [hash(token), clientId, RESOURCE],
  );
  const reused = ownerRows[0]?.revoked_at ? ownerRows[0] : null;
  if (reused) {
    // Refresh já usado e reapresentado (MOO-04): alguém tem uma cópia. Fora
    // de uma janela curta (cliente que repetiu porque a resposta se perdeu),
    // derruba refresh e acesso da conexão inteira (conta + cliente).
    const revokedAgoMs = Date.now() - Date.parse(reused.revoked_at);
    if (revokedAgoMs > REFRESH_REUSE_GRACE_MS) await revokeOAuthConnection(sql, reused.owner_id, clientId);
    fail('invalid_grant', 'Renovação inválida ou expirada.');
  }
  const ownerId = ownerRows[0]?.owner_id;
  if (!ownerId) fail('invalid_grant', 'Renovação inválida ou expirada.');
  const identity = await getCurrentAgentSecurityContext(ownerId);

  const result = await sql.begin(async tx => {
    const rows = await tx.unsafe(
      `SELECT r.*, client.client_name
       FROM moont.oauth_refresh_tokens r
       JOIN moont.oauth_clients client ON client.client_id = r.client_id
       WHERE r.token_hash = $1 FOR UPDATE OF r`, [hash(token)],
    );
    const row = rows[0];
    if (!row || row.owner_id !== ownerId || row.client_id !== clientId || row.resource !== RESOURCE || row.revoked_at || Date.parse(row.expires_at) <= Date.now()) fail('invalid_grant', 'Renovação inválida ou expirada.');
    const createdAt = Date.parse(row.created_at);
    const revokedBefore = Number(identity.sessionRevokedBefore || 0);
    // `session_revoked_before` muda também no logout comum. Tokens novos têm
    // `agent_epoch`, que só muda em recuperação/troca de identidade; portanto
    // o timestamp é apenas a ponte de segurança para linhas legadas.
    const legacyWithoutAgentEpoch = row.agent_epoch == null;
    const securityChangedAfterIssue = legacyWithoutAgentEpoch && revokedBefore > 0
      && (!Number.isFinite(createdAt) || createdAt <= revokedBefore);
    const epochChanged = row.agent_epoch != null
      && String(row.agent_epoch || '') !== String(identity.agentEpoch || '');
    const accountChanged = Boolean(row.account_id)
      && String(row.account_id) !== String(identity.accountId || '');
    if (securityChangedAfterIssue || epochChanged || accountChanged) {
      await tx.unsafe(
        `UPDATE moont.oauth_refresh_tokens SET revoked_at = now()
         WHERE owner_id = $1 AND revoked_at IS NULL`, [row.owner_id],
      );
      return { invalidatedBySecurityChange: true };
    }
    const grant = {
      ownerId: row.owner_id,
      scopes: row.scopes,
      clientName: row.client_name,
      securitySnapshot: identity,
    };
    // Quando a rota passa `issue`, todas as novas credenciais e a revogação
    // do refresh antigo vivem na mesma transação. Qualquer falha deixa a
    // credencial anterior utilizável, em vez de desconectar o cliente.
    const issued = typeof issue === 'function' ? await issue({ grant, tx, identity }) : null;
    await tx.unsafe(`UPDATE moont.oauth_refresh_tokens SET revoked_at = now() WHERE token_hash = $1`, [hash(token)]);
    return issued ? { ...grant, issued } : grant;
  });
  if (result?.invalidatedBySecurityChange) {
    fail('invalid_grant', 'Renovação encerrada após uma alteração de segurança.');
  }
  return result;
}

/**
 * Cron diário (MOO-18): apaga códigos de autorização vencidos há mais de um
 * dia, refresh tokens vencidos ou revogados há mais de sete dias e códigos
 * do console admin vencidos há mais de um dia. Só hashes ficam guardados,
 * mas não há motivo para manter dono e cliente para sempre.
 */
export async function cleanupExpiredOAuthArtifacts({ sql = getPostgresConnection(), refreshRetentionDays = 7 } = {}) {
  const codes = await sql.unsafe(
    `DELETE FROM moont.oauth_codes WHERE expires_at < now() - interval '1 day' RETURNING code_hash`);
  const refreshTokens = await sql.unsafe(
    `DELETE FROM moont.oauth_refresh_tokens
     WHERE expires_at < now() - ($1 * interval '1 day')
       OR (revoked_at IS NOT NULL AND revoked_at < now() - ($1 * interval '1 day'))
     RETURNING token_hash`, [refreshRetentionDays]);
  const adminChallenges = await sql.unsafe(
    `DELETE FROM moont.admin_challenges WHERE expires_at < now() - interval '1 day' RETURNING id`);
  return { codes: codes.length, refreshTokens: refreshTokens.length, adminChallenges: adminChallenges.length };
}

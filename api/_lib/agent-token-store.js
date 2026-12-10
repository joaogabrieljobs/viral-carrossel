/** Credenciais pessoais para o MCP local. O banco guarda só um hash do segredo. */
import { createHash, randomBytes } from 'node:crypto';
import { billingDisabled } from './access.js';
import {
  accountIdentityBackendEnabled,
  getOrCreateAccountForStripeCustomer,
} from './account-identity-postgres.js';
import { getPostgresConnection } from './postgres-connection.js';
import { findActiveSubscription, getStripe } from './stripe.js';
import { accountEntitlementsEnabled, resolveAccountEntitlement } from './account-entitlements.js';
import { AGENT_SCOPES, SCOPE_IMAGES } from '../../shared/agent-scopes.js';

const TOKEN_PREFIX = 'moont_pat_';
const TOKEN_PATTERN = /^moont_pat_[A-Za-z0-9_-]{43}$/;
const OWNER_PATTERN = /^[A-Za-z0-9_.-]{1,80}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_SCOPES = new Set(AGENT_SCOPES);
/** Chaves manuais ativas por conta (conexões OAuth não contam). */
export const MAX_MANUAL_TOKENS_PER_ACCOUNT = 10;

export class AgentTokenError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AgentTokenError';
    this.status = status;
    this.code = code;
  }
}

function fail(status, code, message) {
  throw new AgentTokenError(status, code, message);
}

const subscriptionCache = new Map();
const SUBSCRIPTION_CACHE_MS = 45_000;

export function clearAgentSubscriptionCache() {
  subscriptionCache.clear();
}

async function cachedActiveSubscription(ownerId) {
  // A distributed grant/revocation must not inherit an earlier paid-cache result.
  if (accountEntitlementsEnabled()) {
    subscriptionCache.delete(ownerId);
    return (await resolveAccountEntitlement(ownerId)).active;
  }
  const hit = subscriptionCache.get(ownerId);
  if (hit && hit.until > Date.now()) return hit.active;
  const active = await findActiveSubscription(ownerId);
  subscriptionCache.set(ownerId, { active: Boolean(active), until: Date.now() + SUBSCRIPTION_CACHE_MS });
  if (subscriptionCache.size > 500) {
    const now = Date.now();
    for (const [key, value] of subscriptionCache) {
      if (value.until <= now) subscriptionCache.delete(key);
    }
  }
  return Boolean(active);
}

function validateOwner(ownerId) {
  if (typeof ownerId !== 'string' || !OWNER_PATTERN.test(ownerId)) {
    fail(401, 'agent_account_missing', 'Conta não identificada. Entre novamente.');
  }
  return ownerId;
}

function normalizeScopes(scopes) {
  if (!Array.isArray(scopes) || scopes.length < 1 || scopes.length > AGENT_SCOPES.length
    || scopes.some((scope) => !VALID_SCOPES.has(scope))) {
    fail(400, 'agent_scopes_invalid', 'Permissões inválidas para a integração.');
  }
  return [...new Set(scopes)];
}

function normalizeLabel(label) {
  const clean = String(label ?? 'Codex').trim();
  if (!clean || clean.length > 80 || /[\u0000-\u001f\u007f]/.test(clean)) {
    fail(400, 'agent_label_invalid', 'Nome inválido para a integração.');
  }
  return clean;
}

function hashToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export async function getCurrentAgentSecurityContext(ownerId) {
  if (billingDisabled()) return { agentEpoch: '', accountId: null, sessionRevokedBefore: 0 };
  if (!/^cus_[A-Za-z0-9_]+$/.test(ownerId)) {
    fail(401, 'agent_account_invalid', 'Conta da integração inválida.');
  }
  if (accountIdentityBackendEnabled()) {
    let account;
    try { account = await getOrCreateAccountForStripeCustomer(ownerId); }
    catch (cause) {
      if (['identity_customer_not_found', 'identity_customer_not_verified', 'identity_bad_customer']
        .includes(cause?.code)) fail(401, 'agent_account_invalid', 'Conta da integração inválida.');
      fail(503, 'agent_identity_unavailable', 'Não foi possível verificar a conta agora.');
    }
    if (!account?.id || !UUID_PATTERN.test(account.id)) {
      fail(401, 'agent_account_invalid', 'Conta da integração inválida.');
    }
    return {
      agentEpoch: String(account.agentEpoch || ''),
      accountId: account.id,
      sessionRevokedBefore: Number(account.sessionRevokedBefore || 0),
    };
  }
  let customer;
  try { customer = await getStripe().customers.retrieve(ownerId); }
  catch (cause) {
    if (cause?.code === 'resource_missing') fail(401, 'agent_account_invalid', 'Conta da integração inválida.');
    fail(503, 'agent_identity_unavailable', 'Não foi possível verificar a conta agora.');
  }
  if (!customer || customer.deleted || customer.id !== ownerId) {
    fail(401, 'agent_account_invalid', 'Conta da integração inválida.');
  }
  const agentEpoch = String(customer.metadata?.vc_agent_epoch || '');
  if (agentEpoch.length > 255) fail(401, 'agent_account_invalid', 'Conta da integração inválida.');
  const sessionRevokedBefore = Number(customer.metadata?.vc_session_revoked_before || 0);
  if (!Number.isSafeInteger(sessionRevokedBefore) || sessionRevokedBefore < 0) {
    fail(401, 'agent_account_invalid', 'Conta da integração inválida.');
  }
  return { agentEpoch, accountId: null, sessionRevokedBefore };
}

/**
 * Mesma regra da renovação (`rotateRefreshToken`): família com epoch diferente,
 * de outra conta, ou legada (sem epoch) emitida antes da última revogação de
 * sessão não renova mais. Ela não conta como conexão ativa.
 */
function oauthFamilyInvalidated(row, identity) {
  if (!identity) return false;
  const epoch = row.family_epoch;
  if (epoch != null && String(epoch) !== String(identity.agentEpoch || '')) return true;
  if (row.family_account && String(row.family_account) !== String(identity.accountId || '')) return true;
  const revokedBefore = Number(identity.sessionRevokedBefore || 0);
  if (epoch == null && revokedBefore > 0) {
    const lastCreated = Date.parse(row.last_created_at);
    if (!Number.isFinite(lastCreated) || lastCreated <= revokedBefore) return true;
  }
  return false;
}

function publicRow(row, identity = null) {
  const oauthClientId = row.oauth_client_id ? String(row.oauth_client_id) : null;
  const hasFamily = Boolean(oauthClientId && row.connection_expires_at);
  const invalidated = hasFamily
    ? oauthFamilyInvalidated(row, identity)
    : identity
      ? String(row.agent_epoch || '') !== identity.agentEpoch
        || Boolean(row.account_id && String(row.account_id) !== identity.accountId)
      : false;
  // Conexão OAuth vale enquanto houver refresh vivo: o token de acesso dura
  // 1 h e é renovado sozinho, então o vencimento dele não diz se o assistente
  // ainda consegue ler e editar a conta (LAC-01, auditoria de 29/11).
  const connectionExpiresAt = oauthClientId ? (row.connection_expires_at ?? null) : null;
  const active = !invalidated && (oauthClientId
    ? Boolean(connectionExpiresAt) && Date.parse(connectionExpiresAt) > Date.now()
    : !row.revoked_at && Date.parse(row.expires_at) > Date.now());
  return {
    id: row.id ?? null,
    kind: oauthClientId ? 'oauth' : 'manual',
    oauthClientId,
    label: row.label,
    scopes: row.scopes,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    connectionExpiresAt,
    revokedAt: row.revoked_at,
    invalidated,
    active,
  };
}

/** Cria um segredo aleatório de 256 bits; devolve-o uma única vez. */
export async function createAgentToken(ownerId, {
  label = 'Codex', scopes = ['projects:read', 'projects:write'],
  expiresInSec = 90 * 86400, oauthClientId = null,
} = {}, { connection = null, identity: knownIdentity = null } = {}) {
  const owner = validateOwner(ownerId);
  const cleanLabel = normalizeLabel(label);
  const cleanScopes = normalizeScopes(scopes);
  if (oauthClientId != null && !UUID_PATTERN.test(String(oauthClientId))) {
    fail(400, 'agent_oauth_client_invalid', 'Cliente OAuth inválido.');
  }
  const identity = knownIdentity || await getCurrentAgentSecurityContext(owner);
  const token = `${TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
  if (!Number.isSafeInteger(expiresInSec) || expiresInSec < 300 || expiresInSec > 90 * 86400) {
    fail(400, 'agent_expiry_invalid', 'Validade inválida para a integração.');
  }
  const sql = connection || getPostgresConnection();
  const params = [owner, identity.agentEpoch, identity.accountId, hashToken(token), cleanLabel,
    cleanScopes, expiresInSec, oauthClientId];
  const returning = `RETURNING id, label, scopes, agent_epoch, account_id, oauth_client_id,
       created_at, expires_at, revoked_at`;
  // MOONT-MCP-06: chave manual tem teto por conta. O limite de ritmo vale por
  // conta, mas a lista do painel só mostra 100 linhas; sem teto, chaves
  // esquecidas ficariam ativas e invisíveis. A contagem vai no mesmo INSERT.
  const rows = oauthClientId == null
    ? await sql.unsafe(
      `INSERT INTO moont.agent_tokens
         (owner_id, agent_epoch, account_id, token_hash, label, scopes, expires_at, oauth_client_id)
       SELECT $1, $2, $3::uuid, $4, $5, $6::text[], now() + ($7 * interval '1 second'), $8::uuid
       WHERE (
         SELECT count(*) FROM moont.agent_tokens
         WHERE owner_id = $1 AND oauth_client_id IS NULL
           AND revoked_at IS NULL AND expires_at > now()
       ) < $9
       ${returning}`,
      [...params, MAX_MANUAL_TOKENS_PER_ACCOUNT],
    )
    : await sql.unsafe(
      `INSERT INTO moont.agent_tokens
         (owner_id, agent_epoch, account_id, token_hash, label, scopes, expires_at, oauth_client_id)
       VALUES ($1, $2, $3::uuid, $4, $5, $6::text[], now() + ($7 * interval '1 second'), $8::uuid)
       ${returning}`,
      params,
    );
  if (!rows[0]) {
    fail(409, 'agent_token_limit',
      `Esta conta já tem ${MAX_MANUAL_TOKENS_PER_ACCOUNT} chaves ativas. Revogue uma em Perfil → Integração antes de criar outra.`);
  }
  return { token, credential: publicRow(rows[0], identity) };
}

export async function listAgentTokens(ownerId) {
  const owner = validateOwner(ownerId);
  const identity = await getCurrentAgentSecurityContext(owner);
  // Uma linha por chave manual e uma por conexão OAuth. A conexão OAuth é a
  // família de refresh viva daquele client_id, mesmo quando o último token de
  // acesso já venceu ou foi apagado pela limpeza diária: é ela que mantém o
  // assistente com acesso e é ela que precisa aparecer para ser revogada.
  const rows = await getPostgresConnection().unsafe(
    `WITH families AS (
       -- Um registro por client_id: o refresh mais recente dá permissões e
       -- epoch; a janela dá o vencimento mais distante da família.
       SELECT DISTINCT ON (client_id) client_id,
         max(expires_at) OVER family AS connection_expires_at,
         min(created_at) OVER family AS first_created_at,
         max(created_at) OVER family AS last_created_at,
         scopes AS family_scopes,
         agent_epoch AS family_epoch,
         account_id AS family_account
       FROM moont.oauth_refresh_tokens
       WHERE owner_id = $1 AND revoked_at IS NULL AND expires_at > now()
       WINDOW family AS (PARTITION BY client_id)
       ORDER BY client_id, created_at DESC
     ),
     ranked AS (
       SELECT id, label, scopes, agent_epoch, account_id, oauth_client_id,
         created_at, expires_at, revoked_at,
         CASE WHEN oauth_client_id IS NOT NULL
           THEN row_number() OVER (
             PARTITION BY oauth_client_id
             ORDER BY (revoked_at IS NULL AND expires_at > now()) DESC, created_at DESC
           )
           ELSE 1
         END AS oauth_rank
       FROM moont.agent_tokens
       WHERE owner_id = $1
         AND expires_at > now() - interval '7 days'
         AND (revoked_at IS NULL OR revoked_at > now() - interval '7 days')
     ),
     listed AS (
       SELECT r.id, r.label, r.scopes, r.agent_epoch, r.account_id, r.oauth_client_id,
         r.created_at, r.expires_at, r.revoked_at, f.connection_expires_at,
         f.family_epoch, f.family_account, f.last_created_at
       FROM ranked r
       LEFT JOIN families f ON f.client_id = r.oauth_client_id
       WHERE r.oauth_rank = 1
       UNION ALL
       SELECT NULL::uuid, c.client_name, f.family_scopes, f.family_epoch, f.family_account,
         f.client_id, f.first_created_at, f.connection_expires_at, NULL::timestamptz,
         f.connection_expires_at, f.family_epoch, f.family_account, f.last_created_at
       FROM families f
       JOIN moont.oauth_clients c ON c.client_id = f.client_id
       WHERE NOT EXISTS (
         SELECT 1 FROM ranked r WHERE r.oauth_rank = 1 AND r.oauth_client_id = f.client_id
       )
     )
     SELECT * FROM listed
     ORDER BY (COALESCE(connection_expires_at, CASE WHEN revoked_at IS NULL THEN expires_at END) > now()) DESC NULLS LAST,
       created_at DESC
     LIMIT 100`,
    [owner],
  );
  return rows.map((row) => publicRow(row, identity));
}

/** Mantém só a credencial OAuth recém-emitida para a mesma conexão. */
export async function revokeSupersededOAuthTokens(ownerId, oauthClientId, exceptTokenId, { connection = null } = {}) {
  const owner = validateOwner(ownerId);
  if (!UUID_PATTERN.test(String(oauthClientId || ''))) fail(400, 'agent_oauth_client_invalid', 'Cliente OAuth inválido.');
  if (typeof exceptTokenId !== 'string' || !UUID_PATTERN.test(exceptTokenId)) {
    fail(400, 'agent_token_id_invalid', 'Identificador de integração inválido.');
  }
  const sql = connection || getPostgresConnection();
  const rows = await sql.unsafe(
    `UPDATE moont.agent_tokens SET revoked_at = now()
     WHERE owner_id = $1 AND oauth_client_id = $2::uuid AND id <> $3::uuid
       AND revoked_at IS NULL
     RETURNING id`,
    [owner, oauthClientId, exceptTokenId],
  );
  return rows.length;
}

/** Executada pelo cron diário: remove apenas credenciais sem validade há 7 dias. */
export async function cleanupExpiredAgentTokens({ retentionDays = 7 } = {}) {
  if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 90) {
    throw new TypeError('Retenção de tokens inválida.');
  }
  const rows = await getPostgresConnection().unsafe(
    `DELETE FROM moont.agent_tokens
     WHERE expires_at < now() - ($1 * interval '1 day')
       OR (revoked_at IS NOT NULL AND revoked_at < now() - ($1 * interval '1 day'))
     RETURNING id`,
    [retentionDays],
  );
  return { deleted: rows.length };
}

export async function revokeAgentToken(ownerId, tokenId) {
  const owner = validateOwner(ownerId);
  if (typeof tokenId !== 'string' || !UUID_PATTERN.test(tokenId)) {
    fail(400, 'agent_token_id_invalid', 'Identificador de integração inválido.');
  }
  return getPostgresConnection().begin(async tx => {
    const rows = await tx.unsafe(
      `UPDATE moont.agent_tokens SET revoked_at = now()
       WHERE owner_id = $1 AND id = $2::uuid AND revoked_at IS NULL
       RETURNING id, label, scopes, oauth_client_id, created_at, expires_at, revoked_at`,
      [owner, tokenId],
    );
    if (!rows[0]) {
      // Verificação de 7c6c04a: token de acesso já revogado de uma conexão
      // OAuth ainda encerra a conexão (refresh e os outros tokens de acesso),
      // como revokeOAuthConnection; credencial pessoal revogada continua 404.
      const revoked = await tx.unsafe(
        `SELECT id, label, scopes, oauth_client_id, created_at, expires_at, revoked_at FROM moont.agent_tokens
         WHERE owner_id = $1 AND id = $2::uuid AND revoked_at IS NOT NULL AND oauth_client_id IS NOT NULL`,
        [owner, tokenId],
      );
      if (!Array.isArray(revoked) || !revoked[0]) fail(404, 'agent_token_not_found', 'Integração não encontrada nesta conta.');
      rows.splice(0, rows.length, revoked[0]);
    }
    if (rows[0].oauth_client_id) {
      await tx.unsafe(
        `UPDATE moont.oauth_refresh_tokens SET revoked_at = now()
         WHERE owner_id = $1 AND client_id = $2::uuid AND revoked_at IS NULL`,
        [owner, rows[0].oauth_client_id],
      );
      // Reteste 01/12: os outros tokens de acesso da mesma conexão (emitidos por
      // refresh anteriores) continuavam valendo até vencer. Revogar a
      // integração encerra a conexão inteira, como revokeOAuthConnection.
      await tx.unsafe(
        `UPDATE moont.agent_tokens SET revoked_at = now()
         WHERE owner_id = $1 AND oauth_client_id = $2::uuid AND id <> $3::uuid AND revoked_at IS NULL`,
        [owner, rows[0].oauth_client_id, tokenId],
      );
    }
    return publicRow(rows[0]);
  });
}

/**
 * Revoga uma conexão OAuth inteira pelo client_id: todos os refresh e todos
 * os tokens de acesso daquela conexão nesta conta. Funciona mesmo quando a
 * linha de acesso já venceu ou foi apagada pela limpeza diária.
 */
export async function revokeOAuthConnection(ownerId, oauthClientId) {
  const owner = validateOwner(ownerId);
  if (typeof oauthClientId !== 'string' || !UUID_PATTERN.test(oauthClientId)) {
    fail(400, 'agent_oauth_client_invalid', 'Cliente OAuth inválido.');
  }
  return getPostgresConnection().begin(async tx => {
    const refresh = await tx.unsafe(
      `UPDATE moont.oauth_refresh_tokens SET revoked_at = now()
       WHERE owner_id = $1 AND client_id = $2::uuid AND revoked_at IS NULL
       RETURNING token_hash`,
      [owner, oauthClientId],
    );
    const access = await tx.unsafe(
      `UPDATE moont.agent_tokens SET revoked_at = now()
       WHERE owner_id = $1 AND oauth_client_id = $2::uuid AND revoked_at IS NULL
       RETURNING id`,
      [owner, oauthClientId],
    );
    if (!refresh.length && !access.length) {
      fail(404, 'agent_token_not_found', 'Integração não encontrada nesta conta.');
    }
    return {
      id: access[0]?.id ?? null,
      kind: 'oauth',
      oauthClientId,
      revokedAt: new Date(),
      active: false,
    };
  });
}

/**
 * Limpeza compensatória para um token que ainda não foi entregue ao cliente.
 * Diferente da revogação solicitada pelo utilizador, não encerra a família
 * OAuth inteira: isso permite desfazer uma emissão parcial sem derrubar outras
 * integrações válidas da conta.
 */
export async function revokeIssuedAgentToken(ownerId, tokenId) {
  const owner = validateOwner(ownerId);
  if (typeof tokenId !== 'string' || !UUID_PATTERN.test(tokenId)) return false;
  const rows = await getPostgresConnection().unsafe(
    `UPDATE moont.agent_tokens SET revoked_at = now()
     WHERE owner_id = $1 AND id = $2::uuid AND revoked_at IS NULL
     RETURNING id`,
    [owner, tokenId],
  );
  return Boolean(rows[0]);
}

/**
 * Autentica a API usada pelo plugin local. Cada requisição consulta o banco,
 * portanto revogação e vencimento valem imediatamente, inclusive em outras
 * instâncias do servidor.
 * @returns {Promise<{ownerId: string, tokenId: string, scopes: string[]}>}
 */
export async function authenticateAgentRequest(req, { scope } = {}) {
  // Uma permissão ou uma lista; com lista, a credencial precisa de todas.
  const required = Array.isArray(scope) ? scope : [scope];
  if (!required.length || required.some((item) => !VALID_SCOPES.has(item))) {
    throw new TypeError('Permissão obrigatória e conhecida para autenticar o agente.');
  }
  const header = req?.headers?.authorization ?? req?.headers?.Authorization;
  if (typeof header !== 'string') {
    fail(401, 'agent_token_missing', 'Conecte sua conta Moont ao Codex.');
  }
  const match = /^Bearer (\S+)$/i.exec(header);
  const token = match?.[1];
  if (!token || !TOKEN_PATTERN.test(token)) {
    fail(401, 'agent_token_invalid', 'Credencial de integração inválida.');
  }

  let rows;
  try {
    rows = await getPostgresConnection().unsafe(
      `SELECT id, owner_id, agent_epoch, account_id, scopes FROM moont.agent_tokens
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
       LIMIT 1`,
      [hashToken(token)],
    );
  } catch {
    fail(503, 'agent_token_storage_unavailable', 'Não foi possível verificar a integração agora.');
  }
  const row = rows[0];
  if (!row) fail(401, 'agent_token_invalid', 'Integração inválida, vencida ou revogada. Crie outra chave em Perfil → Integração Codex.');
  if (!Array.isArray(row.scopes) || required.some((item) => !row.scopes.includes(item))) {
    const missing = required.filter((item) => !Array.isArray(row.scopes) || !row.scopes.includes(item));
    const error = new AgentTokenError(403, 'agent_scope_denied', missing.includes(SCOPE_IMAGES)
      ? 'Esta integração não tem permissão para gerar imagens com crédito do plano. Reconecte o assistente ou crie uma chave com essa permissão em Perfil → Integração.'
      : 'Esta integração não permite essa operação.');
    error.missingScopes = missing;
    throw error;
  }

  // Recuperação de senha/troca de provedor muda agent_epoch. Logout comum
  // muda apenas identity_epoch e mantém a integração pareada.
  if (!billingDisabled()) {
    const identity = await getCurrentAgentSecurityContext(row.owner_id);
    if (String(row.agent_epoch || '') !== identity.agentEpoch
      || (row.account_id && String(row.account_id) !== identity.accountId)) {
      fail(401, 'agent_token_revoked_by_recovery', 'Esta integração foi encerrada após uma alteração de segurança na conta.');
    }
    let active;
    try { active = await cachedActiveSubscription(row.owner_id); }
    catch { fail(503, 'agent_subscription_unavailable', 'Não foi possível verificar a assinatura agora.'); }
    if (!active) fail(402, 'agent_subscription_inactive', 'Assinatura inativa.');
  }

  return { ownerId: row.owner_id, tokenId: row.id, scopes: [...row.scopes] };
}

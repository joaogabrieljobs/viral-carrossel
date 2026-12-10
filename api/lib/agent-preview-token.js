/**
 * MOONT-MCP-13 (revisão do MCP, 09/12/2026): o consentimento OAuth promete que
 * as alterações passam por prévia, mas o MCP hospedado aceitava apply direto.
 * A prévia agora devolve um `previewToken` assinado que liga conta, projeto,
 * versão e o conteúdo exato da alteração; o apply sem ele, ou com outro
 * conteúdo, é recusado com 409 `preview_required`.
 *
 * A chave deriva de ACCESS_COOKIE_SECRET com rótulo próprio, para não reutilizar
 * a assinatura do cookie de acesso em outro domínio.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const VERSION = 'v1';
export const PREVIEW_TOKEN_TTL_MS = 30 * 60_000;

function key() {
  const secret = process.env.ACCESS_COOKIE_SECRET;
  if (!secret) throw new Error('ACCESS_COOKIE_SECRET em falta');
  return createHmac('sha256', secret).update('moont:mcp-preview-token:v1').digest();
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((name) => [name, stable(value[name])]));
  }
  return value;
}

/** O que a prévia e o apply precisam ter em comum. */
export function previewSubject(kind, ownerId, input) {
  const base = { kind, ownerId, projectId: input?.projectId ?? null, baseVersion: input?.baseVersion ?? null, patch: input?.patch ?? null };
  return kind === 'visual'
    ? { ...base, slideIds: input?.slideIds ?? null, brandScope: input?.brandScope ?? null }
    : base;
}

function signature(subject, expiresAt) {
  return createHmac('sha256', key())
    .update(JSON.stringify(stable({ ...subject, expiresAt })))
    .digest('base64url');
}

export function signPreviewToken(subject, now = Date.now()) {
  const expiresAt = now + PREVIEW_TOKEN_TTL_MS;
  return `${VERSION}.${expiresAt}.${signature(subject, expiresAt)}`;
}

function refuse(message) {
  throw Object.assign(new Error(message), { status: 409, code: 'preview_required' });
}

export function verifyPreviewToken(token, subject, now = Date.now()) {
  const tool = subject.kind === 'visual' ? 'preview_visual_edit' : 'preview_text_edit';
  if (typeof token !== 'string' || !token) {
    refuse(`Faça ${tool} antes e envie o previewToken que ela devolve.`);
  }
  const [version, rawExpiry, sig] = token.split('.');
  const expiresAt = Number(rawExpiry);
  if (version !== VERSION || !Number.isSafeInteger(expiresAt) || !sig) {
    refuse(`previewToken inválido. Faça ${tool} de novo com a mesma alteração.`);
  }
  if (expiresAt < now) refuse(`A prévia venceu. Faça ${tool} de novo antes de aplicar.`);
  const expected = Buffer.from(signature(subject, expiresAt));
  const received = Buffer.from(sig);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    refuse(`Esta alteração não é a mesma da prévia. Faça ${tool} com exatamente o que vai aplicar.`);
  }
}

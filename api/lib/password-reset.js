import crypto from 'node:crypto';
import { emailContaExistente, emailRecuperacaoSenha, emailSenhaAlterada } from './email-layout.js';
import { getStripe } from './stripe.js';
import { getPasswordRecoveryRecord, hashPassword, normalizeEmail } from './password-auth.js';
import {
  accountIdentityBackendEnabled,
  getOrCreateAccountForStripeCustomer,
  getPasswordRecordByStripeCustomerId,
  setAccountPassword,
} from './account-identity-postgres.js';

export const RESET_TTL_MS = 30 * 60_000;
const MAIL_WINDOW_MS = 3 * 60_000;
const INVALID_LINK = 'Este link expirou ou já foi usado. Solicite um novo link.';

function digest(value) {
  const secret = process.env.ACCESS_COOKIE_SECRET;
  if (!secret) throw new Error('reset_not_configured');
  return crypto.createHmac('sha256', secret).update(`password-reset:v1:${value}`).digest('base64url');
}

function equal(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function version(customerId, email, salt, hash, identityEpoch) {
  return digest(JSON.stringify([customerId, normalizeEmail(email), salt || '', hash || '', identityEpoch || '']));
}

export function createPasswordResetToken(record, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({
    purpose: 'password-reset', customerId: record.customerId,
    version: version(record.customerId, record.email, record.salt, record.hash, record.identityEpoch),
    exp: now + RESET_TTL_MS, nonce: crypto.randomBytes(32).toString('base64url'),
  })).toString('base64url');
  return `${body}.${digest(body)}`;
}

export function readPasswordResetToken(token, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 1500) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !equal(parts[1], digest(parts[0]))) return null;
  try {
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
    if (data.purpose !== 'password-reset' || !/^cus_[a-zA-Z0-9]+$/.test(data.customerId)
      || !Number.isSafeInteger(data.exp) || data.exp <= now || data.exp > now + RESET_TTL_MS
      || !/^[\w-]{43}$/.test(data.nonce) || !/^[\w-]{43}$/.test(data.version)) return null;
    return data;
  } catch { return null; }
}

export function passwordResetConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.ACCESS_COOKIE_SECRET?.trim()
    && process.env.RESEND_API_KEY?.trim() && process.env.AUTH_EMAIL_FROM?.trim());
}

/**
 * Todo link de e-mail sai no domínio oficial do Moont (pedido do dono, 27/11/2026).
 * Não depende de APP_URL nem do Host do pedido: uma variável antiga ou um domínio
 * de preview nunca chega à caixa de entrada.
 */
export const EMAIL_LINK_ORIGIN = 'https://moont.ai';

export function emailLink(path) {
  return new URL(path, EMAIL_LINK_ORIGIN).href;
}

export function passwordResetUrl(token) {
  const url = new URL('/redefinir-senha', EMAIL_LINK_ORIGIN);
  // Fragmento não vai para access logs nem para o cabeçalho Referer.
  url.hash = new URLSearchParams({ token }).toString();
  return url.href;
}

async function sendMail({ to, subject, html, text, idempotencyKey, allowDuplicate = false }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ from: process.env.AUTH_EMAIL_FROM, to: [to], subject, html, text }),
  });
  // Pedidos repetidos para o mesmo e-mail/janela não disparam novas mensagens.
  if (allowDuplicate && response.status === 409) return 'duplicate';
  if (!response.ok) throw new Error(`email_http_${response.status}`);
  return 'accepted';
}

/**
 * Envio interno da equipe (alerta de saldo da IA, 04/12) pelo mesmo ponto
 * único de envio ao Resend. Repetição com a mesma chave devolve 'duplicate'.
 */
export async function sendInternalEmail({ to, subject, html, text, idempotencyKey }) {
  return sendMail({ to, subject, html, text, idempotencyKey, allowDuplicate: true });
}

export async function sendPasswordReset(email) {
  const record = await getPasswordRecoveryRecord(email);
  if (!record) return 'no_account';
  const token = createPasswordResetToken(record);
  return sendMail({
    to: record.email,
    ...emailRecuperacaoSenha({ link: passwordResetUrl(token), minutos: RESET_TTL_MS / 60_000 }),
    idempotencyKey: `reset-mail-${digest(record.email)}-${Math.floor(Date.now() / MAIL_WINDOW_MS)}`,
    allowDuplicate: true,
  });
}

/**
 * Cadastro com e-mail que já tem conta (MOO-16): a resposta HTTP é neutra e a
 * orientação vai só para a caixa do próprio endereço. Uma mensagem por e-mail
 * a cada janela de 3 minutos; repetições dentro dela são descartadas.
 */
export async function sendExistingAccountNotice(email) {
  const to = normalizeEmail(email);
  const app = emailLink('/?app=1');
  return sendMail({
    to,
    ...emailContaExistente({ linkEntrar: app }),
    idempotencyKey: `account-exists-mail-${digest(to)}-${Math.floor(Date.now() / MAIL_WINDOW_MS)}`,
    allowDuplicate: true,
  });
}

export async function resetPassword(token, password) {
  const data = readPasswordResetToken(token);
  const invalid = () => Object.assign(new Error(INVALID_LINK), { code: 'invalid_reset_link' });
  if (!data) throw invalid();
  if (accountIdentityBackendEnabled()) {
    await getOrCreateAccountForStripeCustomer(data.customerId);
    const record = await getPasswordRecordByStripeCustomerId(data.customerId);
    if (!record?.email) throw invalid();
    const current = version(data.customerId, record.email,
      record.salt, record.hash, record.identityEpoch);
    if (!equal(current, data.version)) throw invalid();
    const { salt, hash } = hashPassword(password);
    try {
      await setAccountPassword(data.customerId, {
        salt, hash,
        expectedHash: record.hash,
        expectedEpoch: record.identityEpoch,
      });
    } catch (error) {
      if (error?.code === 'identity_credential_conflict') throw invalid();
      throw error;
    }
    return {
      email: normalizeEmail(record.email),
      notificationKey: `password-changed-${digest(token)}`,
    };
  }
  const stripe = getStripe();
  let customer;
  try { customer = await stripe.customers.retrieve(data.customerId); }
  catch (error) { if (error.code === 'resource_missing') throw invalid(); throw error; }
  if (!customer || customer.deleted || !customer.email) throw invalid();
  const metadata = customer.metadata || {};
  const current = version(customer.id, customer.email, metadata.vc_pw_salt,
    metadata.vc_pw_hash, metadata.vc_identity_epoch);
  if (!equal(current, data.version)) throw invalid();
  const { salt, hash } = hashPassword(password);
  try {
    await stripe.customers.update(customer.id, { metadata: {
      vc_pw_salt: salt, vc_pw_hash: hash, vc_session_revoked_before: String(Date.now()),
      vc_identity_epoch: crypto.randomBytes(16).toString('hex'),
      vc_agent_epoch: crypto.randomBytes(16).toString('hex'),
    } }, {
      // Todos os links da mesma versão da senha competem pela mesma operação.
      // Stripe rejeita parâmetros diferentes e conflitos simultâneos da chave.
      idempotencyKey: `password-reset-${digest(`${customer.id}:${current}`)}`,
    });
  } catch (error) {
    if (error.type === 'StripeIdempotencyError' || error.code === 'idempotency_key_in_use') throw invalid();
    throw error;
  }
  return { email: normalizeEmail(customer.email), notificationKey: `password-changed-${digest(token)}` };
}

export function sendPasswordChanged({ email, notificationKey }) {
  return sendMail({
    to: email,
    ...emailSenhaAlterada({ linkRecuperacao: emailLink('/redefinir-senha') }),
    idempotencyKey: notificationKey,
  });
}

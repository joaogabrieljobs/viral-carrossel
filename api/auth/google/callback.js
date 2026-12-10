import crypto from 'crypto';
import { getStripe } from '../../_lib/stripe.js';
import { resolveAccountEntitlement } from '../../_lib/account-entitlements.js';
import { getLibrarySyncMeta as getLegacyLibrarySyncMeta } from '../../_lib/library-sync-store.js';
import { getLibrarySyncMeta as getPostgresLibrarySyncMeta } from '../../_lib/library-sync-postgres.js';
import { invalidateActiveAccessForCustomer } from '../../_lib/require-access.js';
import {
  createAccessToken,
  setAccessCookie,
  setLoginHintCookie,
  setCheckoutIdentityCookie,
  clearCheckoutIdentityCookie,
} from '../../_lib/access.js';
import {
  googleAuthConfigured,
  readOAuthStateCookie,
  clearOAuthStateCookie,
  exchangeGoogleCode,
  getGoogleCanonicalOrigin,
} from '../../_lib/google-auth.js';
import {
  accountIdentityBackendEnabled,
  getAccountByGoogleSubject,
  linkVerifiedGoogleIdentity,
} from '../../_lib/account-identity-postgres.js';

const normalizedEmail = (value) => String(value || '').trim().toLowerCase();

async function chooseCustomer(customers, googleSub) {
  const linked = customers.filter((customer) => customer.metadata?.vc_google_sub === googleSub);
  if (linked.length > 1) return null;
  if (linked.length === 1) return linked[0];
  // Um vínculo Google diferente não pode ser reclamado só por partilhar e-mail.
  if (customers.some((customer) => customer.metadata?.vc_google_sub)) return null;
  if (customers.length === 1) return customers[0];

  // Projetos antigos definem a conta a preservar. Falha de leitura é ambiguidade,
  // nunca motivo para escolher arbitrariamente outro customer.
  let projectCounts;
  try {
    projectCounts = await Promise.all(customers.map(async (customer) => {
      const getLibrarySyncMeta = process.env.LIBRARY_SYNC_BACKEND === 'postgres'
        ? getPostgresLibrarySyncMeta : getLegacyLibrarySyncMeta;
      const meta = await getLibrarySyncMeta(customer.id);
      return Number(meta?.projectCount || 0);
    }));
  } catch {
    return null;
  }
  const withProjects = customers.filter((_, index) => projectCounts[index] > 0);
  if (withProjects.length === 1) return withProjects[0];
  if (withProjects.length > 1) return null;

  const active = [];
  for (const customer of customers) {
    if ((await resolveAccountEntitlement(customer.id)).active) active.push(customer);
  }
  return active.length === 1 ? active[0] : null;
}

/**
 * GET /api/auth/google/callback — troca code, restaura cookie se assinatura ativa.
 */
export default async function handler(req, res) {
  const appUrl = getGoogleCanonicalOrigin(req);

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const url = new URL(req.url || '', appUrl);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const oauthError = url.searchParams.get('error');

  clearOAuthStateCookie(res);
  clearCheckoutIdentityCookie(res);

  if (oauthError) {
    return res.redirect(302, `${appUrl}/?login=denied`);
  }

  if (!googleAuthConfigured()) {
    return res.redirect(302, `${appUrl}/?login=google_unconfigured`);
  }

  const expected = readOAuthStateCookie(req);
  if (!code || !state || !expected || state !== expected) {
    return res.redirect(302, `${appUrl}/?login=invalid_state`);
  }

  try {
    const profile = await exchangeGoogleCode(req, code);
    const stripe = getStripe();
    const dbIdentity = accountIdentityBackendEnabled();
    const linkedAccount = dbIdentity ? await getAccountByGoogleSubject(profile.sub) : null;
    let customer = linkedAccount?.stripeCustomerId
      ? await stripe.customers.retrieve(linkedAccount.stripeCustomerId) : null;
    if (customer?.deleted) customer = null;
    if (!customer) {
      const customers = [];
      let startingAfter;
      for (let page = 0; page < 10; page += 1) {
        const result = await stripe.customers.list({
          email: profile.email,
          limit: 100,
          ...(startingAfter ? { starting_after: startingAfter } : {}),
        });
        customers.push(...result.data.filter((item) =>
          !item.deleted && normalizedEmail(item.email) === normalizedEmail(profile.email)));
        if (!result.has_more) break;
        startingAfter = result.data.at(-1)?.id;
        if (!startingAfter || page === 9) throw new Error('Muitos clientes para o mesmo e-mail');
      }
      if (!customers.length) {
        // Primeira entrada com Google: cria a conta, que começa no plano
        // grátis. A chave por `sub` faz dois retornos simultâneos do mesmo
        // Google convergirem no mesmo customer.
        customer = await stripe.customers.create({
          email: profile.email,
          // Idioma dos e-mails da Stripe (recibo, fatura, cobrança falha).
          preferred_locales: ['pt-BR'],
          metadata: { product: 'viral-carrossel' },
        }, {
          idempotencyKey: `moont-google-signup-${crypto.createHash('sha256').update(String(profile.sub), 'utf8').digest('hex')}`,
        });
      } else {
        customer = await chooseCustomer(customers, profile.sub);
      }
    }
    if (!customer) return res.redirect(302, `${appUrl}/?login=account_conflict`);

    let account = null;
    if (dbIdentity) {
      account = await linkVerifiedGoogleIdentity(customer.id, {
        sub: profile.sub, email: profile.email,
      });
      invalidateActiveAccessForCustomer(customer.id);
    } else if (!customer.metadata?.vc_google_sub) {
      const identityEpoch = crypto.randomBytes(16).toString('hex');
      const revokedBefore = Date.now();
      customer = await stripe.customers.update(customer.id, {
        metadata: {
          vc_google_sub: profile.sub,
          vc_identity_epoch: identityEpoch,
          vc_agent_epoch: crypto.randomBytes(16).toString('hex'),
          vc_session_revoked_before: String(revokedBefore),
          vc_pw_salt: '',
          vc_pw_hash: '',
        },
      });
      if (!customer || customer.deleted || customer.metadata?.vc_google_sub !== profile.sub
        || customer.metadata?.vc_identity_epoch !== identityEpoch) {
        throw new Error('Não foi possível confirmar o vínculo com a conta Google');
      }
      invalidateActiveAccessForCustomer(customer.id);
    }

    const identityEpoch = dbIdentity
      ? String(account.identityEpoch || '')
      : String(customer.metadata?.vc_identity_epoch || '');
    const revokedBefore = dbIdentity
      ? Number(account.sessionRevokedBefore || 0)
      : Number(customer.metadata?.vc_session_revoked_before || 0);
    const entitlement = await resolveAccountEntitlement(customer.id);
    const token = createAccessToken({
      customerId: customer.id,
      email: profile.email,
      identityEpoch,
      ...(account ? { accountId: account.id } : {}),
      iatMs: Math.max(Date.now(), revokedBefore + 1),
    });
    setAccessCookie(res, token);
    if (entitlement.active) {
      return res.redirect(302, `${appUrl}/?billing=restored&login=google`);
    }
    // Sem assinatura: o Google provou a identidade e a conta entra no plano
    // grátis. A prova curta continua disponível para assinar este customer.
    setCheckoutIdentityCookie(res, {
      email: profile.email,
      customerId: customer.id,
      source: 'verified_login',
      identityEpoch,
    });
    setLoginHintCookie(res, profile.email);
    return res.redirect(302, `${appUrl}/?login=google&plan=free`);
  } catch (e) {
    console.error('[auth/google/callback]', e?.message || e);
    if (e?.status === 503) return res.status(503).send('Não foi possível verificar seu acesso. Tente entrar novamente.');
    return res.redirect(302, `${appUrl}/?login=error`);
  }
}

// Erro de saldo ou cota do provedor de IA (teste real 03/12): a Z.ai respondeu
// "Insufficient balance or no resource package" e a frase chegou crua, em
// inglês, na criação; no editor virou "Tente pedir de outro jeito". Sem saldo,
// a pessoa não tem o que reescrever: com a chave da plataforma o problema é
// nosso; com a chave própria, é da conta dela no provedor.
//
// Servidor e app usam a mesma detecção: o proxy troca a resposta crua pela
// nossa, e o app (que fala direto com o provedor no ambiente local com chave
// própria) reconhece o mesmo erro sem depender do proxy.

export const PROVIDER_UNAVAILABLE_CODE = 'ai_provider_unavailable';
export const OWN_KEY_NO_BALANCE_CODE = 'ai_own_key_no_balance';

export const PROVIDER_UNAVAILABLE_MESSAGE = 'A IA de texto está indisponível no momento. Já estamos verificando.';
export const OWN_KEY_NO_BALANCE_MESSAGE = 'A sua chave do provedor de IA está sem saldo ou sem pacote ativo. Recarregue no painel do provedor ou remova a chave em Configurar IA para usar a IA incluída no plano.';

// Z.ai: 1113 = saldo insuficiente / sem pacote de recursos. Moonshot (Kimi)
// e provedores no formato OpenAI usam o tipo/código `insufficient_quota` ou
// `exceeded_current_quota_error`.
const BALANCE_CODES = new Set(['1113', 'insufficient_quota', 'exceeded_current_quota_error', 'insufficient_balance']);
const BALANCE_TEXT = /insufficient[\s_-]*(?:balance|quota|funds|credit)|no resource package|please recharge|exceeded (?:your )?current quota|quota exceeded|credit balance is too low|余额不足|资源包/i;

function parsed(data, raw) {
  if (data && typeof data === 'object') return data;
  try { return JSON.parse(String(raw || '')); } catch { return null; }
}

/** Erro de saldo/cota do provedor, em qualquer status (a Z.ai já mandou 429 e 400). */
export function isProviderBalanceError({ data, raw } = {}) {
  const body = parsed(data, raw);
  const err = body?.error && typeof body.error === 'object' ? body.error : body;
  const code = String(err?.code ?? body?.code ?? '').trim();
  const type = String(err?.type ?? '').trim();
  if (BALANCE_CODES.has(code) || BALANCE_CODES.has(type)) return true;
  const text = [err?.message, body?.message, typeof body?.error === 'string' ? body.error : '', body ? '' : raw]
    .filter(Boolean).join(' ');
  return BALANCE_TEXT.test(text);
}

/** Corpo que o proxy devolve no lugar do erro cru do provedor. */
export function providerBalanceErrorBody({ ownKey = false } = {}) {
  return ownKey
    ? { error: { message: OWN_KEY_NO_BALANCE_MESSAGE, code: OWN_KEY_NO_BALANCE_CODE } }
    : { error: { message: PROVIDER_UNAVAILABLE_MESSAGE, code: PROVIDER_UNAVAILABLE_CODE } };
}

/** Códigos em que repetir o pedido (outro modelo, reparo, outro lote) falharia igual. */
export const PROVIDER_OUTAGE_CODES = Object.freeze([PROVIDER_UNAVAILABLE_CODE, OWN_KEY_NO_BALANCE_CODE]);

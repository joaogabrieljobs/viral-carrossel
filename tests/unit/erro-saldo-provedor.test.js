import { afterEach, describe, expect, it, vi } from 'vitest';
import { callCompatibleChat } from '../../src/utils/ai-client.js';
import { slideChatServiceError } from '../../src/utils/slide-chat.js';
import { presentationInterruptionMessage } from '../../src/components/EditorialReviewNotice.jsx';
import {
  isProviderBalanceError, providerBalanceErrorBody, PROVIDER_UNAVAILABLE_MESSAGE, OWN_KEY_NO_BALANCE_MESSAGE,
} from '../../shared/ai-provider-errors.js';

// Teste real 03/12 (Chrome Mac, conta Max): a Z.ai respondeu "Insufficient
// balance" e a frase chegou crua na criação; no editor virou "Tente pedir de
// outro jeito".
const reply = (status, body) => vi.fn(async () => ({ ok: status < 400, status, headers: new Headers(), text: async () => JSON.stringify(body) }));

describe('detecção de saldo/cota do provedor', () => {
  it('reconhece Z.ai 1113, OpenAI/Kimi insufficient_quota e a frase em qualquer status', () => {
    expect(isProviderBalanceError({ data: { error: { code: '1113', message: 'x' } } })).toBe(true);
    expect(isProviderBalanceError({ data: { error: { code: 1113 } } })).toBe(true);
    expect(isProviderBalanceError({ data: { error: { type: 'insufficient_quota', message: 'x' } } })).toBe(true);
    expect(isProviderBalanceError({ data: { error: { type: 'exceeded_current_quota_error' } } })).toBe(true);
    expect(isProviderBalanceError({ raw: '{"error":{"message":"Insufficient balance or no resource package. Please recharge."}}' })).toBe(true);
  });

  it('não confunde sobrecarga, chave recusada nem limite diário com saldo', () => {
    expect(isProviderBalanceError({ data: { error: { code: '1305', message: 'overloaded' } } })).toBe(false);
    expect(isProviderBalanceError({ data: { error: { message: 'token expired' } } })).toBe(false);
    expect(isProviderBalanceError({ data: { error: { code: 'text_quota_exhausted', message: 'Você atingiu o limite diário' } } })).toBe(false);
  });

  it('a frase própria não culpa a pessoa nem pede para reescrever', () => {
    expect(PROVIDER_UNAVAILABLE_MESSAGE).toBe('A IA de texto está indisponível no momento. Já estamos verificando.');
    for (const message of [PROVIDER_UNAVAILABLE_MESSAGE, OWN_KEY_NO_BALANCE_MESSAGE]) {
      expect(message).not.toMatch(/outro jeito|reescrev|pedido/i);
      expect(message).not.toMatch(/insufficient|balance/i);
    }
    expect(providerBalanceErrorBody().error.code).toBe('ai_provider_unavailable');
    expect(providerBalanceErrorBody({ ownKey: true }).error.code).toBe('ai_own_key_no_balance');
  });
});

describe('cliente de IA com provedor sem saldo', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('resposta do proxy: mensagem própria, código e uma chamada só (sem cascata de modelos)', async () => {
    vi.stubGlobal('fetch', reply(503, providerBalanceErrorBody()));
    const error = await callCompatibleChat('zai', 'oi', {}).catch((e) => e);
    expect(error.message).toBe(PROVIDER_UNAVAILABLE_MESSAGE);
    expect(error.code).toBe('ai_provider_unavailable');
    expect(error.cascadeExhausted).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('erro cru da Z.ai (429 / 1113) não vira sobrecarga nem chega em inglês', async () => {
    vi.stubGlobal('fetch', reply(429, { error: { code: '1113', message: 'Insufficient balance or no resource package. Please recharge.' } }));
    const error = await callCompatibleChat('zai', 'oi', {}).catch((e) => e);
    expect(error.message).not.toMatch(/insufficient|recharge/i);
    expect(error.code).toBe('ai_own_key_no_balance');
    expect(error.code).not.toBe('ai_overloaded');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('editor e geração por lotes com provedor sem saldo', () => {
  it('a conversa do editor mostra a frase do serviço, não "Tente pedir de outro jeito"', () => {
    const error = Object.assign(new Error(PROVIDER_UNAVAILABLE_MESSAGE), { code: 'ai_provider_unavailable', status: 503 });
    expect(slideChatServiceError(error)).toBe(PROVIDER_UNAVAILABLE_MESSAGE);
  });

  it('resposta inválida da IA continua com a frase de pedido', () => {
    expect(slideChatServiceError(Object.assign(new Error('x'), { code: 'slide_chat_invalid' }))).toBe('');
    expect(slideChatServiceError(new SyntaxError('Unexpected token'))).toBe('');
  });

  it('apresentação interrompida explica que o serviço está indisponível', () => {
    expect(presentationInterruptionMessage('ai_provider_unavailable')).toBe(PROVIDER_UNAVAILABLE_MESSAGE);
    expect(presentationInterruptionMessage('ai_own_key_no_balance')).toBe(OWN_KEY_NO_BALANCE_MESSAGE);
  });
});

/**
 * Alerta por e-mail para a equipe (docs/engineering/alerta-saldo-ia.md).
 * Hoje só o saldo do provedor de IA da plataforma. No máximo um e-mail por
 * provedor por hora: carimbo em memória por instância e, entre instâncias, a
 * Idempotency-Key do Resend com a hora UTC e o mesmo corpo dentro da hora.
 * O envio passa pelo ponto único de e-mail (password-reset.js) e pelo layout
 * do Moont (email-layout.js), como os outros e-mails.
 */
import { emailAlertaSaldoIA } from './email-layout.js';
import { sendInternalEmail } from './password-reset.js';

const DEFAULT_TEAM_ALERT_EMAIL = 'contato@elevessytech.com.br';
const HOUR_MS = 60 * 60_000;
const lastSentByKey = new Map();

export function resetTeamAlertThrottleForTests() { lastSentByKey.clear(); }

const hourBucket = now => new Date(now).toISOString().slice(0, 13); // 2026-12-04T14

export async function sendProviderBalanceAlertEmail({ provider = 'desconhecido', upstreamCode = null, now = Date.now() } = {}) {
  if (!process.env.RESEND_API_KEY?.trim() || !process.env.AUTH_EMAIL_FROM?.trim()) return 'not_configured';
  const throttleKey = `ai-provider-balance/${provider}`;
  const last = lastSentByKey.get(throttleKey);
  if (last != null && now - last < HOUR_MS) return 'throttled';
  lastSentByKey.set(throttleKey, now);
  const hora = hourBucket(now);
  const to = process.env.TEAM_ALERT_EMAIL?.trim() || DEFAULT_TEAM_ALERT_EMAIL;
  try {
    const result = await sendInternalEmail({ to, ...emailAlertaSaldoIA({ provider, upstreamCode, hora }), idempotencyKey: `${throttleKey}/${hora}` });
    return result === 'duplicate' ? 'duplicate' : 'sent';
  } catch {
    // Falha no envio: a próxima recusa tenta de novo.
    lastSentByKey.delete(throttleKey);
    return 'failed';
  }
}

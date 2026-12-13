/**
 * Feedback dentro do app ("Enviar feedback"). Puro: a rota valida com isto e o
 * diálogo reusa os limites. Tipo e mensagem são o que a pessoa escreve; tela,
 * versão e navegador são anexados sem digitação e passam por limpeza aqui.
 */
import { textoLivre, textoLinha, tamanho } from './creators.js';

export const FEEDBACK_TIPOS = ['sugestao', 'problema', 'elogio'];
export const FEEDBACK_TIPO_LABELS = { sugestao: 'Sugestão', problema: 'Problema', elogio: 'Elogio' };
export const FEEDBACK_STATUS = ['nova', 'vista', 'resolvida'];
export const FEEDBACK_STATUS_LABELS = { nova: 'Nova', vista: 'Vista', resolvida: 'Resolvida' };

export const FEEDBACK_LIMITES = {
  mensagem: 2000,
  mensagemMin: 5,
  pagina: 200,
  versao: 120,
  userAgent: 300,
  /** Corpo do POST em bytes: 2000 caracteres em emoji (8 bytes em JSON) cabem com folga. */
  corpo: 20_000,
};

export const statusFeedbackValido = (v) => typeof v === 'string' && FEEDBACK_STATUS.includes(v);

function anexo(v, max) {
  if (typeof v !== 'string') return null;
  const s = textoLinha(v);
  if (!s) return null;
  return [...s].slice(0, max).join('');
}

/**
 * Valida o corpo. `page`, `appVersion` e `userAgent` são contexto automático:
 * ruim ou ausente vira null (não derruba o envio), nunca erro para a pessoa.
 * Qualquer `user_id`/`userId` no corpo é ignorado: o dono vem da sessão.
 * @returns {{ ok: true, dados: object } | { ok: false, campos: Record<string, string> }}
 */
export function validarFeedback(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
    return { ok: false, campos: { form: 'invalid' } };
  }
  const campos = {};
  if (entrada.type === undefined || entrada.type === null || entrada.type === '') campos.type = 'required';
  else if (!FEEDBACK_TIPOS.includes(entrada.type)) campos.type = 'invalid';
  let message = '';
  if (entrada.message === undefined || entrada.message === null) campos.message = 'required';
  else if (typeof entrada.message !== 'string') campos.message = 'invalid';
  else {
    message = textoLivre(entrada.message);
    const n = tamanho(message);
    if (n === 0) campos.message = 'required';
    else if (n < FEEDBACK_LIMITES.mensagemMin) campos.message = 'too_short';
    else if (n > FEEDBACK_LIMITES.mensagem) campos.message = 'too_long';
  }
  if (Object.keys(campos).length) return { ok: false, campos };
  return {
    ok: true,
    dados: {
      type: entrada.type,
      message,
      page: anexo(entrada.page, FEEDBACK_LIMITES.pagina),
      appVersion: anexo(entrada.appVersion, FEEDBACK_LIMITES.versao),
      userAgent: anexo(entrada.userAgent, FEEDBACK_LIMITES.userAgent),
    },
  };
}

/**
 * `nova` é só a entrada: ninguém volta para ela. Entre `vista` e `resolvida`
 * vale ir e voltar (reabrir). Manter o mesmo status vale (só a nota mudou).
 */
const TRANSICOES = {
  nova: ['vista', 'resolvida'],
  vista: ['resolvida'],
  resolvida: ['vista'],
};

export function transicaoFeedbackValida(de, para) {
  if (!statusFeedbackValido(de) || !statusFeedbackValido(para)) return false;
  return de === para || TRANSICOES[de].includes(para);
}

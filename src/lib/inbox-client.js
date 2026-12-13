/**
 * Cliente das rotas de entrada de texto de gente: /api/creators (pública) e
 * /api/feedback (só com sessão). Erro de validação do servidor volta em
 * `error.campos` (código por campo); o texto é decidido pela tela.
 */
async function post(url, body) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error('Sem conexão. Confira a internet e tente de novo.'), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fallback = res.status === 429
      ? 'Muitos envios em pouco tempo. Aguarde um pouco e tente de novo.'
      : res.status === 401 ? 'Entre na sua conta para enviar feedback.'
        : 'Não foi possível enviar agora. Tente de novo em instantes.';
    throw Object.assign(new Error(data.error || fallback), { status: res.status, campos: data.campos || null });
  }
  return data;
}

export const submitCreatorApplication = (payload) => post('/api/creators', payload);
export const submitFeedback = (payload) => post('/api/feedback', payload);

/** Texto de cada código de erro de campo (a rota devolve só o código). */
export const ERRO_CAMPO = {
  required: 'Preencha este campo.',
  too_short: 'Está curto demais.',
  too_long: 'Passou do limite de caracteres.',
  invalid: 'Confira este campo.',
  invalid_url: 'Use um link http ou https válido.',
  too_many: 'Use no máximo 5 links.',
};
export const erroDoCampo = (codigo) => ERRO_CAMPO[codigo] || ERRO_CAMPO.invalid;

/**
 * Permissões que um assistente conectado ao Moont pode receber.
 *
 * `images:generate` é separada de `projects:write` (MOONT-MCP-01, 09/12/2026):
 * gerar imagem consome crédito do plano e o desfazer não devolve o crédito,
 * então a pessoa precisa conceder isso de forma explícita.
 */
export const SCOPE_READ = 'projects:read';
export const SCOPE_WRITE = 'projects:write';
export const SCOPE_IMAGES = 'images:generate';
export const AGENT_SCOPES = Object.freeze([SCOPE_READ, SCOPE_WRITE, SCOPE_IMAGES]);

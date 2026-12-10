-- MOONT-MCP-01 (revisão do MCP, 09/12/2026): gerar imagem consome crédito do
-- plano e o desfazer não devolve o crédito. Por isso deixa de vir junto com
-- `projects:write` e ganha permissão própria, `images:generate`, que a tela de
-- consentimento e o painel de Integração nomeiam.
--
-- Aditiva: só amplia o conjunto aceito. Chaves existentes continuam válidas com
-- leitura e escrita; para gerar imagens, a pessoa cria outra chave ou reconecta
-- o assistente. Aplicar ANTES do deploy do código que emite o escopo novo.

ALTER TABLE moont.agent_tokens
  DROP CONSTRAINT IF EXISTS agent_tokens_scopes_check;

ALTER TABLE moont.agent_tokens
  ADD CONSTRAINT agent_tokens_scopes_check CHECK (
    cardinality(scopes) BETWEEN 1 AND 3
    AND scopes <@ ARRAY['projects:read', 'projects:write', 'images:generate']::text[]
  );

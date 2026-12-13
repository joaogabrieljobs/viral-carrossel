-- Feedback dentro do app ("Enviar feedback", 12/dez/2026). NAO TESTADO EM
-- BANCO REAL: conferido só em PGlite (tests/integration/creators-feedback.test.js).
--
-- Aditiva: tabela nova. Só o servidor lê e grava: RLS ligado SEM policy,
-- REVOKE de PUBLIC/anon/authenticated (como a 018). Só quem tem sessão envia:
-- `user_id` (NOT NULL) é o dono da conta lido do cookie verificado, nunca do
-- corpo. Sem FK: o dono no Moont é texto (cus_...), como em `owner_id`.
--
-- Tela, versão do app e navegador são anexados pelo app, sem digitação.
-- Aplicar ANTES do deploy do código: sem a tabela o POST /api/feedback
-- responde 500.
BEGIN;

CREATE TABLE IF NOT EXISTS moont.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id text NOT NULL CHECK (char_length(user_id) BETWEEN 1 AND 255),
  type text NOT NULL CHECK (type IN ('sugestao', 'problema', 'elogio')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 5 AND 2000),
  page text CHECK (page IS NULL OR char_length(page) <= 200),
  app_version text CHECK (app_version IS NULL OR char_length(app_version) <= 120),
  user_agent text CHECK (user_agent IS NULL OR char_length(user_agent) <= 300),
  status text NOT NULL DEFAULT 'nova' CHECK (status IN ('nova', 'vista', 'resolvida')),
  admin_note text CHECK (admin_note IS NULL OR char_length(admin_note) <= 2000),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feedback_status_created_idx
  ON moont.feedback (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS feedback_type_created_idx
  ON moont.feedback (type, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS feedback_created_idx
  ON moont.feedback (created_at DESC, id DESC);

ALTER TABLE moont.feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON moont.feedback FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON moont.feedback FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON moont.feedback FROM authenticated;
  END IF;
END $$;

COMMIT;

-- Rollback (descarta o feedback já recebido):
--   DROP TABLE IF EXISTS moont.feedback;

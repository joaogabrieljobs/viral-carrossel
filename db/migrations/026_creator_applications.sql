-- Candidaturas "Seja um Moont Creator" (12/dez/2026): formulário público em
-- /creators, lido e decidido no console admin. NAO TESTADO EM BANCO REAL:
-- conferido só em PGlite (tests/integration/creators-feedback.test.js).
--
-- Aditiva: tabela nova, nada existente muda. Só o servidor lê e grava: RLS
-- ligado SEM policy, REVOKE de PUBLIC/anon/authenticated (como a 018).
--
-- Quem se candidata pode estar deslogado: `user_id` é nulo nesse caso e, com
-- sessão, é o dono da conta (id de cliente da sessão, o mesmo `owner_id` das
-- outras tabelas), lido do cookie VERIFICADO no servidor, nunca do corpo.
-- Sem FK: o dono no Moont é texto (cus_...), não uma linha de moont.accounts.
--
-- Os limites do app (600 na bio, 1500 na proposta, 1 a 5 links) valem de novo
-- aqui, em caracteres (`char_length`): um bug na rota não grava texto sem teto.
--
-- Aplicar ANTES do deploy do código: sem a tabela o POST /api/creators
-- responde 500 e a lista do admin dá erro.
BEGIN;

CREATE TABLE IF NOT EXISTS moont.creator_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  bio text NOT NULL CHECK (char_length(bio) BETWEEN 10 AND 600),
  area text NOT NULL CHECK (area IN ('content_creator', 'production_company', 'brand', 'agency', 'other')),
  links jsonb NOT NULL CHECK (jsonb_typeof(links) = 'array' AND jsonb_array_length(links) BETWEEN 1 AND 5),
  proposal text CHECK (proposal IS NULL OR char_length(proposal) <= 1500),
  locale text NOT NULL DEFAULT 'pt' CHECK (locale IN ('pt', 'en')),
  user_id text CHECK (user_id IS NULL OR char_length(user_id) BETWEEN 1 AND 255),
  status text NOT NULL DEFAULT 'nova' CHECK (status IN ('nova', 'em_conversa', 'aceita', 'recusada')),
  admin_note text CHECK (admin_note IS NULL OR char_length(admin_note) <= 2000)
);

-- Fila do admin: filtro por status, mais nova primeiro.
CREATE INDEX IF NOT EXISTS creator_applications_status_created_idx
  ON moont.creator_applications (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS creator_applications_created_idx
  ON moont.creator_applications (created_at DESC, id DESC);

ALTER TABLE moont.creator_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON moont.creator_applications FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON moont.creator_applications FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON moont.creator_applications FROM authenticated;
  END IF;
END $$;

COMMIT;

-- Rollback (descarta as candidaturas já recebidas):
--   DROP TABLE IF EXISTS moont.creator_applications;

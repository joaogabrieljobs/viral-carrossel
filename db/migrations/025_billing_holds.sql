-- MOONT-0912-05 (auditoria 09/12/2026). NAO TESTADO EM BANCO REAL: conferido
-- só em PGlite (tests/integration/billing-holds.test.js).
--
-- Reembolso total e contestação (chargeback) não mudam o status da assinatura,
-- então o acesso seguia igual. Esta tabela marca a conta para revisão e pausa
-- a geração de imagens paga enquanto houver marca aberta. Não cancela
-- assinatura (decisão do JG). Fechar a marca: contestação ganha (webhook
-- charge.dispute.closed com status won) ou manualmente por quem revisa:
--   UPDATE moont.billing_holds SET released_at = now(), released_by = '<quem>'
--   WHERE customer_id = '<cus_...>' AND released_at IS NULL;
--
-- Aditiva. Aplicar ANTES do deploy do código; sem a tabela o código segue sem
-- pausar (falha aberta só para tabela ausente).
BEGIN;

CREATE TABLE IF NOT EXISTS moont.billing_holds (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id text NOT NULL CHECK (customer_id ~ '^cus_[A-Za-z0-9_]{1,251}$'),
  reason text NOT NULL CHECK (reason IN ('refund', 'dispute')),
  object_id text NOT NULL CHECK (length(object_id) BETWEEN 1 AND 255),
  event_id text NOT NULL CHECK (event_id ~ '^evt_[A-Za-z0-9_]+$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  released_by text CHECK (released_by IS NULL OR length(released_by) BETWEEN 1 AND 255),
  CHECK ((released_at IS NULL) = (released_by IS NULL)),
  UNIQUE (reason, object_id)
);
CREATE INDEX IF NOT EXISTS billing_holds_open_idx
  ON moont.billing_holds (customer_id) WHERE released_at IS NULL;

ALTER TABLE moont.billing_holds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON moont.billing_holds FROM PUBLIC;

COMMIT;

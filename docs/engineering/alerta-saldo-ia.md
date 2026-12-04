# Alerta de saldo do provedor de IA para a equipe

Aprovado pelo dono em 04/12/2026 (questionário da sessão `agente/semana-2026-12-04`, item "Alerta": "E-mail via Resend").

## Problema
Quando a chave da plataforma fica sem saldo no provedor de texto (Z.ai, código 1113 ou "Insufficient balance"), o app mostra
"A IA de texto está indisponível no momento. Já estamos verificando." (teste real 03/12). A equipe só ficava sabendo por um log
`[ALERTA_EQUIPE]` na Vercel, que ninguém acompanha.

## Regra
- Só a chave da **plataforma** dispara alerta. Chave própria sem saldo é problema da conta da pessoa (resposta 402, sem alerta).
- O log `[ALERTA_EQUIPE]` continua como está.
- Além do log, sai um e-mail para `TEAM_ALERT_EMAIL` ou, sem a variável, `contato@elevessytech.com.br` (canal padrão de contato).
- **No máximo 1 e-mail por provedor por hora**, mesmo com várias instâncias da função:
  - por instância, um carimbo em memória evita chamar o Resend a cada pedido recusado;
  - entre instâncias, a `Idempotency-Key` do Resend é `ai-provider-balance/<provedor>/<hora UTC>` e o corpo do e-mail é o mesmo
    dentro da hora; o Resend devolve a resposta original ou 409 para a repetição, e nenhum e-mail novo sai (documentação do Resend:
    chaves valem 24 h; mesma chave e mesmo corpo não reenviam; corpo diferente ou pedido concorrente devolvem 409).
- Sem `RESEND_API_KEY` ou `AUTH_EMAIL_FROM`, não envia nada e não quebra a resposta.
- O envio roda depois da resposta (`waitUntil` de `@vercel/functions`), sem atrasar a pessoa.

## Testes
`tests/unit/alerta-saldo-equipe.test.js` (envio, limite por hora, chave, destinatário, sem configuração, 409) e
`tests/integration/compatible-saldo-provedor.test.js` (chave da plataforma envia; chave própria não).

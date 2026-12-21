# Registro de handoff

Uma entrada por sessão, a mais nova no topo.

## 2026-12-21 — agente/semana-2026-12-21

- **Base:** `checkpoint/2026-12-21` = `e6d3ca7`, a main em produção (deploy de 13/12, CI verde). A branch vive em `_worktrees/agente-semana-2026-12-21`. O checkout principal ficou como estava: branch `codex/landing-page-2026-12-07` com 6 itens não rastreados (documentos de arte da landing e imagens). A `main` local está 52 commits atrás de `origin/main`.
- **Mudou:** só documentação e worktrees; o app não muda. 24 worktrees removidas sem `--force` (23 na main e limpas, 1 registro de pasta que já não existia). As branches continuam. Inventário em `docs/worktrees-2026-12-21.md`.
- **Portão:** `check` e `lint` saem 0 antes e depois. A suíte tem 11.036 testes (+6 falhas esperadas), e todos passaram, mas não numa rodada única: a máquina estava sobrecarregada (carga entre 90 e 330 em 8 núcleos) e alguns estouraram o tempo. Baseline: 4 por tempo esgotado; 3 passaram ao repetir. Final: `pdf-pagina-foto` e `billing-holds` por tempo esgotado; os dois passaram isolados (8 s e 2 s).
- **Atenção:** o `node_modules` do checkout principal está desatualizado (dompurify 3.4.17 e cross-spawn 7.0.6; o lock pede 3.5.1 e 7.1.2). Várias worktrees o usam por atalho. Esta sessão usou uma cópia correta.
- **Pendente (decisão do responsável):**
  - Merge desta branch.
  - `moont-modos-1512` (e87d287): modos narrativos, sem conflito, com as pendências listadas no commit.
  - `fix-auditoria-1212` (f223869, ba5bf4d): BE-02 parece pronto; BE-01 depende de o painel mostrar o token de convite, senão o dono não consegue convidar de novo depois de remover alguém.
  - `moont-fotos-paginas` (066c5e4): falta e2e, e o compartilhamento de equipe não leva as fotos extras.
  - Worktrees já na main que guardam relatórios ou capturas (1,4 GB em `qa-harness-local`): arquivar ou manter.
  - Auditoria completa: não rodada. A última é de 12/12, sobre `6b9de0f`; de lá até a main entraram 3 commits e o merge do PR 12.

## 2026-12-04 (tarde) — agente/deps-emails-alerta-2026-12-04

Decisões do dono no questionário de 04/12, executadas e publicadas (main `0cea839`, no ar às 11:52):
- **Dependências:** dompurify 3.5.1 e cross-spawn 7.1.2 por override; `npm audit --omit=dev` com 0 vulnerabilidades.
- **E-mails:** links dos e-mails de senha sempre em moont.ai (cherry-pick de 20833be, branch `claude/emails-identidade-2711`).
- **Alerta de saldo da IA:** e-mail para a equipe, no máximo 1 por hora por provedor (`docs/engineering/alerta-saldo-ia.md`).
- **render_slide:** spec para aprovação em `docs/engineering/render-slide-mcp.md` (nada implementado).
- **Worktrees:** mais 23 removidas (já na main por cópia); relatórios de QA de 11 delas movidos para `_arquivo-qa/` (551 MB). Restam 37.
- **Checkout principal:** de volta à main; os arquivos soltos (auditorias de outubro, revisão de redes, launch.json) estão na branch local `arquivo/auditorias-locais-2026-12-04`.
- **Teste real em produção:** roteiro de 10 slides do Café Ladeira em "Já tenho o roteiro" (nada nas notas, números e etapas viraram quadro, conferência visual passou) e carrossel com referência e "texto e imagens" (3 de 3 imagens, referência salva na nuvem).
- **Mantidos por decisão:** foto 1×1 no Livre de apresentação; GLM-5.3-Flash na lista do servidor; sem ESLint.
- **Pendente:** decidir as 4 worktrees com trabalho novo:
  - `moont-export-placa`: juntar só bc4a999 com cherry-pick, depois de conferir os PNG de Feed, Quadrado e Stories;
  - `moont-frentes`: descartar, já está na main;
  - `moont-biblioteca-2`: arquivar;
  - `moont-qa2411-editor`: descartar, o estado já está na main.

## 2026-12-04 — agente/semana-2026-12-04

- **Base:** `checkpoint/2026-12-04` = `ffa87a5` (main no ar). A branch vive no worktree `_worktrees/agente-semana-2026-12-04`; o checkout principal (`viral-carrossel/viral-carrossel`) está em `codex/apoteose8-visual-fix`, 167 commits atrás da main, com 15 mudanças sem commit de outra sessão (patch salvo em `~/Projects/prompt-vault/_relatorios/checkpoints/viral-carrossel-2026-12-04.patch`).
- **Mudou:**
  - Portão local: `npm run check` (identificador indefinido e props), `npm run lint` (acessibilidade estática em modo estrito) e `npm test`. Teste `tests/unit/portao-local.test.js` guarda os três.
  - 27 worktrees removidas (na main, limpas, sem relatórios ignorados, paradas há mais de 12 h). Inventário completo em `docs/worktrees-2026-12-04.md`.
- **Portão:** antes 566 arquivos / 10.626 testes passando (+6 falhas esperadas); depois 567 / 10.628 (+6 esperadas). `check` e `lint` saem 0.
- **Pendente (decisão do responsável):**
  - Merge desta branch na main.
  - Worktrees com trabalho novo fora da main: `moont-emails` (links de e-mail em moont.ai, parece pronto), `moont-export-placa` (export de 19/11, conferir se ainda vale), `moont-frentes` (planos em docs), `moont-biblioteca-2` (laboratório de design), `moont-qa2411-editor` (um revert).
  - Dependências de produção: cross-spawn 7.0.6 (crítica, só Windows; corrige em 7.1.0, vem de @vercel/blob → @vercel/oidc → @vercel/cli-exec → execa) e dompurify 3.4.17 (alta, `SAFE_FOR_TEMPLATES`; fixado por override em 246fb92; corrige em 3.5.0, vem de jspdf). Nenhum caminho alcançável encontrado no Moont.
  - ESLint/TypeScript não existem no projeto; instalar é decisão à parte.

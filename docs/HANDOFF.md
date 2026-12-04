# Registro de handoff

Uma entrada por sessão, a mais nova no topo.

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

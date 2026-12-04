# Worktrees do viral-carrossel — inventário de 04/12/2026

Gerado na sessão `agente/semana-2026-12-04`, a partir de `checkpoint/2026-12-04` (main `ffa87a5`). Eram 86 worktrees além do checkout principal; 27 foram removidas com `git worktree remove` (sem `--force`), 59 continuam (60 com o checkout principal).

Critério de remoção: commit já contido em `origin/main`, nenhuma mudança sem commit, nenhum arquivo ignorado além de `node_modules`, `dist`, `test-results`, `playwright-report`, `.vite` e `coverage`, e nenhum arquivo modificado nas últimas 12 h. As branches das worktrees removidas continuam existindo.

## Removidas (27)

| Caminho | Branch | Último commit | Data |
|---|---|---|---|
| _worktrees/moont-12-estilos | claude/carrosseis-12-estilos | a4ac1fc | 2026-11-19 |
| _worktrees/moont-bloqueios-1811 | claude/bloqueios-1811 | 7b97913 | 2026-11-18 |
| _worktrees/moont-carrossel-conversa | claude/carrossel-conversa | 2c4bf4e | 2026-12-03 |
| _worktrees/moont-carrossel-geracao | claude/carrossel-geracao | f6eae78 | 2026-12-03 |
| _worktrees/moont-carrossel-integra | claude/carrossel-integra | 7e63afa | 2026-12-03 |
| _worktrees/moont-console-admin | claude/console-admin | a00d566 | 2026-11-19 |
| _worktrees/moont-diag | claude/reparo-diagnostico | 80373b3 | 2026-11-25 |
| _worktrees/moont-f-apres | claude/f-apres | 6e5b663 | 2026-12-03 |
| _worktrees/moont-f-img | claude/f-img | 06f861c | 2026-12-03 |
| _worktrees/moont-f-mcp | claude/f-mcp | 0a6969c | 2026-12-03 |
| _worktrees/moont-f-misc | claude/f-misc | 4eacd2a | 2026-12-03 |
| _worktrees/moont-f-roteiro | claude/f-roteiro | c4903ce | 2026-12-03 |
| _worktrees/moont-frente1 | claude/frente1-quadro-contagem | 5e650d0 | 2026-12-02 |
| _worktrees/moont-frente2 | claude/frente2-graficos | 63484fd | 2026-12-02 |
| _worktrees/moont-frente4 | claude/frente4-conversa | 58843a0 | 2026-12-02 |
| _worktrees/moont-frente5 | claude/frente5-roteiro-proprio | 5005ca8 | 2026-12-02 |
| _worktrees/moont-grafico-roteiro | claude/video-e-titulo | b3181c0 | 2026-12-02 |
| _worktrees/moont-junta2 | claude/pdf-e-repeticao | 34726fc | 2026-11-25 |
| _worktrees/moont-livre-cta | fix/livre-cta-aviso | 8709cd2 | 2026-11-28 |
| _worktrees/moont-logo-troca | claude/logo-troca | 251a992 | 2026-12-03 |
| _worktrees/moont-p1-2911 | claude/p1-auditoria-2911 | b0f0547 | 2026-11-29 |
| _worktrees/moont-reteste-0212 | claude/reteste-0212 | cdb3a52 | 2026-12-03 |
| _worktrees/moont-s11-auditoria | claude/s11-auditoria | 8399315 | 2026-11-25 |
| _worktrees/moont-s11-cobertura | claude/s11-cobertura | ed9724a | 2026-11-25 |
| _worktrees/moont-s11-ref2 | claude/s11-ref-todas | 48c986f | 2026-11-25 |
| _worktrees/moont-teste4 | claude/repeticao-teste4 | 77528fe | 2026-11-25 |
| _worktrees/moont-v2-corrida | claude/v2-corrida-2411 | dd6f657 | 2026-11-24 |

## Com trabalho fora da main (28 worktrees)

"Igual por patch" = o mesmo commit já foi aplicado na main por cherry-pick ou integração (`git cherry`). Só as linhas com trabalho novo precisam de decisão.

| Caminho | Branch | Data | Novos por patch | Iguais por patch | Situação |
|---|---|---|---|---|---|
| _worktrees/moont-biblioteca-2 | design/biblioteca-templates-2 | 2026-11-19 | 3 | 0 | **Trabalho novo.** Laboratório da biblioteca de templates 2 (fontes no renderer, LEIA-ME). Ramo de design, não é do app; não parece para merge. |
| _worktrees/moont-emails | claude/emails-identidade-2711 | 2026-11-27 | 1 | 0 | **Trabalho novo.** Links dos e-mails de senha sempre em moont.ai, sem depender de APP_URL (a main ainda usa APP_URL). Com teste; parece pronto para merge depois de rebase. |
| _worktrees/moont-export-placa | claude/export-placa-transparente | 2026-11-19 | 1 | 0 | **Trabalho novo.** Texto exportado no mesmo lugar do editor (export-helpers) + e2e. De 19/11, 479 commits atrás; o export mudou muito depois, precisa conferir se ainda vale. |
| _worktrees/moont-frentes | claude/frentes-presenton | 2026-12-01 | 12 | 0 | **Trabalho novo, só docs.** 12 commits de planos das frentes Presenton (2.633 linhas). As frentes 1, 2, 4 e 5 já foram publicadas; os planos não. Decidir se entram em docs/. |
| _worktrees/moont-ga4 | claude/ga4-url-limpa | 2026-11-27 | 0 | 1 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-p2-corridas | claude/p2-corridas-2411 | 2026-11-24 | 0 | 10 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-p2-fila | claude/p2-fila-2411 | 2026-11-24 | 2 | 6 | 2 commits com patch diferente, mas os 8 títulos estão na main: integrado com ajuste. |
| _worktrees/moont-p2-fila2 | claude/p2-fila2-2411 | 2026-11-24 | 0 | 2 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-p2-logo | claude/p2-logo-2411 | 2026-11-24 | 0 | 7 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-p2-render | claude/p2-render-2411 | 2026-11-24 | 0 | 4 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-p3-conta | claude/p3-conta-2411 | 2026-11-24 | 0 | 10 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-p3-desenho | claude/p3-desenho-2411 | 2026-11-24 | 0 | 7 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-p3-docs | claude/p3-docs-2411 | 2026-11-24 | 0 | 9 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-p3-editor | claude/p3-editor-2411 | 2026-11-24 | 1 | 7 | 1 commit com patch diferente, títulos todos na main: integrado com ajuste. |
| _worktrees/moont-p3-geracao | claude/p3-geracao-2411 | 2026-11-24 | 0 | 11 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-p3-servidor | claude/p3-servidor-2411 | 2026-11-24 | 0 | 7 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-qa2411-carrossel | claude/qa2411-carrossel | 2026-11-24 | 0 | 4 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-qa2411-conta | claude/qa2411-conta | 2026-11-24 | 0 | 3 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-qa2411-deck | claude/qa2411-deck | 2026-11-24 | 0 | 4 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-qa2411-editor | claude/qa2411-editor | 2026-11-24 | 3 | 4 | Fora da main só o revert ea3fd6c (desfaz 6e18189 e 34f998e). Conferir se a main tem o mesmo estado por outro caminho. |
| _worktrees/moont-qa2411-texto | claude/qa2411-texto | 2026-11-24 | 0 | 3 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-render-livre | claude/render-livre-defeitos | 2026-12-02 | 1 | 1 | 1 commit com patch diferente, títulos todos na main: integrado com ajuste. |
| _worktrees/moont-rt24-carrossel | claude/rt24-carrossel | 2026-11-25 | 0 | 3 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-rt24-conta | claude/rt24-conta | 2026-11-25 | 0 | 3 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-rt24-texto | claude/rt24-texto | 2026-11-25 | 0 | 4 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-s11-ref | claude/s11-ref | 2026-11-25 | 0 | 1 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |
| _worktrees/moont-spec-deck | claude/spec11-deck | 2026-11-25 | 1 | 1 | 1 commit com patch diferente, títulos todos na main: integrado com ajuste. |
| _worktrees/moont-spec-texto | claude/spec11-texto | 2026-11-25 | 0 | 2 | Tudo já na main por patch: pode ser removida quando o responsável quiser. |

## Na main, mas mantidas (32, incluindo o checkout principal e esta sessão)

| Caminho | Branch | Data | Mudanças sem commit | Arquivos ignorados guardados | Motivo |
|---|---|---|---|---|---|
| viral-carrossel | codex/apoteose8-visual-fix | 2026-11-26 | 15 | .DS_Store,.env.local,.vercel/,ROADMAP.md,awesome-design-md/, | mudança sem commit, arquivos ignorados (relatórios de QA, logs, configs locais), atividade nas últimas 12 h |
| _worktrees/agente-semana-2026-12-04 | agente/semana-2026-12-04 | 2026-12-04 | 0 |  | atividade nas últimas 12 h |
| _worktrees/moont-arte | claude/direcao-arte-imagem | 2026-11-26 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-auditoria-0212 | (detached) | 2026-12-02 | 1 | docs/auditoria-2026-12-02/out/e2e.log,docs/auditoria-2026-12 | mudança sem commit, arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-auditoria-2011 | (detached) | 2026-11-20 | 1 | .DS_Store,docs/.DS_Store,docs/auditoria-2026-11-20/logs/buil | mudança sem commit, arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-auditoria-2311 | (detached) | 2026-11-23 | 1 | docs/auditoria-2026-11-23/logs/check-a11y.log,docs/auditoria | mudança sem commit, arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-auditoria-2911 | (detached) | 2026-11-28 | 1 |  | mudança sem commit |
| _worktrees/moont-carrossel | claude/carrossel-melhorias | 2026-11-26 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-cota-texto | claude/cota-texto-plano | 2026-11-23 | 0 | .vercel/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-design-system | claude/design-system-ui | 2026-12-02 | 2 | qa-capturas/, | mudança sem commit, arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-diretor-criativo | claude/publicar-diretor-livre | 2026-12-02 | 0 | .superpowers/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-f-integra | claude/f-integra | 2026-12-04 | 0 |  | atividade nas últimas 12 h |
| _worktrees/moont-fluxos-2011 | claude/lote-b-2111 | 2026-11-21 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-free-modelos-mobile | claude/free-modelos-mobile | 2026-11-19 | 1 | .DS_Store, | mudança sem commit, arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-glm52 | claude/glm-5-2 | 2026-12-03 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais), atividade nas últimas 12 h |
| _worktrees/moont-junta3 | claude/junta-2711 | 2026-11-27 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-livre | claude/modo-livre | 2026-11-25 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-livre-social-ref | claude/livre-social-referencia | 2026-11-27 | 0 | playwright.4215.config.local.js,qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-lote-a-2111 | claude/reteste-fix-2111 | 2026-11-24 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-lote3 | claude/lote3-2411 | 2026-11-24 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-modelo-livre | claude/salvar-modelo-miniatura | 2026-11-27 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-pdf-ios | claude/pdf-ios | 2026-11-25 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-qa2411 | claude/qa2411-conjunto | 2026-11-24 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-qa2411-fix | claude/qa2411-fix | 2026-11-24 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-qualidade-r2 | codex/r3-16-modos | 2026-11-19 | 0 | .DS_Store, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-revisao-imagens | feat/foto-ao-lado-dos-blocos | 2026-12-02 | 1 |  | mudança sem commit |
| _worktrees/moont-roteiro-teto | claude/roteiro-teto-tokens | 2026-12-01 | 0 | .superpowers/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-rt24 | claude/rt24-conjunto | 2026-11-25 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-s11-pdf | claude/s11-pdf | 2026-11-25 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-spec11 | claude/spec11-conjunto | 2026-11-25 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-teste6 | claude/teste6-correcoes | 2026-11-26 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |
| _worktrees/moont-ui-formato | claude/ui-formato-desfazer | 2026-11-27 | 0 | qa-harness-local/, | arquivos ignorados (relatórios de QA, logs, configs locais) |

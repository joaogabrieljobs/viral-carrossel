# Worktrees do viral-carrossel — inventário de 21/12/2026

Gerado na sessão `agente/semana-2026-12-21`, a partir de `checkpoint/2026-12-21` (main no ar, `e6d3ca7`). "Na main" foi medido contra `origin/main`, porque a `main` local estava 52 commits atrás.

Critério de remoção: commit contido em `origin/main`, nada sem commit e nenhum arquivo ignorado além de `node_modules`, `dist`, `.DS_Store` e saídas de teste que a suíte recria. Remoção com `git worktree remove`, sem `--force`. As branches continuam existindo.

## Removidas (24)

| Worktree | Branch | Último commit | Data |
|---|---|---|---|
| _worktrees/agente-deps-alerta | agente/deps-emails-alerta-2026-12-04 | 8e1793b | 2026-12-04 |
| _worktrees/agente-semana-2026-12-04 | agente/semana-2026-12-04 | 30b1e62 | 2026-12-04 |
| _worktrees/chat-fundo | fix/chat-fundo-2026-12-04 | 21d1877 | 2026-12-04 |
| _worktrees/landing-voz | copy/landing-voz-0812 | e82d760 | 2026-12-08 |
| _worktrees/marca-o-moont | copy/marca-o-moont | 1f64e07 | 2026-12-08 |
| _worktrees/moont-auditoria-1212 | detached | 6b9de0f | 2026-12-10 |
| _worktrees/moont-camadas-0812 | feat/camadas-0812 | 3228957 | 2026-12-08 |
| _worktrees/moont-defeitos-0912-a | fix/defeitos-0912-a | 5529392 | 2026-12-09 |
| _worktrees/moont-defeitos-0912-b | fix/defeitos-0912-b | fd32beb | 2026-12-09 |
| _worktrees/moont-defeitos-0912-c | fix/defeitos-0912-c | 2b39809 | 2026-12-09 |
| _worktrees/moont-defeitos-0912-d | fix/defeitos-0912-d | 51d50e8 | 2026-12-09 |
| _worktrees/moont-defeitos-0912-e | fix/defeitos-0912-e | 29b3d3a | 2026-12-09 |
| _worktrees/moont-defeitos-0912 | fix/defeitos-0912 | cf60767 | 2026-12-09 |
| _worktrees/moont-f-integra | claude/f-integra | ffa87a5 | 2026-12-04 |
| _worktrees/moont-mcp-camadas-0912 | feat/mcp-camadas-0912 | c3fec21 | 2026-12-09 |
| _worktrees/moont-mcp-revisao | fix/mcp-revisao-0912 | 48361c3 | 2026-12-09 |
| _worktrees/moont-paleta-0812 | fix/paleta-0812 | 1cd798f | 2026-12-08 |
| /private/tmp/moont-trk | landing/privacidade-medicao | ab6d01c | pasta já não existia, só o registro saiu |
| _worktrees/r21-a | fix/r21-a | 652126d | 2026-12-04 |
| _worktrees/r21-b | fix/r21-b | 5984901 | 2026-12-04 |
| _worktrees/r21-c | fix/r21-c | 159a500 | 2026-12-04 |
| _worktrees/r21-d | fix/r21-d | 88c9d5d | 2026-12-04 |
| _worktrees/r21-integra | fix/r21-integra | cb4729e | 2026-12-04 |
| _worktrees/r21-review | fix/r21-review | a0b7b53 | 2026-12-04 |

## Com commit fora da main (9)

| Worktree | Branch | Último commit | Data | Sem commit | Situação |
|---|---|---|---|---|---|
| _worktrees/fix-auditoria-1212 | fix/auditoria-1212-be01-be02 | ba5bf4d | 2026-12-12 | 0 | BE-01 e BE-02 da auditoria de 12/12, com testes. Sem conflito com a main. BE-02 parece pronto; BE-01 depende de o painel mostrar o token de convite. |
| _worktrees/moont-biblioteca-2 | design/biblioteca-templates-2 | 6f1b537 | 2026-11-19 | 0 | Laboratório da biblioteca de templates. Em 04/12 a recomendação foi arquivar. Conflita com a main. |
| _worktrees/moont-emails | claude/emails-identidade-2711 | 20833be | 2026-11-27 | 0 | Já na main por patch. |
| _worktrees/moont-export-placa | claude/export-placa-transparente | bc4a999 | 2026-11-19 | 0 | Já na main por patch (publicado em f8b955a). O PR 7 continua aberto. |
| _worktrees/moont-fotos-paginas | feat/fotos-paginas | 066c5e4 | 2026-12-09 | 0 | Várias fotos por card e páginas em qualquer posição. Sem conflito, 25 commits atrás. Falta e2e e o compartilhamento de equipe não leva as fotos extras. |
| _worktrees/moont-frentes | claude/frentes-presenton | 9d47f05 | 2026-12-01 | 0 | 12 commits só de planos em docs; as frentes 1, 2, 4 e 5 já saíram. Em 04/12 a recomendação foi descartar. Conflita com a main. |
| _worktrees/moont-mcp-trava | fix/mcp-trava-1012 | ac1a491 | 2026-12-10 | 0 | Primeira versão da trava MCP-04; a main tem o mesmo título em c91dfb5. |
| _worktrees/moont-modos-1512 | fix/modos-narrativos-1512 | e87d287 | 2026-12-20 | 0 | Modos narrativos, Livre e Stories (MO-02 a MO-16), 38 arquivos. Direto sobre a main, sem conflito. Pendências no corpo do commit. |
| _worktrees/moont-qa2411-editor | claude/qa2411-editor | 0717b0e | 2026-11-24 | 0 | Os commits que valem já estão na main por patch; sobram dois e o revert deles. Em 04/12 a recomendação foi descartar. |

## Na main, com arquivo sem commit (8)

| Worktree | Branch | Último commit | Data | Sem commit | Situação |
|---|---|---|---|---|---|
| _worktrees/conferir-export-png | conferir/export-png-2026-12-04 | f8b955a | 2026-12-04 | 3 | Relatórios, capturas ou configuração sem commit. Decidir se arquiva antes de remover. |
| _worktrees/moont-auditoria-0212 | detached | 37ef9da | 2026-12-02 | 1 | Relatórios, capturas ou configuração sem commit. Decidir se arquiva antes de remover. |
| _worktrees/moont-auditoria-2011 | detached | 694fb09 | 2026-11-20 | 1 | Relatórios, capturas ou configuração sem commit. Decidir se arquiva antes de remover. |
| _worktrees/moont-auditoria-2311 | detached | ce987ed | 2026-11-23 | 1 | Relatórios, capturas ou configuração sem commit. Decidir se arquiva antes de remover. |
| _worktrees/moont-auditoria-2911 | detached | 8709cd2 | 2026-11-28 | 1 | Relatórios, capturas ou configuração sem commit. Decidir se arquiva antes de remover. |
| _worktrees/moont-design-system | claude/design-system-ui | e7b380e | 2026-12-02 | 2 | Relatórios, capturas ou configuração sem commit. Decidir se arquiva antes de remover. |
| _worktrees/moont-free-modelos-mobile | claude/free-modelos-mobile | d2f6b2b | 2026-11-19 | 1 | Relatórios, capturas ou configuração sem commit. Decidir se arquiva antes de remover. |
| _worktrees/moont-revisao-imagens | feat/foto-ao-lado-dos-blocos | 37ef9da | 2026-12-02 | 1 | Relatórios, capturas ou configuração sem commit. Decidir se arquiva antes de remover. |

## Na main e limpas, com arquivos ignorados a conferir (24)

| Worktree | Branch | Último commit | Data | Sem commit | Situação |
|---|---|---|---|---|---|
| _worktrees/moont-arte | claude/direcao-arte-imagem | a4e1b53 | 2026-11-26 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-carrossel | claude/carrossel-melhorias | c188ac7 | 2026-11-26 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-correcoes-0912 | fix/mcp-trava-publica | c91dfb5 | 2026-12-10 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `.vercel/`. |
| _worktrees/moont-cota-texto | claude/cota-texto-plano | a963d17 | 2026-11-23 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `.vercel/`. |
| _worktrees/moont-diretor-criativo | claude/publicar-diretor-livre | 66038fa | 2026-12-02 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `.superpowers/`. |
| _worktrees/moont-fluxos-2011 | claude/lote-b-2111 | 83d4e7f | 2026-11-21 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-glm52 | claude/glm-5-2 | 4134774 | 2026-12-03 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-junta3 | claude/junta-2711 | d748102 | 2026-11-27 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-livre-social-ref | claude/livre-social-referencia | 16a855c | 2026-11-27 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `playwright.4215.config.local.js`, `qa-harness-local/`. |
| _worktrees/moont-livre | claude/modo-livre | 004e074 | 2026-11-25 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-lote-a-2111 | claude/reteste-fix-2111 | 7cfc9c5 | 2026-11-24 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-lote3 | claude/lote3-2411 | e029476 | 2026-11-24 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-mobile-atalhos | feat/mobile-atalhos | 6b9de0f | 2026-12-10 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `.vercel/`. |
| _worktrees/moont-modelo-livre | claude/salvar-modelo-miniatura | 025e728 | 2026-11-27 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-pdf-ios | claude/pdf-ios | e27bfcd | 2026-11-25 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-qa2411-fix | claude/qa2411-fix | e6085f3 | 2026-11-24 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-qa2411 | claude/qa2411-conjunto | 77fb3ca | 2026-11-24 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-qualidade-r2 | codex/r3-16-modos | 0ce4d45 | 2026-11-19 | 0 | Na main e limpa, mas test-results guarda imagens de um teste avulso (zz-probe) que não existe mais no repositório. |
| _worktrees/moont-roteiro-teto | claude/roteiro-teto-tokens | d351ff6 | 2026-12-01 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `.superpowers/`. |
| _worktrees/moont-rt24 | claude/rt24-conjunto | e235c41 | 2026-11-25 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-s11-pdf | claude/s11-pdf | fa4a364 | 2026-11-25 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-spec11 | claude/spec11-conjunto | 0c03ab4 | 2026-11-25 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-teste6 | claude/teste6-correcoes | c11f948 | 2026-11-26 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |
| _worktrees/moont-ui-formato | claude/ui-formato-desfazer | d0d0259 | 2026-11-27 | 0 | Na main. `git worktree remove` apagaria junto arquivos ignorados: `qa-harness-local/`. |

`moont-auditoria-2011` e `moont-free-modelos-mobile` têm o `node_modules` que outras worktrees usam por atalho: remover por último.

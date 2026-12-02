# Editar por conversa dentro do app — desenho

Data: 01/12/2026 · Projeto: Moont (apresentações) · Situação: aprovado pelo João em 01/12/2026, com as três recomendações

Frente 4 de 5 (última na ordem aprovada: 1, 5, 2, 3, 4; a 3 foi adiada).

## Intenção

No editor, a pessoa pede a mudança em uma frase e o slide muda: "deixe este
slide mais curto", "transforme em tabela", "vire isso em gráfico de barras",
"mais direto ainda". Sem procurar o campo certo, sem montar tabela à mão, e
podendo desfazer.

Inspiração: a conversa de edição do Presenton. Só a ideia.

## O que existe hoje

- **Já existe refino por instrução, só de texto.** O botão "Refinar com IA"
  ([SidebarContent.jsx:1475](../../../src/components/SidebarContent.jsx))
  chama `refineSlide(instruction)`
  ([ViralCarrossel.jsx:7613](../../../ViralCarrossel.jsx)): uma chamada de IA
  que devolve `title`, `subtitle` e `bodyAfterImage` do slide ativo, confere os
  limites de texto e grava direto. Existe também `refineAll` para o deck
  inteiro ([ViralCarrossel.jsx:7950](../../../ViralCarrossel.jsx)).
  O que ele não faz: não lê nem altera o quadro do slide (tabela, métricas,
  passos), não mexe no visual, não mostra o que mudou, e cada pedido começa do
  zero (não há "mais curto ainda").
- **O MCP edita de fora, na nuvem.** As ferramentas de `api/mcp.js` leem e
  gravam o projeto salvo no servidor, com versão, pré-visualização, aplicação
  e desfazer ([mcp.js:17](../../../api/mcp.js);
  [agent-visual-batch.js:346](../../../api/lib/agent-visual-batch.js) e 391).
  São três vocabulários:
  - **texto**: título, apoio, corpo, legenda e pedido de imagem por slide, mais
    nome do projeto ([content-patch.js:8](../../../api/lib/content-patch.js)).
    **Não aceita quadros**: os campos permitidos estão fechados em
    [content-patch.js:64](../../../api/lib/content-patch.js);
  - **visual**: cerca de 40 campos de estilo por slide (posição, alinhamento,
    tamanhos, cores, logo, zonas) e 12 da marca
    ([visual-patch.js:17](../../../api/lib/visual-patch.js));
  - **imagem**: gerar a foto de um card
    ([mcp.js:53](../../../api/mcp.js)), pago em crédito de imagem.
- **O que dá para reaproveitar do MCP dentro do app:** o validador de texto é
  código puro, sem dependência de servidor, e devolve antes e depois por campo
  ([content-patch.js:100](../../../api/lib/content-patch.js)). O validador
  visual importa `node:crypto`
  ([visual-patch.js:2](../../../api/lib/visual-patch.js)) e precisa ser
  separado para rodar no navegador. O caminho de gravação do MCP (banco,
  versão, fila) **não** serve dentro do app: o editor trabalha no documento
  aberto, com histórico e sincronização próprios; gravar pela nuvem por baixo
  de um projeto aberto criaria conflito de versão.
- **A revisão editorial já sabe trocar um quadro por instrução da IA**, com
  contrato e validação
  ([editorial-review.js:29](../../../src/utils/editorial-review.js) e 1025).
- **Recompor um slide que ganhou quadro já existe**: `contentAwarePresentationOverrides`
  monta a página de dados da família
  ([presentation-composition.js:299](../../../src/utils/presentation-composition.js),
  usado em [presentation-composition.js:598](../../../src/utils/presentation-composition.js));
  no Livre, `freePresentationCompositionOverrides`
  ([free-design.js:1567](../../../src/utils/free-design.js)). Slide posicionado
  à mão é reconhecido por `manuallyPositioned`
  ([presentation-composition.js:165](../../../src/utils/presentation-composition.js)).
- **Cota:** cada chamada de texto conta na cota diária do plano (150, 400 ou
  800 por dia) ([text-quota.js:9](../../../api/lib/text-quota.js)). No plano
  grátis não há IA.

## Decisões do João

Aprovadas em 01/12 como recomendadas.

1. **O que a conversa pode mudar no primeiro ciclo.** Recomendo **texto e
   quadro**, no slide selecionado ou no deck inteiro: encurtar, reescrever,
   mudar o tom, transformar em tabela, passos, métricas, ícones ou gráfico,
   voltar para texto. Visual (cores, tamanhos, posição), fotos e
   adicionar/remover slides ficam para um segundo ciclo.
2. **Aplicar direto ou confirmar antes.** Recomendo: pedido sobre **um slide
   aplica na hora**, com **Desfazer** na própria conversa; pedido sobre o
   **deck inteiro mostra a lista do que muda e espera o Aplicar**.
3. **Onde fica.** Na aba **Texto** do editor, como primeira seção, antes das
   fontes (decisão do João em 01/12, depois da revisão mostrar que a aba Texto
   e o botão Refinar com IA ficam em lugares diferentes). A aba Texto existe
   nos modos Diretor e Studio; o Criar rápido fica fora do primeiro ciclo. O
   botão Refinar com IA continua no painel do slide e, em apresentação, manda o
   pedido para a mesma conversa.

```
┌ Conversa ─────────────────────────────┐
│ Sobre: [ Este slide ▾ ]               │
│                                       │
│  Você: deixe mais curto               │
│  Moont: Título e apoio encurtados.    │
│         Apoio: 212 → 118 caracteres.  │
│         [Desfazer]                    │
│                                       │
│  Você: transforme em tabela           │
│  Moont: O apoio virou uma tabela de   │
│         3 linhas. O slide foi         │
│         reorganizado.   [Desfazer]    │
│                                       │
│ [Mais curto] [Em tabela] [Em passos]  │
│ ┌───────────────────────────────┐ [→] │
│ │ Peça uma mudança…             │     │
│ └───────────────────────────────┘     │
└───────────────────────────────────────┘
```

## Abordagens consideradas

| | Como funciona | Trade-off | Decisão |
| --- | --- | --- | --- |
| 1. Conversa no editor, alteração aplicada no documento aberto | A IA devolve uma **alteração estruturada** no vocabulário do MCP (texto) mais o quadro; o app valida com o mesmo validador do MCP, aplica pelo histórico do editor e recompõe o slide quando o quadro muda | Reaproveita validadores e contratos; desfazer é o do editor; uma chamada por pedido | **Escolhida** |
| 2. A conversa chama o servidor MCP | O app vira cliente do próprio MCP | Reaproveita tudo, mas grava na nuvem por baixo do projeto aberto: conflito de versão, não funciona em projeto ainda não sincronizado, e o desfazer do editor não enxerga | Descartada |
| 3. Ampliar o "Refinar com IA" | Mais campos no mesmo botão | Menor esforço, mas sem histórico, sem "o que mudou" e sem quadro; não é conversa | Descartada (o botão vira atalho da conversa) |

## Objetivos

1. **Seção Conversa** na aba Texto (ver decisão 3), só em apresentação. Campo de pedido,
   histórico da sessão, seletor **Este slide / Deck inteiro**, e atalhos de um
   toque: **Mais curto**, **Mais direto**, **Em tabela**, **Em passos**, **Em
   gráfico** (este depende da frente 2), **Voltar para texto**.
2. **Uma chamada de IA por pedido.** O pedido leva o slide (texto e quadro),
   os títulos dos outros slides, o material do projeto, os limites de texto da
   posição e as últimas trocas da conversa (para "mais curto ainda"). A
   resposta é um objeto com uma frase curta de retorno e a alteração.
3. **Alteração estruturada e validada.** Campos de texto no vocabulário do
   MCP (`title`, `subtitle`, `bodyAfterImage`), mais `eyebrow`,
   `presentationBlocks` (um quadro ou nenhum, validado por
   `normalizePresentationBlocks`) e `speakerNotes`. Qualquer campo fora disso é
   recusado. O validador de texto do MCP passa a morar em `shared/`, usado
   pelos dois lados; o MCP continua aceitando exatamente os campos de hoje.
4. **Sem dado inventado.** Número, nome ou citação da alteração precisa estar
   no slide de antes ou no material. O que não estiver é recusado e a conversa
   diz qual trecho caiu, pela mesma conferência de fatos da geração.
5. **Nada se perde ao virar quadro.** Quando o texto vira tabela, passos ou
   métricas, o que não entrar no quadro vai para as notas do apresentador, não
   para o lixo. A conversa informa.
6. **Slide recomposto quando o quadro muda.** Entrar ou sair quadro reorganiza
   a página pela composição da família (ou do Livre). Slide **posicionado à
   mão** não é recomposto sem aviso: a conversa pergunta antes ("Este slide
   foi organizado à mão. Transformar em tabela reorganiza a página.").
7. **O que mudou, em palavras e números.** Depois de aplicar: campos
   alterados, contagem de caracteres antes e depois, e o tipo de quadro.
8. **Desfazer na conversa.** Cada alteração aplicada é um passo próprio no
   histórico do editor (hoje gravações a menos de 600 ms se juntam,
   [history-store.js:31](../../../src/utils/history-store.js)) e tem
   **Desfazer**, ativo enquanto nenhum passo novo foi gravado depois dela.
   `Ctrl+Z` continua valendo. No deck inteiro, o Aplicar tudo é um passo só,
   com um Desfazer.
9. **Deck inteiro com confirmação.** A conversa lista slide por slide o que
   muda, com **Aplicar tudo** e **Cancelar**. Nada é gravado antes. Um lote que
   falha aparece na lista como "não alterados", e os outros continuam
   aplicáveis.
10. **Erros que deixam o slide intacto.** Resposta inválida, limite de texto
    estourado, cota esgotada ou pedido fora do alcance ("troque a foto"): a
    conversa explica em uma frase e não altera nada. Pedido fora do alcance
    aponta onde fazer no editor.
11. **O botão "Refinar com IA" continua** e passa a abrir a conversa com o
    pedido digitado.

## Não objetivos

- Carrossel e Livre social (ficam com o refino de hoje).
- Mudar visual (cores, fontes, tamanhos, posição, logo), gerar ou trocar
  fotos, adicionar, remover ou reordenar slides. Ficam para o segundo ciclo,
  que reaproveita o vocabulário visual do MCP.
- Guardar a conversa no projeto: o histórico vale enquanto o editor está
  aberto.
- Conversa por voz; anexos.
- Expor quadros no MCP para agentes de fora (o validador compartilhado
  permite, mas a ferramenta pública não muda neste ciclo).
- Várias chamadas por pedido (planejar, executar, conferir). É uma só.

## Antiobjetivos

- Alterar algo que a pessoa não pediu (outro slide, o visual, a foto).
- Gravar por baixo um projeto aberto ou criar cópia de conflito.
- Sumir com texto ao transformar em quadro.
- Número ou fato novo que não estava no slide nem no material.
- Desorganizar um slide que a pessoa posicionou à mão, sem perguntar.

## O que pode quebrar em projetos já salvos

- Nada muda sozinho: a conversa só age a pedido, no projeto aberto.
- O validador de texto do MCP muda de pasta (`api/lib` para `shared/`), com o
  mesmo comportamento; os testes do MCP
  (`tests/unit/content-patch-agent.test.js`, `tests/unit/mcp-api.test.js`)
  provam que a ferramenta de fora ficou igual.
- Alteração aplicada segue o caminho normal de gravação e sincronização do
  editor; não há campo novo no documento.
- Slide de deck antigo sem zona para quadro: transformar em tabela recompõe a
  página como "dados", pela mesma função que hoje conserta slides antigos ao
  abrir ([presentation-composition.js:598](../../../src/utils/presentation-composition.js)).

## Custo em chamadas de IA

- **Uma chamada de texto por pedido**, contada na cota diária do plano (150,
  400 ou 800). Tamanho parecido com o do "Refinar com IA" de hoje.
- Pedido no **deck inteiro**: uma chamada por lote de até 6 slides (um deck de
  15 slides custa 3 chamadas).
- Desfazer, recompor e validar: zero, é código.
- Pedido recusado na validação: a chamada já foi gasta; não há nova tentativa
  automática.
- Plano grátis: a seção mostra o convite para os planos com IA, como o refino.

## Restrições

- O monólito `ViralCarrossel.jsx` é o dono do documento e do histórico; a
  lógica nova vive em módulos puros e num componente próprio, e o monólito só
  liga as pontas.
- Uma operação de IA por vez no editor (regra atual:
  [ViralCarrossel.jsx:5993](../../../ViralCarrossel.jsx)); a conversa respeita
  e pode ser cancelada.
- Limites de texto por posição continuam valendo
  (`assertPresentationTextLimits`, usado em
  [ViralCarrossel.jsx:7694](../../../ViralCarrossel.jsx)).
- Acessibilidade: histórico anunciado a leitores de tela, campo com rótulo,
  atalhos por teclado. Celular: a seção segue o padrão de navegação móvel
  (`docs/product/navegacao-mobile.md`).
- Frentes 1 e 2: a capacidade dos quadros e o gráfico vêm delas. Sem a frente
  2 no branch, o atalho **Em gráfico** não aparece.

## Como provar que funciona

- **Unitário:**
  - validador compartilhado: aceita os campos de texto de hoje; aceita quadro
    só quando pedido pelo app; recusa campo desconhecido, mídia e visual;
  - aplicação: antes e depois por campo; texto que virou quadro mantém o
    excedente nas notas; fato novo é recusado com o trecho apontado;
  - recomposição: slide ganha zona de quadro ao receber tabela e volta ao
    layout de texto ao perdê-la; slide posicionado à mão pede confirmação;
  - montagem do pedido: inclui slide, limites, material e as últimas trocas;
    não inclui outros slides inteiros no modo "Este slide";
  - MCP: os testes existentes passam sem edição.
- **Editor (e2e, `/api` simulado):** abrir um deck; "deixe mais curto" →
  texto menor, mensagem com as contagens, **Desfazer** volta ao texto exato;
  "transforme em tabela" → slide com tabela e página reorganizada, **Desfazer**
  volta texto e layout; resposta com número inventado → slide intacto e
  mensagem de recusa; deck inteiro → lista, **Aplicar tudo**, uma chamada por
  lote; recarregar a página → alterações gravadas, conversa vazia.
- **Conferência visual:** capturas da seção Conversa em 1440 × 900 e
  390 × 844 e do slide antes e depois de "transforme em tabela", em três
  famílias e no Livre, abertas em tamanho real.
- **Com IA de verdade (pelo João, antes de publicar):** dez pedidos reais em
  um deck dele, contando quantos saíram como esperado e quantos foram
  recusados. O simulado prova o encanamento, não a qualidade da resposta.

## Fica para quem constrói

- Texto exato dos atalhos, das mensagens de retorno e de recusa, no tom do app.
- Tamanho do lote no deck inteiro (sugestão: 6) e quantas trocas anteriores
  entram no pedido (sugestão: 3).
- Como o "Desfazer" de uma mensagem antiga se comporta quando houve edições
  manuais depois dela (sugestão: só a última alteração da conversa tem
  Desfazer ativo; as anteriores usam `Ctrl+Z`).

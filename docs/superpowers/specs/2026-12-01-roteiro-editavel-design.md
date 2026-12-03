# Roteiro editável antes da redação — desenho

Data: 01/12/2026 · Projeto: Moont (apresentações) · Situação: aprovado pelo João em 01/12/2026

## Intenção

Antes de o Moont escrever e gerar imagens para todos os slides, a pessoa pode
parar no roteiro, conferir a mensagem de cada slide, corrigir, reordenar ou
excluir, e só então mandar escrever. Corrigir a narrativa quando ainda é barato,
em vez de descobrir no fim que um slide não era o pretendido.

Inspirações: o esboço editável do Presenton e o "alinhamento antes de produzir"
da skill de direção de arte. Gatilho concreto: o pitch ZEUS de 15 slides, em
que a narrativa e os quadros só ficaram visíveis depois de gastar redação e
imagens.

## Decisões do João

1. **Escolha da pessoa, a cada criação.** No passo 7 (Revisão) a pessoa escolhe
   entre **revisar o roteiro antes** ou **gerar a apresentação completa**
   direto. Sem pausa obrigatória.
2. **Edição só de conteúdo (opção A):** editar a mensagem de cada slide,
   reordenar e excluir slides. Não inclui adicionar slides nem mudar o visual
   de um slide.
3. **Duas etapas separadas (abordagem 2):** o roteiro é gravado no projeto e
   sobrevive a recarregar, fechar a aba ou trocar de aparelho.
4. **Número digitado pela pessoa vale em tudo.** Um fato que a pessoa escreve
   no roteiro pode aparecer no texto e também em número grande ou métrica. O
   Moont registra internamente que o dado veio da pessoa, não do material.
5. **Voltar às escolhas:** mudar só tom ou identidade visual mantém o roteiro.
   Mudar quantidade, material ou estilo (Livre ⇄ fixo) avisa e descarta o
   roteiro; o novo roteiro custa outra chamada.

## Abordagens consideradas

| | Como funciona | Trade-off | Decisão |
| --- | --- | --- | --- |
| 1. Pausa dentro da geração | A geração espera o clique e continua | Menos código; o roteiro se perde ao fechar a aba ou recarregar, e refazer custa outra chamada de IA | Descartada |
| 2. Duas etapas | "Criar" gera só o roteiro, grava e para; "Escrever" faz a segunda geração a partir do roteiro aprovado | Mais ligação (geração aceita roteiro pronto; estado novo no projeto), mas a pausa pode durar o que a pessoa precisar | **Escolhida** |

## Objetivos

- No passo 7, um controle com duas opções: **Revisar o roteiro antes** e
  **Gerar a apresentação completa**. O botão principal muda de texto conforme
  a escolha ("Criar roteiro de 15 slides" ou "Criar e gerar 15 slides").
  Primeira vez: gerar a apresentação completa. Depois, lembra a última
  escolha da pessoa (no aparelho).
  *Nota de 01/12/2026: decisão do João. O padrão é gerar a apresentação
  completa; revisar o roteiro é a opção que a pessoa escolhe. A primeira
  versão deste desenho dizia "Primeira vez: revisar". Na tela, "Gerar a
  apresentação completa" é a primeira opção.*
- Revisar o roteiro: a geração roda só a leitura da referência (quando houver)
  e o roteiro, grava o projeto com `presentationPlan` e o estado
  `presentationPlanReview: 'awaiting'`, e para. Custo: o que essas duas
  chamadas já custam hoje.
- Tela de revisão: a lista de slides que hoje aparece só para leitura
  ([GenerationPreview.jsx:72](../../../src/components/GenerationPreview.jsx))
  vira editável:
  - pergunta (até 180 caracteres) e mensagem (até 400) de cada slide, em campos de texto;
  - subir e descer slides; excluir;
  - a tese do deck, em cima, editável (até 180 caracteres);
  - botões **Escrever a apresentação (N slides)** e **Voltar às escolhas**.
  Mostra também as lacunas do material (`gaps`) e o aviso "Sobre o material",
  que hoje só aparecem no fim.
- **Escrever a apresentação**: segunda geração a partir do roteiro editado,
  **sem refazer o roteiro** (sem chamada de planejamento). Segue o caminho de
  hoje: redação em lotes, acabamento do Livre, revisão, imagens e conferência
  do render.
- Reabrir um projeto em `awaiting` (pela biblioteca, por outro aparelho)
  leva de volta à tela de revisão do roteiro, com as edições gravadas.

## Regras do roteiro editado

- **Capa e fecho ficam no lugar.** O primeiro slide (cover) não sai nem desce;
  o último (closing) não sai nem sobe. Os do meio reordenam e podem ser
  excluídos. Mínimo: 5 slides (o mínimo de apresentação do assistente).
- Depois de reordenar ou excluir, os `index` são renumerados em ordem (o
  validador exige `index === posição + 1`).
- O roteiro editado **não** volta ao `validatePresentationPlan` inteiro (o plano
  gravado já recebe campos do próprio Moont, como `referenceVisualAnalysis`,
  que o validador recusaria). Uma conferência própria compara o roteiro
  editado com o original e aceita só o que a pessoa pode mudar: textos de
  pergunta, mensagem e tese, ordem dos slides do meio, exclusões. Evidências,
  cenas e design ficam idênticos aos do roteiro original de cada slide.
- Ao reordenar, cada slide assume o papel narrativo (etapa do caminho) da nova
  posição; capa e fecho não mudam.
- **Texto editado pela pessoa vale como fonte (decisão 4).** As perguntas, mensagens e a
  tese que a pessoa alterou entram como uma fonte a mais, "Roteiro revisado
  pela pessoa", nas fontes da redação e da conferência de fatos. Assim um fato
  que a pessoa escreveu ("faturamos R$ 2 mi") não é reprovado nem apagado pela
  revisão factual. Só o que ela mudou entra; mensagens geradas pela IA e não
  tocadas continuam sem valer como fonte de si mesmas.
- Cena, direção visual, `design` por slide, `deckDesign`, evidências e regras
  ficam como a IA planejou. Excluir um slide leva junto a cena e o design dele.
- A contagem final de slides é a do roteiro aprovado; créditos de imagem e
  estimativa de tempo usam esse número.

## Contexto gravado com o roteiro (decisão minha)

Duas fontes do roteiro são montadas na hora da geração e não ficam no projeto:
a fonte `request` (marca, tom, kit, instruções) e o texto dos links. Para
escrever depois sem quebrar as citações, o projeto grava junto do roteiro um
retrato do contexto: as fontes usadas, a análise da referência e as escolhas
da geração (quantidade, caminho, estilo, densidade, `preserveBrandIdentity`,
`brandVisualOverrides`). A etapa "Escrever" usa esse retrato, nunca remonta.

## Estados do projeto (decisão minha)

- `presentationPlanReview.status`: `awaiting` (roteiro esperando) → `writing`
  (escrita em curso) → campo removido quando a apresentação fica pronta.
- Escrita que falha **antes do primeiro slide**: volta para `awaiting`, com as
  edições; tentar de novo não refaz o roteiro.
- Escrita que para no meio: igual a hoje (rascunho parcial preservado).
- Dois aparelhos: vale a regra de sincronização que já existe (a última
  gravação vence, com cópia de conflito).

## Não objetivos

- Adicionar slides, trocar foto, família ou quadro por slide (fica para depois, opção B).
- Pausa no Criar rápido e no modal "Gerar de novo" (fora deste ciclo).
- ~~Carrossel e Livre social.~~ Feito em 03/12/2026: ver "Carrossel (03/12)".
- Editar cena, evidências ou citações do roteiro.

## Antiobjetivos

- Perder o roteiro ou as edições por recarregar a página.
- Cobrar o roteiro duas vezes: "Escrever" nunca refaz o planejamento.
- Afrouxar a conferência de citações do material. O texto da pessoa vale como
  fonte dela, não como prova do material.
- Mudar o comportamento de quem escolhe **Gerar a apresentação completa**: o
  caminho de hoje fica idêntico.

## Restrições

- Monólito `ViralCarrossel.jsx` (`handleGenerate`, `runGeneration`) e
  `CreateProjectFlow.jsx` são os pontos de entrada; `generateReviewedCarousel`
  ([editorial-review.js](../../../src/utils/editorial-review.js)) passa a
  aceitar um roteiro pronto e pular `generatePresentationPlan`.
- O projeto sincroniza com a nuvem (`account_projects.entry.doc`): os campos
  novos (`presentationPlanReview`) seguem o mesmo caminho de `presentationPlan`.
- O roteiro reaproveita a leitura da referência já gravada (o cache por kit já existe).
- Acessibilidade estática e e2e do CI precisam continuar verdes; a tela nova
  segue os padrões do assistente (rótulos, foco, teclado para reordenar).

## Fica para quem constrói

- Componente da tela de revisão: **componente próprio** (não tornar editável o
  `GenerationPreview`, que também aparece no modal "Gerar de novo").
- Onde o projeto em `awaiting` aparece na biblioteca (selo "Roteiro para revisar").
- Texto exato de botões e avisos, dentro do tom do assistente.
- Teste e2e cobrindo: escolher revisar → editar, reordenar e excluir → recarregar
  → escrever → apresentação com a ordem e as mensagens editadas, sem segunda
  chamada de roteiro.

## Carrossel (03/12/2026)

Pedido do João em 03/12: levar o roteiro editável a todo carrossel (estilos
fixos, Livre social e pacotes especiais), como regra geral.

O carrossel não tinha etapa de roteiro: a redação faz os cards numa chamada só,
e o plano do Livre social (`socialPlan`) nasce **depois** da redação, a partir
dos cards escritos. Por isso o roteiro do carrossel é um roteiro leve e novo,
não o `socialPlan`.

- **Escolha no passo 7**, igual à apresentação: "Gerar o carrossel completo"
  (padrão, primeira opção) ou "Revisar o roteiro antes". Preferência em chave
  própria no aparelho (`vc_carousel_plan_first`); a da apresentação não vale
  para o carrossel.
- **Roteiro:** uma chamada de texto devolve, para cada card, o papel (capa e
  gancho, desenvolvimento, prova, virada, fecho e CTA) e a ideia central, mais
  a ideia central do carrossel e o que o material não traz. Só fatos do pedido
  e do material. Sem cena nem desenho: a imagem continua vindo da redação.
- **Revisão:** o mesmo editor, em cards. Cada card mostra o papel e um campo,
  "Ideia do card N". Reordenar, excluir e editar; capa e fecho ficam no lugar;
  mínimo de 3 cards. O papel acompanha o card reordenado (no carrossel o papel
  é o que o card faz, não a posição).
- **Escrita:** a redação de sempre, presa à ordem, à quantidade e às ideias
  aprovadas; o roteiro aprovado prevalece sobre a sequência do modo narrativo.
  O texto que a pessoa mudou vale como fonte (fatos e números), como na
  apresentação. Escrever nunca refaz o roteiro.
- **Custo de texto:** o roteiro é um pedido a mais (teto de saída comum, conta
  1); escrever custa o mesmo que a geração completa. Mesma regra da
  apresentação: o roteiro é cobrado uma vez, na etapa dele.
- **Fica de fora (decisões conservadoras):** Já tenho o roteiro (sem revisão,
  como na apresentação); roteiro explícito por card reconhecido no material
  (os blocos já são o roteiro); menos de 3 cards; remix e Criar rápido.
- **Invalidação:** tema, quantidade, material, narrativa (modo, pacote e
  objetivo) e Já tenho o roteiro descartam o roteiro com aviso; tom, estilo,
  formato e imagens o mantêm.
- **Estado:** o mesmo campo do projeto (`presentationPlanReview`), com o
  roteiro marcado `kind: 'carousel_plan'`. Retomada ao abrir o projeto e selo
  "Roteiro para revisar" da biblioteca valem como na apresentação.

Contrato completo em `docs/engineering/controles-geracao-projeto.md`, seção
"Roteiro editável antes da redação (carrossel, 03/12)".

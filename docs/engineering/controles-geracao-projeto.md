# Controles de geração e ativos por projeto

Publicado em 28/09/2026 no domínio oficial, commit `d2043b6`. [CI aprovado](https://github.com/joaogabrieljobs/viral-carrossel/actions/runs/36514985503): 343 testes de código e 66 de navegador. [Guia de uso](../product/guia-projetos-geracao.md) e [copy da landing](../LANDING-COPY.md) atualizados em 29/09/2026.

## Comportamento

- **Prompt para gerar**: escolha explícita entre Só texto (padrão) e Texto e imagens; a segunda opção depende do acesso a imagens. O seletor horizontal oferece os oito modos narrativos e Nenhum. A escolha do modo é salva em `doc.quickNarrativeMode`. Nenhum segue pedido/brief sem aplicar método editorial, estratégia do histórico ou fórmula de legenda. A geração rápida usa pacote livre, para um pacote antigo não anular a escolha atual.
- **Refazer com tom alternativo**: selecionar um dos oito tons não inicia nenhuma requisição. O usuário escolhe o escopo e confirma. O remix usa os cards atuais e o kit atual, preservando IDs, imagens existentes, referências por card, tipografia, paleta, composição, posições e demais campos visuais. No escopo com imagens, a antiga só é substituída após a nova ficar pronta. Tons não se acumulam entre remixes. A troca de projeto limpa o atalho da última geração.
- **Cancelar geração**: controle global sobre abas e modais; registro compartilhado de trabalhos para texto, revisão, legenda, ganchos, pesquisa, imagens avulsas, templates e geração sequencial. AbortSignal chega aos transportes; a aplicação também descarta resultados atrasados e impede novas etapas/retries. Uma nova geração pode começar após cancelar. Cards já concluídos permanecem. Cancelar uma imagem já enviada não garante interrupção ou estorno no provedor; a interface informa esse limite durante a fila de imagens.
- **Contexto ON**: aviso no topo do editor quando há brief, estilo ou referências. Nome explícito do contexto, com título Markdown/nome do projeto como alternativas. Não aparece dentro do card nem na exportação. Nome e kit persistem e acompanham a troca de projeto.
- **Logo do projeto**: PNG até 2 MB salvo uma vez no IndexedDB, sem conversão para JPEG. Pode ser importado no painel de contexto ou ao importar para um card. O botão Aplicar logo do projeto neste card reutiliza esse ativo, sem novo upload. Uma logo PNG já existente na marca pode ser aproveitada. Upload para o projeto não aplica automaticamente a todos os cards.
- **Logo por card**: `logoImageId`, runtime `logoImage`, tamanho, posição, opacidade e opção de ocultar. O override afeta somente o card selecionado, em todos os renderizadores e na árvore de exportação. Importação/reutilização não modifica o perfil global da marca. Remover permite manter oculto ou voltar a usar a marca. Backup JSON embute o PNG; importação cria IDs novos. A limpeza de órfãos considera tanto logos de cards quanto a logo guardada no projeto.

## Validação

- Unitários: controle global concorrente, cancelamento dos quatro provedores de texto, pesquisa, imagem em voo, espera de retry e revisão; preservação de campos visuais no remix; modo Nenhum, nome do contexto, bytes PNG originais, armazenamento e backup.
- Navegador com APIs simuladas: escolha sem disparo automático; remix só texto sem requisição de imagem; geração com moodboard e estilo atual; modos persistidos; cancelamento após trocar de aba, resposta tardia, nova geração e interrupção da fila; logo aplicada somente nos cards escolhidos, canal alpha preservado, reload e backup/importação; isolamento de contexto entre projetos.
- O rascunho do prompt permanece ao alternar entre sidebar desktop e drawer mobile. A troca de projeto limpa o rascunho para não carregar o pedido de outro carrossel.
- Validação local: 343 testes de código, verificações de identificadores e props, e 66 testes de navegador aprovados. Após o ajuste final de redimensionamento/cancelamento, os 11 cenários de geração, contexto e revisão editorial passaram novamente.
- Nenhuma imagem paga é gerada pelos testes. Qualidade criativa do modelo real continua sujeita à resposta do provedor; as regressões verificam instruções enviadas e comportamento do aplicativo.

## Roteiro editável antes da redação (apresentação)

Apresentação em duas etapas: "criar roteiro" gera só o roteiro, grava no projeto e para; "escrever" faz a segunda geração a partir do roteiro aprovado, sem planejar de novo. Criar rápido e o modal "Gerar de novo" ficam de fora. Desde 03/12 o carrossel (estilos fixos e Livre social) tem a mesma etapa, com um roteiro próprio de cards: seção "Roteiro editável antes da redação (carrossel)" abaixo. Desenho em `docs/superpowers/specs/2026-12-01-roteiro-editavel-design.md`; uso em [guia](../product/guia-projetos-geracao.md).

### Registro `doc.presentationPlanReview`

JSON puro, sincroniza com a nuvem pelo mesmo caminho de `presentationPlan` (`account_projects.entry.doc`). `null` quando não há roteiro pendente. Lógica em `src/utils/plan-review-state.js`; tela em `src/components/PlanReviewEditor.jsx`; regras de edição em `src/utils/plan-review.js`.

| Campo | Conteúdo |
| --- | --- |
| `status` | `'awaiting'` ou `'writing'`. |
| `version` | Sempre `1`. |
| `createdAt` | ISO 8601 da criação do roteiro. |
| `originalPlan` | Roteiro validado como a IA o planejou (`thesis`, `slides[]`, `gaps`, `deckDesign` e os campos que o Moont acrescenta, como `referenceVisualAnalysis`). Nunca é editado. |
| `draft` | Visão enxuta que a pessoa edita: `{ thesis, slides: [{ key, question, keyMessage }] }`. `key` é o `index` original do slide, como texto; é a ordem de `draft.slides` que vale. |
| `context` | Retrato do que a escrita precisa e que não fica no projeto (ver abaixo). |

`context`:

| Campo | Conteúdo |
| --- | --- |
| `generation` | Escolhas da geração: `topic`, `count`, `niche`, `tone`, `audience`, `imgMode`, `imgParams`, `mode`, `creativePreset`, `contentObjective`, `presentationPath`, `slideTextDensity`, `cardVisualStyle`, `visualPreset`, `preserveBrandIdentity`, `keepBrandIdentity`, `brandColorSource`, `brandVisualOverrides`, `fetchImagesNow`, `imageDensity`. `brandColorSource` ('brand' \| 'style', só com marca) é a escolha "Cores da marca / Cores do estilo"; com 'brand' e estilo escolhido, `keepBrandIdentity` mantém destaque, fontes e logo da marca e o estilo traz geometria e tratamento. O projeto guarda a escolha em `doc.brandColorSource`, que vale também para os estilos trocados no editor (projeto sem o campo segue o comportamento anterior). |
| `sources` | Fontes do roteiro, só `{ id, title, text }` (sem `chunks`). Inclui a fonte `request` (marca, tom, kit, instruções) e o texto dos links, que são montados na hora da geração e não existem depois. |
| `referenceVisualRecord` | Leitura da referência visual (`null` sem referência). |
| `planningBrief` | Brief usado no roteiro. |
| `userInstructions` | Instruções do usuário da geração. |
| `kitColors`, `referenceColors` | Listas de cores do kit e extraídas da referência. |
| `kitReferenceWithoutText` | Booleano: há referência de kit que a IA não vê. |

Limites das fontes: 60.000 caracteres por fonte e 250.000 no total (`PLAN_REVIEW_SOURCE_LIMITS`), cortados em ordem; passado o total, as fontes seguintes saem. Limites de texto do `draft` na tela e em `applyPlanReview`: pergunta 180, mensagem 400, ideia central 180.

### Normalização

`normalizePlanReviewRecord` roda em `ensureDocShape` (`src/utils/doc-schema.js`, default `null`), então vale para o que vem de armazenamento local, nuvem, backup e importação. Devolve `null` quando `status` não é `awaiting|writing`, quando `originalPlan.slides` tem menos de 5 itens ou não é serializável. `version` sai sempre `1`; `createdAt` ausente vira a época zero; `draft` quebrado é refeito a partir do `originalPlan`; `context` ganha valores vazios nos campos que faltam.

### As três chaves de `config` (`generatePlannedPresentation`, `src/utils/editorial-review.js`)

- `planOnly: true`: faz só o planejamento e devolve `{ planOnly: true, plan, planningDiagnostics }`, antes de qualquer redação, revisão ou imagem. A chamada de roteiro é uma só.
- `approvedPlan: <roteiro>`: não chama `generatePresentationPlan`. Usa o roteiro como veio, chama `onPlan(plan, { attempts: 0, diagnostics: [] })`, confere o cancelamento logo depois de `onPlan` (cancelar ali para antes da redação) e segue para a redação em lotes. O retorno é o da geração completa; `planningDiagnostics` fica vazio.
- `planReviewText: <string>`: o texto que a pessoa mudou (`editedText` de `applyPlanReview`). Vira a fonte `{ id: 'roteiro_revisado', title: 'Roteiro revisado pela pessoa', text }` (`planReviewSource`; texto vazio não cria fonte). Entra nas fontes da conferência de fatos e do Livre (`groundPresentationBlocks`) e como bloco "FONTE ADICIONAL" no pedido da redação. Só o que a pessoa alterou entra; o que a IA escreveu e ela não tocou não vira fonte de si mesmo.

No monólito, `handleGenerate` aceita `planFirst` (vem de `draft.generation.planFirst`, só apresentação, nunca remix) e `approvedPlanReview: { plan, editedText, context }`. Com `planFirst`, devolve `{ cancelled: false, planReady: true }` depois de gravar o registro. Se o roteiro vier com menos de 5 slides, não há registro: a geração segue completa com esse mesmo roteiro (`approvedPlan`), sem planejar de novo.

`applyPlanReview(originalPlan, draft)` não passa o roteiro editado pelo `validatePresentationPlan` (o plano gravado já tem campos do próprio Moont que o validador recusaria). Ela confere o draft contra o original: slides conhecidos e sem repetição, capa e fecho nos extremos, mínimo de 5, pergunta e mensagem não vazias. Cada slide volta com a cena, o design e as evidências do original, `index` renumerado em ordem. Falha com `code: 'plan_review_invalid'`. Antes disso a tela já barra o caso mais comum: `planReviewIncompleteSlide(draft)` devolve a posição do primeiro slide sem pergunta ou sem mensagem; enquanto houver um, os dois botões "Escrever a apresentação" (fim da lista e rodapé fixo) ficam `disabled` e o editor mostra "Preencha a pergunta e a mensagem do slide N para escrever." junto do primeiro campo vazio, ligado a ele por `aria-describedby`. O erro lançado continua como última barreira.

### Ciclo de vida do registro

1. **Criado** (`awaiting`): ao fim do roteiro, `planReviewRecord` grava o registro, junto da paleta e da leitura da referência no kit. Nenhum slide muda.
2. **Editado**: `changePlanReviewDraft` troca só `draft`, e só em `awaiting`.
3. **Escrevendo** (`writing`): `writeReviewedPlan` marca o registro, chama `handleGenerate` com `approvedPlanReview` e `count` igual ao do roteiro aprovado. Ao gravar os slides, `quickCardCount` recebe a quantidade do roteiro aprovado, mesmo quando a escrita para no meio e há menos slides prontos.
4. **Removido**: ao gravar os slides gerados (inclusive rascunho parcial), o registro sai (`presentationPlanReview: null`) antes de `history.set` dos slides. Também sai ao abrir o rascunho no editor (`openCreationDraft`) e em toda geração que troca os slides.
5. **De volta a `awaiting`**: falha ou cancelamento antes de os slides serem gravados (`backToReview`), com as edições. Tentar de novo não refaz o roteiro. Se o cancelamento veio depois de um lote validado, o assistente mostra "Abrir rascunho no editor" acima do editor do roteiro (não só no resumo); abrir recupera o lote, remove o registro e grava a quantidade aprovada.

Todas as gravações do registro usam `history.setSilent`: ficam fora da pilha de desfazer. O passo que Desfazer recupera é o projeto de antes da escrita, sem roteiro pendente, e nunca reabre o assistente. A confirmação "Fazer outro roteiro?" (`planReviewInvalidatedBy`) compara o tema (`generation.topic`, com `trim`), quantidade, `presentationPath`, Livre contra estilo fixo (`isFreePresentationPreset`) e os campos `content`, `sources` e `context` do material (com `trim`); tom, marca e cores não invalidam. Texto do diálogo: "Mudar o tema, a quantidade, o material ou o estilo descarta este roteiro. O Moont fará outro." Mantido o roteiro, só `context.generation` recebe as escolhas novas, sem chamada de IA. Quando a escolha nova é carrossel (o projeto deixa de ser apresentação), o diálogo é "Descartar o roteiro?", com "Trocar para carrossel descarta este roteiro." e os botões "Descartar e continuar" / "Manter este roteiro".

### Quantidade de imagens da apresentação

Pedido do João em 02/12/2026, depois do ZEUS 7 (15 slides, 6 imagens). No passo 6 (Visual), com "Gerar texto e imagens" marcado numa apresentação, a pergunta "Quantas imagens?" oferece:

- **Só onde ajudam** (`imageDensity: 'auto'`, padrão): o comportamento de antes. A IA do roteiro decide, página por página, se há foto; não há mínimo.
- **Na maioria dos slides** (`imageDensity: 'most'`): o pedido do roteiro ganha a linha "QUANTIDADE DE IMAGENS (escolha da pessoa)" (`presentationImageDensityPrompt`, `src/utils/presentation-image-density.js`). No Livre, `applyPresentationImageDensity` garante o piso logo depois do roteiro, também no roteiro aprovado: toda página com `photo: none` passa a `small` (com bloco nativo) ou `half` (sem bloco), menos tabela ou gráfico (`block: comparison`) e fundo de arte (`ground: art`); página sem `scene` ganha uma cena de rascunho a partir da mensagem, que o diretor criativo reescreve com o texto final. O roteiro gravado leva `imageDensity: { density, raised, drafted }`. A composição continua decidindo: se nenhuma família desenha a foto naquela página, ela sai sem foto e nenhuma imagem é pedida. Nos estilos fixos só a linha do pedido vale. O roteiro com `most` sempre leva a marca (também quando a IA já pediu foto em tudo, com `raised: 0`), e `attachPresentationPlan` a copia para `slide.presentationPlan.imageDensity`.

Foto ao lado de ícones e etapas (ZEUS 8, 02/12: a IA pediu foto em 14 de 15 páginas e só 7 saíram): sem a escolha, só o Modular divide a faixa de evidência com uma foto pequena, e só com ícones. Com `imageDensity: 'most'` no slide, `freePresentationLayout` (`src/utils/free-design.js`) faz o mesmo com ícones e etapas em qualquer família cuja faixa de evidência tenha ao menos 80% de largura e 36% de altura: hoje Executiva, Tipográfica e Modular. A foto pedida vem antes da família proposta, então a página de bloco vai para uma dessas famílias. Teste com o desenho real: `tests/e2e/foto-ao-lado-dos-blocos.spec.js` (capturas em `test-results/foto-ao-lado-dos-blocos/`).

Capa, meio e fecho em foto de tela cheia (pedido do João em 02/12/2026, com a capa do ZEUS como exemplo): no Livre com imagens (`config.withImages`), qualquer escolha de quantidade, o pedido do roteiro ganha a linha "PÁGINAS DE FOTO CHEIA" (`fullPhotoPagesPrompt`): primeira, meio e última posição com `photo: full`, `ground: photo`, sem bloco e texto curto; a do meio é uma pausa visual sobre o produto. Depois do roteiro, `applyFullPhotoPages` marca essas posições quando estão sem bloco (a do meio é a página sem bloco mais perto do meio): `photo: full`, `ground: photo`, cena de rascunho quando falta, `fullPhoto: 'full'` na própria posição (a redação em lotes recorta o roteiro) e o desenho anterior em `design.fullPhotoFrom`; o roteiro leva `fullPhotoPages`. Página com bloco não é forçada, para o conteúdo não se perder. Na composição, a página marcada e sem bloco escolhe uma geometria de foto cheia com texto sobre ela (capa ou demonstração das famílias Cinematográfica e Fotográfica) antes da família proposta e da variedade forçada do fim do deck; se o texto não cabe em nenhuma, volta ao desenho de `fullPhotoFrom`. Sem imagens, ou em projetos anteriores sem a marca, nada muda.

A escolha é preferência do aparelho (`localStorage['vc_image_density']`), vai em `draft.generation.imageDensity` só com imagens, entra em `context.generation` do roteiro para revisar e volta na retomada (`creationStateFromPlanReview`). Sem imagens, a geração usa `'auto'`. A linha de custo do passo 7 continua "até N créditos de imagem": com "Na maioria dos slides" o gasto fica perto desse teto. A revisão mostra "Gerar texto e imagens · na maioria dos slides". Testes: `tests/unit/presentation-image-density.test.js` e o cenário "Na maioria dos slides" em `tests/e2e/roteiro-editavel.spec.js`.

### Quantidade de imagens do carrossel

Pedido de 03/12/2026: no carrossel era tudo ou nada (com "Gerar texto e imagens", todo card com cena pedia imagem). No passo 6, com imagens num carrossel, a mesma pergunta "Quantas imagens?" oferece três opções, decididas em código por `src/utils/carousel-image-density.js`:

- **Em todos os cards** (`carouselImageDensity: 'all'`, padrão): o comportamento de antes, sem mudança no pedido nem nas imagens. Teto: 1 por card.
- **Na maioria dos cards** (`'most'`): teto n − ⌊n/3⌋. Capa sempre; fecho quando tem cena; depois cards de cena ou exemplo e, se sobrar vaga, os de lista, etapas, ícones ou citação. Tabela, gráfico, métricas e número grande nunca levam foto.
- **Só onde ajudam** (`'auto'`): teto 2 + ⌊(n − 2)/3⌋. Capa, fecho e só cards de cena ou exemplo.

O papel de cada card vem de `carouselImageRole` (posição, quadro nativo ou `design.block`, fundo de arte, 3+ itens em linha). Quando há mais candidatos que vagas, as escolhidas ficam espalhadas pelo carrossel. O código nunca inventa cena para o miolo; só a capa sem foto ganha uma cena de rascunho (Livre: `photo: full`, `ground: photo`; estilos fixos: `imageQuery` a partir do título). Posições que o estilo fixo só desenha com foto também ficam e contam no teto: capa e fecho do Tendência/Cultura, os dois primeiros cards do Perso Hybrid (carrossel `livre` com texto Balanceado ou Detalhado). No Livre, a arte de fundo compartilhada conta uma vaga quando a IA pede fundo de arte ou quando sobra card do miolo sem foto e sem quadro (a composição dá a ele a arte do deck).

`applyCarouselImageDensity` roda em `generateReviewedCarousel` logo depois da validação do rascunho, antes do plano do Livre e da composição: o card cortado perde `imageQuery` e `scene` e, no Livre, passa a `photo: none` (fundo `photo` vira `bg`), então a composição escolhe o desenho sem foto. Nos estilos fixos com foto em faixa (foto no topo, no meio ou embaixo), o card cortado vai para `photoRegion: 'full'` em `handleGenerate`, sem a faixa vazia. O pedido de redação ganha a linha "QUANTIDADE DE IMAGENS (escolha da pessoa)" (`carouselImageDensityPrompt`) só em `most` e `auto`; o resultado leva `imageDensity: { density, budget, reserve, kept, removed }`.

A escolha é preferência do aparelho em chave própria (`localStorage['vc_carousel_image_density']`; a da apresentação não muda o carrossel), vai em `draft.generation.carouselImageDensity` só com imagens e só numa geração nova (refazer e só texto usam `'all'`). A linha de custo do passo 7 e o aviso de saldo usam o teto da escolha (`carouselImageBudget`); a revisão mostra "Gerar texto e imagens · só onde ajudam". A apresentação não lê esse campo. Testes: `tests/unit/carrossel-quantidade-imagens.test.js` e `tests/e2e/carrossel-grafico-e-imagens.spec.js`.

### Passo 7 e andamento da etapa do roteiro

A escolha do passo 7 é uma preferência do aparelho, em `localStorage['vc_plan_first']` (`CreateProjectFlow.jsx`): `'1'` marca "Revisar o roteiro antes"; `'0'` ou chave ausente marca "Gerar a apresentação completa", que é o padrão (decisão do João em 01/12/2026) e a primeira opção na tela. A chave é gravada quando a pessoa troca a escolha. Só com `'1'` `draft.generation.planFirst` vai `true`.

Com "Revisar o roteiro antes" marcado e nenhum roteiro esperando, a linha de custo do passo 7 é "Agora o Moont faz só o roteiro. O texto e as imagens vêm depois que você aprovar."; com "Gerar a apresentação completa" a linha "Antes de gerar" fica como era. Na etapa que só faz o roteiro (`planOnlyStep`), o andamento usa um passo ("Etapa 1 de 1 · …", `planningStepTotal`); a geração completa e a escrita mantêm "de 5".

### Retomada ao abrir o projeto

`planReviewToResume(doc, { hasContent })`: devolve o registro só quando o projeto não tem conteúdo (`projectHasCarouselContent(slides)` falso); com slides devolve `null`, mesmo com registro por baixo. `writing` lido ao abrir, sem geração em curso, é escrita interrompida (aba fechada, recarga) e volta a `awaiting`. A avaliação é por abertura (`planReviewOpenRef` guarda o id do projeto já avaliado): Desfazer, gravação da nuvem ou fechar o assistente não reabrem nada. O assistente abre no passo 7 com as escolhas de `creationStateFromPlanReview` (`src/utils/create-project-flow.js`).

### Selo na biblioteca

`projectAwaitsPlanReview(doc)` aplica a mesma regra da retomada (`planReviewToResume` com `projectHasCarouselContent(doc.slides)`), com o resultado guardado por documento (`WeakMap`). A lista de projetos (`AccountHomeShell.jsx`) e o modal da biblioteca (`LibraryModal.jsx`) mostram "Roteiro para revisar" quando ela é verdadeira, e o nome acessível do cartão vira "Abrir {nome}, roteiro para revisar". O selo lê `entry.doc` da biblioteca em memória; não muda a sincronização nem o formato gravado. O selo depende de o documento do projeto já estar na biblioteca deste aparelho.

### Eventos de analytics

`carousel_plan_start` ao começar a etapa do roteiro, `carousel_plan_success` (`product`, `slide_count`) ao fim dela e `carousel_plan_error` (`code`, `stage`, sem mensagem bruta) se ela falha. Com isso o roteiro esperando revisão não conta como geração abandonada no funil de `carousel_generate_*`, que só dispara na escrita. Fluxo completo: `carousel_generate_start` e `_success` apenas. Roteiro seguido de escrita: `carousel_plan_start`, `carousel_plan_success`, `carousel_generate_start`, `carousel_generate_success`.

### Testes

| Parte | Arquivo |
| --- | --- |
| Reordenar, excluir, regras de capa, fecho e mínimo, `applyPlanReview`, fonte `roteiro_revisado`, limites de texto | `tests/unit/plan-review.test.js` |
| Forma do registro, limites de fonte, `normalizePlanReviewRecord`, `withPlanReviewDraft`/`Status`, `planReviewInvalidatedBy` (inclusive tema), `doc.presentationPlanReview` em `ensureDocShape`, `planReviewToResume`, `projectAwaitsPlanReview` | `tests/unit/plan-review-state.test.js` |
| Selo "Roteiro para revisar" na lista de projetos | `tests/unit/home-product-selector.test.js` |
| `planOnly`, `approvedPlan`, `planReviewText` na geração (uma chamada de roteiro, ordem aprovada, cancelamento após `onPlan`, fato digitado pela pessoa, Livre) | `tests/unit/plan-review-generation.test.js` |
| Tela do editor: rótulos, controles de capa, fecho e meio, mínimo, rodapé, lacunas, `busy`, campo vazio (aviso e botão desligado), assistente com e sem roteiro, padrão e ordem das opções do passo 7 | `tests/unit/plan-review-editor.test.js` |
| Eventos `carousel_plan_*` e privacidade do erro | `tests/unit/analytics-error-event-privacy.test.js` |
| Fluxo completo no navegador (editar, reordenar, excluir, recarregar, escrever sem segundo roteiro; geração completa inalterada; falha antes do primeiro slide; Voltar às escolhas com e sem confirmação; recarga com escrita em curso; Livre com referência; abrir rascunho; Desfazer e Refazer; cancelar a escrita com rascunho parcial; escrita que para no meio; padrão do passo 7 (gerar completa), escolha lembrada após recarregar e cancelamento na etapa do roteiro; troca para carrossel) | `tests/e2e/roteiro-editavel.spec.js` |

## Roteiro editável antes da redação (carrossel, 03/12)

Regra geral para todo carrossel novo pelo assistente (estilos fixos, Livre social, pacotes especiais). Desenho: seção "Carrossel (03/12)" de `docs/superpowers/specs/2026-12-01-roteiro-editavel-design.md`. Código: `src/utils/carousel-plan.js` (pedido, limpeza, chamada e bloco da redação), `src/utils/plan-review.js` e `plan-review-state.js` (mesmas regras de revisão, com tipo carrossel), `PlanReviewEditor.jsx` (`kind="carousel"`).

### Quando existe

- Passo 7, grupo "Como você quer criar?": **Gerar o carrossel completo** (padrão, primeira opção) e **Revisar o roteiro antes**. Preferência do aparelho em chave própria, `localStorage['vc_carousel_plan_first']` (`'1'` só quando a pessoa escolhe revisar); a escolha da apresentação (`vc_plan_first`) não muda o carrossel.
- Não aparece com **Já tenho o roteiro** (`scriptMode: 'own'`), com roteiro explícito por card reconhecido no material (blocos numerados já são o roteiro), com menos de 3 cards, no plano grátis, em remix e no Criar rápido. Em `handleGenerate` a etapa (`carouselPlanOnlyStep`) confere de novo: sem roteiro próprio, sem roteiro explícito (inclusive o confirmado na hora) e `count >= 3`.
- Gerar completo é idêntico ao de antes: o pedido é o mesmo texto (o bloco do roteiro aprovado é `''`), a fonte factual é a mesma e nenhuma chamada nova acontece.

### Forma do roteiro (`originalPlan` do registro)

```
{ kind: 'carousel_plan', version: 1, thesis: string (≤180),
  slides: [{ index, role, visualRole, question: '', keyMessage: string (≤400) }],
  gaps: string[] (≤4) }
```

- `role`: `cover` (capa e gancho, sempre o card 1), `development`, `proof` (prova que está no material), `turn` (virada), `closing` (fecho e CTA, sempre o último). Papel desconhecido, ou capa/fecho no meio, vira `development`. Rótulos na tela: Capa, Desenvolvimento, Prova, Virada, Fecho.
- `visualRole`: o papel no vocabulário da apresentação (`cover`, `content`, `closing`), para quem lê o roteiro depois.
- `keyMessage`: a ideia central do card, para a pessoa revisar; não é o texto final. `question` fica vazio (o card não tem pergunta).
- Sem `scene`, `design` nem `presentationPlanSchema`: a cena, a composição e a imagem continuam saindo da redação, como no carrossel de sempre (`slide.scene`/`design` no Livre social, `imageQuery` nos estilos fixos). O diretor criativo do carrossel (seção abaixo) lê a cena dos cards escritos, não deste roteiro; do roteiro aprovado ele usa só a tese, o papel e a ideia de cada card.

### Etapas e cobrança de texto

1. **Roteiro** (`generateCarouselPlan`): uma chamada com `systemPrompt` próprio ("roteirista de carrossel"), `json`, `thinking: 'disabled'` e `maxTokens` = `min(8192, 1536 + 256 × cards)`: conta **1 pedido** na cota diária de texto (`api/ai/compatible.js` conta 2 só acima de 8192). O pedido é o mesmo contexto da redação (`promptBody`, o pedido sem o contrato JSON dos cards, incluindo modo narrativo, pacote, marca e material) mais a fidelidade ao material (`buildFactualGroundingPrompt`) e o contrato do roteiro. Roda antes da leitura da referência e da extração de paleta: nenhuma chamada de visão e nenhuma imagem. Se o roteiro volta com menos cards que o pedido, há **uma** segunda chamada com a correção (como o reparo do roteiro da apresentação); continuando curto, erro `carousel_plan_invalid` e nada é gravado. Mais cards que o pedido: ficam os primeiros e o fecho.
2. **Revisão**: o registro vai para `doc.presentationPlanReview` (mesmo campo da apresentação, pelo `history.setSilent`); `planReviewProductKind(record)` devolve `'carrossel'` quando `originalPlan.kind === 'carousel_plan'`. A pessoa edita a tese e a ideia de cada card, sobe, desce e exclui (capa e fecho fixos, mínimo de 3 cards). O papel acompanha o card reordenado. O draft do carrossel leva `kind: 'carousel'` e `role` por card (só para a tela).
3. **Escrita** (`writeReviewedPlan` → `handleGenerate` com `approvedPlanReview` e `count` do roteiro aprovado): a geração de sempre do carrossel, **sem nova chamada de roteiro**, com o bloco `ROTEIRO APROVADO PELA PESSOA` (`buildApprovedCarouselPlanBlock`: quantidade, ordem, papel e ideia de cada card em `CARDS DO ROTEIRO APROVADO: [...]`, e a ideia central). A sequência do modo narrativo sai do pedido (o roteiro prevalece), o roteiro explícito não é procurado no material e `keepCardCount` vale. O que a pessoa mudou (`editedText` de `applyPlanReview`) entra em `factualSource` e `commercialClaimSource` como "Roteiro revisado pela pessoa (fatos e números escritos por ela)", então a conferência de fatos e a revisão social não apagam um número escrito por ela. Ao gravar os cards, o registro sai e `quickCardCount` recebe a quantidade aprovada.

Total de pedidos de texto: os da geração completa de antes + 1 (o roteiro), + 1 só no caso raro do roteiro curto. É a mesma regra da apresentação: o roteiro é cobrado uma vez, na etapa dele, e escrever nunca o refaz; voltar às escolhas sem mudar o que invalida, mudar tom ou identidade, recarregar ou reabrir pela biblioteca não chamam a IA.

### Compatibilidade

- **Quantidade de imagens:** `carouselImageDensity` vai em `context.generation` e volta na escrita e na retomada. A linha de custo usa a quantidade do roteiro revisado.
- **Gráfico automático:** inalterado; vale na escrita (tabela de números do material no Livre social vira barras ou linha).
- **Já tenho o roteiro:** sem revisão de roteiro, como na apresentação; escolher o modo com um roteiro esperando invalida o roteiro.

### Invalidação, retomada e selo

- `planReviewInvalidatedBy` no carrossel compara, além do tema, quantidade, material e `scriptMode`, a narrativa: `mode`, `creativePreset` e `contentObjective`. Tom, estilo visual, formato e imagens não invalidam. Diálogo: "Fazer outro roteiro?" com "Mudar o tema, a quantidade, o material ou a narrativa descarta este roteiro. O Moont fará outro." Trocar de produto com um roteiro esperando: "Descartar o roteiro?" ("Trocar para carrossel…" ou "Trocar para apresentação descarta este roteiro.").
- Retomada: `creationStateFromPlanReview` devolve o estado do assistente do carrossel (formato do projeto, narrativa, objetivo, quantidade, composição, imagens e quantidade de imagens) e a sessão de criação abre como carrossel. O selo "Roteiro para revisar" da biblioteca é o mesmo.
- Eventos: `carousel_plan_start` / `carousel_plan_success` (`product: 'carrossel'`) / `carousel_plan_error`, como na apresentação.

### Testes

| O quê | Onde |
| --- | --- |
| Limpeza do roteiro, chamada (1 pedido, uma correção), pedido, bloco da redação, fonte da pessoa, draft, mínimo de 3, papel ao reordenar, registro, invalidação pela narrativa, selo e retomada | `tests/unit/carousel-plan.test.js` |
| Editor em cards (papel, campo de ideia, mínimo, campo vazio) | `tests/unit/plan-review-editor.test.js` |
| Fluxo no navegador: escolher revisar, uma chamada de roteiro, reordenar, excluir, escrever um fato, recarregar, entrar pelo selo, escrever sem segundo roteiro, ordem e fato no carrossel, gráfico e imagens na maioria dos cards; gerar completo sem chamada de roteiro; trocar o tema e a narrativa | `tests/e2e/roteiro-editavel-carrossel.spec.js` |

## Já tenho o roteiro (apresentação)

Desenho e plano: `docs/superpowers/specs/2026-12-01-ja-tenho-o-roteiro-design.md` e `docs/superpowers/plans/2026-12-01-ja-tenho-o-roteiro.md`.

- **Assistente:** `generation.scriptMode: 'own'` só existe depois do clique da pessoa (Usar como roteiro ou a opção do passo Narrativa) e só em apresentação. `ownScriptGeneration` grava também `presentationPath: 'auto'`, `count` igual ao número de blocos e `planFirst: false`. `creationMinCount` e `validCreationCount(value, productKind, { ownScript })` aceitam de 2 a 24 neste modo; fora dele o mínimo de apresentação continua 5 (assistente, `createAndGenerateProject` e `handleGenerate`).
- **Reconhecimento:** `presentationOwnScript(material, topic)` (`src/utils/own-script.js`) usa `parseExplicitCardScript` e devolve `{ count, blocks, preamble, requiresConfirmation, ambiguity }` ou `null`. Em `handleGenerate`, bloco ambíguo pede confirmação; recusado ou não reconhecido, a geração segue a comum, no caminho automático, com aviso.
- **`config.ownScript`:** o roteiro recebe os blocos (`buildOwnScriptPlanBlock`) no lugar das etapas do caminho; cada lote de redação recebe a regra literal só com os blocos das suas posições (`buildOwnScriptWritingRule`). O pedido base não traz as etapas do caminho (`buildApresentacaoPackBlock(..., { ownScript: true })`) e o preâmbulo entra no briefing do roteiro.
- **Conferência:** `auditOwnScriptFidelity(slide, bloco)` compara palavras (minúsculas, sem acento; número com separador é uma palavra). Visível: título, apoio, corpo e textos do quadro, inclusive cabeçalho de tabela e autor de citação. Notas: `speakerNotes`, ou `caption` no projeto salvo. Lote reprovado: uma nova tentativa com `own_script_changed` (palavras que faltaram e sobraram); reprovado de novo, o slide vira `composeOwnScriptSlide` (diagnóstico `own_script_composed`). Posição isolada que falha por resposta (não por acesso) também é montada em código e o deck segue.
- **Depois da redação** (`finishOwnScriptPresentation`): sem revisão, sem reparos de repetição, sem `groundPresentationBlocks`, `withoutEchoedSupportLines`, `moveGapNotesOutOfSlides`, `gapQuestionSlides`, `stripLeadingSlideCardLabel` e sem a tabela de pares do Livre (`finishFreeDraft(draft, { literal: true })` aplica só negrito e rótulo). O excesso de apoio vai para as notas (`moveOverflowToSpeakerNotes`) e uma conferência final monta em código o slide que ainda não traz o bloco inteiro. Na conferência de render, o reparo por IA não roda: o excesso vai direto para `overflowFallbackPatches`.
- **Retorno:** `reviewStatus: 'literal'` (ou `'needs_attention'` quando a geração ficou incompleta) e `ownScriptReport: { movedToNotes, composedInCode }`, índices a partir de 0. `movedToNotes` entra na lista `presentationQuality.movedToNotesSlideIds`, com o aviso de sempre; `composedInCode` soma ao `materialNotice`.
- **Testes:** `tests/unit/own-script*.test.js` e `tests/e2e/ja-tenho-o-roteiro.spec.js`.

## Já tenho o roteiro (carrossel, 03/12)

Mesmo modo da apresentação, agora em todo carrossel (estilos fixos e Livre social). Desenho: seção "Carrossel" de `docs/superpowers/specs/2026-12-01-ja-tenho-o-roteiro-design.md`.

- **Reconhecimento (regra única, apresentação e carrossel):** `ownScriptFromText(material, topic)` (`src/utils/own-script.js`; `presentationOwnScript` é o mesmo). Primeiro os rótulos de `parseExplicitCardScript` ("Card 1:", "Slide 1"…); sem rótulo, blocos separados por linha `---` (ou `***`, `___`, `===`) e, depois, parágrafos numerados `1.`/`1)` em sequência (marcador só no começo de parágrafo: lista corrida dentro do bloco não abre card; numeração quebrada não vale). De 2 a 24 blocos; devolve também `format` (`labels`, `separator`, `numbered`). Os formatos novos só oferecem o botão: nada liga sozinho.
- **Assistente:** no carrossel, **Já tenho o roteiro** é um grupo próprio acima de "Como contar sua ideia" (o grupo das narrativas continua com 9 opções). Com o modo, nenhuma narrativa fica marcada; escolher uma narrativa ou estrutura pronta desliga o modo. `ownScriptGeneration(generation, script, 'carrossel')` grava `scriptMode: 'own'`, `mode: 'none'`, `creativePreset: 'livre'` e `count` dos blocos. Desistir devolve a narrativa (que nunca mudou) e a quantidade de antes, salvo quando o roteiro explícito a trava. No passo Conteúdo, com o aviso do roteiro explícito na tela, `OwnScriptNotice` sai sem repetir "Roteiro reconhecido" (`heading: false`).
- **`handleGenerate`:** com `scriptMode: 'own'` no carrossel, o roteiro explícito (`ROTEIRO EXPLÍCITO POR CARD`, que autoriza reescrever) não entra; o roteiro próprio trava quantidade e ordem no lugar dele e alimenta `factualSource` e os rótulos do Livre social. Sem blocos (ou recusados na confirmação), aviso e geração comum com o texto como material.
- **Geração** (`generateOwnScriptCarousel`, `src/utils/editorial-review.js`): a regra `buildOwnScriptCarouselRule` (`src/utils/own-script-carousel.js`) vai no fim do pedido. Conferência literal card a card (`auditOwnScriptFidelity`; quadro fora do Livre social e corpo onde o estilo não tem corpo não contam como visíveis). Algum card mudou: uma nova tentativa com as palavras que faltaram e sobraram; fica, card a card, a primeira versão que passa; o que ainda falha é montado em código (`composeOwnScriptCard`: título e apoio, sem quadro). Resposta inútil duas vezes também cai na montagem em código; falha de rede na primeira chamada para a geração, como sempre. Nenhuma revisão social (`reviewSocialDraft`/`reviewSocialFreeDraft`) nem reparo roda.
- **Continuam:** quantidade de imagens (`applyCarouselImageDensity`), diretor criativo das imagens (só o pedido de imagem; seção abaixo), gráfico automático (`withGeneratedTableCharts`, as células não mudam) e, no Livre social, `normalizeSocialFreePlan(..., { literal: true })`, que não monta a tabela de pares (cabeçalhos que a pessoa não escreveu); negrito e rótulo do Livre continuam.
- **Limites e legenda:** depois do acabamento, `fitOwnScriptCard` encaixa cada card no contrato social (`socialTextLimits` da densidade): título por caracteres e palavras, apoio e corpo por caracteres e 3 linhas, corte no fim de frase ou no último espaço, negrito fechado nos dois lados. O excesso vai para as notas do card e, de lá, para a **Legenda da publicação** (`doc.caption`, `captionScope: 'publication'`): `ownScriptPostCaption` põe a legenda da IA e, depois, o texto que não coube, na ordem dos cards. Passou de 2.200 caracteres: a legenda da IA sai; o texto da pessoa nunca é cortado (acima do limite, `captionOverLimit` e aviso). Notas que só repetem o que está no card não vão para a legenda.
- **Conferência final:** depois de encaixar, card que ainda não traz o bloco inteiro (com a legenda) ou traz palavra fora dele vira card em código.
- **Retorno:** `reviewStatus: 'literal'`, `ownScriptReport: { movedToCaption, composedInCode, captionOverLimit, droppedAiCaption }` (índices a partir de 0) e `writingDiagnostics`. `ownScriptCarouselNotice` monta o aviso do projeto (`materialNotice`) e a notificação.
- **Testes:** `tests/unit/own-script-carrossel*.test.js` e `tests/e2e/ja-tenho-o-roteiro-carrossel.spec.js`.

## Diretor criativo das imagens (carrossel, 03/12)

O mesmo passo da apresentação (spec `docs/superpowers/specs/2026-12-02-diretor-criativo-design.md`, seção "Carrossel"), agora em todo carrossel: estilos fixos e Livre social, com ou sem roteiro revisado, inclusive "Já tenho o roteiro".

- **Quando roda:** `config.carouselCreativeDirector` em `handleGenerate` = carrossel, geração nova (sem refazer), "Gerar texto e imagens" e geração de imagem disponível (`hasOpenAI`). Em `generateReviewedCarousel`, `directCarouselScenes` roda depois da redação e da revisão social (ou da conferência literal do roteiro próprio), antes das imagens. Etapa na tela: "Dirigindo as cenas das imagens" (`onStage('directing')`).
- **Cards dirigidos** (`carouselDirectorCards`, `src/utils/creative-director.js`): só os que vão receber imagem depois da quantidade de imagens (`imageQuery` não vazia; no Livre social, foto diferente de `none`). Card cujo pedido cita `@rótulo` fica como está. Sem card com imagem, nenhuma chamada. Cada card leva título, apoio, corpo, quadro (texto), o papel (roteiro do carrossel ou plano do Livre social) e a ideia aprovada; a cena atual vai como rascunho (`slide.scene` no Livre social, `imageQuery` nos estilos fixos).
- **Pedido** (`buildCarouselDirectorPrompt`, system `CAROUSEL_DIRECTOR_SYSTEM_PROMPT`): mesma resposta JSON e mesmas regras da apresentação (mesa ≤ 2, enquadramento ≤ ⌊n/3⌋, lugar ≤ 2, ⌊n/4⌋ cenas sem pessoa, ninguém fora do elenco, campos em inglês, traços da pessoa da referência proibidos). Diferenças: o mesmo personagem pode seguir de card para card (sem teto por personagem); elenco de 0 a 5; sujeitos da ficha visual (`result.visualBible`, fatos do material) entram pelo id no `subject`, sem virar elenco, e contam como gente na auditoria; no roteiro próprio o pedido diz que o texto é da pessoa.
- **Reparo, escolha e falha:** núcleo comum com a apresentação (`directWithRepair`): uma chamada, um reparo; fica a resposta com menos problemas, aplicada se não tem problema ou tem menos que as cenas de antes; senão entram só as cenas sem problema (`partial`) ou nenhuma (`kept_plan`). Erro de acesso (sessão, assinatura, cota, limite) ou serviço esgotado não pede a segunda chamada. Falha nunca para a geração: os pedidos de antes ficam. Cancelamento propaga.
- **O que muda no card:** só o pedido de imagem; título, apoio, corpo, quadro e legenda nunca. Livre social: `slide.scene`, `slide.socialPlan.scene`, `socialPlan.cards[i].scene` e `imageQuery = presentationSceneQuery(scene)`, com `director: true`, `cast`, `pageIdea` e `visualMetaphor`; luz e grafismos do card, quando existem, ficam (vêm da direção visual do projeto). Estilos fixos: `imageQuery` curta (`carouselFixedImageQuery`, até 280 caracteres: sujeito com o elenco, ação com elemento-chave e metáfora, lugar, enquadramento, figurino, expressão; luz e grafismos ficam com o estilo fixo). Ids do elenco não vão ao texto; cena sem elenco e sem gente leva "Objects only, nobody in the frame".
- **Imagem:** no Livre social com cena dirigida (pedido ainda montado da cena, Livre nesta proporção) e leitura da referência com síntese, `presentationStyleAttachments` tira a foto de estilo do kit e `composeImageDirection` escreve o estilo (síntese sem a pessoa da referência + paleta, acabamento e grafismos), como no Livre de apresentação. Estilos fixos não têm leitura gravada: anexos como antes.
- **Cobrança:** 1 chamada de texto a mais por geração com imagens (2 com reparo), `maxTokens` 6000: conta 1 pedido na cota diária, como o diretor da apresentação. Nenhuma imagem a mais.
- **Diagnóstico:** o resultado leva `creativeDirection: { status: 'applied' | 'partial' | 'kept_plan' | 'failed', attempts, issuesBefore, issuesAfter?, issueCodes?, reason?, centralIdea, cast? }`, gravado em `doc.carouselCreativeDirection` (null em carrossel sem diretor; a apresentação continua em `presentationQuality.creativeDirection`).
- **Testes:** `tests/unit/creative-director-carrossel.test.js` e `tests/e2e/diretor-criativo-carrossel.spec.js`.

## Gráficos nativos (bloco `comparison` com `chart`)

Desenho e plano: `docs/superpowers/specs/2026-12-01-graficos-nativos-design.md` e `docs/superpowers/plans/2026-12-01-graficos-nativos.md`.

- **Contrato:** `presentationBlocks[0].chart` em `'bar' | 'line' | 'donut'` (`PRESENTATION_CHART_KINDS`, `src/utils/presentation-quality.js`). O normalizador preserva o campo só em `comparison` que não é `pairs`; outro valor cai e o bloco segue como tabela. `keepChart(before, after)` devolve o campo quando a revisão editorial ou o reparo de render devolvem a mesma tabela sem ele. O pedido de redação (todos os estilos) explica quando pedir o gráfico; o pedido do roteiro não muda.
- **Leitura:** `src/utils/chart-data.js`. `parseChartNumber` lê a célula inteira (moeda, sinal, número, multiplicador, sufixo) e devolve `null` para qualquer sobra; `chartDecimalMark` decide o separador decimal pelos votos das células; `chartModel(block, { lang })` devolve `{ ok, kind, categories, series, groups }` ou `{ ok: false, reason }` (`not_table`, `pairs`, `no_chart`, `rows`, `series`, `not_numeric`, `ambiguous`, `mixed_unit`, `negative`, `zero_total`). Limites: 2 a 5 linhas, 1 a 3 séries; `groups` junta séries por unidade, uma escala por grupo.
- **Desenho:** `src/components/PresentationChart.jsx`, chamado por `PresentationBlocks` só com `allowChart` (`fmt === 'apresentacao'` fora do Livre social, ou card do Livre social nos formatos de rede, desde 03/12) e direção de arte v2. Todo texto é célula editável (HTML), nunca `<text>` de SVG; barras são `div` de cor sólida; linha e rosca são SVG em fluxo (o SVG posicionado por `top` saía deslocado na captura). Raiz `role="figure"` com `aria-label` e lista de dados oculta; marcações `data-vc-chart`, `data-vc-chart-group`, `data-vc-chart-bar`.
- **Exportação:** `vcFixHtml2CanvasTextClip` (`src/utils/export-helpers.js`) não acrescenta folga em caixas flex dentro de `[data-vc-chart]`; antes, a linha de base e os pontos desciam no PNG.
- **Controle de formato:** grupo `Formato do quadro` (Tabela, Barras, Linha, Rosca) irmão do quadro, fora da área com `overflow: hidden`; `chartOptionState` decide o que fica desligado e o motivo; `blockWithChart` grava ou remove `chart` sem mexer nas células.
- **Testes:** `tests/unit/chart-*.test.js`; `tests/e2e/graficos-nativos.spec.js` (tela, PNG, PDF, alternar, valor não numérico, Livre); `tests/e2e/graficos-folha.spec.js` gera a folha visual das 10 famílias em `test-results/graficos-nativos/`; `tests/e2e/chart-svg-export-proof.spec.js` prova que a captura desenha linha e arco.

## Editar por conversa (aba Texto)

Desenho e plano: `docs/superpowers/specs/2026-12-01-editar-por-conversa-design.md` e `docs/superpowers/plans/2026-12-01-editar-por-conversa.md`.

- **Validador compartilhado:** `shared/content-patch.js` (o `api/_lib/content-patch.js` reexporta). Sem opções, o contrato do MCP público é o de antes. Com `{ app: true }`, cada `slideEdits` aceita também `eyebrow` (até 60) e `presentationBlocks` (normalizado; quadro fora do contrato é recusado inteiro).
- **Histórico:** `store.set(updater, { step: true })` sempre empilha um passo próprio e fecha a janela de agrupamento; `getStepCount()` acompanha os passos (sobe ao gravar e refazer, desce ao desfazer; gravações silenciosas não contam). O Desfazer da mensagem só age quando o contador ainda é o guardado na mensagem.
- **Pedido e resposta:** `src/utils/slide-chat.js`. `buildSlideChatPrompt` leva os slides alvo inteiros, só os títulos dos outros, o material, os limites das posições alvo e as últimas 3 trocas. A resposta é `{ reply, edits: [{ slideId, title?, eyebrow?, subtitle?, bodyAfterImage?, presentationBlocks?, speakerNotes? }], outOfScope }`; `parseSlideChatResponse` recusa slide ou campo fora do pedido (`slide_chat_invalid`).
- **Fatos:** `applySlideChatEdits` confere cada slide alterado com `auditDraftFactuality` (apoio, textos do quadro e rótulo juntos; corpo; notas) e `groundPresentationBlocks`, contra o material, o slide de antes e o pedido. Apontamento recusa tudo (`slide_chat_ungrounded`, com o trecho). Texto que sai do slide ao virar quadro vai para as notas (`caption`).
- **Recomposição:** `src/utils/slide-chat-layout.js`. Quando o quadro entra, sai ou muda de tipo, o slide é recomposto por `getPresentationCompositionOverrides` com o preset e o caminho do deck (no Livre, `presentationPlan.design.block` acompanha). Slide com posição manual pede confirmação (`needsConfirm`); `fitSlideToLimits` manda o excesso de apoio e corpo para as notas e recusa título longo (`slide_chat_limits`).
- **Monólito:** `sendSlideChat` (escopo slide aplica com `{ step: true }`; escopo deck acumula lotes e só grava em Aplicar tudo), `undoSlideChat`, `applyChatPending`, `cancelChatPending`, `confirmChatRecompose`. Projeto trocado durante a chamada descarta o resultado; slide que sumiu dá "O slide mudou enquanto eu respondia".
- **Testes:** `tests/unit/content-patch-app.test.js`, `history-store.test.js`, `slide-chat*.test.js`; `tests/e2e/editar-por-conversa.spec.js`.
- **Carrossel (03/12/2026, muda a seção "fora do escopo" do desenho de 01/12):** a mesma conversa aparece na aba Texto dos projetos que não são apresentação, falando em cards (`carousel` no pedido, na leitura e no painel). Regras em `src/utils/slide-chat-social.js`: campos `title`, `subtitle`, `bodyAfterImage` e, só nos cards do Livre social sem outro estilo (`socialChatBlocksAllowed`), `presentationBlocks`; sem rótulo e sem notas. Limites do contrato social da densidade do projeto (`socialTextLimits`; capa do Livre social até 8 palavras; corpo só onde o layout tem corpo). `fitSocialChatSlide` acomoda só os campos que a conversa mudou: título longo é recusado (`slide_chat_limits`); apoio e corpo perdem frases do fim. O texto que sai do card (excesso, ou o que não coube no quadro) vai para a legenda do post (`doc.caption`, antes das hashtags, sem repetir trecho), no mesmo passo do histórico dos cards. Pôr ou tirar quadro recompõe o card por `socialFreeBlockPatch` (diretor do Livre social); card com posição manual pede confirmação e, com o sim, perde os deslocamentos manuais. Ajustes visuais: card com zonas gravadas não aceita `photoRegion`, `layout` nem `textBlockWidth`; o degradê do card social guarda `overlayMode`, `socialScrimTop` e `socialScrimMin`. O Refinar com IA do painel do card continua no refino de antes.


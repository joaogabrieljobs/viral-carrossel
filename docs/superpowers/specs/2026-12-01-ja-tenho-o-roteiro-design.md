# "Já tenho o roteiro": um texto por slide — desenho

Data: 01/12/2026 · Projeto: Moont (apresentações) · Situação: aprovado pelo João em 01/12/2026, com texto literal (opção A)

Frente 5 de 5 (segunda na ordem aprovada: 1, 5, 2, 3, 4).

## Intenção

Quem já escreveu a apresentação entrega o texto de cada slide e recebe o deck
diagramado: o Moont escolhe composição, quadro, foto e cores, e distribui o
texto entre título, apoio e quadro. Não reescreve, não reordena, não inventa
slide.

Inspiração: o modo "um texto por slide" do Presenton. Só a ideia; nenhum
código, modelo ou texto de lá.

## O passo Narrativa já cobre isso?

**Não, em apresentação.** O que existe:

- **Carrossel tem o reconhecimento.** Texto dividido em blocos numerados
  ("Card 1 … Card 2 …") é reconhecido, trava a quantidade e a ordem, e a tela
  avisa "Roteiro reconhecido: N cards"
  ([CreateProjectFlow.jsx:402](../../../src/components/CreateProjectFlow.jsx),
  linhas 402, 413 e 432).
- **Em apresentação ele é desligado de propósito**, na tela
  ([CreateProjectFlow.jsx:113](../../../src/components/CreateProjectFlow.jsx):
  `if (isPresentation) return null`) e na geração
  ([ViralCarrossel.jsx:5973](../../../ViralCarrossel.jsx) e 6003:
  `!isApresentacaoPreset(...)`).
- **O passo Narrativa da apresentação só oferece os sete caminhos** (Pitch,
  Aula, Proposta, Relatório, Caso, Palestra e "Deixar o Moont organizar")
  ([CreateProjectFlow.jsx:407](../../../src/components/CreateProjectFlow.jsx)).
  Todo caminho monta um roteiro próprio
  ([presentation-roadmap.js:121](../../../src/utils/presentation-roadmap.js));
  nenhum segue a sequência da pessoa.
- **Mesmo no carrossel, a IA reescreve.** O pedido diz "Você pode melhorar
  clareza e concisão"
  ([structured-card-script.js:271](../../../src/utils/structured-card-script.js)),
  e a revisão também pode ajustar o texto
  ([editorial-review.js:971](../../../src/utils/editorial-review.js)). Não é
  "a IA só diagrama".
- **Existe uma importação sem IA** ("Importar texto", 1 bloco = 1 card), que
  reconhece rótulos como Título, Subtítulo e CTA
  ([import-text.js:1](../../../src/utils/import-text.js)). Ela põe o texto nos
  slides, mas não escolhe composição, quadro nem foto.

Peças que já servem: o reconhecedor de blocos aceita o rótulo "Slide"
([structured-card-script.js:5](../../../src/utils/structured-card-script.js)) e
devolve `{ count, blocks, preamble }`; o texto da pessoa já entra como fonte
do roteiro e da conferência de fatos, porque vem do material
([ViralCarrossel.jsx:6363](../../../ViralCarrossel.jsx)).

## O que falta

1. Ligar o reconhecimento em apresentação, na tela e na geração.
2. Uma opção visível no passo Narrativa.
3. Um roteiro que siga os blocos da pessoa em vez de um caminho.
4. Uma redação que distribua o texto sem reescrever.
5. Uma conferência, em código, de que o texto da pessoa está inteiro no slide.
6. Desligar a revisão que reescreve.

## Decisão do João

Quanto a IA pode mexer no texto de cada slide:

- **A. Literal.** A IA não muda palavra. Só decide o que é título, o que é
  apoio e o que vira quadro (uma lista de 4 itens vira ícones ou passos), e
  escolhe o visual. O que não couber no slide vai para as notas do
  apresentador, com aviso. **Escolhida.**
- B. Edição leve. A IA pode encurtar e ajustar para caber, como no carrossel de
  hoje. Menos texto nas notas, mas a pessoa volta a conferir slide por slide se
  o sentido ficou igual.

## Abordagens consideradas

| | Como funciona | Trade-off | Decisão |
| --- | --- | --- | --- |
| 1. Roteiro e redação com contrato literal | Mesmas duas etapas de hoje (roteiro, redação em lotes), com pedidos próprios deste modo e conferência em código; sem a chamada de revisão | Reaproveita direção de arte, quadros, fotos e conferência de render; exige a conferência de fidelidade | **Escolhida** |
| 2. Importação sem IA mais diretor em código | "Importar texto" preenche os slides e o diretor de arte determinístico compõe | Custo zero de IA, mas o código não sabe transformar lista em quadro nem escolher cena de foto; o deck sai sem quadros e sem fotos planejadas | Fica como plano B automático de um slide (ver "Quando a redação falha") |
| 3. Reaproveitar o pedido do carrossel | Ligar em apresentação o bloco "ROTEIRO EXPLÍCITO POR CARD" | Menor esforço, mas esse pedido autoriza reescrever e a apresentação passa por roteiro com evidências, que ele não conhece | Descartada |

## Objetivos

1. **Opção no passo Narrativa (apresentação).** Primeira opção da lista:
   **Já tenho o roteiro**, com o apoio "Você traz o texto de cada slide. O
   Moont diagrama, sem reescrever." Ao escolher, o passo mostra como formatar
   (um bloco por slide, começando com "Slide 1", "Slide 2"…) e onde colar
   (Texto de apoio, no passo Conteúdo).
2. **Reconhecimento no passo Conteúdo.** Com blocos reconhecidos no texto de
   apoio de uma apresentação, a tela avisa "Roteiro reconhecido: N slides" e
   oferece **Usar como roteiro**, que marca a opção do passo Narrativa. Sem o
   clique, nada muda: o texto continua sendo material, como hoje.
3. **Quantidade e ordem travadas.** No passo Quantidade, o número é o de
   blocos e não pode ser editado, como já acontece no carrossel. De 2 a 24
   slides neste modo (o reconhecedor exige 2 blocos; o teto é o do assistente).
   Hoje o mínimo de 5 slides em apresentação está em quatro pontos: o
   assistente ([create-project-flow.js:108](../../../src/utils/create-project-flow.js)
   e [CreateProjectFlow.jsx:123](../../../src/components/CreateProjectFlow.jsx)),
   a geração ([ViralCarrossel.jsx:6046](../../../ViralCarrossel.jsx) corrige
   para 5 e [7465](../../../ViralCarrossel.jsx) recusa menos de 5) e o pedido
   de redação ([presentation.js:377](../../../src/utils/presentation.js)).
   Neste modo os quatro aceitam de 2 a 24; fora dele o mínimo continua.
   Texto antes do "Slide 1" vira contexto do roteiro, não um slide.
4. **Roteiro pelos blocos.** A etapa de roteiro recebe os blocos numerados e a
   regra: a posição N corresponde ao bloco N; a mensagem da posição resume esse
   bloco; não há caminho narrativo nem etapas sugeridas. O roteiro continua
   trazendo evidências (citadas do próprio texto), cenas de foto e, no Livre, a
   direção de arte e a contagem de itens da frente 1.
5. **Redação literal.** Cada lote recebe o bloco de cada posição e a regra:
   todo o texto do bloco aparece no slide, com as mesmas palavras, distribuído
   entre título, apoio e, quando houver lista ou números, um quadro. Rótulos
   que a pessoa escreveu ("Título:", "Subtítulo:") decidem o campo e não
   aparecem no slide. O que não cabe nos limites do slide vai para as notas.
6. **Conferência de fidelidade, em código.** Para cada slide, as palavras do
   bloco (sem pontuação, sem diferença de maiúsculas) precisam estar no texto
   visível ou nas notas, e o texto visível não pode trazer frase que não esteja
   no bloco. Cabeçalho de tabela e autor de citação contam como texto visível.
   Exceção: o rótulo curto acima do título (eyebrow), de 1 a 3 palavras
   tiradas do próprio bloco. A conferência roda de novo no resultado final,
   depois de todo acabamento, e o slide que falhar é montado em código.
7. **Quando a redação falha na conferência.** Uma nova tentativa do lote, com
   a regra que caiu. Se falhar de novo, o slide é montado em código, sem IA:
   primeira linha (ou o campo "Título:") vira título, o resto vira apoio, sem
   quadro; o excedente vai para as notas. O deck nunca para por causa disso.
8. **Nada reescreve depois da redação.** Não rodam neste modo: a revisão
   editorial, os reparos de repetição, o reparo de render por IA (ele pede
   "reescreva de forma mais concisa"), as limpezas que tiram rótulo, eco ou
   frase de lacuna ("a confirmar") do slide, a queda de citação ou número sem
   fonte (o texto é a fonte) e a montagem automática da tabela de pares do
   Livre. Continuam: limites com excesso para as notas, conferência de render
   com correção de layout sem IA, logo, negrito e rótulo do Livre.
   (Ampliado na revisão de 01/12, que achou essas rotinas no caminho.)
9. **Aviso no fim.** Se algum slide teve texto movido para as notas ou foi
   montado em código, o aviso de pós-geração lista os números dos slides.

## Não objetivos

- ~~Carrossel e Livre social (o reconhecimento deles fica como está, inclusive a
  liberdade de reescrever).~~ Desde 03/12 vale também para o carrossel; ver
  "Carrossel (03/12)" no fim. Sem o clique, o carrossel continua como era.
- Criar rápido e o modal "Gerar de novo".
- Aceitar arquivo PDF, Word ou PowerPoint como roteiro. Continua valendo texto
  colado ou `.txt`/`.md`.
- Dividir um bloco longo em dois slides, ou juntar blocos.
- Traduzir, corrigir ortografia ou padronizar o texto da pessoa.
- A pausa "Revisar o roteiro antes" (frente do roteiro editável): neste modo a
  pessoa já trouxe o roteiro; a escolha do passo Revisão fica em "Gerar a
  apresentação completa". Depende daquela frente estar no branch.

## Antiobjetivos

- Trocar, cortar ou acrescentar palavra no texto visível sem a pessoa saber.
- Sumir com texto: tudo o que a pessoa escreveu está no slide ou nas notas.
- Ativar o modo sozinho. Hoje, em apresentação, um material com "Slide 1 …
  Slide 2 …" é tratado como referência; isso só muda quando a pessoa escolhe.
- Parar a geração porque um slide não passou na conferência.

## O que pode quebrar em projetos já salvos

- Nada em projetos existentes: o modo só age em gerações novas pelo assistente.
- O rascunho do assistente ganha um valor novo de caminho. **Decisão minha:** o
  modo é gravado como `generation.scriptMode: 'own'`, com `presentationPath`
  em `'auto'`, e não como um oitavo caminho. Assim nenhum lugar que lista ou
  valida caminhos (`PRESENTATION_PATHS`, `normalizePresentationPath`) muda, e
  um projeto aberto por uma aba antiga continua válido.
- Quem tinha o hábito de colar um texto com "Slide 1, Slide 2" como material
  de referência continua com o comportamento de hoje, a menos que clique em
  **Usar como roteiro**.

## Custo em chamadas de IA

Para um deck de N slides, em relação a uma geração comum:

- Roteiro: 1 chamada, igual.
- Redação: as mesmas chamadas em lote; no pior caso, uma nova tentativa por
  lote reprovado na conferência.
- Revisão editorial e reparo de repetição: **não rodam** (1 a 2 chamadas a
  menos).
- Leitura da referência (Livre com anexo) e imagens: iguais.

Resultado esperado: igual ou mais barato que hoje.

## Restrições

- Os pedidos dos estilos fixos e do Livre são conferidos por resumo em teste
  (`tests/unit/teste8-planejamento-visual.test.js`,
  `tests/unit/modo-livre-fase3.test.js`). O texto novo entra só quando o modo
  está ativo; sem ele, os pedidos saem idênticos.
- O limite do material de apresentação continua valendo
  (`creationMaterialLimits`); roteiro acima dele é recusado no passo Conteúdo,
  como hoje.
- Rótulo ambíguo ("Página", "Post", "Ideia") pede confirmação antes de virar
  roteiro, como no carrossel
  ([structured-card-script.js:228](../../../src/utils/structured-card-script.js)).
- A validação do roteiro exige capa na primeira posição e fecho na última
  ([presentation-plan.js:376](../../../src/utils/presentation-plan.js)); o
  primeiro e o último bloco da pessoa recebem esses papéis pela posição. Isso
  muda a composição, não o texto.
- Acessibilidade estática e e2e do CI continuam verdes.

## Como provar que funciona

- **Unitário:**
  - conferência de fidelidade: aceita redistribuição entre título, apoio,
    quadro e notas; recusa palavra trocada, frase nova e frase sumida; ignora
    rótulos "Título:" e o eyebrow;
  - montagem em código: bloco com e sem rótulos; bloco longo com excedente nas
    notas; nada se perde;
  - pedidos: com o modo, o roteiro traz os blocos e não traz etapas do caminho;
    sem o modo, resumos idênticos aos de hoje;
  - geração: nenhuma chamada de revisão; lote reprovado duas vezes cai na
    montagem em código e o deck termina.
- **Geração completa (e2e, `/api` simulado):** assistente com 6 blocos "Slide
  N" colados, **Usar como roteiro**, estilo Livre, texto primeiro. Esperado: 6
  slides na ordem dos blocos; a união de texto visível e notas de cada slide
  contém todas as palavras do bloco; nenhuma chamada de revisão; um bloco com
  lista de 4 itens sai com quadro; um bloco longo gera o aviso com o número do
  slide. Segundo teste: mesmo material sem clicar em **Usar como roteiro** gera
  pelo caminho de hoje.
- **Conferência visual:** capturas do passo Narrativa e do passo Conteúdo (com
  o aviso) em 1440 × 900 e 390 × 844, e dos 6 slides em 1920 × 1080, abertas em
  tamanho real.
- **Não confirmado:** não medi quanto do texto de um slide "normal" de quem
  escreve à mão cabe nos limites atuais por posição
  (`presentationTextLimits`). Se a maioria dos blocos reais estourar, muito
  texto irá para as notas e a opção A perde valor; vale um teste com 2 ou 3
  roteiros reais do João antes de publicar.

## Fica para quem constrói

- Texto exato da orientação de formato no passo Narrativa e do aviso final.
- Como a conferência trata números escritos de formas diferentes ("R$ 2 mi" e
  "R$ 2 milhões" são textos diferentes: a regra é literal).
- Se o plano B em código reaproveita `parseImportedText` de `import-text.js`
  para ler os rótulos de campo.

## Carrossel (03/12)

Pedido do João em 03/12: o mesmo modo em todo carrossel (estilos fixos e Livre
social), como regra geral. A apresentação não mudou: pedidos, redação em lotes,
conferência e testes continuam os mesmos.

- **Reconhecimento com regra única** (`ownScriptFromText`, que a apresentação
  também usa): rótulos ("Card 1:", "Slide 1"…) primeiro; sem rótulo, blocos
  separados por "---" ou parágrafos numerados "1.", "2."… De 2 a 24 blocos. Na
  apresentação, isso só faz o botão **Usar como roteiro** aparecer também para
  esses dois formatos; nada liga sozinho.
- **Texto antes do primeiro "---"** (reteste 04/12, M16): é o bloco 1, salvo
  quando a primeira linha é uma frase só de instrução ou contexto sobre a
  própria peça: cita o formato (carrossel, post, apresentação, roteiro, cards,
  slides, stories) ou para que ela serve ("pra mandar pros alunos novos", "para
  postar"). Essa linha vira contexto do roteiro, como o texto antes do "Slide
  1", e não aparece em card; o resto do trecho, se houver, é o bloco 1. Linha
  com "Título:", item de lista, mais de uma frase ou sem essa referência
  continua sendo texto do card 1. Se sobrar menos de dois blocos, nada muda.
- **Assistente:** **Já tenho o roteiro** no topo do passo Narrativa do
  carrossel e **Usar como roteiro** no passo Conteúdo. O modo grava
  `scriptMode: 'own'`, sem modo narrativo (`mode: 'none'`) nem estrutura pronta
  (`creativePreset: 'livre'`). Desistir devolve a narrativa e a quantidade.
- **Redação:** uma chamada com o texto literal de cada bloco; a IA escolhe
  campo, quadro (Livre social), imagem, cena e composição. Conferência literal
  card a card; card alterado ganha uma nova tentativa e, se falhar de novo, é
  montado em código. Revisão social e reparos não rodam.
- **O que não cabe no card** (limites do contrato social da densidade) vai para
  a **Legenda da publicação**, depois da legenda da IA, em vez de ser cortado ou
  reescrito; o aviso cita os cards. Acima de 2.200 caracteres, a legenda da IA
  sai; o texto da pessoa nunca é cortado.
- **Continuam:** quantidade de imagens e gráfico automático. No Livre social, a
  tabela de pares automática não roda (criaria cabeçalhos).
- **Não confirmado:** geração com IA real. O gráfico automático mostra as
  células da tabela, mas o cabeçalho da primeira coluna (ex.: "Sala") não
  aparece no desenho de barras; a palavra fica no quadro (alternar para tabela
  a mostra).


## Teste real 03/12 (apresentação, Café Ladeira, 7 slides)

Defeitos do teste em produção e a regra que entrou no código (vale para todo
roteiro próprio de apresentação; não é ajuste de um projeto):

- **Notas só para o que não cabe.** Os limites pedidos à redação e usados na
  conferência passam a ser a capacidade da caixa de apoio com a letra no piso
  de leitura (24 px num slide de 1920), quando ela é maior que o contrato
  (`own-script-capacity.js`). No Livre, se o apoio ainda não cabe no piso, a
  página diminui a foto e, por último, fica sem foto (`free-design.js`). Se a
  montagem em código deixa mais texto no slide do que a redação deixou, ela
  vale. No fim, o passo do render tira uma linha, item ou frase inteira por vez.
- **Corte só em unidade inteira** (`text-units.js`): parágrafo ou item inteiro;
  frase inteira só quando o primeiro parágrafo sozinho não cabe. O "." de um
  número de item ("4.") não é fim de frase, e o número vai junto do texto para
  as notas. Vale também para a geração comum, o passo do render e o carrossel.
- **Título e apoio só se dividem em frase inteira.** Título que quebra frase
  ou item é remontado em código (`ownScriptKeepsUnits`).
- **Quadro pela forma do bloco**, com as palavras do roteiro: lista numerada
  de 2 a 5 itens vira etapas; 2 a 5 linhas "Rótulo: valor" com número viram
  números (reteste 04/12, M8: a linha sem dois-pontos que começa pelo número,
  como "1º lugar no bairro em café da manhã", entra no mesmo quadro, com o
  número no valor e o resto no rótulo; o quadro de números aceita 5 itens,
  em grade 3 + 2 na paisagem, e o quadro da redação com menos itens que o
  bloco é remontado em código); 2 a 4 linhas "Rótulo: valor" com rótulos
  paralelos ("Loja atual" / "Loja nova", mesma primeira ou última palavra, ou
  antes/depois) que não cabem como números (valor sem número ou acima dos 48
  caracteres do valor de uma métrica) viram tabela de colunas: o rótulo é o
  cabeçalho e o valor, a célula abaixo (reteste 04/12, M6; rótulo que termina
  em número, como "Tela 1:", é item de lista); frase com autoria ("— Nome", ou "Nome, cargo" depois de aspas) vira
  citação, com o autor em linha própria (título fica vazio se o bloco é só a
  citação). Isso substitui o "sem quadro" do item 7 dos objetivos na montagem
  em código; o carrossel continua sem quadro.
- **Rótulo consistente.** Quando a sequência com todos os rótulos não fecha,
  vale a mais longa de um rótulo só ("Tela 1" dentro de "Slide 2" fica texto).
- **Notas:** o slide guarda `notesFromSlide`; o diálogo de notas mostra
  **Trazer de volta para o slide**, que devolve o texto ao apoio (ou ao corpo)
  na ordem de leitura e o tira das notas, pelo histórico do editor (Desfazer
  reverte). Projetos gerados antes não têm o registro e não mostram o botão.

**Não confirmado:** geração com IA real; estilos fixos não trocam foto nem
geometria por causa do texto (só a leitura longa que já existia).

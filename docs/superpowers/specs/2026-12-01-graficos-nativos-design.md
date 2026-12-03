# Gráficos nativos — desenho

Data: 01/12/2026 · Projeto: Moont (apresentações) · Situação: aprovado pelo João em 01/12/2026, com as três recomendações

Frente 2 de 5 (terceira na ordem aprovada: 1, 5, 2, 3, 4).

## Intenção

Uma tabela com números passa a poder ser mostrada como gráfico, desenhado pelo
próprio Moont, editável e fiel aos valores escritos. Pesa em pitch: mercado,
tração e custos se leem melhor em barras e linhas do que em células.

Inspiração: no Presenton, uma tabela de n colunas gera n−1 gráficos. Só a
ideia; nenhum código, modelo ou SVG de lá.

## O que existe hoje

- Seis quadros: tabela (`comparison`), métricas, passos, citação, número grande
  e ícones ([presentation-quality.js:15](../../../src/utils/presentation-quality.js)).
  Nenhum gráfico; não há biblioteca de gráfico no projeto (`package.json`).
- A tabela guarda só texto: `headers` (2 a 4 colunas) e `rows` (1 a 5 linhas),
  cada célula uma string
  ([presentation-quality.js:19](../../../src/utils/presentation-quality.js)).
  Já existe uma **variante de desenho** da mesma tabela: `variant: 'pairs'`
  troca o desenho sem trocar o tipo
  ([PresentationBlocks.jsx:311](../../../src/components/PresentationBlocks.jsx)).
- Um único componente desenha todos os quadros, na tela e na exportação
  ([PresentationBlocks.jsx:216](../../../src/components/PresentationBlocks.jsx)),
  chamado de um só lugar
  ([SlideCardInner.jsx:1326](../../../src/components/card/SlideCardInner.jsx)).
  Cores, fios e fontes vêm do estilo de evidência de cada uma das 10 famílias
  ([presentation-families.js:1013](../../../src/utils/presentation-families.js)).
- O normalizador reconstrói o bloco só com os campos que conhece: campo
  desconhecido é descartado em silêncio
  ([presentation-quality.js:32](../../../src/utils/presentation-quality.js)).
- Editar um quadro é só no próprio slide, célula a célula
  ([PresentationBlocks.jsx:24](../../../src/components/PresentationBlocks.jsx)).
  Não há painel para trocar o tipo do quadro
  ([ViralCarrossel.jsx:4625](../../../ViralCarrossel.jsx) só grava o bloco editado).
- A exportação (PNG, ZIP, PDF) fotografa o slide com `html2canvas`
  ([useExport.js:421](../../../src/hooks/useExport.js)). Os ícones já são SVG
  inline e saem na captura
  ([modo-livre-apresentacao.md:59](../../product/modo-livre-apresentacao.md)).
- Os números de um quadro já passam pela conferência de fatos contra o
  material ([editorial-review.js:1301](../../../src/utils/editorial-review.js)).
- O pedido de redação que descreve os quadros é conferido por resumo em teste
  para os estilos fixos
  ([modo-livre-fase3.test.js:108](../../../tests/unit/modo-livre-fase3.test.js)).

## Decisões do João

Aprovadas em 01/12 como recomendadas:

1. **Onde vale.** Recomendo **todos os estilos de apresentação** (Livre e os 10
   fixos): o desenhista dos quadros é o mesmo e já tem as cores de cada
   família. Custo: o pedido de redação dos estilos fixos muda (uma opção a
   mais) e a conferência visual cobre 10 famílias. Alternativa: só o Livre
   neste ciclo.
2. **Quem decide que a tabela vira gráfico.** Recomendo: **a IA marca na
   geração**, quando os dados são uma série, e a pessoa alterna entre tabela e
   gráfico no slide. Projeto já salvo nunca muda sozinho.
3. **Tipos do primeiro ciclo.** Recomendo **barras, linha e rosca**.

## Abordagens consideradas

| | Como funciona | Trade-off | Decisão |
| --- | --- | --- | --- |
| 1. Gráfico como forma de mostrar a tabela | A tabela ganha um campo `chart` (`bar`, `line`, `donut`). Os dados continuam nas mesmas células; só o desenho muda | Limitado ao tamanho da tabela (até 5 categorias, até 3 séries). Em troca: uma fonte de dados só, alternar é trocar um campo, aba antiga mostra a tabela, e o PPTX (frente 3) lê os mesmos dados | **Escolhida** |
| 2. Quadro novo `chart` com dados numéricos | Bloco próprio com `series: [{ name, values: number[] }]` | Mais flexível (mais pontos), mas duplica a tabela, exige editor próprio de números, entra no roteiro como tipo novo (mexe no pedido do roteiro, que está no teto de tamanho) e aba antiga perde o quadro | Descartada neste ciclo |
| 3. Biblioteca de gráficos | Recharts ou similar | Pronto e rico, mas pesa no pacote, desenha com SVG e medidas que a captura do `html2canvas` nem sempre reproduz, e não segue as fontes e cores das famílias | Descartada |

## Objetivos

1. **Campo `chart` na tabela.** `{ type: 'comparison', headers, rows, chart: 'bar' | 'line' | 'donut' }`.
   Sem o campo, é a tabela de hoje. O normalizador passa a preservar `chart`
   quando o valor é um dos três e a tabela não é a variante de pares.
2. **Leitura dos dados.** A primeira coluna são as categorias (rótulos). Cada
   outra coluna é uma série: n colunas dão n−1 séries, no máximo 3. De 2 a 5
   categorias.
3. **Leitor de números, em código.** Converte a célula em valor e unidade:
   "R$ 1,2 mi", "40%", "1.299", "3x", "12 mil", "US$ 4.5M". Regras fechadas e
   testadas; na dúvida, não converte.
4. **Quando desenha gráfico.** Só se todas as células das séries forem
   convertidas sem dúvida, cada série tiver uma unidade só, nenhum valor for
   negativo e algum valor for maior que zero. Qualquer falha: desenha a tabela, com os mesmos dados. Nunca um
   gráfico parcial.
5. **Uma ou várias áreas.** As séries são agrupadas por unidade: cada unidade
   ganha um gráfico com escala própria, lado a lado, com legenda pelos
   cabeçalhos quando há mais de uma série no grupo. R$, R$ e % dão dois
   gráficos: as duas séries em R$ juntas e a de % sozinha. Com unidades todas
   diferentes, vale a regra "n colunas, n−1 gráficos".
6. **Tipos.**
   - **Barras:** verticais; valor escrito em cima de cada barra; categoria embaixo.
   - **Linha:** a partir de 3 categorias; pontos marcados e valor em cada ponto.
     Com 2 categorias, desenha barras.
   - **Rosca:** uma série só, de 2 a 5 partes; fatias proporcionais aos
     valores; legenda com categoria e valor. Com mais de uma série, desenha
     barras. Em %, só quando as partes somam 100 (±1); senão, barras: fatias
     de 40% e 30% com esses rótulos seriam uma proporção falsa.
7. **Gráfico honesto.** Barras e linhas partem do zero. Todo texto de valor é
   o texto original da célula, sem reformatar, arredondar ou somar. Sem eixo
   numérico com marcações inventadas, sem linha de tendência, sem total
   calculado.
8. **Estilo da família.** Cores, fios, fontes e painel vêm do estilo de
   evidência da família (o mesmo das métricas e da tabela). A primeira série
   usa o destaque; as outras, tons derivados com contraste conferido. Barras
   são blocos de cor (elementos comuns da página); linha e rosca são SVG
   inline, como os ícones.
9. **Edição no slide.** Rótulos de categoria e de valor são editáveis no
   gráfico, como as células da tabela. Mudou o valor, a barra se redesenha. Se
   o valor editado deixa de ser número, o quadro volta a mostrar a tabela, sem
   perder nada.
10. **Alternar tabela e gráfico.** No editor, com o quadro selecionado, um
    controle pequeno sobre o quadro: **Tabela**, **Barras**, **Linha**,
    **Rosca**. Opção que os dados não sustentam fica desabilitada, com o motivo.
11. **Geração.** O pedido de redação ganha a opção: a tabela pode levar
    `chart` quando a primeira coluna são categorias e as outras são números da
    mesma natureza (série no tempo → linha; comparação entre itens → barras;
    partes de um todo → rosca). O roteiro não muda: gráfico é uma tabela, e o
    roteiro já pede `comparison`.

    **Mudança de 02/12 (pedido do João: "o gráfico sair sozinho no roteiro").**
    No teste real do relatório das salas nenhum gráfico saiu: o roteiro do
    Livre escolheu métricas para a ocupação de cada sala em dois meses. Agora:
    - o roteiro do Livre manda o mesmo indicador em 2 a 5 categorias ou
      períodos para `block comparison` (métricas ficam para indicadores
      diferentes entre si); o roteiro dos estilos fixos não muda, porque não
      tem o campo `block`;
    - a redação, em todos os estilos, recebe a mesma regra e põe só o número
      com a unidade nas células de valor;
    - no código (`generatedTableChart` em `chart-data.js`, chamado na redação),
      tabela gerada sem `chart` cujas colunas de valor são todas números
      legíveis ganha barras, ou linha quando as categorias são 3 ou mais
      períodos. Coluna de anos sem unidade e qualquer dúvida de leitura ficam
      tabela. Não vale para projeto salvo nem para a conversa: a escolha
      "Tabela" da pessoa continua valendo.
    Reteste real (02/12, relatório das salas, 8 slides, Livre e Modular
    contemporâneo): os dois decks trouxeram a ocupação por sala como gráfico
    de barras.

## Não objetivos

- Carrossel adaptado de uma apresentação e estilos fixos do carrossel: continuam
  mostrando a tabela (o campo é ignorado). O Livre social ganhou o gráfico em
  03/12 (ver "Carrossel: Livre social" abaixo).
- Decks com a direção de arte antiga (`LegacyPresentationBlocks`): tabela.
- Mais de 5 categorias ou 3 séries; barras horizontais, empilhadas, área,
  dispersão; dois eixos; valores negativos (neste ciclo, caem para tabela).
- Converter sozinho as tabelas de projetos já salvos.
- Importar planilha ou colar dados de Excel.
- Animação.
- Gráfico no PPTX: é da frente 3, que lê o mesmo campo.

## Carrossel: Livre social (03/12)

Pedido de levar o gráfico ao modo carrossel. O Livre social é o único estilo
de carrossel com quadros (`presentationBlocks`), então é ali que vale:

- **Geração:** `withGeneratedTableCharts` (`chart-data.js`) aplica
  `generatedTableChart` aos cards logo depois de `normalizeSocialFreePlan`,
  em `generateReviewedCarousel`, com a mesma conferência dos números no
  material (`factualSource`). A troca vai em `blockConversions` do resultado.
  A revisão que devolve a tabela sem `chart` mantém o gráfico (`keepChart`).
- **Pedido:** o contrato do Livre social (`buildSocialFreePrompt`) descreve
  `chart` no bloco `comparison`, com números escritos no material e sem
  cálculo. Os estilos fixos do carrossel não mudam.
- **Desenho:** `allowChart` vale no card com `socialFreeDesign` nos formatos
  Feed, Quadrado e Stories (`SlideCardInner.jsx`), com o piso de 28 px do
  Livre social; o controle de formato aparece no mesmo card. A composição
  (`blockHeight`, `social-free-design.js`) reserva a altura do gráfico:
  legenda, valores, barras e três linhas de categoria.
- **Testes:** `tests/unit/carrossel-grafico-gerado.test.js` e
  `tests/e2e/carrossel-grafico-e-imagens.spec.js` (gráfico nos três formatos,
  PNG exportado e alternância no Feed).

## Antiobjetivos

- Gráfico com proporção errada. É o pior defeito possível aqui: um número mal
  lido ("1.299" como 1,299) desenha uma mentira. Por isso o leitor só aceita
  formatos sem dúvida e, na dúvida, o quadro fica tabela.
- Número, rótulo ou total que não está nas células.
- Perder dado ao alternar entre tabela e gráfico.
- Gráfico diferente na tela e no arquivo exportado.

## O que pode quebrar em projetos já salvos

- **Tabelas existentes:** não mudam. Sem `chart`, o desenho é o de hoje.
- **Aba antiga aberta durante o deploy:** o normalizador antigo descarta campo
  desconhecido. Um projeto novo com gráfico, aberto e salvo por uma aba antiga,
  volta a ser tabela. Os dados ficam; só o desenho se perde. Recarregar a aba
  resolve para as próximas edições.
- **Estilos fixos:** o pedido de redação muda para todos (uma opção a mais na
  descrição da tabela). O resumo conferido em teste é atualizado de propósito.
  Efeito esperado em gerações novas: algumas tabelas numéricas passam a vir
  como gráfico. Quem não quiser alterna para tabela no slide.
- **Servidor e MCP:** o MCP não lê nem grava quadros hoje
  ([content-patch.js:64](../../../api/lib/content-patch.js)); nada muda lá.

## Custo em chamadas de IA

- Nenhuma chamada nova.
- Pedido de redação: cerca de 300 caracteres a mais por lote (por volta de 90
  tokens de entrada).
- Alternar no editor e redesenhar: zero, é tudo em código.

## Restrições

- O quadro precisa caber na área de dados que a composição já reserva (mínimo
  de 50% da largura e 25% da altura,
  [presentation-quality.js:215](../../../src/utils/presentation-quality.js)).
  O gráfico se ajusta a essa área; não pede área nova.
- Piso de leitura: rótulos e valores no mesmo piso dos outros quadros (26 px
  na base de 1920), e contraste mínimo conferido como nos blocos atuais.
- A conferência de render trata o quadro pela caixa inteira
  ([presentation-quality.js:264](../../../src/utils/presentation-quality.js));
  o gráfico segue essa regra.
- Frente 1: a capacidade da tabela (linhas) vem da tabela única de capacidade.
  O gráfico exige de 2 a 5 linhas.
- Acessibilidade: o gráfico é uma figura com nome e uma descrição em texto com
  os mesmos dados da tabela, sem esconder as células editáveis; o controle de alternar funciona por teclado.

## Como provar que funciona

- **Unitário:**
  - leitor de números: tabela de casos em pt-BR, inglês e espanhol, com moeda,
    porcentagem, "mil", "mi", "bi", "k", "M", "x"; casos que **não** podem
    converter ("1.5" ao lado de "1.299", "cerca de 40", "–", vazio, negativo);
  - leitura do quadro: 2, 3 e 4 colunas; mesma unidade e unidades diferentes;
    queda para tabela em cada regra;
  - normalizador: preserva `chart` válido, tira `chart` desconhecido e `chart`
    na variante de pares;
  - desenho: altura de cada barra proporcional ao valor; zero na base; texto
    de valor idêntico ao da célula; linha com 2 categorias vira barras; rosca
    com 2 séries vira barras;
  - edição: valor trocado redesenha; valor não numérico mostra a tabela com o
    mesmo conteúdo.
- **Geração completa (e2e, `/api` simulado):** pitch de 10 slides com três
  tabelas numéricas marcadas (barras, linha, rosca). Conferir o documento
  salvo, o desenho na tela e, no PDF e no PNG exportados, que a área do
  gráfico tem as cores das séries (leitura de pixels), como os testes de
  exportação já fazem com fotos.
- **Conferência visual:** uma folha com as 10 famílias × 3 tipos (30 quadros)
  em 1920 × 1080, mais o caso de unidades diferentes (dois gráficos lado a
  lado), abertos em tamanho real. Tela e PDF lado a lado para um slide de cada
  tipo.
- **Não confirmado:** não testei se o `html2canvas` desenha arcos de SVG (a
  rosca) com a mesma fidelidade dos ícones. Se não desenhar, a rosca passa a
  ser feita com `conic-gradient`, que também precisa de teste, ou sai do
  primeiro ciclo. O plano começa por essa prova.

## Fica para quem constrói

- A paleta derivada para a segunda e a terceira série, por família.
- Onde exatamente o controle de alternar aparece sobre o quadro selecionado, e
  o comportamento no celular.
- O texto da descrição acessível do gráfico.

# Quadro escolhido pela quantidade de itens — desenho

Data: 01/12/2026 · Projeto: Moont (apresentações, modo Livre) · Situação: aprovado pelo João em 01/12/2026, com a opção A

Frente 1 de 5 (ordem aprovada em 01/12: 1, 5, 2, 3, 4).

## Intenção

O roteiro do modo Livre passa a dizer quantos itens a mensagem de cada slide
tem, e o código só aceita um quadro que comporte essa contagem. A escolha
errada é corrigida antes da redação, sem nova chamada de IA, em vez de ser
descoberta depois de três tentativas reprovadas.

Gatilho: o pitch ZEUS de 15 slides (01/12). O roteiro pediu `icons` para uma
mensagem com 5 itens; o quadro de ícones aceita de 2 a 4.

## O que existe hoje

- O roteiro v3 declara só o **tipo** do quadro por slide, em `design.block`.
  As chaves aceitas em `design` são `family`, `ground`, `photo`, `block`,
  `emphasis` e `icons` ([presentation-plan.js:38](../../../src/utils/presentation-plan.js)).
  Não há contagem.
- O pedido do roteiro só fala em limite para ícones ("icons com até 4 nomes")
  ([presentation-plan.js:109](../../../src/utils/presentation-plan.js)). Os
  limites dos outros quadros só aparecem na etapa de redação
  ([presentation-quality.js:172](../../../src/utils/presentation-quality.js)).
- Os limites vivem em quatro lugares que precisam concordar à mão: o
  normalizador ([presentation-quality.js:25](../../../src/utils/presentation-quality.js),
  linhas 25, 35, 43 e 60), a tabela do diagnóstico
  ([presentation-quality.js:71](../../../src/utils/presentation-quality.js)),
  o texto do pedido de redação (linhas 174 a 187) e o pedido do roteiro (linha 109 do
  `presentation-plan.js`). Valores: métricas 1 a 4, passos 2 a 5, ícones 2 a 4,
  tabela 2 a 4 colunas e 1 a 5 linhas (7 linhas na variante de pares do Livre).
- Quadro fora do limite é recusado inteiro pelo normalizador, que devolve `[]`
  ([presentation-quality.js:15](../../../src/utils/presentation-quality.js)), e a
  redação lança `presentation_blocks_invalid`
  ([editorial-review.js:377](../../../src/utils/editorial-review.js)).
- A correção de 01/12 (566e71f) age **depois** da falha: a nova tentativa recebe
  a regra que caiu ([editorial-review.js:1713](../../../src/utils/editorial-review.js))
  e, na terceira reprovação de um slide isolado, o slide segue sem quadro, com o
  texto do bloco nas notas ([editorial-review.js:1680](../../../src/utils/editorial-review.js)).
  O deck não trava mais, mas o slide perde o quadro e a geração gasta até duas
  chamadas extras.
- Depois da redação, o quadro desenhado é o que está escrito em
  `presentationBlocks`; proposta sem bloco escrito vira `none`
  ([free-design.js:357](../../../src/utils/free-design.js)).
- O roteiro só é validado na hora da geração
  ([presentation-planning.js:130](../../../src/utils/presentation-planning.js)).
  Projeto salvo não é revalidado ao abrir.

## Decisão do João

Quando a contagem não cabe no quadro pedido (caso ZEUS: 5 itens, ícones):

- **A. O código troca para um quadro que comporta**, sem nova chamada de IA e
  sem mexer em layout. **Escolhida.**
- B. Ícones passam a aceitar até 6, em duas linhas. Mantém o visual pedido, mas
  exige desenho e medição novos
  ([PresentationBlocks.jsx:370](../../../src/components/PresentationBlocks.jsx),
  [free-design.js:1245](../../../src/utils/free-design.js)) e conferência visual
  nas 10 famílias. Pode virar um ciclo posterior sem desfazer nada da A.

## Abordagens consideradas

| | Como funciona | Trade-off | Decisão |
| --- | --- | --- | --- |
| 1. Contagem no roteiro + ajuste em código | O roteiro declara `design.items`; o código confere contra uma tabela única de capacidade e troca o quadro incompatível antes da redação; a redação recebe a contagem exata | Uma chave a mais no contrato e cerca de 200 caracteres no pedido do roteiro Livre | **Escolhida** |
| 2. Só a rede de segurança na redação | Sem mexer no roteiro: quadro que voltar com itens demais é convertido em código | Zero custo de pedido, mas a direção de arte continua escolhendo o quadro às cegas e a conversão só cobre os casos sem perda | Entra como complemento da 1, não sozinha |
| 3. Aumentar os limites dos quadros | Ícones e passos passam a aceitar mais itens | Trabalho de render e risco visual em todas as famílias; não resolve a causa (escolha sem contagem) | Descartada neste ciclo (é a opção B acima) |

## Objetivos

1. **Tabela única de capacidade.** Uma constante exportada de
   `presentation-quality.js` com mínimo e máximo de itens por tipo de quadro. O
   normalizador, o diagnóstico e os dois pedidos (roteiro e redação) passam a ler
   dela. Nenhum limite muda de valor.
2. **`design.items` no roteiro v3.** Inteiro de 0 a 7: quantos itens paralelos
   a mensagem do slide tem (indicadores, etapas, pilares, linhas da tabela). `0`
   significa "sem lista" ou "não declarado" e não restringe nada. Campo
   opcional: roteiro sem ele continua válido.
3. **Ajuste em código, antes da redação.** Ao normalizar o roteiro, o quadro
   pedido é conferido contra a contagem. Se não couber, o código escolhe o
   primeiro quadro da fila que comporta:
   - ícones → passos → tabela → nenhum;
   - passos → tabela → nenhum;
   - métricas → tabela → nenhum;
   - a troca só vai para um quadro que comporta a contagem com a capacidade
     comum (tabela até 5 linhas); um quadro que já era tabela aceita até 7
     linhas no roteiro (a variante de pares só é conhecida depois da redação).
   - contagem abaixo do mínimo (ícones ou passos com 1 item) → nenhum.
   - citação e número grande não usam contagem.
   Com 6 ou 7 itens, ícones, passos e métricas caem para `none` e a lista fica
   no texto do slide. (Correção da revisão de 01/12: a versão anterior mandava
   esses casos para a tabela, que aceita só 5 linhas na redação e recriaria a falha.)
4. **Pedido do roteiro orienta a contagem.** O roteiro Livre recebe a regra em
   uma linha: declarar `items`, os intervalos que cada quadro comporta, e
   "mais de 5 itens: agrupe ou divida em duas posições".
5. **Pedido de redação recebe a contagem.** No Livre, quando `design.items` é
   maior que zero, o bloco traz esse número de itens ou linhas, sem passar do
   limite do tipo de bloco; o que passar vai para as notas.
6. **Rede de segurança na redação, só no Livre.** Se, mesmo assim, o bloco de
   ícones voltar com 5 itens, o código o converte em passos antes de recusar: cada item leva
   título e corpo, só o nome do ícone sai. É a única conversão sem perda e sem
   precisar inventar rótulo. Os outros excessos, e qualquer excesso nos estilos
   fixos, continuam no caminho de hoje (nova tentativa com a regra, depois slide
   sem quadro), coberto por `tests/unit/zeus-roteiro-e-bloco-icones.test.js`.
7. **Diagnóstico.** Cada troca fica registrada como `{ slideIndex, from, to,
   items }`, sem texto gerado. As do roteiro vão para
   `presentationQuality.planBlockFits` (hoje o diagnóstico do roteiro não é
   gravado no projeto); as da redação, em `presentationQuality.writingDiagnostics`.

## Não objetivos

- Estilos fixos (roteiro v2). O pedido do v2 é conferido byte a byte por teste
  ([teste8-planejamento-visual.test.js:79](../../../tests/unit/teste8-planejamento-visual.test.js));
  ele não muda. Nos estilos fixos o quadro é escolhido na redação, como hoje.
- Carrossel e Livre social. `normalizeProposedDesign` é compartilhado com o
  Livre social ([social-free-design.js:38](../../../src/utils/social-free-design.js))
  e **não** ganha a chave nova; a contagem é tratada no `presentation-plan.js`.
- Mudar qualquer limite de quadro, desenhar ícones em duas linhas, dividir um
  slide em dois por código.
- Exigir que a redação devolva exatamente a contagem declarada. Bloco válido
  com contagem diferente da declarada é aceito, como hoje.
- Mostrar a contagem na tela do roteiro.

## Antiobjetivos

- Criar motivo novo de falha: contagem ausente, inválida ou incoerente nunca
  reprova o roteiro; é corrigida para `0` ou ajusta o quadro.
- Perder item, número ou palavra numa conversão.
- Gastar chamada de IA a mais.
- Mudar o resultado de quem usa estilo fixo.

## O que pode quebrar em projetos já salvos

- **Roteiro salvo sem `items`:** continua válido; o campo é opcional e o
  roteiro salvo não é revalidado ao abrir.
- **Slide salvo:** `attachPresentationPlan` copia `design` para
  `slide.presentationPlan.design`
  ([presentation-plan.js:467](../../../src/utils/presentation-plan.js)); slides
  novos passam a levar `items`. Quem lê esse campo depois
  ([free-design.js:730](../../../src/utils/free-design.js)) reconstrói o objeto
  com chaves fixas e ignora a nova. Aba antiga aberta durante o deploy lê o
  projeto novo sem erro.
- **Schema e versão do roteiro não mudam** (`schemaVersion: 3`,
  `promptVersion: 'presentation-plan-v3'`). Subir a versão faria roteiros
  salvos virarem "versão desconhecida"
  ([presentation-plan.js:41](../../../src/utils/presentation-plan.js)).
- **Roteiro editável (outra sessão, branch `claude/roteiro-teto-tokens`):** a
  pessoa pode editar a mensagem de um slide e mudar a quantidade de itens. Ao
  integrar as duas frentes, slide com mensagem editada passa a `items: 0` (não
  declarado), para a contagem antiga não virar instrução errada na redação.
  Este ponto só existe depois que aquela branch entrar; fica como tarefa
  condicional no plano.

## Custo em chamadas de IA

- Nenhuma chamada nova.
- Pedido do roteiro Livre: cerca de 200 caracteres a mais (por volta de 60
  tokens de entrada por roteiro). A saída cresce um inteiro por slide.
- Economia esperada: o caso ZEUS gastou até duas tentativas extras de redação
  de um slide; com a contagem, a primeira tentativa já vem no quadro certo.

## Restrições

- O pedido do roteiro Livre tem orçamento conferido por teste: a diferença
  para o v2 precisa ficar abaixo de 6.000 caracteres e hoje está em 5.998
  ([modo-livre-roteiro-v3.test.js:111](../../../tests/unit/modo-livre-roteiro-v3.test.js));
  o total nas opções do Teste 8 não passa de 25.361
  ([teste8-planejamento-visual.test.js:71](../../../tests/unit/teste8-planejamento-visual.test.js)).
  **Decisão minha:** o teto do v3 sobe 300 caracteres, com o motivo escrito
  no teste. O do Teste 8 tem folga e não muda (medido na revisão de 01/12). Tentar encaixar a regra cortando texto já aprovado do pedido seria
  mexer no que não foi pedido.
- O pedido de redação dos estilos fixos tem resumo conferido por teste
  ([modo-livre-fase3.test.js:108](../../../tests/unit/modo-livre-fase3.test.js));
  só o trecho do Livre muda.
- `validSlideDesign` recusa chave desconhecida
  ([presentation-plan.js:284](../../../src/utils/presentation-plan.js)); `items`
  entra em `DESIGN_KEYS` e é normalizado antes da validação.

## Como provar que funciona

- **Unitário:**
  - tabela de capacidade: cada tipo aceita o mínimo e o máximo e recusa um a
    mais e um a menos; o normalizador e o diagnóstico dão o mesmo veredito de hoje para os mesmos casos;
  - ajuste: `icons` com 5 vira `steps`; `metrics` com 5 vira `comparison`;
    `steps` com 6 vira `comparison`; `icons` com 1 vira `none`; `items` ausente,
    negativo, texto ou 99 vira `0` e não muda o quadro;
  - roteiro com e sem `items` passa na validação; `items` não aparece em roteiro v2;
  - rede de segurança: redação devolve ícones com 5 itens → slide aceito com
    passos de 5 itens, mesmos títulos e corpos, **uma** chamada de IA, diagnóstico com a troca;
  - resumos dos pedidos fixos (v2 e redação comum) idênticos aos de hoje.
- **Geração completa (e2e, `/api` simulado):** no molde de
  `tests/e2e/modo-livre-geracao-real.spec.js`, um deck de 15 slides cujo
  roteiro simulado pede ícones com `items: 5` em um slide. Esperado: 15 slides
  no projeto, o slide com quadro de passos de 5 itens, nenhuma tentativa extra
  de redação, nenhum `block_dropped` no diagnóstico.
- **Conferência visual:** captura do slide convertido em 1920 × 1080, aberta em
  tamanho real: 5 passos legíveis, sem corte e sem sobreposição com o título.
- **Não confirmado:** não li o roteiro real do ZEUS (está em `presentationQuality`
  no Supabase). O teste usa um roteiro sintético com a mesma forma; reproduzir
  com o roteiro real é opcional e depende de acesso ao projeto.

## Fica para quem constrói

- Nome final da constante e das funções (sugestão: `PRESENTATION_BLOCK_CAPACITY`,
  `blockFitsItems`, `fitBlockToItems`).
- Texto exato da linha nova nos dois pedidos, dentro do orçamento.
- Se a troca de quadro também deve aparecer em alguma tela de diagnóstico. Não
  confirmei se o console admin mostra `presentationQuality`; conferir antes.

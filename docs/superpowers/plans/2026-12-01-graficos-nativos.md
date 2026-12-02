# Gráficos nativos — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma tabela numérica de apresentação pode ser mostrada como gráfico de barras, linha ou rosca, desenhado pelo Moont a partir das mesmas células, editável e igual na tela e no arquivo exportado.

**Architecture:** O gráfico é uma forma de desenhar o bloco `comparison`: o bloco ganha o campo `chart`. Um módulo puro (`chart-data.js`) lê as células e decide se há gráfico; um componente (`PresentationChart.jsx`) desenha com blocos de cor (barras) e SVG inline (linha e rosca), usando o estilo de evidência da família. Qualquer dúvida na leitura dos números devolve a tabela.

**Tech Stack:** Vite + React 18, JavaScript (sem TypeScript), Vitest, Playwright (`/api` simulado), `html2canvas` (já no projeto). Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-01-graficos-nativos-design.md`

**Depende de:** frente 1 (`PRESENTATION_BLOCK_CAPACITY`, plano `2026-12-01-quadro-por-contagem.md`) já no branch.

## Global Constraints

- Rodar comandos de dentro do worktree da execução (repo aninhado). Nunca `git push` sem pedido do João.
- Nenhuma dependência nova em `package.json`.
- Gráfico honesto: barras e linhas partem do zero; todo texto de valor é o texto original da célula; sem eixo com marcações, sem linha de tendência, sem total calculado.
- Na dúvida, tabela: célula que não converte, unidade misturada numa série, valor negativo ou separador ambíguo fazem o quadro inteiro desenhar a tabela. Nunca gráfico parcial.
- Limites: 2 a 5 categorias, 1 a 3 séries. Linha a partir de 3 categorias; rosca só com 1 série e, em %, só quando as partes somam 100.
- Uma escala por unidade: séries de unidades diferentes nunca dividem o mesmo eixo.
- Testes unitários são `*.test.js` em ambiente `node` (`vitest.config.js`), com `renderToStaticMarkup` para componentes; não há `@testing-library` nem jsdom. Interação vai para o e2e.
- Tabela sem `chart` desenha exatamente como hoje. Variante `pairs` nunca tem gráfico.
- Só apresentação com direção de arte v2. Carrossel, Livre social e `LegacyPresentationBlocks` desenham a tabela.
- O pedido do **roteiro** não muda (gráfico é `comparison`). O pedido de **redação** muda para todos os estilos; o resumo conferido em `tests/unit/modo-livre-fase3.test.js:108` é atualizado de propósito, com comentário.
- Piso de leitura de 26 px (base 1920) em rótulos e valores; contraste conferido como nos outros quadros.
- Texto de interface em português do Brasil, sem travessão. Nada de globais fora da lista de `scripts/check-undefined.mjs`.
- `npm test`, `npm run check:a11y` e `npm run build` verdes antes de cada commit de tarefa.

## Review Focus

1. "1.299" numa coluna com "850" e "2.100": lido como 1299; ao lado de "1.5", a coluna fica tabela (ambíguo), nunca 1,299 (Task 2).
2. Coluna com "R$ 1,2 mi" e "R$ 800 mil": a barra de 1,2 mi é 1,5 vez a de 800 mil (Task 2 e Task 4).
3. Valor zero em uma categoria: barra sem altura, rótulo "0" visível, sem erro; todos os valores zero ou rosca com soma zero viram tabela; rosca em % que não soma 100 vira barras (Task 2 e Task 4).
4. Pessoa edita um valor para "a definir": o quadro mostra a tabela com tudo o que estava nas células, e volta ao gráfico quando o valor volta a ser número (Task 3 e e2e da Task 6).
5. Rótulo de categoria longo ("Assinaturas corporativas anuais") em 5 barras: quebra em linhas dentro da coluna, sem cobrir a barra vizinha nem sair da área (Task 4 e Task 6).

---

### Task 1: Prova de que a exportação desenha SVG de linha e de arco

Decide se a rosca entra neste ciclo. É teste descartável de capacidade, não código de produto.

**Files:**
- Create: `tests/e2e/chart-svg-export-proof.spec.js`

- [ ] **Step 0: Dependências no worktree.** O worktree não tem `node_modules`. Criar o link: `ln -s ../../viral-carrossel/node_modules node_modules` (a partir da raiz do worktree; confere com `ls node_modules/html2canvas/dist/html2canvas.min.js`). O link não entra em commit.
- [ ] **Step 1: Write the test.** Página em branco (`page.setContent`) com um `<div>` de 600 × 300 contendo dois SVG inline sem `<text>` (o html2canvas desenha o SVG como imagem; texto dentro dele depende de fonte) e com 8 px de folga no `viewBox`: uma `polyline` de traço `#D4380D` com 4 px e uma rosca feita de `path` com arcos (`A`), fatias `#D4380D` e `#1F6FEB`. Carregar o script por caminho resolvido (`createRequire(import.meta.url).resolve('html2canvas/dist/html2canvas.min.js')` em `page.addScriptTag({ path })`), capturar com `html2canvas(el, { scale: 3 })` (a escala da exportação real, `src/hooks/useExport.js:421`) e ler os pixels do canvas:
  - um ponto sobre a linha tem a cor do traço (tolerância de 12 por canal);
  - um ponto no meio de cada fatia tem a cor da fatia; o centro da rosca é transparente ou da cor do fundo.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/chart-svg-export-proof.spec.js --reporter=line`.
- [ ] **Step 3: Decidir e registrar no topo do arquivo, em comentário:**
  - linha e arco passam → o plano segue como está;
  - arco falha → a rosca passa a ser desenhada com um `div` de `conic-gradient` e furo central; repetir a prova com esse elemento. Se também falhar, a rosca sai do ciclo: `CHART_KINDS` fica `['bar', 'line']` em todas as tarefas seguintes e o relatório final diz isso;
  - linha falha → parar e reportar ao João (o desenho inteiro depende de SVG na captura).
- [ ] **Step 4: Commit**

```bash
git add tests/e2e/chart-svg-export-proof.spec.js
git commit -m "test: prova de captura de SVG de linha e arco pela exportação"
```

---

### Task 2: Leitura dos dados do gráfico

**Files:**
- Create: `src/utils/chart-data.js`
- Test: `tests/unit/chart-data.test.js`

**Interfaces:**
- Consumes: `PRESENTATION_BLOCK_CAPACITY` da frente 1 (`src/utils/presentation-quality.js`).
- Produces:
  - `CHART_KINDS = Object.freeze(['bar', 'line', 'donut'])`
  - `CHART_LIMITS = Object.freeze({ minRows: 2, maxRows: PRESENTATION_BLOCK_CAPACITY.comparison.max, maxSeries: 3, lineMinRows: 3 })`
  - `parseChartNumber(text, { decimal = ',', lang = 'pt-BR' } = {}) → { value: number, unit: string } | null`
    - antes de ler: troca espaço não separável (U+00A0, U+202F) por espaço comum e apara;
    - a célula inteira precisa casar (expressão ancorada `^…$`): moeda opcional na frente (`R$`, `US$`, `$`, `€`, `£`, com ou sem espaço), sinal opcional, número, multiplicador opcional, sufixo opcional. Qualquer sobra faz devolver `null` ("10 a 20", "cerca de 40", "%40", "12/2026", "–", vazio, dois números);
    - multiplicador, com fronteira de palavra e o mais longo primeiro: `mil`, `milhão`, `milhões`, `bi`, `bilhão`, `bilhões` e, só em português e espanhol, `mi`; `k` e `K` (mil); `MM` (milhão); `M` e `B` só em maiúscula e só com `lang` inglês. `M` sozinho em português ou espanhol devolve `null` (no mercado brasileiro pode ser mil ou milhão);
    - sufixo: `%` (com ou sem espaço antes), `x`, `pp`, ou até 2 palavras só de letras (`pessoas`, `horas por mês`: até 3 palavras quando a do meio é preposição);
    - `unit` = moeda, ou sufixo em minúsculas, ou `''`;
    - separadores, nesta ordem:
      1. vírgula e ponto na mesma célula: o último é o decimal;
      2. o mesmo separador repetido, sempre seguido de grupos de exatamente 3 dígitos (`1.000.000`): é milhar;
      3. um separador, uma vez, seguido de 1 ou 2 dígitos: é decimal;
      4. um separador, uma vez, seguido de exatamente 3 dígitos: milhar se for **diferente** de `decimal`; se for igual a `decimal`, devolve `null` (ambíguo: "1.299" numa coluna de decimais em ponto pode ser 1,299 ou 1299);
      5. qualquer outro padrão: `null`;
    - sinal `-`, `−` ou parênteses: valor negativo.
  - `chartDecimalMark(cells, lang) → ',' | '.' | null`: cada célula vota.
    - vírgula e ponto juntos: vota no último;
    - o mesmo separador repetido em grupos de 3: vota no **outro** como decimal;
    - um separador seguido de 1 ou 2 dígitos: vota nele;
    - um separador seguido de exatamente 3 dígitos, ou sem separador: não vota.
    Todos os votos iguais → esse; votos em conflito → `null`; nenhum voto → `','` para `pt` e `es`, `'.'` para `en`.
  - `chartModel(block, { lang = 'pt-BR' } = {}) →`
    `{ ok: true, kind: 'bar' | 'line' | 'donut', categories: string[], series: [{ name: string, unit: string, values: number[], labels: string[] }], groups: number[][] }`
    ou `{ ok: false, reason }`, com `reason` em `'not_table' | 'pairs' | 'no_chart' | 'rows' | 'series' | 'not_numeric' | 'ambiguous' | 'mixed_unit' | 'negative' | 'zero_total'`, conferidos nesta ordem.
    - `labels` são os textos originais das células; `name` é o cabeçalho da coluna;
    - `kind`: o pedido em `block.chart`, com estas quedas: `line` com menos de 3 linhas → `bar`; `donut` com mais de 1 série → `bar`; `donut` com unidade `%` cuja soma não está entre 99 e 101 → `bar`;
    - qualquer tipo com todos os valores iguais a zero → `ok: false, reason: 'zero_total'`;
    - `groups`: índices das séries agrupados por unidade, na ordem em que aparecem (`[['R$','R$','%']]` → `[[0, 1], [2]]`). Cada grupo é um gráfico com escala própria.
  - `chartOptionState(block, kind, { lang }) → { enabled: boolean, reason: string }`, para o controle de alternar: `kind === 'table'` sempre habilitado; senão `const model = chartModel({ ...block, chart: kind }, { lang })` e `enabled = model.ok && model.kind === kind`; `reason` é o texto da tabela abaixo (para `kind` que caiu para barras, o texto da queda).
  - `blockWithChart(block, kind) → block`: `kind === 'table'` remove `chart`; senão grava `chart: kind`. Células nunca mudam.

**Textos de motivo (copiar):**

| motivo | texto |
| --- | --- |
| `not_table`, `pairs` | `Este quadro não vira gráfico.` |
| `rows` | `O gráfico precisa de 2 a 5 linhas.` |
| `series` | `O gráfico aceita até 3 colunas de valores.` |
| `not_numeric`, `ambiguous` | `Todas as células de valor precisam ser números.` |
| `mixed_unit` | `Cada coluna precisa ter uma unidade só.` |
| `negative` | `Valores negativos ficam melhor na tabela.` |
| `zero_total` | `O gráfico precisa de algum valor acima de zero.` |
| linha com menos de 3 | `A linha precisa de 3 pontos ou mais.` |
| rosca com mais de 1 série | `A rosca mostra uma coluna de valores só.` |
| rosca em % que não soma 100 | `As partes não somam 100%.` |

- [ ] **Step 1: Write the failing tests** em `tests/unit/chart-data.test.js`:

```js
it.each([
  ['R$ 1,2 mi', 1200000, 'R$'], ['R$1,2mi', 1200000, 'R$'], ['R$ 1,2 mi', 1200000, 'R$'], ['R$ 800 mil', 800000, 'R$'],
  ['40%', 40, '%'], ['40 %', 40, '%'], ['1.299', 1299, ''], ['1.299,90', 1299.9, ''], ['1.000.000', 1000000, ''],
  ['12 mil', 12000, ''], ['12K', 12000, ''], ['3x', 3, 'x'], ['2,5 bi', 2500000000, ''], ['40 mil pessoas', 40000, 'pessoas'], ['0', 0, ''], ['36 horas', 36, 'horas'],
])('lê %s', (text, value, unit) => { expect(parseChartNumber(text)).toEqual({ value, unit }); });

it('lê formato em inglês com decimal em ponto', () => {
  expect(parseChartNumber('US$ 4.5M', { decimal: '.', lang: 'en' })).toEqual({ value: 4500000, unit: 'US$' });
  expect(parseChartNumber('1,299', { decimal: '.', lang: 'en' })).toEqual({ value: 1299, unit: '' });
});

it.each(['cerca de 40', '–', '', 'n/d', '10 a 20', 'a definir', '12/2026', '%40', '4M'])('não lê %j em português', text => { expect(parseChartNumber(text)).toBeNull(); });

it('separador igual ao decimal seguido de 3 dígitos é ambíguo', () => {
  expect(parseChartNumber('1.299', { decimal: '.' })).toBeNull();
  expect(parseChartNumber('1,299', { decimal: ',' })).toBeNull();
});

it('decide o separador decimal pelos votos das células', () => {
  expect(chartDecimalMark(['1.299', '850', '2.100'], 'pt-BR')).toBe(',');
  expect(chartDecimalMark(['1.5', '2.25'], 'pt-BR')).toBe('.');
  expect(chartDecimalMark(['1,5', '2.25'], 'pt-BR')).toBeNull();
  expect(chartDecimalMark(['1,299'], 'en')).toBe('.');
  expect(chartDecimalMark(['1.000.000', '500.000'], 'pt-BR')).toBe(',');
});

const table = (rows, headers = ['Ano', 'Receita'], chart = 'bar') => ({ type: 'comparison', headers, rows, chart });

it('monta o modelo com rótulos originais e proporção certa', () => {
  const model = chartModel(table([['2024', 'R$ 800 mil'], ['2025', 'R$ 1,2 mi']]));
  expect(model).toMatchObject({ ok: true, kind: 'bar', categories: ['2024', '2025'], groups: [[0]] });
  expect(model.series[0]).toEqual({ name: 'Receita', unit: 'R$', values: [800000, 1200000], labels: ['R$ 800 mil', 'R$ 1,2 mi'] });
  expect(chartModel(table([['A', '1.000.000'], ['B', '500.000']])).series[0].values).toEqual([1000000, 500000]);
});

it('n colunas dão n−1 séries; uma escala por unidade', () => {
  expect(chartModel(table([['2024', 'R$ 1 mi', '12%'], ['2025', 'R$ 2 mi', '18%']], ['Ano', 'Receita', 'Margem'])).groups).toEqual([[0], [1]]);
  expect(chartModel(table([['A', '10', '20'], ['B', '15', '5']], ['Item', 'Antes', 'Depois'])).groups).toEqual([[0, 1]]);
  expect(chartModel(table([['2024', 'R$ 1 mi', 'R$ 2 mi', '12%'], ['2025', 'R$ 2 mi', 'R$ 3 mi', '18%']], ['Ano', 'Receita', 'Custo', 'Margem'])).groups).toEqual([[0, 1], [2]]);
});

it.each([
  [table([['2024', 'a definir'], ['2025', '10']]), 'not_numeric'],
  [table([['2024', 'R$ 10'], ['2025', '10%']]), 'mixed_unit'],
  [table([['2024', '-5'], ['2025', '10']]), 'negative'],
  [table([['2024', '10']]), 'rows'],
  [table([['A', '1,5'], ['B', '2.25']]), 'ambiguous'],
  [table([['A', '1.5'], ['B', '1.299']]), 'ambiguous'],
  [table([['A', '0'], ['B', '0']], ['Item', 'Parte'], 'donut'), 'zero_total'],
  [table([['A', '0'], ['B', '0']]), 'zero_total'],
  [{ ...table([['Brasileira', 'sem ser caricata.'], ['Sofisticada', 'sem ser pretensiosa.'], ['Viva', 'sem ser barulhenta.']]), variant: 'pairs' }, 'pairs'],
  [{ type: 'comparison', headers: ['A', 'B'], rows: [['x', '1'], ['y', '2']] }, 'no_chart'],
])('cai para tabela: %#', (block, reason) => { expect(chartModel(block)).toEqual({ ok: false, reason }); });

it('quedas de tipo: linha curta, rosca com duas séries e rosca em % que não soma 100 viram barras', () => {
  expect(chartModel(table([['2024', '1'], ['2025', '2']], ['Ano', 'Clientes'], 'line')).kind).toBe('bar');
  expect(chartModel(table([['A', '1', '2'], ['B', '2', '3']], ['Item', 'X', 'Y'], 'donut')).kind).toBe('bar');
  expect(chartModel(table([['A', '40%'], ['B', '30%']], ['Item', 'Parte'], 'donut')).kind).toBe('bar');
  expect(chartModel(table([['A', '60%'], ['B', '40%']], ['Item', 'Parte'], 'donut')).kind).toBe('donut');
});

it('estado das opções e troca de formato', () => {
  const plain = { type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2024', '1'], ['2025', '2']] };
  expect(chartOptionState(plain, 'bar')).toEqual({ enabled: true, reason: '' });
  expect(chartOptionState(plain, 'line')).toEqual({ enabled: false, reason: 'A linha precisa de 3 pontos ou mais.' });
  expect(chartOptionState(plain, 'table').enabled).toBe(true);
  expect(blockWithChart(plain, 'bar')).toEqual({ ...plain, chart: 'bar' });
  expect(blockWithChart({ ...plain, chart: 'bar' }, 'table')).toEqual(plain);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/chart-data.test.js`. Expected: FAIL, módulo não existe.
- [ ] **Step 3: Implementar** `src/utils/chart-data.js`. Funções puras.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/utils/chart-data.js tests/unit/chart-data.test.js
git commit -m "feat: leitura de números e modelo do gráfico a partir da tabela"
```

---

### Task 3: Campo `chart` no contrato, nos pedidos e nos reparos

**Files:**
- Modify: `src/utils/presentation-quality.js` (`normalizePresentationBlocks`, 19 a 33; `presentationBlockTextForNotes`, 122 a 137; `buildPresentationBlocksPrompt`, linha da comparação, 174)
- Modify: `src/utils/editorial-review.js` (`presentationReviewBlockContract`, 37; aplicação do patch de revisão, 1025 a 1028; `blockText`, perto da 549)
- Modify: `src/utils/presentation-render-review.js` (normalização do patch do reparo de render, 172 a 175; pedido, 138)
- Modify: `tests/unit/modo-livre-fase3.test.js:108` (resumo esperado)
- Test: `tests/unit/chart-contrato.test.js`

**Interfaces:**
- Consumes: `CHART_KINDS` de Task 2.
- Produces:
  - `normalizePresentationBlocks`: em `comparison` que não é `pairs`, preserva `chart` quando está em `CHART_KINDS`; qualquer outro valor é descartado e o bloco continua válido como tabela.
  - `keepChart(before, after) → after` (exportado de `presentation-quality.js`): se `before` e `after` são `comparison` sem `pairs`, `before.chart` existe e `after` não traz `chart`, devolve `after` com o `chart` de `before`. Usado em todo caminho que troca um quadro por outro vindo da IA: revisão editorial (`editorial-review.js:1025`) e reparo de render (`presentation-render-review.js:172`).
  - `presentationBlockTextForNotes` e `blockText` (`editorial-review.js`, perto da 549) ignoram a chave `chart`, como já ignoram `type`, `icon` e `variant`: "bar" não vai para as notas nem conta como texto repetido.

**Textos dos pedidos (copiar).** Na linha da comparação de `buildPresentationBlocksPrompt` (todos os estilos), depois de "cabeçalho até 80.":

```
 Quando a primeira coluna são categorias e as outras trazem só números da mesma natureza, em 2 a 5 linhas, acrescente "chart": "bar" (comparação entre itens), "line" (evolução no tempo, 3 ou mais pontos) ou "donut" (partes de um todo, uma coluna de valores). Os números ficam nas células como estão no material. Sem "chart", é tabela.
```

Em `presentationReviewBlockContract` e no pedido do reparo de render (`presentation-render-review.js:138`), na descrição de `comparison`: `; preserve "chart" quando existir`.

- [ ] **Step 1: Write the failing tests:**

```js
const base = { type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2024', 'R$ 1 mi'], ['2025', 'R$ 2 mi']] };

it('o normalizador preserva chart válido e tira o resto', () => {
  expect(normalizePresentationBlocks([{ ...base, chart: 'line' }])[0].chart).toBe('line');
  expect(normalizePresentationBlocks([{ ...base, chart: 'pie' }])[0]).toEqual(base);
  expect(normalizePresentationBlocks([base])[0]).toEqual(base);
  expect(normalizePresentationBlocks([{ ...base, chart: 'bar', rows: [['2024', 'a definir'], ['2025', 'R$ 2 mi']] }])[0].chart).toBe('bar');
  const pairs = { type: 'comparison', variant: 'pairs', headers: ['Traço', 'Sem ser'], rows: [['Viva', 'sem ser barulhenta.']], chart: 'bar' };
  expect(normalizePresentationBlocks([pairs])[0].chart).toBeUndefined();
});
it('keepChart devolve o gráfico que a IA esqueceu', () => {
  expect(keepChart({ ...base, chart: 'bar' }, { ...base, rows: [['2024', 'R$ 3 mi'], ['2025', 'R$ 2 mi']] }).chart).toBe('bar');
  expect(keepChart({ ...base, chart: 'bar' }, { ...base, chart: 'line' }).chart).toBe('line');
  expect(keepChart(base, base)).toEqual(base);
});
it('chart não vira texto de notas', () => {
  expect(presentationBlockTextForNotes([{ ...base, chart: 'bar' }])).not.toMatch(/\bbar\b/);
});
it('os pedidos explicam o gráfico', () => {
  expect(buildPresentationBlocksPrompt()).toContain('"chart": "bar"');
  expect(buildPresentationBlocksPrompt({ free: true })).toContain('"chart": "bar"');
});
```

  Mais dois testes de caminho, no molde de `tests/unit/presentation-generation.test.js` e dos testes do reparo de render (localizar com `git grep -ln "repairRenderedPresentation" tests/unit`): a redação devolve `comparison` com `chart: 'bar'`; a revisão (num teste) e o reparo de render (no outro) devolvem o mesmo bloco com células novas e sem `chart`; o resultado final mantém `chart: 'bar'` e as células novas.

- [ ] **Step 2: Run** `npx vitest run tests/unit/chart-contrato.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar** conforme Interfaces e textos.
- [ ] **Step 4: Atualizar o resumo** em `tests/unit/modo-livre-fase3.test.js:108`: rodar o teste, copiar o novo valor de 16 caracteres para o lugar de `dcbe58805e94baab` e deixar o comentário `// 01/12: opção de gráfico na tabela (frente gráficos nativos)`.
- [ ] **Step 5: Run** `npx vitest run tests/unit/chart-contrato.test.js tests/unit/modo-livre-fase3.test.js tests/unit/presentation-quality.test.js tests/unit/presentation-generation.test.js tests/unit/zeus-roteiro-e-bloco-icones.test.js tests/unit/teste8-planejamento-visual.test.js`. Expected: PASS; os resumos do pedido do **roteiro** continuam iguais.
- [ ] **Step 6: Commit**

```bash
git add src/utils/presentation-quality.js src/utils/editorial-review.js src/utils/presentation-render-review.js tests/unit/chart-contrato.test.js tests/unit/modo-livre-fase3.test.js
git commit -m "feat: tabela numérica pode pedir gráfico (campo chart), preservado nos reparos"
```

---

### Task 4: Desenho do gráfico

**Files:**
- Create: `src/components/PresentationChart.jsx`
- Modify: `src/components/PresentationBlocks.jsx` (ramo `comparison`, 311 a 338; assinatura, 216)
- Modify: `src/components/card/SlideCardInner.jsx` (`ClassicCanvasInner`, 799 a 1477; chamada de `PresentationBlocks`, 1326)
- Test: `tests/unit/chart-render.test.js`

**Interfaces:**
- Consumes: `chartModel` de Task 2; resultado da Task 1 (rosca em SVG, em `conic-gradient` ou fora).
- Produces:
  - `<PresentationChart model block unit zonePx st panelInk strongInk accentInk metricDetail fontFamily numberFont readable cell />`: desenha `model` dentro da área do quadro. `cell(value, path, label, style, attrs)` é a mesma função de célula editável de `PresentationBlocks`, para os rótulos de categoria (`['rows', i, 0]`) e de valor (`['rows', i, coluna]`) e para a legenda (`['headers', coluna]`). Todo texto é HTML (célula), nunca `<text>` de SVG.
  - `PresentationBlocks` ganha as props `allowChart = false` e `lang = 'pt-BR'`. Com `allowChart`, bloco `comparison` e `chartModel(block, { lang }).ok` → desenha `PresentationChart`; senão, a tabela de hoje.
  - Em `ClassicCanvasInner`, `allowChart={fmt === 'apresentacao' && !slide.socialFreeDesign}` (não `presentationMode`, que também vale para carrossel adaptado de apresentação) e `lang={useContext(ContentLabelLanguageContext)}` (`src/utils/content-label-language.js:14`).
  - Acessibilidade: raiz com `role="figure"`, `aria-label` no formato `Gráfico de barras: Receita.` (`Gráfico de linha`, `Gráfico de rosca`) e uma lista visualmente oculta com os dados (`2024, R$ 800 mil; 2025, R$ 1,2 mi.`) ligada por `aria-describedby`. As células editáveis continuam acessíveis.
  - Marcação para teste e auditoria: raiz com `data-vc-chart="bar|line|donut"` e os mesmos `data-vc-quality-zone="evidence"` e `data-vc-evidence-surface` do quadro; cada barra `data-vc-chart-bar` com `data-series` e `data-index`; cada grupo `data-vc-chart-group`.
  - Geometria: um gráfico por item de `model.groups`, lado a lado com 28 px de intervalo (base 1920), cada um com a própria escala. Em cada um: legenda em cima (quando o grupo tem mais de uma série), valores, barras ou linha, categorias embaixo. Altura da barra = `valor / maior valor do grupo` da altura útil; zero = barra sem altura.
  - Cores: série 1 `accentInk`; séries 2 e 3 por mistura sólida do destaque com a superfície (70% e 45%), cada uma com 3:1 contra a superfície. Se não chegar a 3:1, usa a tinta do texto. Se duas séries do mesmo grupo ficarem com a mesma cor, o grupo é dividido em um gráfico por série. A mistura é uma função local (a `mixSolid` de `PresentationBlocks.jsx:198` não é exportada e devolve a superfície quando o destaque não é `#rrggbb`).

- [ ] **Step 1: Write the failing tests** em `tests/unit/chart-render.test.js`, no molde de `tests/unit/modo-livre-fase3.test.js:126` (`React.createElement` + `renderToStaticMarkup`, com `RECT` e `FRAME`; o Vitest roda em `node` e só lê `*.test.js`):
  - `chart: 'bar'`, 2 categorias "R$ 800 mil" e "R$ 1,2 mi": há `data-vc-chart="bar"`; duas barras; a razão das alturas (lidas do `style` de cada `data-vc-chart-bar`) é 1,5 (tolerância 0,01); os textos "R$ 800 mil" e "R$ 1,2 mi" aparecem idênticos; não existe `<table`;
  - valor zero numa categoria: barra com altura 0 e o rótulo "0" presente;
  - duas séries de mesma unidade: um `data-vc-chart-group`, legenda com os dois cabeçalhos;
  - R$, R$ e %: dois `data-vc-chart-group`;
  - `chart: 'line'` com 4 categorias: um `polyline` (ou `path`) com 4 pontos e 4 rótulos de valor; nenhum `<text`;
  - `chart: 'donut'`: uma fatia por categoria; legenda com categoria e valor;
  - célula não numérica, `allowChart` falso, ou sem `chart`: a saída é igual, caractere por caractere, à de um bloco sem o campo;
  - `role="figure"`, o `aria-label` e a lista de dados no formato definido;
  - nenhum tamanho de fonte abaixo de 26 px na base 1920 (mesma verificação que `modo-livre-fase3.test.js` faz para os outros quadros);
  - rótulo de categoria com 31 caracteres em 5 barras: o elemento do rótulo tem `max-width` igual à coluna e `white-space: normal`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/chart-render.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar** `PresentationChart.jsx` e a ligação em `PresentationBlocks.jsx` e `SlideCardInner.jsx`. Barras como `div` com `backgroundColor` sólido (sem gradiente nem sombra); linha e rosca conforme a decisão da Task 1, com folga no `viewBox` para pontos no topo e no zero.
- [ ] **Step 4: Run** `npx vitest run tests/unit/chart-render.test.js tests/unit/modo-livre-fase3.test.js tests/unit/social-free-blocks-render.test.js`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/components/PresentationChart.jsx src/components/PresentationBlocks.jsx src/components/card/SlideCardInner.jsx tests/unit/chart-render.test.js
git commit -m "feat: gráfico de barras, linha e rosca desenhado a partir da tabela"
```

---

### Task 5: Editar e alternar no slide

**Files:**
- Modify: `src/components/PresentationBlocks.jsx` (controle de alternar, irmão do quadro)
- Test: `tests/unit/chart-alternar.test.js`

**Interfaces:**
- Consumes: `chartOptionState`, `blockWithChart` de Task 2; `commitBlock` de `PresentationBlocks`.
- Produces: com `editable`, `allowChart` e bloco `comparison` que não é `pairs`, um grupo `role="group"` `aria-label="Formato do quadro"` com quatro botões: `Tabela`, `Barras`, `Linha`, `Rosca`. `aria-pressed` marca o que está **desenhado** (`Tabela` quando o quadro caiu para tabela, inclusive com `chart` gravado). Clicar chama `onChange` com `[blockWithChart(block, kind)]`. Botão sem sustentação fica `disabled` com `title` igual ao motivo de `chartOptionState`. O grupo não existe com `forExport`.
  - Posição: o grupo é renderizado **fora** da `div` do quadro (que tem `overflow: hidden` e cortaria o controle), como irmão, posicionado logo acima da área (`top` = topo da área menos a altura do grupo, dentro do slide). Estilos inline com as variáveis CSS do editor (não há folha de estilo do editor em `src/styles`).
  - Visível quando o quadro tem foco ou o ponteiro está sobre ele; no toque, depois de um toque no quadro.

- [ ] **Step 1: Write the failing tests** em `tests/unit/chart-alternar.test.js` (`renderToStaticMarkup`):
  - tabela numérica de 4 linhas: os quatro botões; `Tabela` com `aria-pressed="true"` sem `chart`; com `chart: 'bar'`, `Barras` com `aria-pressed="true"`;
  - tabela de 2 linhas: `Linha` com `disabled` e `title="A linha precisa de 3 pontos ou mais."`;
  - tabela com célula "a definir" e `chart: 'bar'`: `Tabela` pressionado; `Barras`, `Linha` e `Rosca` com `disabled` e "Todas as células de valor precisam ser números.";
  - `forExport`: nenhum botão;
  - o grupo não está dentro do elemento com `data-vc-quality-zone="evidence"`.
  As interações (clique, `Tab`, `Enter`, editar um valor para "a definir" e voltar) ficam no e2e da Task 6.
- [ ] **Step 2: Run** `npx vitest run tests/unit/chart-alternar.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Run** `npx vitest run tests/unit/chart-alternar.test.js tests/unit/chart-render.test.js && npm run check:a11y`. Expected: PASS, e a saída de `check:a11y` não lista `PresentationBlocks.jsx` nem `PresentationChart.jsx` (o script sai 0 mesmo com pendências antigas; `--strict` só serve quando a fila do projeto zerar, `scripts/check-a11y.mjs:16`).
- [ ] **Step 5: Commit**

```bash
git add src/components/PresentationBlocks.jsx tests/unit/chart-alternar.test.js
git commit -m "feat: alternar entre tabela, barras, linha e rosca no slide"
```

---

### Task 6: Geração completa, exportação, folha visual e documentação

**Files:**
- Test: `tests/e2e/graficos-nativos.spec.js`
- Test: `tests/e2e/graficos-folha.spec.js` (gera a folha de conferência)
- Modify: `docs/product/guia-projetos-geracao.md`, `docs/engineering/controles-geracao-projeto.md`

- [ ] **Step 1: Write the failing e2e** `tests/e2e/graficos-nativos.spec.js`. Simulação de IA no molde de `tests/e2e/modo-livre.spec.js:13` e 69 (`mockApi` com `/api/ai/compatible` e `completion()`); blocos no molde de `tests/e2e/presentation-native-blocks.spec.js`; leitura de pixel no molde de `tests/e2e/presentation-library-export.spec.js` (PNG de dentro do ZIP).
  1. Geração simulada de um pitch de 10 slides, estilo fixo Executivo, em que a redação devolve três tabelas com `chart` (`bar`, `line`, `donut` com partes que somam 100%) e uma tabela com `chart: 'bar'` e uma célula "a definir".
  2. Documento salvo: os quatro blocos mantêm `chart`. Na tela: três `data-vc-chart` e uma `<table>` no quarto.
  3. Exportar o ZIP de PNGs: no PNG do slide de barras, um ponto no meio da barra mais alta tem a cor da série 1 (tolerância de 12 por canal); idem para a linha e para uma fatia da rosca. Exportar o PDF e conferir que tem 10 páginas (slide com foto vai em JPEG, por isso não se lê pixel do PDF).
  4. No editor: clicar no quadro de barras, `Tab` até o grupo, `Enter` em `Tabela` e depois em `Barras`; as células são as mesmas. Editar um valor para "a definir": aparece a tabela, com `chart` ainda gravado; voltar o valor: aparece o gráfico.
  5. Mesmo roteiro no Livre: os gráficos aparecem com a paleta do deck.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/graficos-nativos.spec.js --reporter=line`. Expected: FAIL antes das Tasks 3 a 5; PASS com elas.
- [ ] **Step 3: Folha visual.** `tests/e2e/graficos-folha.spec.js` monta, para as 10 famílias, os 3 tipos mais o caso R$, R$ e % (40 quadros), em 1920 × 1080, e salva as capturas em `test-results/graficos-nativos/`. Para um slide de cada tipo, salva também a página do PDF exportado rasterizada (`pdftoppm -png -r 72`, instalado em `/opt/homebrew/bin`) ao lado da captura da tela. Abrir cada imagem em tamanho real e conferir: valores legíveis, rótulos sem corte, séries distinguíveis, contraste, nada fora da área, tela e PDF iguais. Defeito volta para a Task 4.
- [ ] **Step 4: Run tudo:** `npm test && npm run build && npx playwright test tests/e2e/graficos-nativos.spec.js tests/e2e/presentation-native-blocks.spec.js tests/e2e/presentation-export.spec.js tests/e2e/modo-livre-geracao-real.spec.js --reporter=line`. Expected: PASS.
- [ ] **Step 5: Documentar:** o que é o campo `chart`, as regras de leitura de números e de queda para tabela, os limites e o controle de alternar.
- [ ] **Step 6: Commit**

```bash
git add tests/e2e/graficos-nativos.spec.js tests/e2e/graficos-folha.spec.js docs
git commit -m "test: geração e exportação com gráficos; folha de conferência das 10 famílias; docs"
```

Publicação (push em `main`) só com o sim do João, informando o horário do deploy.

# Quadro escolhido pela quantidade de itens — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No modo Livre, o roteiro declara quantos itens cada slide tem (`design.items`) e o código troca, antes da redação e sem IA, o quadro que não comporta essa contagem.

**Architecture:** Uma tabela única de capacidade em `presentation-quality.js` alimenta o normalizador, o diagnóstico e os pedidos. O roteiro v3 ganha `design.items`, tratado só em `presentation-plan.js` (o normalizador compartilhado com o Livre social não muda). Na redação do Livre, ícones com 5 itens viram passos antes de qualquer recusa.

**Tech Stack:** Vite + React 18, JavaScript (sem TypeScript), Vitest (unit/integração), Playwright (e2e com `/api` simulado).

**Spec:** `docs/superpowers/specs/2026-12-01-quadro-por-contagem-design.md`

## Global Constraints

- Rodar comandos de dentro do worktree da execução (repo aninhado). Nunca `git push` sem pedido do João.
- Nenhum limite de quadro muda de valor: métricas 1 a 4, passos 2 a 5, ícones 2 a 4, tabela 2 a 4 colunas e 1 a 5 linhas, pares até 7 linhas.
- Estilos fixos ficam byte a byte: os resumos de `tests/unit/teste8-planejamento-visual.test.js` (pedido v2) e de `tests/unit/modo-livre-fase3.test.js:108` (`buildPresentationBlocksPrompt()` sem opções, `dcbe58805e94baab`) não mudam.
- `tests/unit/zeus-roteiro-e-bloco-icones.test.js` continua passando sem edição: fora do Livre, ícones com 5 itens seguem para nova tentativa e, depois, slide sem quadro.
- `schemaVersion: 3` e `promptVersion: 'presentation-plan-v3'` não mudam. `design.items` é opcional.
- `normalizeProposedDesign` (`src/utils/free-design.js`) não ganha chave nova: é usado pelo Livre social.
- Contagem ausente, inválida ou incoerente nunca reprova o roteiro.
- Faixas de valores nos pedidos usam o traço de intervalo atual (U+2013, "1–4"), não hífen nem "a", para os resumos conferidos por teste não mudarem.
- Nenhuma chamada de IA nova. Diagnósticos sem texto gerado.
- Texto de pedidos e de documentação em português do Brasil, sem travessão. Nada de globais fora da lista de `scripts/check-undefined.mjs`.
- `npm test` e `npm run build` verdes antes de cada commit de tarefa.

## Review Focus

1. Roteiro salvo antes desta mudança (sem `items`) aberto e regenerado: nada falha e o quadro pedido fica como estava (Task 2).
2. A IA devolve `items` como texto (`"5"`), decimal (`4.5`), negativo ou `99`: vira `0`, o roteiro é aceito e o quadro não muda (Task 1 e Task 2).
3. Ícones trocados por passos no roteiro: `design.icons` fica `[]`, senão a validação recusa o design (Task 2).
4. Personalidade em pares com 7 linhas: o roteiro mantém `comparison` com `items: 7` e a tabela de pares continua saindo com 7 linhas (Task 2). Ícones ou passos com 6 ou 7 itens viram `none` e o texto fica no slide (Task 1).
5. Redação do Livre devolve ícones com 5 itens em que um título passa de 60 caracteres: não converte, segue o caminho de hoje, sem perder texto (Task 3).

---

### Task 1: Tabela única de capacidade e funções de ajuste

**Files:**
- Modify: `src/utils/presentation-quality.js` (limites nas linhas 25, 35, 43, 60; `BLOCK_ITEM_LIMITS` na 71; textos dos pedidos nas 174 a 187)
- Modify: `src/utils/editorial-review.js` (intervalos do contrato de revisão, 35 a 39)
- Test: `tests/unit/quadro-por-contagem.test.js`

**Interfaces:**
- Produces (exportados de `presentation-quality.js`):
  - `PRESENTATION_BLOCK_CAPACITY = Object.freeze({ metrics: { min: 1, max: 4 }, steps: { min: 2, max: 5 }, icons: { min: 2, max: 4 }, comparison: { min: 1, max: 5 } })`. O teto de pares continua em `COMPARISON_PAIRS_MAX_ROWS` (7).
  - `PLAN_ITEMS_MAX = 7`
  - `normalizePlanItems(value) → number`: inteiro de 1 a 7 devolve o próprio; qualquer outra coisa (texto, decimal, negativo, acima de 7, `null`) devolve `0`.
  - `blockFitsItems(block, items) → boolean`: `items === 0` → `true`; `none`, `quote`, `bignumber` → `true`; `comparison` → `items <= 7`; os outros, dentro de `min..max` da tabela.
  - `fitBlockToItems(block, items) → { block, changed }`: devolve o próprio quadro quando cabe. Contagem abaixo do mínimo do quadro pedido (um item só não é lista) → `none`. Contagem acima do máximo → o primeiro da fila `icons → steps → comparison → none`, `steps → comparison → none`, `metrics → comparison → none` que comporta a contagem **com a capacidade comum** (tabela até 5 linhas). Só um quadro que já era `comparison` aceita 6 ou 7 (pode ser a variante de pares, conhecida só depois da redação). Resultado: ícones, passos ou métricas com 6 ou 7 itens viram `none` e a lista fica no texto.
  - `iconsToSteps(rawBlocks) → Array | null`: recebe `presentationBlocks` cru; devolve `[{ type: 'steps', items: [{ title, body: item.body ?? '' }] }]` quando é exatamente um bloco `icons` com `items.length` acima do máximo de ícones e dentro de `steps` (hoje, só 5), todo ícone é da lista (`isPresentationIcon`) e todo `title`/`body` respeita os limites de ícones (60 e 140, corpo opcional). Em qualquer outro caso, `null`.

- [ ] **Step 1: Write the failing tests** em `tests/unit/quadro-por-contagem.test.js`

```js
import { describe, expect, it } from 'vitest';
import { PLAN_ITEMS_MAX, PRESENTATION_BLOCK_CAPACITY, blockFitsItems, describePresentationBlockProblem, fitBlockToItems, iconsToSteps, normalizePlanItems, normalizePresentationBlocks } from '../../src/utils/presentation-quality.js';

const icons = n => [{ type: 'icons', items: Array.from({ length: n }, (_, i) => ({ icon: 'check', title: `Item ${i + 1}`, body: `Linha ${i + 1}` })) }];
const steps = n => [{ type: 'steps', items: Array.from({ length: n }, (_, i) => ({ title: `Etapa ${i + 1}`, body: '' })) }];
const metrics = n => [{ type: 'metrics', items: Array.from({ length: n }, (_, i) => ({ label: `Indicador ${i + 1}`, value: `${i + 1}0%`, detail: '' })) }];

describe('capacidade dos quadros', () => {
  it('a tabela guarda os limites de hoje e o normalizador obedece a ela', () => {
    expect(PRESENTATION_BLOCK_CAPACITY).toEqual({ metrics: { min: 1, max: 4 }, steps: { min: 2, max: 5 }, icons: { min: 2, max: 4 }, comparison: { min: 1, max: 5 } });
    expect(PLAN_ITEMS_MAX).toBe(7);
    for (const [make, type] of [[icons, 'icons'], [steps, 'steps'], [metrics, 'metrics']]) {
      const { min, max } = PRESENTATION_BLOCK_CAPACITY[type];
      expect(normalizePresentationBlocks(make(min)), `${type} mínimo`).toHaveLength(1);
      expect(normalizePresentationBlocks(make(max)), `${type} máximo`).toHaveLength(1);
      expect(normalizePresentationBlocks(make(max + 1)), `${type} acima`).toEqual([]);
      if (min > 1) expect(normalizePresentationBlocks(make(min - 1)), `${type} abaixo`).toEqual([]);
    }
    expect(describePresentationBlockProblem(icons(5))).toContain('icons: 2 a 4 itens (vieram 5)');
  });

  it('contagem declarada: só inteiro de 1 a 7 vale', () => {
    expect([3, 7, 0, -1, 4.5, '5', 99, null, undefined].map(normalizePlanItems)).toEqual([3, 7, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('o quadro que não comporta a contagem troca pelo primeiro da fila que comporta', () => {
    expect(fitBlockToItems('icons', 5)).toEqual({ block: 'steps', changed: true });
    expect(fitBlockToItems('icons', 6)).toEqual({ block: 'none', changed: true });
    expect(fitBlockToItems('icons', 1)).toEqual({ block: 'none', changed: true });
    expect(fitBlockToItems('metrics', 5)).toEqual({ block: 'comparison', changed: true });
    expect(fitBlockToItems('steps', 6)).toEqual({ block: 'none', changed: true });
    expect(fitBlockToItems('metrics', 7)).toEqual({ block: 'none', changed: true });
    expect(fitBlockToItems('steps', 1)).toEqual({ block: 'none', changed: true });
    expect(fitBlockToItems('comparison', 7)).toEqual({ block: 'comparison', changed: false });
    for (const block of ['icons', 'steps', 'metrics', 'comparison', 'quote', 'bignumber', 'none']) expect(fitBlockToItems(block, 0)).toEqual({ block, changed: false });
    expect(blockFitsItems('quote', 5)).toBe(true);
    expect(blockFitsItems('icons', 4)).toBe(true);
  });

  it('ícones com 5 itens viram passos sem perder texto; o resto não converte', () => {
    expect(iconsToSteps(icons(5))).toEqual([{ type: 'steps', items: Array.from({ length: 5 }, (_, i) => ({ title: `Item ${i + 1}`, body: `Linha ${i + 1}` })) }]);
    expect(normalizePresentationBlocks(iconsToSteps(icons(5)))).toHaveLength(1);
    expect(iconsToSteps(icons(4))).toBeNull();
    expect(iconsToSteps(icons(6))).toBeNull();
    expect(iconsToSteps(steps(6))).toBeNull();
    const longTitle = icons(5); longTitle[0].items[2].title = 'x'.repeat(61);
    expect(iconsToSteps(longTitle)).toBeNull();
    const badIcon = icons(5); badIcon[0].items[0].icon = 'unicorn';
    expect(iconsToSteps(badIcon)).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run tests/unit/quadro-por-contagem.test.js`
Expected: FAIL, exports inexistentes.

- [ ] **Step 3: Implementar** as exportações do bloco Interfaces. Leem de `PRESENTATION_BLOCK_CAPACITY`: `normalizePresentationBlocks`, `BLOCK_ITEM_LIMITS` (mínimo e máximo de itens), os intervalos escritos em `buildPresentationBlocksPrompt` (`presentation-quality.js:174` a 187) e os do contrato de revisão (`presentationReviewBlockContract`, `src/utils/editorial-review.js:35` a 39). Intervalos montados como `${min}–${max}`, com o traço U+2013. Antes de editar, copiar para o teste novo o texto atual do contrato de revisão (montado por `buildEditorialReviewPrompt`, que contém `CONTRATO DE PATCH PARA BLOCOS`; ver `tests/unit/presentation-generation.test.js:135`) e afirmar que continua igual depois. Os textos montados precisam sair idênticos aos de hoje, caractere por caractere.

- [ ] **Step 4: Run tests**

Run: `npx vitest run tests/unit/quadro-por-contagem.test.js tests/unit/presentation-quality.test.js tests/unit/modo-livre-fase3.test.js tests/unit/zeus-roteiro-e-bloco-icones.test.js`
Expected: PASS, incluindo o resumo `dcbe58805e94baab`.

- [ ] **Step 5: Commit**

```bash
git add src/utils/presentation-quality.js src/utils/editorial-review.js tests/unit/quadro-por-contagem.test.js
git commit -m "refactor: tabela única de capacidade dos quadros e ajuste por contagem"
```

---

### Task 2: `design.items` no roteiro v3

**Files:**
- Modify: `src/utils/presentation-plan.js` (`DESIGN_KEYS` na 38; linha do `block` no pedido, 109; `slideDesignContract`, 155; coerção, 259; `validSlideDesign`, 283; saída da validação, 400)
- Modify: `src/utils/presentation-planning.js` (diagnósticos `validated`, perto da 141, e `repair_failed_kept_previous`, 119 e 147)
- Modify: `ViralCarrossel.jsx` (leitura do retorno da geração, 6330, e `presentationQuality`, 6865 a 6875)
- Modify: `tests/unit/modo-livre-roteiro-v3.test.js:111` (teto de tamanho)
- Test: `tests/unit/quadro-por-contagem-roteiro.test.js`

**Interfaces:**
- Consumes: `normalizePlanItems`, `fitBlockToItems`, `PRESENTATION_BLOCK_CAPACITY` de Task 1.
- Produces:
  - Em todo `design` de roteiro v3 normalizado: `items: number` (0 a 7). `coercePresentationPlanShape` aplica `fitBlockToItems`; quando o quadro deixa de ser `icons`, `icons` vira `[]`.
  - `presentationPlanBlockFits(raw) → Array<{ slideIndex: number, from: string, to: string, items: number }>` (exportado de `presentation-plan.js`): as trocas que a coerção fará em `raw.slides`, na ordem; `[]` para roteiro que não é v3 ou sem trocas.
  - `generatePresentationPlan`: o diagnóstico que aceita o roteiro (`validated`, ou `repair_failed_kept_previous` quando a reserva é usada) ganha `blockFits` quando a lista não é vazia. A reserva guarda as trocas dela junto com o roteiro.
  - `validSlideDesign` aceita `items` ausente (roteiro salvo antes) ou inteiro de 0 a 7.
  - `presentationQuality.planBlockFits` no projeto salvo: a lista `blockFits` do diagnóstico do roteiro (`planningDiagnostics`, que `generateReviewedCarousel` já devolve). Ausente quando vazia. É o único lugar em que a troca fica registrada depois da geração.

**Texto do pedido (copiar).** A linha do `block` (109) fica como está e ganha, logo depois dela, a linha:

```
- items: quantos itens paralelos a mensagem da posição tem (indicadores, etapas, pilares, linhas); 0 sem lista. Cabem: metrics ${m.min} a ${m.max}, steps ${s.min} a ${s.max}, icons ${i.min} a ${i.max}, comparison até ${c.max} linhas (pares: até ${COMPARISON_PAIRS_MAX_ROWS}). Mais de 5 itens, fora os pares: agrupe ou divida em duas posições.
```

com `m`, `s`, `i`, `c` lidos de `PRESENTATION_BLOCK_CAPACITY`. O exemplo do contrato (155) ganha `,"items":0` depois de `"icons":[]`.

- [ ] **Step 1: Write the failing tests** em `tests/unit/quadro-por-contagem-roteiro.test.js`. Base: `planoV3` é exportado de `tests/unit/modo-livre-roteiro-v3.test.js:24` e cita a fonte `s1`; copiar `SRC` da linha 22 do mesmo arquivo (fontes e roteiro precisam concordar, senão o roteiro é recusado por `source_not_found`). Helper do arquivo novo: `const freePlan = patch => { const p = planoV3(6); for (const [i, v] of Object.entries(patch)) Object.assign(p.slides[i], v); return p; };`

```js
it('ícones com 5 itens viram passos antes da redação e o roteiro é aceito', () => {
  const raw = freePlan({ 3: { design: { family: 'modular', ground: 'bg', photo: 'none', block: 'icons', emphasis: [], icons: ['check', 'zap'], items: 5 } } });
  expect(presentationPlanBlockFits(raw)).toEqual([{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }]);
  const result = validatePresentationPlan(coercePresentationPlanShape(raw, { count: raw.slides.length }), { count: raw.slides.length, sources: SRC, freeDesign: true });
  expect(result.errors).toEqual([]);
  expect(result.plan.slides[3].design).toMatchObject({ block: 'steps', icons: [], items: 5 });
});

it('roteiro sem items continua válido e não troca nada', () => {
  const raw = freePlan({ 3: { design: { family: 'modular', ground: 'bg', photo: 'none', block: 'icons', emphasis: [], icons: ['check'] } } });
  expect(presentationPlanBlockFits(raw)).toEqual([]);
  const result = validatePresentationPlan(coercePresentationPlanShape(raw, { count: raw.slides.length }), { count: raw.slides.length, sources: SRC, freeDesign: true });
  expect(result.valid).toBe(true);
  expect(result.plan.slides[3].design).toMatchObject({ block: 'icons', items: 0 });
});

it.each([['5'], [4.5], [-2], [99], [null]])('items inválido (%j) vira 0 e não reprova', value => {
  const raw = freePlan({ 2: { design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'metrics', emphasis: [], icons: [], items: value } } });
  const result = validatePresentationPlan(coercePresentationPlanShape(raw, { count: raw.slides.length }), { count: raw.slides.length, sources: SRC, freeDesign: true });
  expect(result.valid).toBe(true);
  expect(result.plan.slides[2].design).toMatchObject({ block: 'metrics', items: 0 });
});

it('pares com 7 linhas mantêm comparison', () => {
  const raw = freePlan({ 4: { design: { family: 'swiss', ground: 'art', photo: 'none', block: 'comparison', emphasis: [], icons: [], items: 7 } } });
  expect(presentationPlanBlockFits(raw)).toEqual([]);
});

it('o pedido do Livre explica items; o pedido fixo não muda', () => {
  const free = buildPresentationPlanPrompt({ brief: 'Festival', sources: SRC, count: 10, freeDesign: true });
  expect(free).toContain('- items: quantos itens paralelos');
  expect(free).toContain('metrics 1 a 4, steps 2 a 5, icons 2 a 4, comparison até 5 linhas (pares: até 7)');
  expect(free).toContain('"icons":[],"items":0');
  expect(buildPresentationPlanPrompt({ brief: 'Festival', sources: SRC, count: 10 })).not.toContain('items');
});

it('o roteiro aceito registra a troca no diagnóstico, sem texto gerado', async () => {
  const raw = freePlan({ 3: { design: { family: 'modular', ground: 'bg', photo: 'none', block: 'icons', emphasis: [], icons: ['check'], items: 5 } } });
  const { diagnostics } = await generatePresentationPlan({ brief: 'Festival', sources: SRC, count: raw.slides.length, freeDesign: true }, async () => raw);
  expect(diagnostics.at(-1)).toMatchObject({ outcome: 'validated', blockFits: [{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }] });
});
```

(A IA é o segundo argumento de `generatePresentationPlan`, como em `tests/unit/modo-livre-roteiro-v3.test.js:194`.)

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run tests/unit/quadro-por-contagem-roteiro.test.js`
Expected: FAIL (`presentationPlanBlockFits` inexistente; `items` recusado como campo desconhecido).

- [ ] **Step 3: Implementar** conforme Interfaces. `items` é anexado em `presentation-plan.js` depois de `normalizeProposedDesign`, nos dois pontos que o chamam (259 e 400). No monólito, ler `planningDiagnostics` do retorno (6330) e gravar `planBlockFits` em `presentationQuality` (6865).

- [ ] **Step 4: Atualizar um teto de tamanho**, com o motivo no comentário do teste ("01/12: regra de items do quadro por contagem"): em `modo-livre-roteiro-v3.test.js:111`, `toBeLessThan(6000)` vira `toBeLessThan(6300)`. Medido na revisão: a linha nova soma cerca de 280 caracteres (diferença final perto de 6.280). Se passar de 6.300, encurtar a linha nova, nunca o texto que já existe. O teto do Teste 8 (`teste8-planejamento-visual.test.js:71`, 25.361) não muda: o pedido medido fica perto de 25.090.

- [ ] **Step 5: Run tests**

Run: `npx vitest run tests/unit/quadro-por-contagem-roteiro.test.js tests/unit/modo-livre-roteiro-v3.test.js tests/unit/teste8-planejamento-visual.test.js tests/unit/presentation-plan.test.js tests/unit/presentation-planning.test.js tests/unit/social-free-design.test.js`
Expected: PASS. Os quatro resumos "prompts fixos preservados byte a byte" do Teste 8 continuam iguais.

- [ ] **Step 6: Commit**

```bash
git add src/utils/presentation-plan.js src/utils/presentation-planning.js ViralCarrossel.jsx tests/unit
git commit -m "feat: roteiro do Livre declara a contagem de itens e ajusta o quadro incompatível"
```

---

### Task 3: Redação do Livre recebe a contagem e converte ícones em passos

**Files:**
- Modify: `src/utils/presentation-quality.js` (`buildPresentationBlocksPrompt`, só o trecho `free`, depois da linha dos ícones, 187)
- Modify: `src/utils/editorial-review.js` (laço de lotes em `writePresentationBatches`, que começa na 1614, imediatamente antes de `batch = acceptRaw(raw)`, na 1671)
- Test: `tests/unit/quadro-por-contagem-redacao.test.js`

**Interfaces:**
- Consumes: `iconsToSteps` de Task 1.
- Produces:
  - Frase nova no pedido de redação do Livre (copiar): `Quando design.items da posição for maior que zero, o bloco traz esse número de itens ou linhas, sem passar do limite do tipo de bloco; o que passar vai para speakerNotes.`
  - Com `config.freeDesign === true`, cada slide do lote cujo `presentationBlocks` cru converte por `iconsToSteps` é trocado antes de `acceptRaw`. O diagnóstico `validated` desse lote ganha `blockConversions: [{ slideIndex, from: 'icons', to: 'steps', items }]` (`slideIndex` absoluto no deck).
  - Sem `freeDesign`, nada muda.

- [ ] **Step 1: Write the failing tests**, no molde de `tests/unit/zeus-roteiro-e-bloco-icones.test.js` (copiar `batch`, `config` e `fiveIcons`). O roteiro é `freePlan3 = () => planoV3(3)` (exportado de `tests/unit/modo-livre-roteiro-v3.test.js:24`) e as fontes são o `SRC` daquele arquivo, passadas como `config({ count: 3, freeDesign: true, planningContext: { brief: 'x', sources: SRC } })`; com as `sources` do arquivo ZEUS o roteiro é recusado.

```js
it('Livre: ícones com 5 itens viram passos na primeira tentativa', async () => {
  const written = batch(0); written.slides[1].presentationBlocks = fiveIcons();
  const ai = vi.fn().mockResolvedValueOnce(freePlan3()).mockResolvedValueOnce(written).mockResolvedValueOnce({ edits: [] });
  const output = await generateReviewedCarousel({ prompt: '', config: config({ count: 3, freeDesign: true }) }, ai);
  expect(ai).toHaveBeenCalledTimes(3);
  expect(output.result.slides[1].presentationBlocks).toEqual([{ type: 'steps', items: [
    { title: 'Conversa', body: '' }, { title: 'Age', body: '' }, { title: 'Lembra', body: '' }, { title: 'Trabalha sozinho', body: '' }, { title: 'Pede licença', body: '' } ] }]);
  expect(output.writingDiagnostics).toContainEqual(expect.objectContaining({ outcome: 'validated', blockConversions: [{ slideIndex: 1, from: 'icons', to: 'steps', items: 5 }] }));
  expect(output.writingDiagnostics.some(item => item.outcome === 'block_dropped')).toBe(false);
});

it('Livre: ícones com 5 itens e um título acima de 60 caracteres seguem o caminho de hoje', async () => {
  const bad = () => { const value = batch(0); const blocks = fiveIcons(); blocks[0].items[2].title = 'x'.repeat(61); value.slides[1].presentationBlocks = blocks; return value; };
  const ai = vi.fn().mockResolvedValueOnce(freePlan3()).mockResolvedValueOnce(bad()).mockResolvedValueOnce(batch(0)).mockResolvedValueOnce({ edits: [] });
  const output = await generateReviewedCarousel({ prompt: '', config: config({ count: 3, freeDesign: true }) }, ai);
  expect(ai).toHaveBeenCalledTimes(4);
  expect(output.writingDiagnostics.some(item => item.blockConversions)).toBe(false);
});

it('o pedido de redação do Livre cita a contagem; o comum não muda', () => {
  expect(buildPresentationBlocksPrompt({ free: true })).toContain('Quando design.items da posição for maior que zero');
  expect(buildPresentationBlocksPrompt({ free: true })).toContain('o que passar vai para speakerNotes');
  expect(buildPresentationBlocksPrompt()).not.toContain('design.items');
});
```

(Os títulos esperados são os de `fiveIcons()` do arquivo ZEUS, conferidos na revisão. Em cada teste, usar `config({ count: 3, freeDesign: true, planningContext: { brief: 'x', sources: SRC } })`. O segundo teste parte do comportamento coberto em `zeus-roteiro-e-bloco-icones.test.js:86`.)

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run tests/unit/quadro-por-contagem-redacao.test.js`
Expected: FAIL (segunda chamada de redação no primeiro teste).

- [ ] **Step 3: Implementar** conforme Interfaces. A conversão acontece no objeto cru do lote, antes da validação, sem alterar `acceptRaw`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run tests/unit/quadro-por-contagem-redacao.test.js tests/unit/zeus-roteiro-e-bloco-icones.test.js tests/unit/modo-livre-fase3.test.js tests/unit/presentation-generation.test.js`
Expected: PASS, com o arquivo ZEUS sem edição.

- [ ] **Step 5: Commit**

```bash
git add src/utils/presentation-quality.js src/utils/editorial-review.js tests/unit/quadro-por-contagem-redacao.test.js
git commit -m "feat: redação do Livre recebe a contagem e converte ícones em passos sem perder texto"
```

---

### Task 4: Geração completa, conferência visual e documentação

**Files:**
- Test: `tests/e2e/quadro-por-contagem.spec.js`
- Modify: `docs/product/modo-livre-apresentacao.md` (adendo no fim)

**Interfaces:**
- Consumes: Tasks 1 a 3.

- [ ] **Step 1: Write the failing e2e**, no molde de `tests/e2e/modo-livre-geracao-real.spec.js` (mesmos helpers de simulação de `/api` e de montagem do assistente). Um deck Livre de 15 slides, texto primeiro (sem imagens), em que o roteiro simulado pede `block: 'icons'`, `items: 5` na posição 4 e a redação simulada devolve, nessa posição, um bloco `steps` com 5 itens:
  1. Uma chamada de roteiro e as chamadas de redação em lote, sem nenhuma tentativa extra para a posição 4.
  2. Projeto salvo com 15 slides; `doc.slides[3].presentationBlocks[0]` é `steps` com 5 itens.
  3. Nenhum diagnóstico `block_dropped` em `doc.presentationQuality.writingDiagnostics`; `doc.presentationQuality.planBlockFits` traz `{ slideIndex: 3, from: 'icons', to: 'steps', items: 5 }`; `doc.slides[3].presentationPlan.design` traz `{ block: 'steps', items: 5 }`.
  4. Captura do slide 4 em 1920 × 1080 salva em `test-results/quadro-por-contagem/slide-04.png`.

- [ ] **Step 2: Run to verify it fails**

Run: `npx playwright test tests/e2e/quadro-por-contagem.spec.js --reporter=line`
Expected: FAIL no item 3 antes das Tasks 2 e 3; PASS com elas aplicadas. Se as tarefas anteriores já estão no branch, conferir que o teste falha ao reverter localmente a linha de `fitBlockToItems` na coerção.

- [ ] **Step 3: Run tudo**

Run: `npm test && npm run build && npx playwright test tests/e2e/quadro-por-contagem.spec.js tests/e2e/modo-livre-geracao-real.spec.js tests/e2e/modo-livre.spec.js tests/e2e/presentation-native-blocks.spec.js --reporter=line`
Expected: tudo PASS.

- [ ] **Step 4: Conferência visual** (regra do projeto): abrir `slide-04.png` em tamanho real e conferir 5 passos legíveis, numeração de 01 a 05, sem corte e sem sobreposição com o título. Defeito visual volta para correção antes do commit.

- [ ] **Step 5: Documentar.** Adendo "01/12/2026: quadro pela quantidade de itens" em `docs/product/modo-livre-apresentacao.md`: `design.items`, a tabela de capacidade, a fila de troca, a conversão de ícones em passos na redação e o que não mudou (estilos fixos, limites).

- [ ] **Step 6: Commit**

```bash
git add tests/e2e/quadro-por-contagem.spec.js docs/product/modo-livre-apresentacao.md
git commit -m "test: geração completa com quadro ajustado pela contagem; docs do modo Livre"
```

---

### Task 5 (condicional): encontro com o roteiro editável

Só executar se `src/utils/plan-review.js` existir no branch de trabalho (frente "roteiro editável", branch `claude/roteiro-teto-tokens`). Se não existir, pular e registrar no relatório final que este ponto fica pendente.

**Files:**
- Modify: `src/utils/plan-review.js` (`applyPlanReview`)
- Test: `tests/unit/plan-review.test.js`

- [ ] **Step 1: Write the failing test**: roteiro v3 com `design.items: 4` no slide 3; a pessoa edita a `keyMessage` desse slide; `applyPlanReview(...).plan.slides[2].design.items` é `0` e o `design.block` continua o mesmo. Slide não editado mantém `items`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/plan-review.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar**: em `applyPlanReview`, slide cuja `question` ou `keyMessage` difere do original e que tem `design` passa a `design.items = 0`.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/utils/plan-review.js tests/unit/plan-review.test.js
git commit -m "fix: mensagem editada no roteiro deixa de carregar a contagem antiga"
```

Publicação (push em `main`) só com o sim do João, informando o horário do deploy.

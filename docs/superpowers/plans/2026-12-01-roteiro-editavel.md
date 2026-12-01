# Roteiro editável antes da redação — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No passo 7 do assistente de apresentação, a pessoa escolhe entre revisar o roteiro (editar mensagens, reordenar, excluir) antes de escrever ou gerar a apresentação completa direto.

**Architecture:** Duas gerações separadas. A primeira roda só a leitura da referência e o roteiro, grava no projeto o roteiro mais um retrato do contexto (`presentationPlanReview`) e para. A segunda parte do roteiro aprovado: `generatePlannedPresentation` aceita `config.approvedPlan` e pula o planejamento. Toda a lógica de edição vive num módulo puro novo; o monólito só liga as pontas.

**Tech Stack:** Vite + React 18, JavaScript (sem TypeScript), Vitest (unit/integração), Playwright (e2e com `/api` simulado).

**Spec:** `docs/superpowers/specs/2026-12-01-roteiro-editavel-design.md`

## Global Constraints

- Rodar comandos de dentro de `_worktrees/moont-roteiro-teto` (repo aninhado). Nunca `git push` sem pedido do João.
- Quem escolhe **Gerar a apresentação completa** tem o caminho de hoje byte a byte: nenhum prompt, contagem ou chamada muda.
- "Escrever" nunca chama `generatePresentationPlan` (zero chamadas de roteiro na segunda etapa).
- Só apresentação pelo assistente de criação (`CreateProjectFlow`). Criar rápido, modal "Gerar de novo", carrossel e Livre social ficam como estão. `GenerationPreview.jsx` não muda.
- Limites do roteiro: `question` até 180 caracteres, `keyMessage` até 400, `thesis` até 180. Mínimo de 5 slides. Capa (posição 1) e fecho (última) não se movem nem saem.
- Texto de interface em português do Brasil, sem travessão, no tom do assistente. Nada de `WeakSet` e outros globais fora da lista de `scripts/check-undefined.mjs`.
- `npm test`, `node scripts/check-undefined.mjs`, `npm run build` e o e2e novo verdes antes de cada commit de tarefa.

## Review Focus

1. Recarregar a página com o roteiro editado e ainda não escrito: as edições e a ordem continuam (Task 5, e2e).
2. Excluir até sobrar 5 slides: o botão de excluir some ou desabilita, nunca deixa 4 (Task 1 e Task 4).
3. Reordenar e depois escrever: o slide escrito na posição 3 é o que a pessoa pôs na posição 3, com a cena e o design dele (Task 2).
4. Número digitado pela pessoa ("R$ 2 mi") aparece no slide e não é apagado pela conferência de fatos nem derruba um quadro de métricas (Task 2).
5. Escrita que falha antes do primeiro slide: o projeto volta a `awaiting` com as edições, e a nova tentativa não gasta roteiro (Task 5).

---

### Task 1: Módulo puro de revisão do roteiro

**Files:**
- Create: `src/utils/plan-review.js`
- Test: `tests/unit/plan-review.test.js`

**Interfaces:**
- Produces:
  - `PLAN_REVIEW_LIMITS = { question: 180, keyMessage: 400, thesis: 180, minSlides: 5 }`
  - `planReviewDraft(plan) → { thesis: string, slides: Array<{ key: string, question: string, keyMessage: string }> }` — `key` é o `index` original como string (`'1'`…), estável durante a edição.
  - `movePlanSlide(draft, key, direction: -1 | 1) → draft` — não move capa nem fecho, nem troca com eles.
  - `removePlanSlide(draft, key) → draft` — ignora capa, fecho e quando restariam menos de 5.
  - `canRemovePlanSlide(draft, key) → boolean`, `canMovePlanSlide(draft, key, direction) → boolean`
  - `applyPlanReview(originalPlan, draft) → { plan, editedText: string, changed: boolean }` — monta o roteiro final: slides na ordem do draft, cada um com `scene`, `avoid`, `design`, `evidenceIds`, `visualRole` e `purpose` do slide original de mesma `key`; `index` renumerado 1..N; `question`/`keyMessage`/`thesis` do draft, aparados nos limites. `editedText` reúne **só** os textos que diferem do original (uma linha por texto). Lança `Error` com `code: 'plan_review_invalid'` se o draft tiver key desconhecida ou repetida, capa/fecho fora do lugar, menos de 5 slides, ou pergunta/mensagem vazia.
  - `planReviewSource(editedText) → { id: 'roteiro_revisado', title: 'Roteiro revisado pela pessoa', text } | null`

- [ ] **Step 1: Write the failing tests**

```js
import { describe, expect, it } from 'vitest';
import { PLAN_REVIEW_LIMITS, applyPlanReview, canMovePlanSlide, canRemovePlanSlide, movePlanSlide, planReviewDraft, planReviewSource, removePlanSlide } from '../../src/utils/plan-review.js';

const plan = (n = 7) => ({ schemaVersion: 3, thesis: 'Tese original', evidence: [{ id: 'e1' }], deckDesign: { mood: 'm' },
  slides: Array.from({ length: n }, (_, i) => ({ index: i + 1, visualRole: i === 0 ? 'cover' : i === n - 1 ? 'closing' : 'content', purpose: 'solution',
    question: `Pergunta ${i + 1}?`, keyMessage: `Mensagem ${i + 1}`, evidenceIds: ['e1'], scene: { subject: `cena ${i + 1}` }, avoid: '', design: { family: 'editorial', n: i + 1 } })) });

describe('revisão do roteiro', () => {
  it('reordena o meio e leva cena e design junto, renumerando', () => {
    let draft = planReviewDraft(plan());
    draft = movePlanSlide(draft, '3', -1);
    const { plan: out, changed } = applyPlanReview(plan(), draft);
    expect(out.slides.map(s => s.index)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(out.slides[1]).toMatchObject({ question: 'Pergunta 3?', scene: { subject: 'cena 3' }, design: { n: 3 } });
    expect(out.slides[2]).toMatchObject({ question: 'Pergunta 2?', design: { n: 2 } });
    expect(changed).toBe(true);
    expect(out.evidence).toEqual(plan().evidence);
    expect(out.deckDesign).toEqual(plan().deckDesign);
  });

  it('capa e fecho não se movem nem saem; nunca menos de 5 slides', () => {
    const draft = planReviewDraft(plan(6));
    expect(canMovePlanSlide(draft, '1', 1)).toBe(false);
    expect(canMovePlanSlide(draft, '2', -1)).toBe(false);
    expect(canMovePlanSlide(draft, '5', 1)).toBe(false);
    expect(canRemovePlanSlide(draft, '1')).toBe(false);
    expect(canRemovePlanSlide(draft, '6')).toBe(false);
    const five = removePlanSlide(draft, '3');
    expect(five.slides).toHaveLength(5);
    expect(canRemovePlanSlide(five, '2')).toBe(false);
    expect(removePlanSlide(five, '2').slides).toHaveLength(PLAN_REVIEW_LIMITS.minSlides);
  });

  it('só o texto que a pessoa mudou vira fonte', () => {
    const draft = planReviewDraft(plan());
    draft.slides[2] = { ...draft.slides[2], keyMessage: 'Faturamos R$ 2 mi em 2026.' };
    const { plan: out, editedText } = applyPlanReview(plan(), draft);
    expect(out.slides[2].keyMessage).toBe('Faturamos R$ 2 mi em 2026.');
    expect(editedText).toBe('Faturamos R$ 2 mi em 2026.');
    expect(planReviewSource(editedText)).toEqual({ id: 'roteiro_revisado', title: 'Roteiro revisado pela pessoa', text: 'Faturamos R$ 2 mi em 2026.' });
    expect(planReviewSource('')).toBeNull();
    expect(applyPlanReview(plan(), planReviewDraft(plan()))).toMatchObject({ changed: false, editedText: '' });
  });

  it('recusa draft adulterado', () => {
    const base = planReviewDraft(plan());
    const bad = code => expect.objectContaining({ code });
    expect(() => applyPlanReview(plan(), { ...base, slides: [...base.slides].reverse() })).toThrow(bad('plan_review_invalid'));
    expect(() => applyPlanReview(plan(), { ...base, slides: base.slides.slice(0, 4) })).toThrow(bad('plan_review_invalid'));
    expect(() => applyPlanReview(plan(), { ...base, slides: base.slides.map((s, i) => (i === 2 ? { ...s, keyMessage: '  ' } : s)) })).toThrow(bad('plan_review_invalid'));
    expect(() => applyPlanReview(plan(), { ...base, slides: base.slides.map((s, i) => (i === 2 ? { ...s, key: '99' } : s)) })).toThrow(bad('plan_review_invalid'));
  });

  it('apara textos nos limites sem cortar palavra', () => {
    const draft = planReviewDraft(plan());
    draft.slides[1] = { ...draft.slides[1], question: 'palavra '.repeat(40) };
    expect(applyPlanReview(plan(), draft).plan.slides[1].question.length).toBeLessThanOrEqual(180);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run tests/unit/plan-review.test.js`
Expected: FAIL, módulo não existe.

- [ ] **Step 3: Implement `src/utils/plan-review.js`** com as assinaturas do bloco Interfaces. Funções puras, sem mutar a entrada. Aparar com corte em espaço (mesma regra do `clip` de `coercePresentationPlanShape`).

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run tests/unit/plan-review.test.js`
Expected: PASS (5 testes).

- [ ] **Step 5: Commit**

```bash
git add src/utils/plan-review.js tests/unit/plan-review.test.js
git commit -m "feat: módulo de revisão do roteiro (reordenar, excluir, texto da pessoa como fonte)"
```

---

### Task 2: Geração aceita roteiro pronto e pode parar no roteiro

**Files:**
- Modify: `src/utils/editorial-review.js` (`generatePlannedPresentation`, em torno da chamada a `generatePresentationPlan`)
- Test: `tests/unit/plan-review-generation.test.js`

**Interfaces:**
- Consumes: `planReviewSource` de Task 1.
- Produces, em `config` de `generateReviewedCarousel`/`generatePlannedPresentation`:
  - `config.planOnly === true` → depois do roteiro validado (e do `onPlan`), devolve `{ planOnly: true, plan, planningDiagnostics }` sem redação nem revisão.
  - `config.approvedPlan` (objeto roteiro) → não chama `generatePresentationPlan`; usa esse roteiro; chama `onPlan(plan, { attempts: 0, diagnostics: [] })`.
  - `config.planReviewText` (string) → vira fonte: entra em `planning.sources` como `planReviewSource(text)` e é somado ao `factualSource` do `factualConfig`.

- [ ] **Step 1: Write the failing tests** em `tests/unit/plan-review-generation.test.js`. Reaproveitar o estilo de `tests/unit/presentation-generation.test.js` (helpers `plan()`, `batch()`, `config()` copiados para o arquivo novo).

```js
it('planOnly devolve só o roteiro e faz uma única chamada', async () => {
  const ai = vi.fn().mockResolvedValueOnce(plan());
  const output = await generateReviewedCarousel({ prompt: '', config: config({ planOnly: true }) }, ai);
  expect(ai).toHaveBeenCalledTimes(1);
  expect(output).toMatchObject({ planOnly: true, plan: { slides: expect.any(Array) } });
  expect(output.result).toBeUndefined();
});

it('approvedPlan pula o planejamento e escreve na ordem do roteiro aprovado', async () => {
  const approved = plan(); // validado e já editado
  const onPlan = vi.fn();
  const ai = vi.fn().mockResolvedValueOnce(batch(0)).mockResolvedValueOnce({ edits: [] });
  const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: approved }), onPlan }, ai);
  expect(ai).toHaveBeenCalledTimes(2);
  expect(ai.mock.calls[0][0]).toContain('ETAPA DE REDAÇÃO EM LOTES');
  expect(ai.mock.calls.some(call => String(call[1]?.systemPrompt || '').includes('planejador editorial'))).toBe(false);
  expect(onPlan).toHaveBeenCalledWith(approved, expect.objectContaining({ attempts: 0 }));
  expect(output.result.slides).toHaveLength(3);
});

it('texto escrito pela pessoa vale como fonte: o número não é marcado nem derruba o quadro', async () => {
  const approved = plan(); approved.slides[1].keyMessage = 'Faturamos R$ 2 mi em 2026.';
  const written = batch(0); written.slides[1].title = 'R$ 2 mi em 2026';
  written.slides[1].presentationBlocks = [{ type: 'metrics', items: [{ label: 'Faturamento', value: 'R$ 2 mi', detail: '2026' }] }];
  const ai = vi.fn().mockResolvedValueOnce(written).mockResolvedValueOnce({ edits: [] });
  const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: approved, planReviewText: 'Faturamos R$ 2 mi em 2026.', factualSource: sources[0].text }) }, ai);
  expect(output.violations.filter(v => v.kind === 'factual')).toEqual([]);
  expect(output.result.slides[1].presentationBlocks[0].items[0].value).toBe('R$ 2 mi');
  expect(ai.mock.calls[0][0]).toContain('Roteiro revisado pela pessoa');
});

it('sem planReviewText o mesmo número continua marcado para conferência', async () => {
  const written = batch(0); written.slides[1].title = 'R$ 2 mi em 2026';
  const ai = vi.fn().mockResolvedValueOnce(written).mockResolvedValue({ edits: [] });
  const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: plan(), factualSource: sources[0].text }) }, ai);
  expect(output.violations.some(v => v.kind === 'factual')).toBe(true);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run tests/unit/plan-review-generation.test.js`
Expected: FAIL (planOnly ignorado; approvedPlan dispara planejamento).

- [ ] **Step 3: Implementar em `generatePlannedPresentation`**: montar `sources` com a fonte da pessoa quando houver `planReviewText`; incluir o texto no `factualSource`; trocar a chamada de `generatePresentationPlan` por: roteiro aprovado quando `config.approvedPlan`, senão a chamada atual; retornar cedo quando `config.planOnly`. O bloco de fontes da redação (`buildPresentationPlanBlock`/prompt) precisa listar a fonte `roteiro_revisado` com o título "Roteiro revisado pela pessoa": conferir onde `prompt` recebe as fontes e incluir ali.

- [ ] **Step 4: Run tests**

Run: `npx vitest run tests/unit/plan-review-generation.test.js tests/unit/presentation-generation.test.js tests/unit/teste8-planejamento-visual.test.js`
Expected: PASS. Os digests de prompt do teste8 não mudam (caminho sem `approvedPlan`).

- [ ] **Step 5: Commit**

```bash
git add src/utils/editorial-review.js tests/unit/plan-review-generation.test.js
git commit -m "feat: geração aceita roteiro aprovado e pode parar no roteiro"
```

---

### Task 3: Estado gravado no projeto e contexto do roteiro

**Files:**
- Create: `src/utils/plan-review-state.js`
- Modify: `src/utils/doc-schema.js` (default `presentationPlanReview: null` e normalização)
- Test: `tests/unit/plan-review-state.test.js`

**Interfaces:**
- Produces:
  - `planReviewRecord({ plan, generation, sources, referenceVisualRecord, planningBrief, userInstructions, kitColors, referenceColors, kitReferenceWithoutText }) → record` com forma
    `{ status: 'awaiting', version: 1, createdAt: ISO, originalPlan: plan, draft: planReviewDraft(plan), context: { generation, sources, referenceVisualRecord, planningBrief, userInstructions, kitColors, referenceColors, kitReferenceWithoutText } }`.
    `generation` é o objeto `draft.generation` do assistente (inclui `count`, `presentationPath`, `visualPreset`, `slideTextDensity`, `preserveBrandIdentity`, `brandVisualOverrides`, `fetchImagesNow`).
    `sources` guarda só `{ id, title, text }` (sem `chunks`), cada `text` cortado em 60.000 caracteres e o total em 250.000.
  - `normalizePlanReviewRecord(raw) → record | null` — devolve `null` para forma inválida, `status` fora de `awaiting|writing`, ou `originalPlan.slides` com menos de 5.
  - `planReviewInvalidatedBy(record, nextGeneration, nextMaterial, prevMaterial) → boolean` — `true` quando muda `count`, `visualPreset` entre Livre e fixo (`isFreePresentationPreset`), `presentationPath`, ou qualquer campo de `material` (`content`, `sources`, `context`). Mudança só de `tone`, `brand` ou `brandVisualOverrides` devolve `false`.
  - `withPlanReviewDraft(record, draft) → record`, `withPlanReviewStatus(record, status) → record`

- [ ] **Step 1: Write the failing tests**: forma do record; corte de fontes nos dois limites; `normalizePlanReviewRecord` devolvendo `null` nos três casos; `planReviewInvalidatedBy` `true` para `count` 15→12, Livre→`presentation_executive_minimal`, material alterado; `false` para tom e cores; `normalizeDoc` (de `doc-schema.js`) preservando um record válido e zerando um inválido.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run tests/unit/plan-review-state.test.js`
Expected: FAIL.

- [ ] **Step 3: Implementar** o módulo e ligar `normalizePlanReviewRecord` na normalização do documento em `doc-schema.js`, ao lado de `presentationPlan`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run tests/unit/plan-review-state.test.js tests/unit/doc-schema*.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/plan-review-state.js src/utils/doc-schema.js tests/unit/plan-review-state.test.js
git commit -m "feat: estado do roteiro em revisão gravado no projeto"
```

---

### Task 4: Tela de revisão do roteiro e escolha no passo 7

**Files:**
- Create: `src/components/PlanReviewEditor.jsx`
- Modify: `src/components/CreateProjectFlow.jsx` (passo 7: controle de escolha, texto do botão principal, render do editor quando há roteiro esperando)
- Modify: CSS do assistente (mesmo arquivo de `.vc-create-plan`; localizar com `git grep -n "vc-create-plan"`)
- Test: `tests/unit/plan-review-editor.test.jsx`

**Interfaces:**
- Consumes: Task 1 (`planReviewDraft`, `movePlanSlide`, `removePlanSlide`, `canMovePlanSlide`, `canRemovePlanSlide`, `PLAN_REVIEW_LIMITS`).
- Produces:
  - `<PlanReviewEditor draft gaps={string[]} busy onChange={(draft) => void} onWrite={() => void} onBack={() => void} />`
  - Props novas de `CreateProjectFlow`: `planReview` (record ou `null`), `onPlanReviewChange(draft)`, `onWritePlan()`.
  - `onCreate(draft)` recebe `draft.generation.planFirst: boolean`.
  - Preferência no aparelho: `localStorage['vc_plan_first']` (`'1'` | `'0'`); ausente = `'1'`.

**Textos fixos (copiar):**
- Controle do passo 7, rótulo do grupo: `Como você quer criar?`
- Opção 1: `Revisar o roteiro antes` · apoio: `O Moont organiza a sequência e para. Você confere, ajusta e manda escrever.`
- Opção 2: `Gerar a apresentação completa` · apoio: `Roteiro, texto e imagens de uma vez. Você edita depois, no projeto.`
- Botão principal: `Criar roteiro de {N} slides` ou `Criar e gerar {N} slides` (texto atual).
- Editor, título: `Roteiro para revisar` · apoio: `Ajuste a mensagem de cada slide, mude a ordem ou tire o que não serve. A capa e o fecho ficam no lugar.`
- Campo da tese: `Ideia central` · campos por slide: `Pergunta do slide {n}` e `Mensagem do slide {n}`.
- Botões por slide (com `aria-label`): `Subir slide {n}`, `Descer slide {n}`, `Excluir slide {n}`.
- Lacunas, título: `O material não traz` (lista de `gaps`).
- Rodapé: `Escrever a apresentação ({N} slides)` e `Voltar às escolhas`.
- Aviso ao tentar excluir no mínimo: `Uma apresentação precisa de pelo menos 5 slides.`

- [ ] **Step 1: Write the failing tests** (`@testing-library/react`, já usada no projeto; confirmar com `git grep -l "testing-library/react" tests/unit | head -1`):
  - renderiza N campos de mensagem e a tese;
  - "Descer slide 2" troca 2 e 3 e chama `onChange` com a nova ordem;
  - capa não tem botão subir/excluir; fecho não tem descer/excluir;
  - com 5 slides, todos os "Excluir" ficam `disabled`;
  - digitar numa mensagem chama `onChange` com o texto; `maxLength` 400 na mensagem e 180 na pergunta;
  - "Escrever a apresentação (6 slides)" chama `onWrite`; com `busy`, os botões ficam `disabled`.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run tests/unit/plan-review-editor.test.jsx`
Expected: FAIL.

- [ ] **Step 3: Implementar `PlanReviewEditor.jsx`** (lista `<ol>`, `<textarea>` com `<label>` visível, botões com ícones `ArrowUp`/`ArrowDown`/`Trash2` de `lucide-react`). Depois, em `CreateProjectFlow.jsx`: estado `planFirst` lido de `localStorage` (só quando `isPresentation`); grupo de rádio no passo 7 acima do resumo; `generation.planFirst` no `create`; quando `planReview?.status === 'awaiting'` e não `busy`, o passo 7 mostra o `PlanReviewEditor` no lugar do resumo, com `onBack` voltando ao resumo.

- [ ] **Step 4: Run tests e acessibilidade estática**

Run: `npx vitest run tests/unit/plan-review-editor.test.jsx && npm run lint:a11y 2>/dev/null || npm test -- tests/unit/a11y`
Expected: PASS (usar o script de acessibilidade estática que o job `quality` do CI roda; conferir o nome em `.github/workflows/ci.yml`).

- [ ] **Step 5: Commit**

```bash
git add src/components/PlanReviewEditor.jsx src/components/CreateProjectFlow.jsx tests/unit/plan-review-editor.test.jsx
git add -u
git commit -m "feat: escolha entre revisar o roteiro e gerar completo, com editor do roteiro"
```

---

### Task 5: Ligação no app (duas gerações, gravação, retomada)

**Files:**
- Modify: `ViralCarrossel.jsx` — `handleGenerate` (~5946), chamada a `generateReviewedCarousel` (~6330), `createAndGenerateProject` (~7457), runner de criação (~7560), props de `CreateProjectFlow` (~8753)
- Test: `tests/e2e/roteiro-editavel.spec.js`

**Interfaces:**
- Consumes: Tasks 1 a 4.
- Produces (internas ao monólito):
  - `handleGenerate({ ..., planFirst, approvedPlanReview })`.
  - **Etapa roteiro** (`planFirst === true`, apresentação, não remix): chama `generateReviewedCarousel` com `config.planOnly: true`; com o retorno, grava `presentationPlanReview = planReviewRecord({...})` via `history.set`, força a persistência (`flushPersistRef.current?.()`), mantém a sessão de criação aberta no passo 7 e resolve com `{ planReady: true }`. Não gera imagens, não troca slides do projeto.
  - **Etapa escrever** (`onWritePlan`): `applyPlanReview(record.originalPlan, record.draft)`; marca `status: 'writing'`; chama `handleGenerate` com `count = plano.slides.length`, as escolhas de `record.context.generation`, e `config.approvedPlan`, `config.planReviewText`, `planningContext.sources = record.context.sources`, referência de `record.context.referenceVisualRecord` (sem nova chamada de visão). Sucesso: remove `presentationPlanReview`. Erro com `stage: 'writing'` e nenhum slide (`code: 'presentation_writing_failed'`) ou cancelamento sem rascunho: volta a `awaiting` com o draft intacto. Parcial: caminho atual, e remove o record.
  - `onPlanReviewChange(draft)`: `history.set` com `withPlanReviewDraft` (autosave normal).
  - Abrir projeto com `presentationPlanReview.status` em `awaiting` ou `writing` sem geração ativa: abre o assistente no passo 7 com o editor (status `writing` órfão é tratado como `awaiting`).
  - "Voltar às escolhas" + novo `create`: se `planReviewInvalidatedBy(...)`, confirmar com `Mudar a quantidade, o material ou o estilo descarta este roteiro. O Moont fará outro.` (botões `Fazer outro roteiro` / `Manter este roteiro`); senão, reaproveitar o record atualizando só `context.generation` (tom/identidade) e ir direto ao editor.
  - Toda quantidade usada por `handleGenerate` na etapa escrever vem de `plano.slides.length` (prompt, limites por slide, créditos de imagem, estimativa), nunca de `quickCardCount`.

- [ ] **Step 1: Write the failing e2e** `tests/e2e/roteiro-editavel.spec.js`, no molde de `tests/e2e/modo-livre-geracao-real.spec.js` (mesmos helpers `mockApi`, `presentationBatch`, fixture `apoteose-teste7.json`). Um teste, estilo fixo (não Livre) para dispensar a chamada de visão:
  1. Assistente até o passo 7; conferir que "Revisar o roteiro antes" vem marcado; clicar `Criar roteiro de 10 slides`.
  2. `expect` de 1 chamada a `/api/ai/compatible` com sistema "planejador editorial"; editor visível com 10 mensagens.
  3. Editar a mensagem do slide 3 para `Faturamos R$ 2 mi em 2026.`; `Descer slide 2`; `Excluir slide 5`.
  4. `page.reload()`; entrar pelo projeto; o editor volta com 9 slides, a ordem trocada e o texto editado.
  5. `Escrever a apresentação (9 slides)`; ao terminar: **nenhuma** chamada nova com "planejador editorial"; projeto com 9 slides; título/apoio do slide vindo da posição trocada; `presentationPlanReview` ausente no doc salvo; `R$ 2 mi` presente no texto de algum slide e ausente de `editorialReviewIssues`.
  6. Segundo teste curto: escolher "Gerar a apresentação completa" → fluxo atual, 10 slides, e o conjunto de chamadas é o mesmo de hoje (1 roteiro + lotes + revisão).
  7. Terceiro teste curto (Review Focus 5): a primeira chamada de redação devolve 500 duas vezes → mensagem de erro, editor de volta com as edições; nova tentativa conclui sem chamada de roteiro.

- [ ] **Step 2: Run to verify it fails**

Run: `npx playwright test tests/e2e/roteiro-editavel.spec.js --reporter=line`
Expected: FAIL no passo 1 ou 2.

- [ ] **Step 3: Implementar a ligação** conforme o bloco Produces. Guardar no `creationValidatedDraftRef`/sessão o que já existe; não mexer no caminho `planFirst !== true`.

- [ ] **Step 4: Run tudo**

Run: `npm test && node scripts/check-undefined.mjs && npm run build && npx playwright test tests/e2e/roteiro-editavel.spec.js tests/e2e/modo-livre-geracao-real.spec.js tests/e2e/modo-livre.spec.js tests/e2e/presentation-progress-ui.spec.js --reporter=line`
Expected: tudo PASS.

- [ ] **Step 5: Conferência visual** (regra do projeto): rodar o e2e com capturas do passo 7 (as duas opções) e do editor do roteiro em 1440×900 e 390×844, abrir as imagens e conferir alinhamento, foco visível e texto sem corte antes de seguir.

- [ ] **Step 6: Commit**

```bash
git add ViralCarrossel.jsx tests/e2e/roteiro-editavel.spec.js
git commit -m "feat: roteiro editável antes da redação no assistente de apresentação"
```

---

### Task 6: Documentação e suíte completa

**Files:**
- Modify: `docs/product/guia-projetos-geracao.md` (seção nova "Revisar o roteiro antes de escrever": o que a pessoa vê, o que pode editar, o que custa, o que invalida o roteiro)
- Modify: `docs/engineering/controles-geracao-projeto.md` (contrato de `presentationPlanReview`, `config.planOnly`, `config.approvedPlan`, `config.planReviewText`)

- [ ] **Step 1:** escrever as duas seções a partir do spec e do código final (nomes de campos e textos reais).
- [ ] **Step 2:** `npm test && npm run test:e2e` completos. Expected: verdes.
- [ ] **Step 3: Commit**

```bash
git add docs
git commit -m "docs: roteiro editável antes da redação"
```

Publicação (push em `main`) só com o sim do João, informando o horário do deploy.

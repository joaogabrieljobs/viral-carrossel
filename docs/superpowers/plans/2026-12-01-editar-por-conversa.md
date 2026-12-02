# Editar por conversa dentro do app — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No editor de apresentação, a pessoa pede uma mudança em uma frase e o Moont altera o texto ou o quadro do slide (ou do deck), mostra o que mudou e deixa desfazer.

**Architecture:** O validador de texto do MCP passa a morar em `shared/` e ganha, só para o app, os campos de quadro e rótulo. Um módulo puro (`slide-chat.js`) monta o pedido, lê a resposta, valida, confere fatos e resume a alteração; outro (`slide-chat-layout.js`) recompõe o slide quando o quadro entra ou sai, pela mesma função de composição do estado do deck. O histórico ganha a opção de gravar um passo próprio. Um componente sem estado de negócio (`SlideChatPanel.jsx`) é a conversa; o monólito liga a chamada de IA, o histórico e o desfazer.

**Tech Stack:** Vite + React 18, JavaScript (sem TypeScript), Vitest em ambiente `node` (`*.test.js`, componentes com `renderToStaticMarkup`; não há `@testing-library` nem jsdom), Playwright (`/api` simulado).

**Spec:** `docs/superpowers/specs/2026-12-01-editar-por-conversa-design.md`

**Depende de:** frente 1 (`PRESENTATION_BLOCK_CAPACITY`). O atalho **Em gráfico** depende da frente 2; a disponibilidade é descoberta em tempo de execução (Task 4), sem importar `chart-data.js`.

## Onde fica (decisão do João, 01/12)

Na aba **Texto** do editor (`src/components/SidebarContent.jsx`, blocos `tab === 'texto'` a partir da linha 810), como **primeira seção da aba**, antes do painel de fontes do card (`CardTextFontPanel`, 811). A aba Texto existe nos modos Diretor e Studio (`SidebarContent.jsx:158` a 178); no modo Criar rápido, que só tem Início e Ajustes, a conversa fica fora do primeiro ciclo. O botão **Refinar com IA** continua no painel "Texto — slide N/M" (aba Narrativa, `SidebarContent.jsx:1294`); em apresentação, ele passa a mandar o pedido para a mesma conversa.

## Global Constraints

- Rodar comandos de dentro do worktree da execução (repo aninhado). Nunca `git push` sem pedido do João.
- O MCP público não muda: `CONTENT_PATCH_SCHEMA` e o comportamento de `validateContentPatch(value)` sem opções ficam idênticos; `tests/unit/content-patch-agent.test.js` e `tests/unit/mcp-api.test.js` passam sem edição.
- A conversa só altera `title`, `subtitle`, `bodyAfterImage`, `eyebrow`, `presentationBlocks` e as notas (`caption` do slide; é onde a apresentação guarda as notas, `ViralCarrossel.jsx:6669`) dos slides pedidos, mais a composição desses slides quando o quadro entra ou sai. Nunca mídia, cores, ordem ou outro projeto.
- Tudo é aplicado no documento aberto, pelo histórico do editor. Nenhuma chamada a `/api/mcp`, `/api/agent-visual-batch` ou gravação direta na nuvem.
- Uma chamada de IA por pedido em "Este slide"; no deck inteiro, uma por lote de 6 slides. Sem nova tentativa automática.
- Sem dado inventado: número, nome ou citação novos que não estejam no slide de antes, no material nem no próprio pedido fazem a alteração ser recusada inteira.
- Nada se perde: texto que sai do slide por virar quadro, ou por não caber nos limites do slide recomposto, vai para as notas.
- Só apresentação. Carrossel e Livre social mantêm o "Refinar com IA" de hoje, sem mudança.
- Estilos inline com as variáveis CSS do editor (não há folha de estilo do painel lateral em `src/styles`).
- Props novas do `SidebarContent` passam pelo objeto de `ViralCarrossel.jsx:8410` a 8416 e entram na assinatura do componente (`scripts/check-props.mjs` roda em `npm test`).
- Texto de interface em português do Brasil, sem travessão, no tom do app. Nada de globais fora da lista de `scripts/check-undefined.mjs`.
- `npm test`, `npm run check:a11y` e `npm run build` verdes antes de cada commit de tarefa.

## Review Focus

1. "Transforme em tabela" num slide que a pessoa posicionou à mão: a conversa pergunta antes; recusando, nada muda (Task 3 e Task 5).
2. A pessoa edita o slide à mão logo depois de uma alteração da conversa: a edição dela vira um passo separado, e o Desfazer da mensagem fica inativo apontando para `Ctrl+Z` (Task 1 e Task 5).
3. A pessoa troca de slide ou de projeto enquanto a IA responde: a alteração vai para o slide de origem, ou é descartada se ele não existe mais; nunca para o slide agora selecionado (Task 5).
4. Pedido "troque o número para 900": aceito, porque o número veio do pedido; resposta com 900 sem que a pessoa tenha pedido: recusada, com o trecho apontado (Task 2).
5. Cota de texto esgotada ou plano grátis: mensagem clara, nenhum estado de "carregando" preso (Task 5).

---

### Task 1: Validador compartilhado e passo próprio no histórico

**Files:**
- Create: `shared/content-patch.js` (conteúdo atual de `api/lib/content-patch.js`, mais a opção nova)
- Modify: `api/lib/content-patch.js` (vira reexportação de `shared/content-patch.js`)
- Modify: `src/utils/history-store.js` (`set`, 27 a 36; contador de passos)
- Modify: `src/hooks/useHistory.js` (`set` repassa opções, 59; expõe o contador)
- Test: `tests/unit/content-patch-app.test.js`, `tests/unit/history-store.test.js` (casos novos)

**Interfaces:**
- Produces (de `shared/content-patch.js`; o app já importa de `shared/`, e a cadeia até `presentation-quality.js` não traz nada de servidor):
  - `CONTENT_PATCH_SCHEMA`, `validateContentPatch(value, options?)`, `applyContentPatchToEntry(entry, rawPatch, options?)`: sem `options`, idênticos aos de hoje.
  - Com `options = { app: true }`, cada item de `slideEdits` aceita a mais `eyebrow` (string até 60) e `presentationBlocks` (array; vale o resultado de `normalizePresentationBlocks`; array não vazio que normaliza para `[]` é erro `content_patch_invalid` em `patch.slideEdits.N.presentationBlocks`). `applyContentPatchToEntry` grava os dois e inclui os dois em `changes[].fields`.
- Produces (histórico):
  - `store.set(updater, { step: true })`: sempre empilha um passo novo e zera a janela de agrupamento (`lastPushAt = 0`), para que a próxima gravação também não se junte a este passo. Sem a opção, o comportamento de hoje (agrupar gravações a menos de 600 ms).
  - `store.getStepCount() → number`: aumenta a cada passo empilhado; `undo` e `redo` mexem nele; gravações silenciosas (`setSilent`, hidratação e sincronização, `ViralCarrossel.jsx:2429`, 3607, 3639) não.
  - `useHistory()` devolve também `getStepCount` e o `set` repassa o segundo argumento.

- [ ] **Step 1: Write the failing tests.** Em `tests/unit/content-patch-app.test.js`:

```js
import { applyContentPatchToEntry, validateContentPatch } from '../../shared/content-patch.js';
import * as agentSide from '../../api/lib/content-patch.js';

const entry = () => ({ name: 'Deck', doc: { caption: '', slides: [{ id: 's1', title: 'Título', subtitle: 'Apoio longo.', bodyAfterImage: '', presentationBlocks: [] }] } });
const table = [{ type: 'comparison', headers: ['Item', 'Valor'], rows: [['A', '10'], ['B', '20']] }];

it('o lado do MCP exporta as mesmas funções e continua recusando quadro e rótulo', () => {
  expect(agentSide.validateContentPatch).toBe(validateContentPatch);
  expect(() => validateContentPatch({ slideEdits: [{ slideId: 's1', presentationBlocks: table }] })).toThrow(expect.objectContaining({ code: 'content_patch_invalid' }));
  expect(() => validateContentPatch({ slideEdits: [{ slideId: 's1', eyebrow: 'DADOS' }] })).toThrow(expect.objectContaining({ code: 'content_patch_invalid' }));
});

it('com app: true aceita quadro e rótulo', () => {
  const out = applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', subtitle: '', eyebrow: 'DADOS', presentationBlocks: table }] }, { app: true });
  expect(out.entry.doc.slides[0]).toMatchObject({ subtitle: '', eyebrow: 'DADOS', presentationBlocks: table });
});

it('quadro fora do contrato é recusado, não gravado pela metade', () => {
  const bad = [{ type: 'steps', items: [{ title: 'Só um' }] }];
  expect(() => applyContentPatchToEntry(entry(), { slideEdits: [{ slideId: 's1', presentationBlocks: bad }] }, { app: true })).toThrow(expect.objectContaining({ code: 'content_patch_invalid' }));
});
```

  Em `tests/unit/history-store.test.js` (relógio injetado, como os casos que já existem): duas gravações a 100 ms, a segunda com `{ step: true }`, geram dois passos; uma terceira a 100 ms da segunda, sem opção, gera um terceiro passo; `getStepCount` sobe a cada passo, desce no `undo` e não muda com `setSilent`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/content-patch-app.test.js tests/unit/history-store.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar.** `shared/content-patch.js` importa `normalizePresentationBlocks` de `../src/utils/presentation-quality.js` (o servidor já importa de `src/`, ver `api/lib/visual-patch.js:3`).
- [ ] **Step 4: Run** `npx vitest run tests/unit/content-patch-app.test.js tests/unit/history-store.test.js tests/unit/history-buttons.test.js tests/unit/content-patch-agent.test.js tests/unit/mcp-api.test.js tests/unit/agent-visual-batch-api.test.js tests/unit/agent-visual-batch-store.test.js`. Expected: PASS, os arquivos antigos sem edição.
- [ ] **Step 5: Commit**

```bash
git add shared/content-patch.js api/lib/content-patch.js src/utils/history-store.js src/hooks/useHistory.js tests/unit/content-patch-app.test.js tests/unit/history-store.test.js
git commit -m "refactor: validador de texto em shared com quadro só para o app; passo próprio no histórico"
```

---

### Task 2: Módulo puro da conversa

**Files:**
- Create: `src/utils/slide-chat.js`
- Test: `tests/unit/slide-chat.test.js`

**Interfaces:**
- Consumes: `applyContentPatchToEntry` de Task 1; `auditDraftFactuality(draft, config)` de `src/utils/factual-grounding.js` (lê `title`, `subtitle`, `bodyAfterImage` de cada slide e `draft.caption`, `factual-grounding.js:209`); `groundPresentationBlocks(slides, config)` do mesmo arquivo; `presentationBlockStrings`, `buildPresentationBlocksPrompt` de `src/utils/presentation-quality.js`.
- Produces:
  - `SLIDE_CHAT_BATCH = 6`, `SLIDE_CHAT_TURNS = 3`
  - `SLIDE_CHAT_SHORTCUTS = [{ id, label, instruction }]`, nesta ordem e com estes textos:
    - `shorter` · `Mais curto` · `Deixe o texto deste slide mais curto, sem perder a ideia.`
    - `direct` · `Mais direto` · `Reescreva de forma mais direta e objetiva.`
    - `table` · `Em tabela` · `Transforme o conteúdo deste slide em uma tabela.`
    - `steps` · `Em passos` · `Transforme o conteúdo deste slide em passos numerados.`
    - `chart` · `Em gráfico` · `Mostre os números deste slide em um gráfico.`
    - `text` · `Voltar para texto` · `Tire o quadro e escreva o conteúdo em texto corrido.`
  - `buildSlideChatPrompt({ slides, targetIds, instruction, turns, materialBlock, limitsBlock, free, charts }) → string`. Contém: os slides alvo serializados com `JSON.stringify` sem indentação como `{ slideId, title, eyebrow, subtitle, bodyAfterImage, presentationBlocks, speakerNotes }` (`speakerNotes` = `slide.caption`); só os **títulos** dos outros slides; `materialBlock`; `limitsBlock`; as últimas `SLIDE_CHAT_TURNS` trocas (`turns: [{ instruction, reply }]`); `buildPresentationBlocksPrompt({ free })`; o contrato abaixo. Com `charts` falso, nenhuma menção a gráfico além do que `buildPresentationBlocksPrompt` já traz.
  - `parseSlideChatResponse(raw, { targetIds }) → { reply: string, edits: Array, outOfScope: '' | 'photo' | 'visual' | 'slides' | 'other' }`. Lança `Error` com `code: 'slide_chat_invalid'` para JSON fora do contrato, `slideId` fora de `targetIds` ou campo não permitido. `reply` cortado em 240 caracteres.
  - `applySlideChatEdits({ slides, edits, factualSource, instruction }) → { slides, movedToNotes: string[] }`:
    1. mapeia `speakerNotes` de cada edit para `caption`;
    2. com quadro novo não vazio, `bodyAfterImage` do slide vira `''` (a composição com quadro não tem corpo, `presentation-composition.js:371` a 375) e o texto dele vai para as notas;
    3. valida e aplica com `applyContentPatchToEntry({ doc: { slides } }, { slideEdits }, { app: true })`;
    4. confere fatos de cada slide alterado com `auditDraftFactuality` sobre um rascunho em que `subtitle` = apoio novo + textos do quadro novo + `eyebrow`, `bodyAfterImage` = corpo novo e `caption` = notas novas, e `config = { factualSource: [factualSource, texto visível e notas do slide antes].join('\n'), userInstructions: instruction }`; também chama `groundPresentationBlocks` para citação e número grande. Qualquer apontamento lança `Error` com `code: 'slide_chat_ungrounded'` e `claim` (trecho curto, até 80 caracteres);
    5. quando o slide perdeu frases que não estão no texto novo nem no quadro novo, elas vão para as notas e o `slideId` entra em `movedToNotes`.
  - `summarizeSlideChatChanges(beforeSlides, afterSlides) → string[]`: uma linha por slide alterado, contando `.length` dos campos antes e depois, nesta ordem: título, rótulo, apoio, corpo, notas, quadro (o quadro por último). Formato `Slide 3: apoio 212 → 118 caracteres; quadro: texto → tabela.` Tipos de quadro: `texto` (nenhum), `tabela`, `métricas`, `passos`, `citação`, `número grande`, `ícones`, `gráfico` (tabela com `chart`).

**Contrato da resposta (copiar no pedido):**

```
Responda APENAS com JSON: {"reply":"uma frase curta sobre o que você fez","edits":[{"slideId":"id exato do slide","title":"…","eyebrow":"…","subtitle":"…","bodyAfterImage":"…","presentationBlocks":[],"speakerNotes":"…"}],"outOfScope":""}
- Inclua em cada edit só os campos que mudam. Edite apenas os slides listados em SLIDES DESTE PEDIDO.
- Use somente fatos, números, nomes e citações que já estão no slide, no material ou no pedido. Não invente.
- Ao transformar texto em quadro, todo o conteúdo continua no slide: o que não couber no quadro vai para speakerNotes, e bodyAfterImage fica "".
- Se o pedido for sobre foto, cores, fontes, posição, ou sobre criar, apagar ou reordenar slides, não edite nada: devolva edits [] e outOfScope "photo", "visual" ou "slides". Para qualquer outro pedido que você não possa cumprir com estes campos, outOfScope "other".
```

- [ ] **Step 1: Write the failing tests** em `tests/unit/slide-chat.test.js`:

```js
const slides = () => [
  { id: 's1', title: 'Abertura', subtitle: 'Bem-vindos.', bodyAfterImage: '', presentationBlocks: [], caption: '' },
  { id: 's2', title: 'Tração', subtitle: 'Em 2025 foram 120 clientes. Em 2026, 310 clientes. A meta de 2027 é 500.', bodyAfterImage: '', presentationBlocks: [], caption: '' },
];

it('o pedido leva o slide alvo inteiro e só os títulos dos outros', () => {
  const prompt = buildSlideChatPrompt({ slides: slides(), targetIds: ['s2'], instruction: 'Transforme em tabela', turns: [{ instruction: 'Mais curto', reply: 'Encurtei.' }], materialBlock: 'MATERIAL', limitsBlock: 'LIMITES', free: false, charts: false });
  expect(prompt).toContain('"slideId":"s2"');
  expect(prompt).toContain('Em 2025 foram 120 clientes.');
  expect(prompt).toContain('Abertura');
  expect(prompt).not.toContain('Bem-vindos.');
  expect(prompt).toContain('Mais curto');
  expect(prompt).toContain('outOfScope');
});

it('lê a resposta e recusa slide ou campo fora do pedido', () => {
  expect(parseSlideChatResponse({ reply: 'Pronto.', edits: [{ slideId: 's2', subtitle: 'x' }], outOfScope: '' }, { targetIds: ['s2'] })).toMatchObject({ reply: 'Pronto.', edits: [{ slideId: 's2', subtitle: 'x' }] });
  const bad = code => expect.objectContaining({ code });
  expect(() => parseSlideChatResponse({ reply: '', edits: [{ slideId: 's1', subtitle: 'x' }] }, { targetIds: ['s2'] })).toThrow(bad('slide_chat_invalid'));
  expect(() => parseSlideChatResponse({ reply: '', edits: [{ slideId: 's2', bgImage: 'x' }] }, { targetIds: ['s2'] })).toThrow(bad('slide_chat_invalid'));
  expect(parseSlideChatResponse({ reply: 'Fotos ficam em outra aba.', edits: [], outOfScope: 'photo' }, { targetIds: ['s2'] }).outOfScope).toBe('photo');
});

const tableEdit = { slideId: 's2', subtitle: '', presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2025', '120'], ['2026', '310']] }] };

it('texto que virou tabela não some: o que ficou fora vai para as notas', () => {
  const before = slides();
  const out = applySlideChatEdits({ slides: before, edits: [tableEdit], factualSource: '', instruction: 'Em tabela' });
  expect(out.slides[1].presentationBlocks[0].rows).toHaveLength(2);
  expect(out.slides[1].caption).toContain('A meta de 2027 é 500.');
  expect(out.movedToNotes).toEqual(['s2']);
  expect(out.slides[0]).toEqual(before[0]);
  expect(summarizeSlideChatChanges(before, out.slides)).toEqual([expect.stringMatching(/^Slide 2: .*apoio \d+ → 0 caracteres.*quadro: texto → tabela\.$/)]);
});

it('número novo só passa se estava no slide, no material ou no pedido', () => {
  const invented = { slideId: 's2', subtitle: 'Em 2026 foram 900 clientes.' };
  expect(() => applySlideChatEdits({ slides: slides(), edits: [invented], factualSource: '', instruction: 'Mais curto' })).toThrow(expect.objectContaining({ code: 'slide_chat_ungrounded', claim: expect.stringContaining('900') }));
  expect(applySlideChatEdits({ slides: slides(), edits: [{ slideId: 's2', subtitle: 'Em 2026 foram 310 clientes.' }], factualSource: '', instruction: 'Mais curto' }).slides[1].subtitle).toBe('Em 2026 foram 310 clientes.');
  expect(applySlideChatEdits({ slides: slides(), edits: [invented], factualSource: 'Relatório: 900 clientes em 2026.', instruction: 'Mais curto' }).slides[1].subtitle).toContain('900');
  expect(applySlideChatEdits({ slides: slides(), edits: [invented], factualSource: '', instruction: 'Troque 310 por 900 clientes' }).slides[1].subtitle).toContain('900');
});

it('número inventado dentro do quadro também é recusado', () => {
  const blockInvented = { slideId: 's2', presentationBlocks: [{ type: 'metrics', items: [{ label: 'Clientes', value: '990', detail: '' }] }] };
  expect(() => applySlideChatEdits({ slides: slides(), edits: [blockInvented], factualSource: '', instruction: 'Em métricas' })).toThrow(expect.objectContaining({ code: 'slide_chat_ungrounded' }));
});

it('os atalhos saem na ordem e com os rótulos definidos', () => {
  expect(SLIDE_CHAT_SHORTCUTS.map(s => s.label)).toEqual(['Mais curto', 'Mais direto', 'Em tabela', 'Em passos', 'Em gráfico', 'Voltar para texto']);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/slide-chat.test.js`. Expected: FAIL, módulo não existe.
- [ ] **Step 3: Implementar** `src/utils/slide-chat.js`. Funções puras; nenhuma muta a entrada.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/utils/slide-chat.js tests/unit/slide-chat.test.js
git commit -m "feat: módulo da conversa de edição (pedido, validação, fatos e resumo)"
```

---

### Task 3: Recompor o slide quando o quadro entra ou sai

**Files:**
- Create: `src/utils/slide-chat-layout.js`
- Test: `tests/unit/slide-chat-layout.test.js`

**Interfaces:**
- Consumes: `getPresentationCompositionOverrides(presetId, { slide, stage, index, count, previous, next, deckDesign })` de `src/styles/presentation-presets.jsx:812`, chamada como em `src/utils/presentation-state.js:153` a 170 (mesmo `stage` do slide, com `deliveryMode` e caminho do deck); `hasBlocks`, `manuallyPositioned` de `src/utils/presentation-composition.js`; `FREE_PRESENTATION_PRESET_ID` de `src/utils/presentation-families.js:34`; `presentationTextLimitsFromSlides` de `src/utils/editorial-review.js`.
- Produces:
  - `blockPresenceChanged(before, after) → boolean`: `hasBlocks` mudou, ou o tipo do quadro mudou.
  - `recomposeAfterBlockChange(before, after, ctx) → { slide, recomposed: boolean, needsConfirm: boolean }`, com `ctx = { presetId, stage, index, count, previous, next, deckDesign }`:
    - sem mudança de presença ou tipo → `{ slide: after, recomposed: false, needsConfirm: false }`;
    - `manuallyPositioned(before)` → `{ slide: after, recomposed: false, needsConfirm: true }` (quem chama pergunta; ver Task 5);
    - antes de compor, atualiza a intenção do slide: no Livre (`after.presentationPresetId === FREE_PRESENTATION_PRESET_ID`), `presentationPlan.design.block` passa a ser o tipo novo ou `'none'` (o Livre lê o quadro dali, `free-design.js:730` e 357);
    - compõe com `getPresentationCompositionOverrides(ctx.presetId, { slide: after, ...ctx })`; texto, quadro, mídia, cores escolhidas e a família do slide ficam iguais aos de `after`.
  - `forceRecompose(before, after, ctx)`: o mesmo, ignorando a posição manual (usado depois do sim da pessoa).
  - `fitSlideToLimits(slide) → { slide, moved: boolean }`: confere o slide recomposto contra `presentationTextLimitsFromSlides([slide])[0]`; o excesso de apoio e corpo vai para as notas (mesma regra de `moveOverflowToSpeakerNotes`, `editorial-review.js:2141`); título acima do limite lança `Error` com `code: 'slide_chat_limits'`.

- [ ] **Step 1: Write the failing tests**, com slides compostos de verdade no molde de `tests/unit/presentation-evidence-zone.test.js` (estilo fixo) e de `tests/unit/modo-livre-base.test.js` (Livre):
  - slide de conteúdo de estilo fixo que ganha uma tabela: `recomposed` verdadeiro, `canvas.zones.evidence` válida (largura ≥ 50, altura ≥ 25), título e tabela preservados, `presentationComposition === 'data'`, mesma `presentationDesignFamily`;
  - o mesmo slide que perde a tabela: sem zona `evidence` ativa, texto preservado;
  - slide do Livre que ganha passos: zona `evidence` válida, `presentationPlan.design.block === 'steps'` e a família do Livre preservada;
  - slide com `canvas.enabled === true` (posição manual): `needsConfirm` verdadeiro e `slide` igual a `after`, sem tocar em `canvas`; `forceRecompose` recompõe;
  - troca só de texto: `recomposed` falso e o objeto devolvido é `after`;
  - `fitSlideToLimits`: apoio maior que o limite da composição com quadro vai para as notas, `moved` verdadeiro.
- [ ] **Step 2: Run** `npx vitest run tests/unit/slide-chat-layout.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Run** `npx vitest run tests/unit/slide-chat-layout.test.js tests/unit/presentation-evidence-zone.test.js tests/unit/modo-livre-base.test.js tests/unit/modo-livre-fase3.test.js`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/utils/slide-chat-layout.js tests/unit/slide-chat-layout.test.js
git commit -m "feat: recomposição do slide quando a conversa põe ou tira um quadro"
```

---

### Task 4: Componente da conversa

**Files:**
- Create: `src/components/panels/SlideChatPanel.jsx`
- Test: `tests/unit/slide-chat-panel.test.js`

**Interfaces:**
- Consumes: `SLIDE_CHAT_SHORTCUTS` de Task 2.
- Produces:
  `<SlideChatPanel messages busy scope onScopeChange onSend onUndo onApplyPending onCancelPending onConfirmRecompose onCancel hasTextAI freePlan onUpgrade chartsAvailable slideNumber slideCount />`
  - `messages: Array<{ id, role: 'user' | 'moont', text, lines?: string[], undoable?: boolean, pending?: { lines: string[] }, confirm?: { text: string }, tone?: 'error' }>`
  - `scope: 'slide' | 'deck'`
  - `onSend(instruction: string)`, `onUndo(messageId)`, `onApplyPending(messageId)`, `onCancelPending(messageId)`, `onConfirmRecompose(messageId, accepted: boolean)`, `onCancel()`
  - Único estado interno: o texto do campo.
  - `chartsAvailable` é calculado por quem chama, sem importar a frente 2: `normalizePresentationBlocks([{ type: 'comparison', headers: ['A', 'B'], rows: [['x', '1'], ['y', '2']], chart: 'bar' }])[0]?.chart === 'bar'`.

**Textos fixos (copiar):**
- Título da seção: `Conversa`
- Seletor, rótulo: `Sobre` · opções: `Este slide ({n} de {N})` e `Deck inteiro ({N} slides)`
- Campo: rótulo `Peça uma mudança` · placeholder `Ex.: deixe este slide mais curto`
- Botão de envio: `Enviar pedido` (rótulo acessível) · ocupado: `Cancelar`
- Desfazer ativo: `Desfazer` · inativo: `Para desfazer, use Ctrl+Z` (em Mac, `⌘Z`)
- Pendente (deck): botões `Aplicar tudo` e `Cancelar`
- Confirmação de slide posicionado à mão: `Este slide foi organizado à mão. Transformar em quadro reorganiza a página.` · botões `Reorganizar` e `Manter como está`
- Vazio: `Peça em uma frase. O Moont altera o texto ou o quadro, e você pode desfazer.`
- Plano grátis: `A conversa usa IA, que faz parte dos planos pagos.` · botão `Ver planos com IA`
- Sem acesso à IA configurado: `Configure o acesso à IA para usar a conversa.`

- [ ] **Step 1: Write the failing tests** em `tests/unit/slide-chat-panel.test.js`, com `React.createElement` + `renderToStaticMarkup` (molde: `tests/unit/history-buttons.test.js`):
  - lista de mensagens com `role="log"` e `aria-live="polite"`; campo com `<label>` visível;
  - os seis atalhos na ordem, ou cinco com `chartsAvailable` falso (sem `Em gráfico`);
  - mensagem com `undoable: true` mostra `Desfazer`; com `undoable: false` e `lines`, o texto de `Ctrl+Z`;
  - mensagem `pending` lista as linhas e mostra `Aplicar tudo` e `Cancelar`;
  - mensagem `confirm` mostra `Reorganizar` e `Manter como está`;
  - `busy`: campo e atalhos com `disabled`; o botão de envio vira `Cancelar`;
  - `freePlan`: convite e `Ver planos com IA`, sem campo;
  - seletor com as duas opções e o valor de `scope` marcado.
  As interações (Enter envia, Shift+Enter quebra linha, campo vazio não envia, cliques) ficam no e2e da Task 5.
- [ ] **Step 2: Run** `npx vitest run tests/unit/slide-chat-panel.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar** o componente, com estilos inline.
- [ ] **Step 4: Run** `npx vitest run tests/unit/slide-chat-panel.test.js && npm run check:a11y`. Expected: PASS, e a saída de `check:a11y` não lista o arquivo novo.
- [ ] **Step 5: Commit**

```bash
git add src/components/panels/SlideChatPanel.jsx tests/unit/slide-chat-panel.test.js
git commit -m "feat: painel da conversa de edição"
```

---

### Task 5: Ligação no editor, desfazer e deck inteiro

**Files:**
- Modify: `ViralCarrossel.jsx` (ao lado de `refineSlide`, 7613, e `refineAll`, 7950; objeto de props do `SidebarContent`, 8410 a 8416)
- Modify: `src/components/SidebarContent.jsx` (assinatura, 262 a 268; aba Texto, primeiro bloco `tab === 'texto'`, 810; `RefineBtn` do painel do slide, 1475)
- Modify: `src/components/ui/editor-chrome.jsx` (`RefineBtn`, 527: atalhos por prop)
- Test: `tests/e2e/editar-por-conversa.spec.js`

**Interfaces:**
- Consumes: Tasks 1 a 4.
- Produces (internas ao monólito):
  - estado `chatMessages` (não entra no documento; zera ao trocar de projeto) e `chatScope`;
  - `sendSlideChat(instruction)`:
    1. plano grátis → `openUpgrade('text')`; outra operação de IA em curso (`getAIGenerationCount() > 0`) → mensagem `Há outra operação de IA em andamento.`;
    2. guarda `projectId` e os `targetIds` (o id do slide ativo, ou todos) **antes** da chamada;
    3. monta o pedido com `buildSlideChatPrompt` (material por `resolveMaterialPromptParts`, limites por `buildPresentationLimitsBlock` só das posições alvo, como `refineSlide` faz) e chama `callAI` com `json: true`, cancelável (`startAIJob`);
    4. ordem: `parseSlideChatResponse` → `applySlideChatEdits` (mesmo `factualSource` de `refineSlide`, `ViralCarrossel.jsx:7626`, e a `instruction`) → `recomposeAfterBlockChange` por slide → `fitSlideToLimits` no slide recomposto (os limites só valem depois da composição: com quadro, a composição zera o corpo e encurta título e apoio);
    5. escopo **slide**: se `needsConfirm`, mensagem `confirm` e nada gravado até a resposta; senão grava com `history.set(updater, { step: true })`, guarda `getStepCount()` na mensagem e acrescenta a mensagem do Moont com `lines` de `summarizeSlideChatChanges(antes, depois)`, a linha `Parte do texto foi para as notas do apresentador.` quando algum slide moveu texto, e `undoable: true`;
    6. escopo **deck**: lotes de `SLIDE_CHAT_BATCH`; nada é gravado; ao fim, mensagem `pending` com as linhas de todos os lotes. Lote que falha (resposta inválida, fato sem fonte, limite) entra na lista como `Slides X a Y: não alterados ({motivo curto}).` e os outros continuam aplicáveis. Slide com `needsConfirm` fica de fora: `Slide N: organizado à mão, não alterado.` `Aplicar tudo` grava tudo num passo só (`{ step: true }`) e a mensagem passa a ter `Desfazer`; `Cancelar` descarta;
    7. projeto trocado durante a chamada → resultado descartado; slide alvo inexistente → `O slide mudou enquanto eu respondia. Nada foi alterado.`;
    8. erros, todos com o slide intacto e `tone: 'error'`: `slide_chat_invalid` → `Não consegui montar essa alteração. Tente pedir de outro jeito.`; `slide_chat_ungrounded` → `Não apliquei: "{claim}" não está no slide, no material nem no pedido.`; `slide_chat_limits` → `O título ficou longo demais para este slide. Peça um título mais curto.`; `text_quota_exhausted` → `Você chegou ao limite de pedidos de texto de hoje.`; `outOfScope` → a `reply` da IA mais o caminho no editor, com os rótulos reais das abas (`SidebarContent.jsx:158` a 164: Imagem para foto, Visual para cores e fontes, Layout para posição);
  - `undoSlideChat(messageId)`: só a última alteração aplicada pela conversa, e só se `getStepCount()` ainda é o valor guardado na mensagem; chama `history.undo()` e marca a mensagem como desfeita. Qualquer passo novo depois dela torna `undoable` falso em todas as mensagens.
  - `SidebarContent`, só em apresentação: a seção Conversa é a primeira da aba Texto, antes do `CardTextFontPanel` (810). O `RefineBtn` do painel do slide (1475) continua onde está, com `onRefine` que manda o pedido para `sendSlideChat` e acrescenta a mensagem à conversa, e com os atalhos da conversa (`SLIDE_CHAT_SHORTCUTS`) no lugar de "Adicione número" e "Mais polêmico" (`editor-chrome.jsx:530`). Em carrossel, nada muda. Props novas: `chatMessages`, `chatScope`, `setChatScope`, `sendSlideChat`, `undoSlideChat`, `applyChatPending`, `cancelChatPending`, `confirmChatRecompose`, `cancelSlideChat`, `chartsAvailable`.

- [ ] **Step 1: Write the failing e2e**, com a simulação de IA de `tests/e2e/modo-livre.spec.js:13` e 69 (`mockApi(page, { session, extra: { '/api/ai/compatible': … } })` e `completion()`) e o projeto de apresentação pronto e o modo Studio semeado (`vc_app_mode: 'studio'`) como em `tests/e2e/presentation-native-blocks.spec.js:16`:
  1. Abrir a aba Texto: seção Conversa visível, antes das fontes. `Mais curto` → uma chamada; apoio menor; mensagem com `→` e as contagens; `Desfazer` devolve o texto exato de antes.
  2. `Em tabela` → `presentationBlocks` com `comparison`; no card, `[data-vc-presentation-block="comparison"]` visível e sem sobreposição com o título (caixas medidas); `Desfazer` devolve texto e layout.
  3. Logo depois de aplicar, editar o título à mão: `Ctrl+Z` desfaz só a edição da pessoa; o Desfazer da mensagem fica inativo.
  4. Resposta simulada com número inventado → documento idêntico ao de antes; mensagem `Não apliquei:`.
  5. `Deck inteiro`, `Mais direto` num deck de 8 slides → 2 chamadas; a segunda simulada como inválida; lista pendente com as linhas dos 6 primeiros e `Slides 7 a 8: não alterados`; documento ainda igual; `Aplicar tudo` grava; um `Desfazer` desfaz tudo.
  6. Slide posicionado à mão + `Em tabela` → pergunta; `Manter como está` não altera; repetir e `Reorganizar` aplica.
  7. Trocar de slide enquanto a resposta está pendente (resposta simulada com atraso) → a alteração cai no slide de origem.
  8. `Enter` envia; `Shift+Enter` quebra linha; campo vazio não envia.
  9. Recarregar → alterações aplicadas continuam; conversa vazia.
  10. No painel do slide (aba Narrativa), `Refinar com IA` com `Mais curto` → a alteração aparece na conversa da aba Texto, com `Desfazer`.
  11. Projeto de carrossel → sem seção Conversa na aba Texto; `Refinar com IA` com os atalhos de hoje.
  12. Capturas em `test-results/editar-por-conversa/`: a seção em 1440 × 900 e 390 × 844; o slide antes e depois de `Em tabela`.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/editar-por-conversa.spec.js --reporter=line`. Expected: FAIL no item 1.
- [ ] **Step 3: Implementar** conforme Interfaces. `refineSlide` e `refineAll` não mudam (carrossel e Livre social continuam neles).
- [ ] **Step 4: Run tudo:** `npm test && npm run build && npx playwright test tests/e2e/editar-por-conversa.spec.js tests/e2e/presentation-native-blocks.spec.js tests/e2e/modo-livre.spec.js --reporter=line`. Expected: PASS.
- [ ] **Step 5: Conferência visual** (regra do projeto): abrir cada captura em tamanho real. Seção alinhada com o resto do painel, foco visível, texto sem corte no celular; slide com tabela legível.
- [ ] **Step 6: Repetir o item 2 em três famílias e no Livre** (Executivo, Editorial, Modular e Livre), com captura de cada uma, e abrir as quatro.
- [ ] **Step 7: Commit**

```bash
git add ViralCarrossel.jsx src/components/SidebarContent.jsx src/components/ui/editor-chrome.jsx tests/e2e/editar-por-conversa.spec.js
git commit -m "feat: editar o slide por conversa na aba Texto, com desfazer"
```

---

### Task 6: Documentação

**Files:**
- Modify: `docs/product/guia-projetos-geracao.md` (seção "Editar por conversa": aba Texto, o que dá para pedir, o que não dá, desfazer, cota)
- Modify: `docs/engineering/controles-geracao-projeto.md` (contrato da resposta, `shared/content-patch.js` com `app: true`, `set(..., { step: true })`, regras de fatos e de recomposição)

- [ ] **Step 1:** escrever as duas seções a partir do spec e do código final.
- [ ] **Step 2:** `npm test && npm run test:e2e` completos. Expected: verdes.
- [ ] **Step 3: Commit**

```bash
git add docs
git commit -m "docs: editar por conversa"
```

**Antes de publicar:** dez pedidos reais do João num deck dele, com IA de verdade, contando quantos saíram como esperado, quantos foram recusados e por quê (pedido do desenho). Publicação (push em `main`) só com o sim do João, informando o horário do deploy.

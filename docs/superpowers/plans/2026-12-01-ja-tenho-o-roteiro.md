# "Já tenho o roteiro": um texto por slide — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No assistente de apresentação, a pessoa entrega um bloco de texto por slide e recebe o deck diagramado, com o texto dela inteiro e literal em cada slide.

**Architecture:** Um módulo puro novo (`own-script.js`) concentra o reconhecimento, os textos de pedido, a conferência de fidelidade e a montagem em código. O roteiro e a redação em lotes recebem `ownScript`. Neste modo, nenhuma rotina reescreve o texto depois da redação: revisão, reparos de repetição, limpezas de texto, acabamento de pares do Livre e reparo de render por IA ficam desligados, e uma conferência final em código garante o literal. O assistente grava `generation.scriptMode: 'own'`.

**Tech Stack:** Vite + React 18, JavaScript (sem TypeScript), Vitest em ambiente `node` (`*.test.js`, componentes com `renderToStaticMarkup`), Playwright (`/api` simulado).

**Spec:** `docs/superpowers/specs/2026-12-01-ja-tenho-o-roteiro-design.md`

**Depende de:** frente 1 (`design.items`, plano `2026-12-01-quadro-por-contagem.md`) já no branch. A Task 6 depende da frente "roteiro editável" (branch `claude/roteiro-teto-tokens`).

## Global Constraints

- Rodar comandos de dentro do worktree da execução (repo aninhado). Nunca `git push` sem pedido do João.
- **Texto literal:** nenhuma palavra do bloco da pessoa é trocada, cortada ou acrescentada no texto visível. O que não cabe vai para as notas. Nada some. A conferência final (`auditOwnScriptFidelity`) roda no resultado que vai para o projeto, depois de todo acabamento.
- O modo nunca liga sozinho: só com `generation.scriptMode === 'own'`, que só existe depois do clique da pessoa.
- Sem o modo, todos os pedidos e todo o fluxo saem idênticos aos de hoje (resumos de `tests/unit/teste8-planejamento-visual.test.js` e `tests/unit/modo-livre-fase3.test.js` inalterados).
- Só apresentação pelo assistente (`CreateProjectFlow`). Carrossel, Livre social, Criar rápido e "Gerar de novo" ficam como estão.
- `presentationPath` fica `'auto'` neste modo; `PRESENTATION_PATHS` e `normalizePresentationPath` não mudam.
- De 2 a 24 slides neste modo; fora dele o mínimo de 5 continua em todos os pontos.
- Neste modo não há chamada de revisão editorial, de reparo de repetição nem de reparo de render por IA.
- Notas do apresentador: `speakerNotes` durante a geração; `slide.caption` no projeto salvo (`ViralCarrossel.jsx:6669`).
- Índices: posições nos pedidos começam em 1; listas em código (`ownScriptReport`, diagnósticos) começam em 0.
- Texto de interface em português do Brasil, sem travessão, no tom do assistente. Nada de globais fora da lista de `scripts/check-undefined.mjs`.
- `npm test`, `npm run check:a11y` e `npm run build` verdes antes de cada commit de tarefa.

## Review Focus

1. Bloco com mais texto do que o slide comporta: o excedente está nas notas, o slide está legível e o aviso final cita o número do slide (Task 3 e Task 5).
2. Bloco com lista (linhas começando com "-", "•", "1." ou "1)"): os itens viram quadro com as mesmas palavras, ou ficam no apoio; nunca somem. Uma linha que começa com "2026." não é marcador (Task 1).
3. Texto com "Slide 1 … Slide 2 …" colado como material **sem** clicar em Usar como roteiro: geração igual à de hoje, com o caminho escolhido (Task 5, segundo e2e).
4. Bloco com "a confirmar", "não informado" ou uma citação da própria pessoa: continua no slide, não vai para o aviso de material nem cai (Task 3).
5. Deck de 3 blocos: gera 3 slides, sem ser corrigido para 5 em nenhum ponto (Task 4 e Task 5).

---

### Task 1: Módulo puro do roteiro próprio

**Files:**
- Create: `src/utils/own-script.js`
- Test: `tests/unit/own-script.test.js`

**Interfaces:**
- Consumes: `parseExplicitCardScript` de `src/utils/structured-card-script.js` (aceita "Slide" sem confirmação; `maxCards` padrão 24); `presentationBlockStrings` de `src/utils/presentation-quality.js`. **Não** usa `parseImportedText` (`import-text.js` apaga rótulos no meio da frase e descarta linhas como "---").
- Produces:
  - `OWN_SCRIPT_LIMITS = { minSlides: 2, maxSlides: 24 }`
  - `OWN_SCRIPT_FIELD_LABELS = { title: ['título', 'titulo', 'headline', 'title'], subtitle: ['subtítulo', 'subtitulo', 'subtitle'], body: ['corpo', 'texto', 'body'] }`. Rótulo só vale no começo de linha, seguido de ":" (sem diferença de maiúsculas).
  - `presentationOwnScript(material, topic = '') → { count, blocks: [{ number, text }], preamble, requiresConfirmation, ambiguity } | null`: tenta `material.content`, depois `topic`, com `maxCards: 24`; `null` fora de 2 a 24 blocos. `preamble` (texto antes do "Slide 1") vai para o briefing do roteiro, nunca para um slide (Task 5).
  - `ownScriptFields(blockText) → { title: string, subtitle: string, body: string, rest: string }`: lê os rótulos de `OWN_SCRIPT_FIELD_LABELS`; linhas sem rótulo vão para `rest`, na ordem.
  - `ownScriptBody(blockText) → string`: o texto do bloco sem os rótulos de campo e sem marcadores de lista no começo de linha, pela expressão `^\s*(?:[-•]|\d{1,2}[.)])\s+` (exige espaço depois do marcador: "2026. Foi" e "1.299,90" ficam).
  - `auditOwnScriptFidelity(slide, blockText) → { ok: boolean, missing: string[], added: string[] }`:
    - palavras = minúsculas, sem acento, só letras e números; número com separador ("1.299,90", "2,5") é uma palavra só;
    - **visível** = `title`, `subtitle`, `bodyAfterImage` e todos os textos de `presentationBlocks` por `presentationBlockStrings` (inclui cabeçalhos de tabela e autor de citação), sem `**`. Não entram `eyebrow` nem nomes de ícone;
    - **notas** = `slide.speakerNotes` quando é texto, senão `slide.caption`;
    - `missing`: palavras de `ownScriptBody(blockText)`, com repetição, que não estão em visível + notas;
    - `added`: palavras do visível que não estão no bloco (um cabeçalho de tabela inventado é texto acrescentado);
    - `ok` quando as duas listas são vazias.
  - `ownScriptOnlyInNotes(slide, blockText) → boolean`: alguma palavra do bloco está só nas notas (define "texto movido para as notas" pelo estado final).
  - `composeOwnScriptSlide(blockText, limits = {}) → { title, subtitle, bodyAfterImage: '', eyebrow: '', presentationBlocks: [], speakerNotes }`:
    - título = campo de título (`ownScriptFields`), senão a primeira linha de `rest`;
    - título acima de `limits.title?.maxChars`: corta no último espaço dentro do limite; o resto do título começa o apoio;
    - apoio = demais campos e linhas, até `limits.subtitle?.maxChars`, cortando em fim de frase; o que sobra vai para `speakerNotes`;
    - `auditOwnScriptFidelity` do resultado é sempre `ok`.
  - `buildOwnScriptPlanBlock(script) → string` e `buildOwnScriptWritingRule(script, positions: number[]) → string` (posições a partir de 1).

**Textos dos pedidos (copiar).**

`buildOwnScriptPlanBlock`:

```
ROTEIRO ENTREGUE PELA PESSOA — PRIORIDADE MÁXIMA:
A pessoa já escreveu a apresentação. A posição N corresponde somente ao BLOCO N abaixo, na mesma ordem. Não funda, reordene, divida, omita nem crie posições.
- question e keyMessage resumem o BLOCO N, sem acrescentar ideia.
- evidence cita trechos literais dos próprios blocos.
- Não siga etapas de caminho narrativo: a sequência é a dos blocos.
- No modo livre, design.items é o número de linhas de lista do BLOCO N (0 sem lista). Esta regra prevalece sobre a orientação de agrupar ou dividir itens.
- scene, visualDirection e design são decisão sua, pela intenção de cada bloco.
<roteiro_por_slide>
BLOCO 1
…
</roteiro_por_slide>
```

`buildOwnScriptWritingRule` (só os blocos das posições do lote):

```
TEXTO LITERAL DA PESSOA — REGRA DESTA REDAÇÃO, ACIMA DE QUALQUER OUTRA INSTRUÇÃO DESTE PEDIDO:
Cada slide desta chamada usa somente o texto do bloco de mesma posição, com as mesmas palavras. Você decide apenas onde cada trecho fica: title, subtitle, bodyAfterImage ou um bloco de presentationBlocks quando o trecho for lista, etapas, números ou comparação.
- Não reescreva, não resuma, não traduza, não corrija e não acrescente palavras, nem em cabeçalhos de tabela. Limites de caracteres, etapas de caminho e regras de estilo deste pedido não autorizam reescrever.
- Rótulos como "Título:" ou "Subtítulo:" indicam o campo e não aparecem no slide.
- O que não couber nos limites da posição vai inteiro para speakerNotes, que aceita até 6000 caracteres e pode repetir trechos do bloco.
- eyebrow: de 1 a 3 palavras tiradas do próprio bloco, em caixa alta, ou "".
<blocos_desta_chamada>
BLOCO 4
…
</blocos_desta_chamada>
```

- [ ] **Step 1: Write the failing tests** em `tests/unit/own-script.test.js`:

```js
const block = 'Título: Por que agora\nO mercado dobrou em 2026.\n- Conversa\n- Age\n- Lembra\n- Pede licença';

it('reconhece blocos "Slide N" e respeita 2 a 24', () => {
  const text = Array.from({ length: 6 }, (_, i) => `Slide ${i + 1}\nTexto do slide ${i + 1}.`).join('\n\n');
  expect(presentationOwnScript({ content: text })).toMatchObject({ count: 6, blocks: expect.any(Array) });
  expect(presentationOwnScript({ content: 'Slide 1\nSó um bloco.' })).toBeNull();
  expect(presentationOwnScript({ content: '' }, text)).toMatchObject({ count: 6 });
  expect(presentationOwnScript({ content: `Contexto do pitch.\n\n${text}` }).preamble).toBe('Contexto do pitch.');
});

it('marcador de lista só com espaço depois', () => {
  expect(ownScriptBody('2026. Foi o ano.\n1. Primeiro\n1) Segundo\n- Terceiro')).toBe('2026. Foi o ano.\nPrimeiro\nSegundo\nTerceiro');
  expect(ownScriptFields('Título: Tese\nTexto: Apoio.\nLinha solta')).toEqual({ title: 'Tese', subtitle: '', body: 'Apoio.', rest: 'Linha solta' });
});

it('aceita redistribuição entre título, apoio, quadro e notas', () => {
  const slide = { title: 'Por que agora', subtitle: 'O mercado dobrou em 2026.', eyebrow: 'O MERCADO',
    presentationBlocks: [{ type: 'icons', items: ['Conversa', 'Age', 'Lembra', 'Pede licença'].map(title => ({ icon: 'check', title, body: '' })) }], speakerNotes: '' };
  expect(auditOwnScriptFidelity(slide, block)).toEqual({ ok: true, missing: [], added: [] });
  expect(auditOwnScriptFidelity({ ...slide, subtitle: 'O **mercado dobrou** em 2026.' }, block).ok).toBe(true);
  expect(auditOwnScriptFidelity({ ...slide, subtitle: '', speakerNotes: 'O mercado dobrou em 2026.' }, block).ok).toBe(true);
  expect(auditOwnScriptFidelity({ ...slide, speakerNotes: undefined, subtitle: '', caption: 'O mercado dobrou em 2026.' }, block).ok).toBe(true);
});

it('recusa palavra trocada, frase nova, frase sumida e cabeçalho inventado', () => {
  const base = { title: 'Por que agora', subtitle: 'O mercado dobrou em 2026.', presentationBlocks: [], speakerNotes: 'Conversa Age Lembra Pede licença' };
  expect(auditOwnScriptFidelity({ ...base, subtitle: 'O mercado triplicou em 2026.' }, block)).toMatchObject({ ok: false, missing: ['dobrou'], added: ['triplicou'] });
  expect(auditOwnScriptFidelity({ ...base, bodyAfterImage: 'Uma oportunidade única.' }, block).added).toEqual(['uma', 'oportunidade', 'unica']);
  expect(auditOwnScriptFidelity({ ...base, speakerNotes: '' }, block).missing).toEqual(['conversa', 'age', 'lembra', 'pede', 'licenca']);
  const table = { ...base, speakerNotes: '', presentationBlocks: [{ type: 'comparison', headers: ['Comportamento', 'Sinal'], rows: [['Conversa', 'Age'], ['Lembra', 'Pede licença']] }] };
  expect(auditOwnScriptFidelity(table, block).added).toEqual(['comportamento', 'sinal']);
});

it('montagem em código nunca perde texto', () => {
  const long = `Título: Tese\n${'Frase de apoio número um. '.repeat(40)}`;
  const slide = composeOwnScriptSlide(long, { subtitle: { maxChars: 220 } });
  expect(slide.title).toBe('Tese');
  expect(slide.subtitle.length).toBeLessThanOrEqual(220);
  expect(slide.speakerNotes.length).toBeGreaterThan(0);
  expect(auditOwnScriptFidelity(slide, long).ok).toBe(true);
  expect(ownScriptOnlyInNotes(slide, long)).toBe(true);
  expect(composeOwnScriptSlide('Primeira linha\nSegunda linha.').title).toBe('Primeira linha');
  const longTitle = composeOwnScriptSlide(`${'palavra '.repeat(30)}\nApoio.`, { title: { maxChars: 90 } });
  expect(longTitle.title.length).toBeLessThanOrEqual(90);
  expect(auditOwnScriptFidelity(longTitle, `${'palavra '.repeat(30)}\nApoio.`).ok).toBe(true);
});

it('os pedidos trazem os blocos certos', () => {
  const script = presentationOwnScript({ content: Array.from({ length: 6 }, (_, i) => `Slide ${i + 1}\nTexto ${i + 1}.`).join('\n\n') });
  expect(buildOwnScriptPlanBlock(script)).toContain('BLOCO 6\nTexto 6.');
  const rule = buildOwnScriptWritingRule(script, [4, 5, 6]);
  expect(rule).toContain('BLOCO 4\nTexto 4.');
  expect(rule).not.toContain('BLOCO 1\n');
});
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/own-script.test.js`. Expected: FAIL, módulo não existe.
- [ ] **Step 3: Implementar** `src/utils/own-script.js` com as assinaturas e os textos acima. Funções puras.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/utils/own-script.js tests/unit/own-script.test.js
git commit -m "feat: módulo do roteiro próprio (reconhecimento, fidelidade literal e montagem em código)"
```

---

### Task 2: Roteiro pelos blocos da pessoa

**Files:**
- Modify: `src/utils/presentation-plan.js` (`buildPresentationPlanPrompt`, 146: parâmetro novo e troca do trecho do caminho, 173 a 177)
- Modify: `src/utils/presentation-planning.js` (`generatePresentationPlan` repassa o parâmetro)
- Test: `tests/unit/own-script-roteiro.test.js`

**Interfaces:**
- Consumes: `buildOwnScriptPlanBlock` de Task 1.
- Produces: `buildPresentationPlanPrompt({ ..., ownScript })` e `generatePresentationPlan({ ..., ownScript }, callAI)`. Com `ownScript`, o pedido não traz `buildPresentationRoadmapPrompt(...)`, a linha "INTENÇÃO DE …" nem `presentationPlanningForRoute(route)`; no lugar entra `buildOwnScriptPlanBlock(ownScript)`. `count` usado é `ownScript.count` (2 a 24; `validatePresentationPlan` aceita de 1 a 72 e exige só capa e fecho pela posição).

- [ ] **Step 1: Write the failing tests:**

```js
it('com roteiro próprio o pedido segue os blocos e não o caminho', () => {
  const prompt = buildPresentationPlanPrompt({ brief: 'Pitch', sources: SRC, count: 6, presentationPath: 'pitch', ownScript: script6 });
  expect(prompt).toContain('ROTEIRO ENTREGUE PELA PESSOA');
  expect(prompt).toContain('BLOCO 6');
  expect(prompt).toContain('Quantidade EXATA: 6 slides');
  expect(prompt).not.toContain(buildPresentationRoadmapPrompt('pitch', 6, { keyMessageLimit: 160 }));
});
it('sem roteiro próprio o pedido é idêntico ao de hoje', () => {
  const input = { brief: 'Pitch', sources: SRC, count: 6, presentationPath: 'pitch' };
  expect(buildPresentationPlanPrompt({ ...input, ownScript: null })).toBe(buildPresentationPlanPrompt(input));
});
it('roteiro de 3 blocos é aceito', async () => {
  const ai = async () => planWithCount(3); // roteiro válido de 3 posições, fontes coerentes com SRC
  const { plan } = await generatePresentationPlan({ brief: 'Pitch', sources: SRC, count: 3, ownScript: script3 }, ai);
  expect(plan.slides).toHaveLength(3);
});
```

  (`SRC` e um roteiro válido: copiar `planWithCount` e `sources` de `tests/unit/zeus-roteiro-e-bloco-icones.test.js:16` a 27; a IA é o segundo argumento.)
- [ ] **Step 2: Run** `npx vitest run tests/unit/own-script-roteiro.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar** conforme Interfaces.
- [ ] **Step 4: Run** `npx vitest run tests/unit/own-script-roteiro.test.js tests/unit/teste8-planejamento-visual.test.js tests/unit/spec11-roteiro-v2.test.js tests/unit/modo-livre-roteiro-v3.test.js tests/unit/presentation-planning.test.js`. Expected: PASS, resumos inalterados.
- [ ] **Step 5: Commit**

```bash
git add src/utils/presentation-plan.js src/utils/presentation-planning.js tests/unit/own-script-roteiro.test.js
git commit -m "feat: roteiro da apresentação segue os blocos entregues pela pessoa"
```

---

### Task 3: Redação literal, conferência e geração sem reescrita

**Files:**
- Modify: `src/utils/editorial-review.js` (`writePresentationBatches`, 1614 a 1748; `generatePlannedPresentation`, 1760: `finish`, 1815; montagem do `generationPrompt`, 1841; acabamento Livre, 1847; revisão e reparos depois de 1865)
- Modify: `src/utils/free-draft.js` (`finishFreeDraft`, 164: opção `{ literal }`)
- Test: `tests/unit/own-script-geracao.test.js`

**Interfaces:**
- Consumes: Task 1 (`auditOwnScriptFidelity`, `composeOwnScriptSlide`, `ownScriptOnlyInNotes`, `buildOwnScriptWritingRule`); Task 2 (`generatePresentationPlan({ ownScript })`).
- Produces, com `config.ownScript` (o objeto de `presentationOwnScript`):
  - **Pedido:** o roteiro é pedido com `ownScript`. Cada lote soma `buildOwnScriptWritingRule(script, posições do lote)` à tarefa. Na tarefa do lote (1650), a frase das notas vira `speakerNotes guarda o texto do bloco que não couber, até 6000 caracteres.` No `generationPrompt` (1841), `FREE_EYEBROW_RULE` não entra (a regra literal já define o eyebrow).
  - **Conferência por lote:** fora do `try/catch` do lote, depois de `batch = acceptRaw(raw)` validar (1671). Cada slide do lote passa por `auditOwnScriptFidelity`.
    - Tentativa 1 reprovada: nova tentativa **do mesmo lote**, sem dividir em posições isoladas, com `previousIssue = { code: 'own_script_changed', slideIndex, missing, added }` (até 20 palavras em cada lista).
    - Tentativa 2 reprovada: cada slide reprovado vira `{ ...slideValidado, ...composeOwnScriptSlide(bloco, limites da posição) }` (mantém `presentationPlan` e `imageQuery` que `attachPresentationPlan` pôs, `presentation-plan.js:437`) e o lote é aceito; diagnóstico `outcome: 'own_script_composed'` com os `slideIndex`.
  - **Falha que não é de acesso** numa posição isolada (resposta inválida, título faltando…), que hoje interrompe o deck (1724 a 1734): neste modo, a posição é montada em código. Os slides de `composeOwnScriptSlide` passam por `attachPresentationPlan` com o roteiro do lote (para ter `presentationPlan` e `imageQuery`) e o deck segue. Erros de acesso (sessão, plano, cota) continuam como hoje.
  - **Acabamento Livre:** `finishFreeDraft(draft, { literal: true })` aplica só o negrito (`applyPlanEmphasisToDraft`) e o rótulo (`fillFreeEyebrows`); `personalityComparison` não roda (ela cria os cabeçalhos "Traço" e "Sem ser", `free-draft.js:68`, e move o apoio para as notas).
  - **Depois da redação, neste modo, não rodam:** a chamada de revisão, os reparos de repetição e, dentro de `finish`, `groundPresentationBlocks` (derrubaria a citação ou o número da própria pessoa), `withoutEchoedSupportLines`, `moveGapNotesOutOfSlides` (tiraria "a confirmar", "não informado" do slide, `factual-grounding.js:506`) e `gapQuestionSlides`. Rodam: `moveOverflowToSpeakerNotes` (2141) para o excesso de apoio e corpo.
  - **Conferência final:** depois de tudo, `auditOwnScriptFidelity` em cada slide; reprovado vira `{ ...slide, ...composeOwnScriptSlide(...) }` e entra em `composedInCode`.
  - **Retorno:** `reviewStatus: 'literal'` (ou `'needs_attention'` só quando a geração ficou incompleta, como hoje); `ownScriptReport: { movedToNotes: number[], composedInCode: number[] }`, índices a partir de 0, `movedToNotes` pelo estado final (`ownScriptOnlyInNotes`).
  - Sem `config.ownScript`, nada muda.

- [ ] **Step 1: Write the failing tests**, no molde de `tests/unit/presentation-generation.test.js` (o rascunho de lote ali se chama `draft()`; `config()` com `presentationPath: 'auto'`, para não ativar `cleanPitchSlide`, e com `presentationTextLimits` das 6 posições, ex.: `{ title: { maxChars: 90 }, subtitle: { maxChars: 220 }, bodyAfterImage: { maxChars: 0 } }`):

```js
it('gera sem revisão e mantém o texto de cada bloco', async () => {
  const ai = vi.fn().mockResolvedValueOnce(plan6()).mockResolvedValueOnce(literalDraft(0)).mockResolvedValueOnce(literalDraft(3));
  const output = await generateReviewedCarousel({ prompt: '', config: config({ count: 6, ownScript: script6 }) }, ai);
  expect(ai).toHaveBeenCalledTimes(3);
  expect(ai.mock.calls[0][0]).toContain('ROTEIRO ENTREGUE PELA PESSOA');
  expect(ai.mock.calls[1][0]).toContain('TEXTO LITERAL DA PESSOA');
  expect(output.reviewStatus).toBe('literal');
  output.result.slides.forEach((slide, i) => expect(auditOwnScriptFidelity(slide, script6.blocks[i].text).ok, `slide ${i + 1}`).toBe(true));
  expect(output.ownScriptReport).toEqual({ movedToNotes: [], composedInCode: [] });
});

it('lote que reescreve ganha uma nova tentativa com as palavras e depois é montado em código', async () => {
  const rewritten = () => { const value = literalDraft(0); value.slides[1].subtitle = 'Texto reescrito pela IA.'; return value; };
  const ai = vi.fn().mockResolvedValueOnce(plan6()).mockResolvedValueOnce(rewritten()).mockResolvedValueOnce(rewritten()).mockResolvedValueOnce(literalDraft(3));
  const output = await generateReviewedCarousel({ prompt: '', config: config({ count: 6, ownScript: script6 }) }, ai);
  expect(ai).toHaveBeenCalledTimes(4);
  expect(ai.mock.calls[2][0]).toContain('own_script_changed');
  expect(ai.mock.calls[2][0]).toContain('reescrito');
  expect(output.ownScriptReport.composedInCode).toEqual([1]);
  expect(output.result.slides[1].presentationPlan).toBeTruthy();
  expect(auditOwnScriptFidelity(output.result.slides[1], script6.blocks[1].text).ok).toBe(true);
  expect(output.result.slides).toHaveLength(6);
});

it('texto acima do limite vai para as notas e é reportado', async () => {
  const long = scriptWithLongBlock(2); // bloco 3 com 2.000 caracteres
  const ai = vi.fn().mockResolvedValueOnce(plan6()).mockResolvedValueOnce(literalDraft(0, long)).mockResolvedValueOnce(literalDraft(3, long));
  const output = await generateReviewedCarousel({ prompt: '', config: config({ count: 6, ownScript: long }) }, ai);
  expect(output.ownScriptReport.movedToNotes).toContain(2);
  expect(auditOwnScriptFidelity(output.result.slides[2], long.blocks[2].text).ok).toBe(true);
});

it('nada reescreve depois da redação', async () => {
  const special = scriptWith({ 1: 'Título: Próximos passos\nA data de lançamento está a confirmar.', 2: 'Título: Personalidade\nBrasileira sem ser caricata. Sofisticada sem ser pretensiosa. Viva sem ser barulhenta.' });
  const ai = vi.fn().mockResolvedValueOnce(plan6(special)).mockResolvedValueOnce(literalDraft(0, special)).mockResolvedValueOnce(literalDraft(3, special));
  const output = await generateReviewedCarousel({ prompt: '', config: config({ count: 6, ownScript: special, freeDesign: true }) }, ai);
  expect(output.result.slides[1].subtitle).toContain('a confirmar');
  expect(JSON.stringify(output.result.slides[2].presentationBlocks)).not.toContain('Traço');
  output.result.slides.forEach((slide, i) => expect(auditOwnScriptFidelity(slide, special.blocks[i].text).ok).toBe(true));
});

it('posição isolada com resposta inválida é montada em código e o deck termina', async () => {
  // lote 2 falha duas vezes, vira posições isoladas; a posição 4 devolve JSON inválido duas vezes
  // esperado: 6 slides, composedInCode contém 3, nenhuma interrupção
});
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/own-script-geracao.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar** conforme Interfaces. Conferir com `git grep -n "reviewStatus"` os consumidores: `'literal'` não pode ser tratado como rascunho (a revisão de 01/12 conferiu que hoje nenhum consumidor o faria).
- [ ] **Step 4: Run** `npx vitest run tests/unit/own-script-geracao.test.js tests/unit/presentation-generation.test.js tests/unit/zeus-roteiro-e-bloco-icones.test.js tests/unit/modo-livre-acabamento.test.js`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/utils/editorial-review.js src/utils/free-draft.js tests/unit/own-script-geracao.test.js
git commit -m "feat: redação literal do roteiro próprio, com conferência final e sem reescrita"
```

---

### Task 4: Assistente (Narrativa, Conteúdo, Quantidade, Revisão)

**Files:**
- Create: `src/components/OwnScriptParts.jsx` (peças de tela do modo, sem estado)
- Modify: `src/components/CreateProjectFlow.jsx` (estado do modo; `minCount`, 123; passo 2, 398; passo 3, 407; passo 4, 413; resumo da estrutura, 434; `create`, 299)
- Modify: `src/utils/create-project-flow.js` (`validCreationCount`, 108)
- Test: `tests/unit/own-script-assistente.test.js`

**Interfaces:**
- Consumes: `presentationOwnScript`, `OWN_SCRIPT_LIMITS` de Task 1.
- Produces:
  - `creationMinCount(productKind, { ownScript = false } = {}) → number`: 2 com o modo em apresentação; 5 em apresentação sem o modo; 1 em carrossel. Usado no lugar do `minCount` fixo (`CreateProjectFlow.jsx:123`), no campo, nos botões e no texto do passo Quantidade.
  - `validCreationCount(value, productKind, { ownScript = false } = {})`: usa `creationMinCount`.
  - `ownScriptGeneration(generation, script) → generation`: `{ ...generation, scriptMode: 'own', presentationPath: 'auto', count: script.count }`.
  - `OwnScriptParts.jsx` exporta `OwnScriptGuide({ found, onGoToContent })`, `OwnScriptNotice({ count, active, onUse, onDrop })` e `OwnScriptCountNote({ count })`, só com os textos abaixo e botões.
  - Com o modo: `PresentationStructureSummary` (434) não aparece; `onCreate(draft)` recebe `ownScriptGeneration(...)`.

**Textos fixos (copiar):**
- Opção do passo Narrativa (primeira da lista): `Já tenho o roteiro` · apoio: `Você traz o texto de cada slide. O Moont diagrama, sem reescrever.` · exemplo: `Slide 1, Slide 2, Slide 3… cada um com o seu texto.`
- Orientação (`OwnScriptGuide`), com a opção marcada: `Cole o texto no campo Texto de apoio, no passo Conteúdo, com um bloco por slide. Comece cada bloco com "Slide 1", "Slide 2" e assim por diante. Se quiser indicar o título, escreva "Título:" na primeira linha do bloco.`
- Sem blocos reconhecidos e a opção marcada: `Ainda não encontrei os blocos "Slide 1", "Slide 2"… no Texto de apoio.` com o botão `Ir para o Conteúdo`.
- `OwnScriptNotice`, modo desmarcado: `Roteiro reconhecido: {N} slides.` com o botão `Usar como roteiro`. Modo marcado: `Roteiro reconhecido: {N} slides. O texto de cada bloco será mantido, na ordem informada.` com o botão `Não usar como roteiro`.
- `OwnScriptCountNote`: `Roteiro reconhecido: {N} slides. Para mudar a quantidade, adicione ou remova blocos "Slide" no conteúdo.`
- Resumo do passo Revisão, linha Narrativa: `Já tenho o roteiro · texto mantido`.

- [ ] **Step 1: Write the failing tests** em `tests/unit/own-script-assistente.test.js` (ambiente `node`, sem `@testing-library`; molde de `renderToStaticMarkup` em `tests/unit/qa-2411-carrossel-6.test.js`):
  - `creationMinCount('apresentacao')` é 5, com `{ ownScript: true }` é 2, em carrossel é 1; `validCreationCount(3, 'apresentacao')` falso e com o modo verdadeiro; 25 falso nos dois;
  - `ownScriptGeneration({ presentationPath: 'pitch', count: 10, tone: 'x' }, { count: 6 })` devolve `{ presentationPath: 'auto', count: 6, scriptMode: 'own', tone: 'x' }`;
  - `OwnScriptNotice` renderiza os dois estados com os textos e os botões; `OwnScriptGuide` com e sem blocos; `OwnScriptCountNote`;
  - leitura do código de `CreateProjectFlow.jsx`: a opção `Já tenho o roteiro` vem antes de `PRESENTATION_PATHS.map` no passo 3 e só quando `isPresentation`.
  As interações (clicar em Usar como roteiro, trava da quantidade, Continuar desabilitado sem blocos, apagar os blocos desmarca o modo) ficam no e2e da Task 5.
- [ ] **Step 2: Run** `npx vitest run tests/unit/own-script-assistente.test.js`. Expected: FAIL.
- [ ] **Step 3: Implementar.** O `explicitCardScript` do carrossel (112 a 116) não muda; o roteiro da apresentação é um `useMemo` separado com `presentationOwnScript(material, topic)`. Apagar os blocos do texto com o modo marcado desmarca o modo e volta o caminho para `auto`.
- [ ] **Step 4: Run** `npx vitest run tests/unit/own-script-assistente.test.js && npm run check:a11y`. Expected: PASS, e a saída de `check:a11y` não lista os arquivos novos.
- [ ] **Step 5: Commit**

```bash
git add src/components/OwnScriptParts.jsx src/components/CreateProjectFlow.jsx src/utils/create-project-flow.js tests/unit/own-script-assistente.test.js
git commit -m "feat: opção Já tenho o roteiro no assistente de apresentação"
```

---

### Task 5: Ligação no app, aviso final e geração completa

**Files:**
- Modify: `ViralCarrossel.jsx`:
  - `handleGenerate`, perto de 5966: leitura do roteiro e confirmação;
  - correção para 5 slides, 6046 (`clampPresentationSlideCount`);
  - bloco de caminho do pedido base, 6138;
  - `config`, 6335;
  - acabamento Livre no monólito, 6468;
  - limpeza de título e apoio, 6574 e 6575 (`stripLeadingSlideCardLabel`, que aplica `stripBriefingNotes`);
  - avisos pós-geração, 6850, e lista de texto movido para as notas, 7240;
  - reparo de render, 7171 (`repairRenderedPresentation`);
  - `createAndGenerateProject`, 7465 (recusa de menos de 5).
- Modify: `src/utils/presentation.js` (`buildApresentacaoPackBlock`, 377: corte para 5)
- Test: `tests/e2e/ja-tenho-o-roteiro.spec.js`

**Interfaces:**
- Consumes: Tasks 1 a 4.
- Produces (internas ao monólito):
  - `handleGenerate({ ..., scriptMode })`. Com `scriptMode === 'own'` em apresentação e sem remix: `presentationOwnScript(material, rawTopic)`. Se `requiresConfirmation`, o mesmo `window.confirm` do carrossel com "slides" no lugar de "cards". Recusado ou `null`: segue sem o modo (geração comum, caminho `auto`) e avisa por `toast`: `Não reconheci os blocos do roteiro. Gerei pelo caminho automático.`
  - Reconhecido:
    - `count = script.count`, sem passar por `clampPresentationSlideCount` nem pela recusa de 7465; `buildApresentacaoPackBlock` recebe o número real (2 a 24);
    - `presentationPathId = 'auto'`, `config.ownScript = script`;
    - o pedido base não traz o bloco de etapas do caminho (6138);
    - `script.preamble` entra no briefing do roteiro (`planningBrief`), não em slide;
    - limpeza de título e apoio (6574 e 6575) não roda;
    - acabamento Livre no monólito (6468) chama `finishFreeDraft(draft, { literal: true })`;
    - reparo de render (7171): vai direto a `overflowFallbackPatches`, sem chamada de IA.
  - Avisos: `ownScriptReport.movedToNotes` entra na mesma lista de "texto movido para as notas" que a conferência de render já monta (7240), sem aviso duplicado. `composedInCode` não vazio soma a `materialNotice`: `Slides {lista}: o Moont manteve seu texto em título e apoio, sem quadro.` (números a partir de 1).

- [ ] **Step 1: Write the failing e2e**, no molde de `tests/e2e/modo-livre-geracao-real.spec.js` (simulação de `/api/ai/compatible` como em `tests/e2e/modo-livre.spec.js:13` e 69):
  1. Assistente de apresentação; no Texto de apoio, uma linha de contexto e 6 blocos "Slide N" (um com lista de 4 itens, um com 2.000 caracteres, um com "a confirmar"); clicar `Usar como roteiro`; a quantidade aparece travada em 6; estilo Livre; texto primeiro; `Criar e gerar 6 slides`.
  2. Chamadas: 1 de roteiro (com `ROTEIRO ENTREGUE PELA PESSOA` e a linha de contexto no briefing), as de redação (com `TEXTO LITERAL DA PESSOA`), nenhuma de revisão e nenhuma de reparo de render.
  3. Projeto com 6 slides na ordem; para cada slide, toda palavra do bloco está no texto visível ou nas notas (`slide.caption`), conferido no teste com a mesma regra de `auditOwnScriptFidelity` aplicada ao doc salvo.
  4. O slide da lista tem `presentationBlocks` com 4 itens; "a confirmar" está no slide; o aviso final cita o slide longo uma vez.
  5. Segundo teste: mesmo material, sem clicar em `Usar como roteiro`, caminho Pitch → geração comum (roteiro com etapas do caminho, revisão chamada).
  6. Terceiro teste: 3 blocos → `Criar e gerar 3 slides`; o projeto tem 3 slides.
  7. Quarto teste: marcar o modo e apagar os blocos do texto → o modo é desmarcado e o Continuar do passo Narrativa fica desabilitado com a mensagem `Ainda não encontrei…` enquanto a opção estiver marcada sem blocos.
  8. Capturas: passo Narrativa e passo Conteúdo com o aviso (1440 × 900 e 390 × 844) e os 6 slides (1920 × 1080) em `test-results/ja-tenho-o-roteiro/`.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/ja-tenho-o-roteiro.spec.js --reporter=line`. Expected: FAIL no item 1 ou 2.
- [ ] **Step 3: Implementar** conforme Interfaces, sem mexer no caminho sem `scriptMode`.
- [ ] **Step 4: Run tudo:** `npm test && npm run build && npx playwright test tests/e2e/ja-tenho-o-roteiro.spec.js tests/e2e/modo-livre-geracao-real.spec.js tests/e2e/presentation-editorial-paths.spec.js tests/e2e/presentation-render-repair.spec.js --reporter=line`. Expected: PASS.
- [ ] **Step 5: Conferência visual** (regra do projeto): abrir cada captura em tamanho real. Conferir alinhamento e foco do aviso e da opção nova; nos slides, texto sem corte e o quadro da lista legível.
- [ ] **Step 6: Documentar** em `docs/product/guia-projetos-geracao.md` (seção "Já tenho o roteiro": como formatar, o que o Moont decide, o que vai para as notas, de 2 a 24 slides) e em `docs/engineering/controles-geracao-projeto.md` (`generation.scriptMode`, `config.ownScript`, `ownScriptReport`, `reviewStatus: 'literal'`, rotinas desligadas no modo).
- [ ] **Step 7: Commit**

```bash
git add ViralCarrossel.jsx src/utils/presentation.js tests/e2e/ja-tenho-o-roteiro.spec.js docs
git commit -m "feat: já tenho o roteiro, apresentação diagramada com o texto da pessoa"
```

---

### Task 6 (condicional): sem pausa de revisão do roteiro neste modo

Só executar se o passo Revisão já tiver a escolha "Revisar o roteiro antes" (frente do roteiro editável: `generation.planFirst` em `CreateProjectFlow.jsx`). Se não tiver, pular e registrar a pendência.

- [ ] **Step 1: Write the failing test** em `tests/e2e/ja-tenho-o-roteiro.spec.js`: com o modo marcado, o grupo `Como você quer criar?` não aparece e a geração não para no roteiro; desmarcando o modo, o grupo volta com a última escolha.
- [ ] **Step 2: Run** `npx playwright test tests/e2e/ja-tenho-o-roteiro.spec.js --reporter=line`. Expected: FAIL.
- [ ] **Step 3: Implementar** em `CreateProjectFlow.jsx` (`planFirst: false` no `onCreate` com o modo).
- [ ] **Step 4: Run** o mesmo comando e `tests/e2e/roteiro-editavel.spec.js`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/components/CreateProjectFlow.jsx tests/e2e/ja-tenho-o-roteiro.spec.js
git commit -m "feat: roteiro próprio gera direto, sem a pausa de revisão do roteiro"
```

**Antes de publicar:** rodar a geração com 2 ou 3 roteiros reais do João (pedido do desenho, item "Não confirmado") e contar quantos slides tiveram texto movido para as notas. Publicação (push em `main`) só com o sim do João, informando o horário do deploy.

# Diretor criativo — plano de implementação

Desenho: [2026-12-02-diretor-criativo-design.md](../specs/2026-12-02-diretor-criativo-design.md)
Branch: `claude/diretor-criativo` (worktree `_worktrees/moont-diretor-criativo`, base d351ff6)

> **Revisão de 02/12 (decisão do João em 02/12: ideia central do deck +
> ideia do texto de cada página; o diretor roda depois da redação).** Muda a
> tarefa 1 (entrada com o texto das páginas; saída com `centralIdea`,
> `pageIdea`, `visualMetaphor`; códigos `central_idea_missing` e
> `page_idea_missing`) e a tarefa 2 (o passo roda sobre o resultado final,
> depois da revisão, também no rascunho incompleto; as cenas novas vão para
> `slide.presentationPlan.scene` e `slide.imageQuery`).

Portões em toda tarefa: `npm test`, `node scripts/check-undefined.mjs`,
`npm run check:a11y`, `npm run build`. Sem push. Commit por tarefa.

## Tarefa 1 — módulo puro `src/utils/creative-director.js`

Funções exportadas, sem rede:

- `creativeDirectorSlides(plan, slides?)`: slides com foto (`design?.photo !==
  'none'` e cena no roteiro; roteiro v2 sem `design` conta como com foto) com
  `{ index, stage, question, keyMessage, scene }`; com os slides escritos, só
  as páginas escritas com `imageQuery`, mais `title`, `subtitle`, `body` e
  `blocks` (resumo só de texto).
- `referenceIdentityToAvoid(referenceVisualAnalysis)`: texto de
  `evidence.subjects` (até 400 caracteres) e a lista de termos marcantes
  (cabelo, roupa, acessórios) para a auditoria. Sem leitura: `''` e `[]`.
- `buildCreativeDirectorPrompt({ plan, brief, userInstructions, language,
  referenceVisualAnalysis })` → `{ system, user }`. Em português, pede o JSON
  do desenho, regras da tabela com os números, elenco diferente da pessoa da
  referência, campos de cena em inglês, sem texto/logo/número na imagem.
- `parseCreativeDirectorResponse(raw, plan)` → `{ cast, scenes }` ou lança
  erro com `code: 'creative_director_invalid'`. Aceita string JSON ou objeto;
  usa `parseJsonWithMissingClosers` (já existe) para JSON quebrado. Corta cada
  campo em 240 caracteres; `cast` 1–8; ids `c1..`; devolve também
  `centralIdea` e, por cena, `pageIdea` e `visualMetaphor`.
- `auditCreativeDirection({ cast, scenes }, plan, { avoidTerms })` → lista
  `{ code, index? , castId? }` com os códigos: `cast_overused`,
  `desk_overused`, `shot_overused`, `setting_overused`, `few_peopleless`,
  `generic_subject`, `reference_identity`, `scene_missing`, `scene_extra`,
  `cast_unknown`, `central_idea_missing`, `page_idea_missing`. Reaproveitar `sceneWords`/normalização de
  `presentation-plan.js` (exportar o que faltar, sem mudar comportamento).
- `auditPlanScenes(plan, opts)`: mesma régua aplicada às cenas originais do
  roteiro (sem elenco: sujeito genérico conta, personagem não).
- `mergeCreativeDirection(plan, { cast, scenes }, diagnostics)` → plano novo
  (imutável): cena de cada slide com foto substituída; `subject` = descrição
  do personagem + sujeito da cena; `action` termina com `; key element: …;
  visual metaphor: …`; `scene.director = true`, `scene.pageIdea`,
  `scene.visualMetaphor`; `plan.cast`, `plan.creativeDirection` (com
  `centralIdea`). Slides sem foto intactos.
- `applyCreativeDirectionToDraft(draft, plan)`: leva a cena dirigida a
  `slide.presentationPlan.scene` e `slide.imageQuery` dos slides escritos.

Conferir se `scene.director`, `plan.cast` e `plan.creativeDirection`
sobrevivem aos normalizadores que tocam `presentationPlan` (validador,
`approvedPlanResult`, `plan-review-state`, gravação do projeto). Se algum
remove campos desconhecidos, ajustar só para manter esses três.

Testes `tests/unit/creative-director.test.js`: cada código da auditoria com
caso positivo e negativo; parse com JSON quebrado; merge preserva slides sem
foto e não muda nada além da cena; fixture com as 15 cenas do ZEUS 5 (as do
projeto 4yzqli1: pessoa+mesa+notebook) mostra `generic_subject` e
`desk_overused` em `auditPlanScenes`.

## Tarefa 2 — passo na geração

- `runCreativeDirector({ plan, planning, config, aiOptions, onStage }, callAI)`
  em `creative-director.js`: chamada JSON com o modelo de texto da
  apresentação (`presentationAIOptions`, temperature 0.7, maxTokens 6000,
  thinking desligado). Auditoria; com problema, **um** reparo (mesma conversa:
  resposta anterior + problemas). Escolhe a melhor; compara com
  `auditPlanScenes` do roteiro; devolve `{ plan, diagnostics }`. Qualquer
  erro (rede, parse, cancelamento não) vira `status: 'failed'` com o plano
  original. Cancelamento (`throwIfGenerationCancelled`) propaga.
- `generatePlannedPresentation` (`src/utils/editorial-review.js`): depois da
  redação e da revisão, sobre o resultado final (todos os caminhos de
  `finish`, inclusive o rascunho incompleto), chama o diretor quando é Livre
  de apresentação (`config.freeDesign`), `presentationPlanSchema(plan) >= 2`
  e há página escrita com foto. `planOnly` não chama. Devolve o plano dirigido
  e o resultado com as cenas novas. `onStage?.('directing')` depois de
  'reviewing'; rótulo "Dirigindo as cenas".
- `planningDiagnostics` ganha `creativeDirection` (vai para
  `presentationQuality` como os outros diagnósticos).

Testes de integração (no padrão dos de `generatePlannedPresentation`): IA
simulada recebe roteiro → redação → revisão → diretor nessa ordem; o diretor
recebe o texto final das páginas; cenas do diretor em `plan`,
`presentationPlan.scene` e `imageQuery`; diretor com JSON inválido duas vezes
mantém cenas e registra `failed`; rascunho incompleto dirige só as páginas
escritas; `planOnly` e estilos fixos não chamam o diretor.

## Tarefa 3 — anexos e estilo escrito no estágio de imagem

- `src/utils/image-direction.js`: exportar
  `presentationStyleAttachments({ slide, baseRefs, referenceVisualAnalysis,
  fmt })` → `baseRefs` ou `[]`. `[]` só quando: apresentação, slide
  `presentationPresetId === 'presentation_free'`, sem referência do próprio
  card (`slideReferenceDescriptors(slide).length === 0`),
  `slide.presentationPlan?.scene?.director === true` e leitura normalizada com
  síntese.
- `composeImageDirection`: quando `baseReferenceCount === 0` e há leitura com
  síntese num slide Livre de apresentação, `referenceDirection` = síntese +
  ` Palette: …` + ` Finish: …` + ` Graphics: …` (de `evidence`, cada um até
  300 caracteres). Com anexos, fica como hoje.
- `ViralCarrossel.jsx`: nas chamadas de imagem de apresentação (geração ~7075,
  refazer uma imagem ~5550, imagens do modelo ~8442) passar
  `presentationStyleAttachments(...)` no lugar de `baseRefs` em `refImages` e
  em `baseReferenceCount`. Nada muda para carrossel e estilos fixos.

Testes: helper (cada condição), prompt final via `planImagePrompt` sem o
bloco STYLE REFERENCE e com a paleta quando os anexos saem; prompt idêntico
ao de hoje quando os anexos ficam.

## Tarefa 4 — documentos e conferência final

- `docs/product/guia-projetos-geracao.md` e
  `docs/engineering/referencias-imagem-plano.md`: passo do diretor e regra
  nova de anexos (com a data e o teste de 02/12).
- e2e: o mock de `/api` do fluxo de apresentação precisa responder à chamada
  nova; ajustar os specs que contam chamadas de texto.
- Revisão final da branch inteira.

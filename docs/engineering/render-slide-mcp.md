# Spec — tool MCP `render_slide` (PNG de um slide)

Status: rascunho para aprovação · 04/12/2026 · só documento, nada implementado.
Base lida: `CLAUDE.md`, `api/mcp.js`, `plugins/moont/README.md`, `shared/content-patch.js`, `src/hooks/useExport.js`,
`src/utils/library-sync.js`, `src/utils/cloud-image-assets.js`, `api/library-sync.js`, `api/_lib/library-sync-store.js`,
`api/_lib/agent-image-generation.js`, `api/_lib/agent-visual-batch.js`, `vercel.json`, `src/main.jsx`, `ViralCarrossel.jsx` (árvore de export).

## 0. O que o código confirma ou corrige na avaliação anterior

| Ponto da avaliação | Situação no código | Veredito |
|---|---|---|
| Não há render no servidor | Nenhuma dependência de navegador headless em `dependencies`; `@playwright/test` só em dev. O export é 100% no navegador. | Confirmado |
| Reaproveitar o export atual | O export roda `html2canvas` sobre a árvore oculta `[data-vc-export-tree]` em `ViralCarrossel.jsx` (`SlideCard … forExport scale={1}`), com `waitForExportFonts`, `waitForPhotoFraming` e `vcPrepareHtml2CanvasClone`. As derivações (`slideForFormatDisplay`, `usePhotoFraming`, `brandForFormatDisplay`) já são módulos separados. A rota de render pode montar só `SlideCard`, sem carregar o chunk do monólito (`ViralCarrossel-*.js`, 1,8 MB). | Confirmado, com ajuste: a rota é uma entrada enxuta, não o editor |
| Memória de 2–3 GB | No Fluid compute da Vercel as opções são 2 GB/1 vCPU (padrão) ou 4 GB/2 vCPU, e a escolha vale para **todas** as funções do projeto (painel). Não existe 3 GB. `vercel.json` não define `functions` nem memória. | **Corrigido**: ficar em 2 GB (suficiente para 1 página do Chromium). Subir para 4 GB encarece todas as funções |
| Limite de função | 250 MB descompactados por função; `maxDuration` é por arquivo (`export const config`), hoje até 300 s (`api/mcp.js`). Pro permite até 800 s. | Confirmado; `@sparticuz/chromium` cabe |
| Fotos só no aparelho saem sem imagem | Existe mídia na nuvem: Vercel Blob privado via `library-sync-store` (`original_<sha256>` e `original_chunks_<sha256>`), referenciada por `bgImageAssetId`, `logoImageAssetId`, `refImageAssetId` e `kit.logo.assetId`. Imagens do `generate_slide_image` já são gravadas lá. Foto só no aparelho = card com `bgImageId` (IndexedDB) e sem `bgImageAssetId`. | Confirmado e detectável por card |
| (não citado antes) Vídeo | `videoId` vive no `video-store` (IndexedDB) e nunca é sincronizado. | **Novo**: card com vídeo sai sem o vídeo |
| (não citado antes) Escala | O export usa escala 3 (Feed 4:5 → 3240×4050, PNG de 5–15 MB). Inviável como base64 numa resposta MCP. | **Novo**: padrão escala 1 |
| (não citado antes) Fontes | Chromium em Lambda não tem fontes de sistema nem emoji. Fonte de marca enviada (`customTitleFont.dataUrl`) provavelmente viaja no manifesto (`stripRuntime` só remove `data:image/`), mas falta confirmar. | **Novo**: risco de divergência |
| 3–5 dias | Somando a rota enxuta, token, endpoint de dados, limites e teste de paridade, a conta dá 4–6 dias (seção 8). | **Corrigido**: 4–6 dias |
| ~US$ 0,0005 por PNG; cold start 3–8 s + 2–5 s por slide | Ordem de grandeza confere com a tabela Fluid (CPU ativa + memória provisionada + invocação + transferência). Medir na fatia 0. | Confirmado como estimativa |

## 1. Objetivo
Um agente conectado por OAuth pede o PNG de **um** slide de um projeto da própria conta e recebe a imagem igual ao que o
botão "Exportar PNG" do app geraria a partir da versão salva na nuvem, para conferir visualmente uma edição feita por
`apply_text_edit`, `apply_visual_edit` ou `generate_slide_image`.

## 2. Não-objetivos (v1)
- Carrossel inteiro, ZIP ou PDF numa chamada (o agente chama uma vez por slide).
- Renderizar o estado local do aparelho que ainda não foi sincronizado.
- Vídeo, GIF, MP4 ou quadro animado.
- Formatos alternativos de `doc.formatViews` (só o formato do projeto).
- Escrever no projeto, consumir crédito de imagem ou alterar qualquer campo.
- Expor a tool no plugin local `plugins/moont` (stdio) — fica para decisão D10.

## 3. Contrato da tool

Nome `render_slide` · `readOnlyHint: true`, `idempotentHint: true` · `securitySchemes: [{ type: 'oauth2', scopes: ['projects:read'] }]`.

Entrada (`additionalProperties: false`):

| Campo | Tipo | Regra |
|---|---|---|
| `projectId` | string, obrigatório | mesmo formato aceito por `get_project_content` |
| `slideId` | string, ≤ 500 | exatamente um entre `slideId` e `slideIndex` |
| `slideIndex` | integer ≥ 1 | posição 1-based na ordem do projeto |
| `scale` | integer, enum `[1, 2]`, padrão 1 | 1 = tamanho real do formato (1080×1350, 1080×1080, 1080×1920 ou 1920×1080) |
| `delivery` | enum `inline` \| `url` \| `auto`, padrão `auto` | `auto` = inline até 1,5 MB de PNG, senão URL |
| `baseVersion` | integer ≥ 1, opcional | se enviado e diferente da versão na nuvem → `project_conflict` com `cloudVersion` |
| `requireMedia` | boolean, padrão false | true transforma aviso de mídia ausente em erro |

Saída de sucesso (resultado MCP):
- `content[0]`: `{ type: 'image', data: <base64>, mimeType: 'image/png' }` quando inline.
- `content[1]`: `{ type: 'text', text: JSON }` com o mesmo `structuredContent`.
- `structuredContent`: `{ projectId, slideId, slideIndex, version, format, width, height, scale, bytes, delivery,
  url?, expiresAt?, warnings: [{ code, slideId, detail }], renderer: { build, ms, cold } }`.
- URL temporária: `https://moont.ai/api/render-file/<id>?sig=…`, assinada, válida 10 min, sem cookie; arquivo no Blob privado,
  apagado pelo cron diário já existente (`cleanup-image-references`, sem cron novo).

Avisos (não impedem o PNG): `render_photo_device_only`, `render_logo_device_only`, `render_video_omitted`,
`render_external_image_blocked`, `render_emoji_fallback`.

Erros (`isError: true`, mesmo envelope de `api/mcp.js`, campo `code`):

| code | Quando | Campos extras |
|---|---|---|
| `render_invalid_input` | ids malformados, os dois ou nenhum entre `slideId`/`slideIndex` | `path` |
| `render_project_not_found` | projeto não existe **ou é de outra conta** (mesma resposta) | `projectId` |
| `render_slide_not_found` | id ausente ou índice fora do intervalo | `count` |
| `project_conflict` | `baseVersion` diferente | `cloudVersion` |
| `render_media_missing` | `requireMedia: true` e falta mídia | `slideIds` |
| `render_font_unavailable` | fonte do card não carregou (mesma regra do export do navegador, que também recusa) | `detail` |
| `render_rate_limited` | limite por conta | `retryAfterSec`, `limit` |
| `render_daily_limit` | teto diário da conta ou global | `limit`, `remaining` |
| `render_busy` | instância já com 2 páginas abertas | `retryAfterSec` |
| `render_timeout` | passou de 45 s | — |
| `render_too_large` | PNG > 8 MB mesmo com URL | `bytes` |
| `render_unavailable` | kill switch `RENDER_SLIDE_ENABLED=false` ou Chromium não abriu | — |
| `subscription_inactive` | já existente no `authenticateAgentRequest` | — |

## 4. Autorização e limites
1. `api/mcp.js` autentica como hoje (`authenticateAgentRequest`, escopo `projects:read`); `render_slide` **não** entra em `writeNames`.
2. Toda leitura usa `agent.ownerId`. Nenhum caminho aceita `ownerId` vindo da entrada ou do token de render sem conferir a assinatura.
3. Projeto de outra conta responde `render_project_not_found`, sem diferenciar de inexistente.
4. Limites por conta (`consumeRateLimit`, `keyPrefix: 'mcp-render'`, `subject: ownerId`): 20 renders/10 min, 150/dia;
   1 render simultâneo por conta. Teto global: 5.000/dia (≈ US$ 2,50) + kill switch por variável de ambiente.
5. O limite genérico do MCP (120/min por token) continua valendo antes destes.
6. Render não consome crédito de imagem do plano (D9).

## 5. Arquitetura

```
agente ──MCP──▶ api/mcp.js (render_slide)
                 │ valida entrada, lê projeto (ownerId), resolve slide, checa limites
                 │ assina token de render (60 s)
                 ▼
               api/render-slide.js  (função separada, Chromium; maxDuration 60, 2 GB)
                 │ puppeteer-core + @sparticuz/chromium, contexto anônimo por pedido
                 ▼ abre https://moont.ai/render/slide#t=<token>   (origem fixa)
               rota /render/slide (entrada enxuta do SPA)
                 │ GET /api/render-data   (Authorization: Render <token>) → slide, brand, preset, fmt, versão
                 │ GET /api/render-asset?id=…  (mesmo token) → bytes da foto/logo do Blob privado
                 │ monta SlideCard forExport + mesmas esperas do export → html2canvas → PNG
                 ▼ window.__renderResult = { png, warnings }
               api/render-slide.js devolve PNG → mcp.js responde inline ou grava Blob e devolve URL
```

Decisões de arquitetura:
- **Função separada.** O Chromium não entra em `api/mcp.js`: deixaria o cold start de todas as tools 3–8 s mais lento. `mcp.js`
  chama `api/render-slide.js` por HTTPS com cabeçalho HMAC interno (`RENDER_INTERNAL_SECRET`).
- **Mesmo motor do navegador.** Dentro do Chromium roda o mesmo `html2canvas` com as mesmas opções de `renderSlideToCanvas`
  (extrair essa função de `useExport.js` para `src/utils/render-slide-canvas.js` sem mudar o comportamento do app). `page.screenshot`
  só como plano B: renderiza "melhor", mas diverge do export que o usuário baixa.
- **Rota enxuta.** `src/main.jsx` ganha `path === '/render/slide'` → `import('./RenderSlidePage.jsx')`, que importa só `SlideCard`,
  `slideForFormatDisplay`, `usePhotoFraming`, `brandForFormatDisplay`, `waitForExportFonts`, `waitForPhotoFraming` e o helper de canvas.
  Sem analytics, sem login, sem sync, sem IndexedDB. Página marca `data-render-ready` ao terminar.
- **Token de render.** HMAC-SHA256 com `RENDER_TOKEN_SECRET`; carga `{ sub: ownerId, pid, sid, ver, scale, exp: agora+60s, jti }`.
  Vai no **fragmento** (`#t=`), que não chega a logs de servidor nem a `Referer`; a página o envia por cabeçalho. `jti` de uso único em
  `/api/render-data` (gravado no store de rate limit/Postgres por 2 min); `/api/render-asset` aceita o mesmo token até expirar. Não contém
  nem deriva do bearer OAuth.
- **Dados.** `/api/render-data` reaproveita o leitor de `agent-visual-batch` (`getAgentProject`, que já lê do Postgres por `ownerId`) e devolve
  o slide com campos visuais, `brand` e `kit` resolvidos, sem bytes. A versão devolvida tem de bater com `ver` do token (senão 409).
- **Imagens.** `/api/render-asset` só serve `assetId` presente no slide/brand do token e usa `getLibraryAsset(ownerId, assetId)`
  (já particionado por conta, com partes). A página converte para `blob:` antes de montar o card.
- **Só no aparelho.** Detecção antes de abrir o Chromium: `bgImageId` sem `bgImageAssetId` → `render_photo_device_only`; logo local sem
  `assetId` → `render_logo_device_only`; `videoId` → `render_video_omitted`. O card é desenhado como no app quando a foto falta (estado
  sem foto), e o texto do aviso orienta: "Abra o projeto no aparelho onde a foto foi colocada para sincronizar e chame de novo."
- **Fontes.** Google Fonts (`fonts.googleapis.com`/`fonts.gstatic.com`) e fontes locais de apresentação (mesma origem) carregam como no app.
  Fonte de marca enviada: confirmar na fatia 0 que `customTitleFont.dataUrl` chega no manifesto; se não chegar, aviso + fallback da lista.
  Emoji: empacotar Noto Color Emoji (~10 MB) ou aceitar aviso `render_emoji_fallback` (D8).
- **Rede do Chromium.** `page.setRequestInterception(true)`; permite só `https://moont.ai/*`, `fonts.googleapis.com`, `fonts.gstatic.com`,
  `data:` e `blob:`. Bloqueia todo o resto (analytics, IPs, `http:`, `file:`, metadados de nuvem). URL `https:` legada salva num card é
  bloqueada → `render_external_image_blocked`.
- **Isolamento.** `browser.createBrowserContext()` por pedido, fechado no `finally`; browser reaproveitado entre pedidos da mesma instância
  (corta o cold start), semáforo de 2 páginas por instância (Fluid divide instância entre pedidos).
- **Preview da Vercel.** Em deploy de preview a origem é `VERCEL_URL` com `x-vercel-protection-bypass`; em produção, origem fixa `moont.ai`.
  Nunca vem da entrada.

## 6. Custo e limites

| Item | Valor de trabalho | Fonte/obs. |
|---|---|---|
| Memória | 2 GB / 1 vCPU (padrão Fluid) | não mexer no painel |
| `maxDuration` | 60 s em `render-slide.js`; corte interno em 45 s | `mcp.js` já tem 300 s |
| Pacote | ~65 MB (`@sparticuz/chromium` comprimido) + `puppeteer-core` + fonte emoji opcional | limite 250 MB descompactado; versão do Chromium casada com a do `puppeteer-core` |
| Cold start | 3–8 s (descompactar Chromium em `/tmp` + abrir) | medir na fatia 0 |
| Por slide (quente) | 2–5 s (carregar rota, fontes, foto, html2canvas) | medir |
| Preço | ≈ US$ 0,0002–0,0006 por PNG (CPU ativa + GB-h provisionado + invocação + ~1–3 MB de transferência) | conferir tabela da região escolhida (D7) |
| Teto de gasto | 5.000 renders/dia ≈ US$ 2,50/dia no pior caso | kill switch imediato |
| Tamanho do PNG | escala 1: 0,3–3 MB; escala 2: 1–8 MB | `auto` passa para URL acima de 1,5 MB |

Não usar `@sparticuz/chromium-min` (baixa o binário de uma URL no cold start: mais lento e mais uma dependência externa).

## 7. Riscos

| Risco | Mitigação |
|---|---|
| SSRF pelo Chromium | origem montada no servidor; ids validados por regex; interceptação com lista de permissão; sem navegação fora da origem; sem `file:` |
| Vazamento entre contas | `ownerId` só do OAuth; token HMAC amarrado a owner+projeto+slide+versão, 60 s, `jti` de uso único; `getLibraryAsset` por `ownerId`; asset precisa estar no slide do token; contexto de navegador novo por pedido; "não encontrado" igual para alheio e inexistente; teste dedicado (seção 8) |
| Custo descontrolado | limites por conta e global, semáforo, kill switch, alerta quando o contador global passar de 70% do teto |
| PNG do servidor diferente do export do navegador | mesmo `html2canvas` e mesmas esperas; mesmas fontes; teste de paridade com tolerância; `renderer.build` na saída para rastrear |
| Versão na nuvem atrasada em relação ao aparelho | saída traz `version`; descrição da tool diz que o PNG é da versão sincronizada; `baseVersion` opcional |
| Página de render vira superfície pública | rota não lê cookie nem IndexedDB; sem token válido mostra vazio; `noindex`; sem analytics |
| Token em log | fragmento de URL + cabeçalho; nunca em query string |
| Chromium em pico de memória | 1 página por render, 2 por instância, fecha contexto sempre; erro `render_busy` em vez de OOM |

## 8. Plano de testes
Unit (Vitest, `tests/unit`):
- assinatura/verificação do token: válido, expirado, adulterado, outro segredo, `jti` repetido.
- validação de entrada: `slideId` e `slideIndex` juntos/ausentes, índice 0 e fora do intervalo, `scale` fora do enum.
- resolução de slide e detecção de mídia: foto na nuvem, só no aparelho, vídeo, logo local, URL externa.
- escolha inline × URL por tamanho; mapeamento de erros para `code`.
- `render_slide` presente em `MCP_TOOLS` com `projects:read` e fora de `writeNames`.

Integração com mocks (`tests/integration`, `/api` real com stores em memória):
- `mcp.js` com renderer mockado devolve `content[0].type === 'image'` e `structuredContent` completo.
- projeto de outra conta → `render_project_not_found`; slide de outro projeto no token → 401 em `/api/render-data`.
- `/api/render-asset` com `assetId` fora do slide do token → 404; com token expirado → 401.
- limites: 21º render em 10 min → `render_rate_limited`; kill switch → `render_unavailable`.
- interceptação: lista de permissão testada com `request` falso (permitir/bloquear por URL).

E2E (Playwright contra `vite preview`, `/api` mockado como manda o `CLAUDE.md`):
- `/render/slide#t=…` com `render-data`/`render-asset` mockados chega a `data-render-ready` e entrega PNG 1080×1350 (e 1920×1080 para apresentação).
- paridade: para 6 fixtures (feed com foto, sem foto, quadro `metrics`, stories, apresentação, fonte de marca) gerar o PNG pelo export do
  editor e pela rota de render no mesmo navegador; diferença ≤ 1% dos pixels (pixelmatch).
- fixture sem foto sincronizada: PNG sai, aviso `render_photo_device_only` aparece.

Fumaça real (manual, preview da Vercel, conta de teste): cold e quente cronometrados; PNG aberto e conferido em tamanho real
contra o export do navegador do mesmo projeto antes de dizer que está pronto.

## 9. Fatias de entrega

| # | Fatia | Entrega | Estimativa |
|---|---|---|---|
| 0 | Spike | Chromium abre `moont.ai` numa função de preview; mede cold/quente/memória; confirma fonte de marca no manifesto e emoji | 0,5–1 dia |
| 1 | Rota de render | `RenderSlidePage.jsx`, extração de `renderSlideToCanvas` para util comum sem mudar o app, e2e de paridade | 1–1,5 dia |
| 2 | Token + dados | `render-data`, `render-asset`, token HMAC, `jti`, testes de isolamento | 1 dia |
| 3 | Função Chromium | `api/render-slide.js`, interceptação, semáforo, contexto por pedido, timeouts | 1 dia |
| 4 | Tool MCP | `render_slide` em `mcp.js`, limites, avisos, erros, descrição da tool, `README` do plugin | 0,5–1 dia |
| 5 | URL temporária (opcional) | Blob privado + `render-file` assinado + limpeza no cron existente | 0,5 dia |

Total: 4–6 dias (4,5–6 com a fatia 5). Cada fatia passa por `npm test` + CI `deployment-gate` antes do merge.

## 10. Decisões em aberto (dono aprova)
- D1. Entrega: só inline na v1, ou inline + URL temporária (fatia 5)? Recomendo começar só inline com escala 1.
- D2. Escala máxima: 2 (2160×2700) ou liberar 3 como o export? Recomendo 2.
- D3. Foto só no aparelho: renderizar com aviso (recomendado) ou recusar por padrão?
- D4. Números dos limites: 20/10 min, 150/dia por conta, 5.000/dia global — ok?
- D5. Cache do PNG por (conta, projeto, versão, slide, escala, build) por 24 h para não pagar render repetido?
- D6. Manter memória padrão 2 GB do projeto (recomendado) ou subir tudo para 4 GB?
- D7. Região da função de render: a mesma do Postgres (conferir qual) para cortar latência de `render-data`.
- D8. Empacotar fonte de emoji (+~10 MB) ou aceitar aviso?
- D9. Render é grátis dentro da assinatura ou conta em alguma cota do plano (`shared/plans.js`)?
- D10. Levar `render_slide` também ao plugin local (`/api/agent-visual-batch`) ou só ao MCP hospedado?
- D11. Suportar `formatViews` (ver o mesmo projeto em outro formato) numa v2?

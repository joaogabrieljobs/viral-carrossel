// Roteiro editável: assistente -> roteiro -> revisão pela pessoa -> recarga ->
// redação a partir do roteiro aprovado. Todas as APIs e a IA são simuladas.
// O estilo é fixo (não Livre) para a geração não pedir a leitura da referência.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { presentationBatch } from './helpers/presentation-batches.js';
import { enterEditorFromHome, openProjectLibrary } from './helpers/project-entry.js';
import { PRESENTATION_PLAN_PROMPT_VERSION, presentationSceneQuery } from '../../src/utils/presentation-plan.js';
import { creativeDirectorReply, isCreativeDirectorPrompt } from './helpers/creative-director.js';
import { getPresentationPath } from '../../src/utils/presentation.js';
import { APOTEOSE_REFERENCE_VISUAL_ANALYSIS, referenceVisualAnalysisReply } from './helpers/reference-visual-analysis.js';

const fixture = JSON.parse(fs.readFileSync(new URL('../fixtures/apoteose-teste7.json', import.meta.url), 'utf8'));
const flyer = fs.readFileSync(new URL('../fixtures/apoteose-flyer-referencia.png', import.meta.url)).toString('base64');
const photo = fs.readFileSync(new URL('../../public/landing/moont-v3/source/02-crossing-evening.webp', import.meta.url)).toString('base64');
const NAME = 'Apoteose — roteiro revisado';
const EDITED = 'Faturamos R$ 2 mi em 2026.';
const V2 = process.env.VITE_PROJECTS_V2 === 'true';
const session = { ...SESSAO_ATIVA, tier: 'creator', imageQuota: { limit: 50, used: 0, remaining: 50 } };
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const library = page => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]'));
const entry = async page => (await library(page)).find(item => item.name === NAME);
const source = [...fixture.presentationPlan.evidence.map(item => item.quote), fixture.slides[7].subtitle].join('\n\n');
const plain = value => String(value || '').replace(/\*\*/g, '');

// A fixture é o roteiro v3 do Livre. Estilo fixo pede o v2: mesmas posições,
// cenas e evidências, sem a direção de arte (deckDesign e design por slide).
const { deckDesign: _deckDesign, ...planTop } = fixture.presentationPlan;
// Com menos de 10 slides, ficam os primeiros e o fecho, renumerados.
const planV2 = (count = 10) => {
  const slides = planTop.slides.map(({ design: _design, ...slide }) => slide);
  return structuredClone({ ...planTop, schemaVersion: 2, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION,
    slides: [...slides.slice(0, count - 1), slides.at(-1)].map((slide, index) => ({ ...slide, index: index + 1 })) });
};
// Livre: o roteiro v3 da fixture, com a direção de arte.
const planV3 = () => structuredClone(fixture.presentationPlan);
// Marca com uma referência visual, como no Teste 7: o Livre lê a referência antes do roteiro.
const REF_ID = 'fixture-roteiro-flyer';
const referenceBrand = { id: 'roteiro-brand', name: 'Apoteose — referência do roteiro', styleKit: {
  ...fixture.styleKit,
  referencePalette: { colors: fixture.styleKit.referencePalette.colors, refIds: [REF_ID] },
  refImages: [{ id: REF_ID, assetId: REF_ID, name: 'Flyer Apoteose', dataUrl: `data:image/png;base64,${flyer}` }],
} };
const QUESTIONS = planTop.slides.map(slide => slide.question);
const MESSAGES = planTop.slides.map(slide => slide.keyMessage);

// A redação simulada escreve cada posição a partir do que o pedido traz: o
// título identifica o slide de origem (pela pergunta do roteiro) e o apoio é a
// mensagem que chegou. Texto editado pela pessoa aparece no slide sem ajuda do teste.
function writeBatch(prompt) {
  const line = prompt.split('\n').find(value => value.startsWith('POSIÇÕES DESTA CHAMADA: '));
  const entries = JSON.parse(line.slice('POSIÇÕES DESTA CHAMADA: '.length));
  const slides = entries.map((item) => {
    const origin = QUESTIONS.indexOf(item.question);
    if (origin < 0) throw new Error(`Posição ${item.index}: pergunta fora do roteiro de teste.`);
    const edited = item.keyMessage !== MESSAGES[origin];
    // Livre (roteiro v3): o texto e os quadros observados no Teste 7, como naquele cenário.
    if (item.design) return { title: fixture.slides[origin].title, subtitle: edited ? item.keyMessage : fixture.slides[origin].subtitle,
      bodyAfterImage: fixture.slides[origin].bodyAfterImage, eyebrow: null, presentationBlocks: fixture.slides[origin].presentationBlocks, speakerNotes: '', imageQuery: '' };
    return { title: plain(fixture.slides[origin].title), subtitle: edited ? item.keyMessage : plain(fixture.slides[origin].subtitle).slice(0, 110),
      bodyAfterImage: '', eyebrow: '', presentationBlocks: [], speakerNotes: '', imageQuery: '' };
  });
  // O helper compartilhado confere que o lote pede posições existentes e em ordem.
  presentationBatch(prompt, Array.from({ length: 24 }, () => ({})));
  return { slides, caption: fixture.signature };
}

function cloudFixture(brand = null) {
  return { rows: new Map(), writes: [], revision: 1, metaRevision: 1,
    assets: new Map(brand ? [[REF_ID, `data:image/png;base64,${flyer}`]] : []),
    metadata: { brands: brand ? [brand] : [], folders: [], activeDocId: null, activeBrandId: brand?.id || null, userProfile: null,
      assetIds: brand ? [REF_ID] : [], onboardingDone: '1', modesIntroDone: '1' } };
}
// Mesma conta simulada do Teste 7: metadados, projetos por linha (V2) ou manifesto (legado).
function cloudRoutes(cloud) {
  const manifest = () => ({ vcVersion: 3, customerId: session.customerId, ...cloud.metadata,
    revision: cloud.revision, updatedAt: Date.now(), docs: [...cloud.rows.values()].map(row => row.entry), deletedIds: [], assetIds: [...cloud.assets.keys()] });
  const status = () => ({ ok: true, customerId: session.customerId, empty: cloud.rows.size === 0,
    meta: { revision: cloud.revision, updatedAt: Date.now(), projectCount: cloud.rows.size, assetIds: [...cloud.assets.keys()] } });
  return {
    '/api/account-library-meta': route => {
      const request = route.request();
      if (request.headers()['x-account-owner'] !== session.customerId) return route.fulfill({ status: 409, json: { code: 'account_meta_owner_changed' } });
      if (request.method() !== 'GET') {
        const body = request.postDataJSON();
        if (body.baseRevision !== cloud.metaRevision) return route.fulfill({ status: 409, json: { code: 'account_meta_conflict', cloudRevision: cloud.metaRevision } });
        cloud.metadata = { ...cloud.metadata, ...body.metadata }; cloud.metaRevision++;
      }
      return route.fulfill({ json: { ok: true, metadata: cloud.metadata, revision: cloud.metaRevision, updatedAt: Date.now() } });
    },
    '/api/projects': route => {
      const request = route.request(), url = new URL(request.url());
      if (request.headers()['x-project-owner'] !== session.customerId) return route.fulfill({ status: 409, json: { code: 'project_owner_changed' } });
      if (request.method() === 'GET' && url.searchParams.has('id')) {
        const row = cloud.rows.get(url.searchParams.get('id'));
        return row ? route.fulfill({ json: { ok: true, project: { id: row.entry.id, ...row, deleted: false } } })
          : route.fulfill({ status: 404, json: { code: 'project_not_found' } });
      }
      if (request.method() === 'GET') return route.fulfill({ json: { ok: true, total: cloud.rows.size, nextCursor: null,
        projects: [...cloud.rows.values()].map(row => ({ id: row.entry.id, version: row.version, deleted: false,
          entry: { id: row.entry.id, name: row.entry.name, status: row.entry.status || 'draft' } })) } });
      const body = request.postDataJSON(), previous = cloud.rows.get(body.entry.id);
      if (body.baseVersion !== (previous?.version || 0)) return route.fulfill({ status: 409, json: { code: 'project_conflict', cloudVersion: previous?.version || 0 } });
      const row = { entry: structuredClone(body.entry), version: body.baseVersion + 1 };
      cloud.rows.set(row.entry.id, row); cloud.writes.push(row.entry); cloud.revision++;
      return route.fulfill({ json: { ok: true, project: { id: row.entry.id, ...row, deleted: false } } });
    },
    '/api/library-sync': route => {
      const request = route.request(), url = new URL(request.url());
      if (request.method() === 'GET' && url.searchParams.has('asset')) {
        const dataUrl = cloud.assets.get(url.searchParams.get('asset'));
        return dataUrl ? route.fulfill({ json: { ok: true, asset: { dataUrl } } }) : route.fulfill({ status: 404, json: { error: 'Imagem ausente na conta simulada.' } });
      }
      if (url.searchParams.get('full') === '1') return route.fulfill({ json: { ok: true, manifest: manifest() } });
      if (request.method() === 'POST') {
        const body = request.postDataJSON();
        if (body.action === 'putAsset') { cloud.assets.set(body.assetId, body.dataUrl); return route.fulfill({ json: { ok: true, assetId: body.assetId, complete: true } }); }
        if (body.action === 'putAssetChunk') return route.fulfill({ json: { ok: true, assetId: body.assetId, complete: true } });
        if (body.action === 'push') {
          if (V2) return route.fulfill({ status: 400, json: { error: 'V2 deve persistir por projeto.' } });
          for (const project of body.manifest.docs || []) {
            const copy = structuredClone(project);
            cloud.rows.set(copy.id, { entry: copy, version: 1 }); cloud.writes.push(copy);
          }
          cloud.metadata = { ...cloud.metadata, ...body.manifest }; cloud.revision++;
          return route.fulfill({ json: { ...status(), revision: cloud.revision, updatedAt: Date.now(), projectCount: cloud.rows.size, assetIds: [...cloud.assets.keys()] } });
        }
      }
      return route.fulfill({ json: status() });
    },
  };
}

// Conta, IA e imagens simuladas. `calls` guarda cada pedido de texto, na ordem.
async function setup(page, { failWriting = () => false, planCount = () => 10, holdWriting = null, holdWritingFrom = 0, holdPlanOnce = null, holdImages = null, brand = null } = {}) {
  let writeCalls = 0, planCalls = 0;
  const cloud = cloudFixture(brand), calls = [], images = [], visuals = [], runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) || !/^https?:$/.test(url.protocol) ? route.continue() : route.abort('blockedbyclient');
  });
  // Nenhuma preferência semeada: o passo 7 começa em "Gerar a apresentação completa".
  await mockApi(page, { session, extra: {
    ...cloudRoutes(cloud),
    '/api/ai/compatible': async route => {
      const body = route.request().postDataJSON();
      // Leitura multimodal da referência (só o Livre com referência pede).
      if (body.purpose === 'reference_visual_analysis') { visuals.push(body); return route.fulfill({ json: completion(referenceVisualAnalysisReply()) }); }
      const system = body.payload.messages.find(message => message.role === 'system')?.content || '';
      const prompt = body.payload.messages.find(message => message.role === 'user').content;
      // Diretor criativo (02/12): no Livre, depois da revisão, antes das imagens.
      const kind = system.includes('planejador editorial') ? 'plan' : prompt.includes('POSIÇÕES DESTA CHAMADA: ') ? 'write'
        : isCreativeDirectorPrompt(prompt) ? 'director' : 'review';
      calls.push({ kind, system, prompt, raw: JSON.stringify(body) });
      // `failWriting` e `holdWritingFrom` recebem quantos lotes de redação já foram respondidos.
      const writeIndex = kind === 'write' ? writeCalls : -1;
      if (kind === 'write' && failWriting(writeIndex)) return route.fulfill({ status: 500, json: { error: { message: 'Falha controlada da redação.' } } });
      // Redação presa: a página é recarregada (ou a geração cancelada) com a escrita em curso.
      if (kind === 'write' && holdWriting && writeIndex >= holdWritingFrom) { await holdWriting; return route.abort().catch(() => {}); }
      if (kind === 'write') writeCalls += 1;
      // Primeiro roteiro preso: a geração é cancelada ainda na etapa do roteiro.
      if (kind === 'plan' && holdPlanOnce && planCalls++ === 0) { await holdPlanOnce; return route.abort().catch(() => {}); }
      const plan = () => (prompt.includes('presentation-plan-v3') ? planV3() : planV2(planCount()));
      return route.fulfill({ json: completion(kind === 'plan' ? plan() : kind === 'write' ? writeBatch(prompt) : kind === 'director' ? creativeDirectorReply(prompt) : { edits: [] }) });
    },
    '/api/ai/sjinn-image': async route => {
      images.push(route.request().postDataJSON());
      // Imagem presa: a geração é cancelada na fase das imagens, com o texto já gravado.
      if (holdImages) { await holdImages; return route.abort().catch(() => {}); }
      return route.fulfill({ json: { b64_json: photo, mime: 'image/webp' } });
    },
  } });
  await page.addInitScript(({ brand }) => {
    if (sessionStorage.getItem('roteiro-started')) return;
    sessionStorage.setItem('roteiro-started', '1');
    localStorage.setItem('vc_library', '[]');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    if (brand) {
      localStorage.setItem('vc_brands', JSON.stringify([brand]));
      localStorage.setItem('vc_active_brand_id', JSON.stringify(brand.id));
    }
  }, { brand });
  // Eventos de produto (Plausible simulado): só os nomes dos eventos de geração.
  await page.addInitScript(() => {
    const events = JSON.parse(sessionStorage.getItem('roteiro-events') || '[]');
    window.plausible = (name) => { if (/^carousel_/.test(name)) { events.push(name); sessionStorage.setItem('roteiro-events', JSON.stringify(events)); } };
  });
  await page.goto('/?app=1');
  const events = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('roteiro-events') || '[]'));
  return { cloud, calls, images, visuals, runtimeErrors, events, kinds: () => calls.map(call => call.kind) };
}

// Assistente até o passo 7 (Revisão). Estilo fixo recomendado, ou o Livre com a marca da referência.
// `planFirst`: true marca "Revisar o roteiro antes" (a opção que a pessoa escolhe);
// false deixa o passo 7 como abriu, para os cenários que conferem o padrão ou a escolha lembrada.
async function toReviewStep(page, { images = false, brand = null, planFirst = true, imagesOnMost = false } = {}) {
  await page.getByRole('button', { name: 'Criar um projeto', exact: true }).click();
  const wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  const next = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await wizard.getByRole('radio', { name: /^Apresentação/ }).click();
  await wizard.getByLabel(/^Nome do projeto/).fill(NAME); await next();
  if (brand) {
    await wizard.getByRole('radio', { name: /^Usar um preset salvo/ }).click();
    await wizard.getByLabel(/^Marca deste projeto/).selectOption(brand.id);
    await expect(wizard.getByText(/1 referências visuais/)).toBeVisible();
  } else await wizard.getByRole('radio', { name: /^Seguir com o padrão do Moont/ }).click();
  await next();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill(fixture.editorialTopic);
  await wizard.getByLabel(/^Texto de apoio/).fill(source); await next();
  await wizard.getByRole('radio', { name: /^Deixar o Moont organizar/ }).click(); await next();
  await wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true }).fill('10'); await next();
  if (brand) await wizard.getByRole('group', { name: 'Estilos para começar' }).getByRole('button', { name: /^Livre: o Moont decide/ }).click();
  else await wizard.getByRole('button', { name: /^Design recomendado pelo Moont/ }).click();
  await wizard.getByRole('radio', { name: images ? /^Gerar texto e imagens/ : /^Criar o texto primeiro/ }).click();
  // Quantidade de imagens (02/12): só aparece com imagens; o padrão é "Só onde ajudam".
  if (images) await expect(wizard.getByRole('radio', { name: /^Só onde ajudam/ })).toHaveAttribute('aria-checked', 'true');
  else await expect(wizard.getByRole('radiogroup', { name: 'Quantidade de imagens' })).toHaveCount(0);
  if (imagesOnMost) await wizard.getByRole('radio', { name: /^Na maioria dos slides/ }).click();
  await next();
  await expect(wizard.getByRole('heading', { name: 'Tudo pronto para criar.' })).toBeVisible();
  if (planFirst) await wizard.getByRole('radio', { name: /^Revisar o roteiro antes/ }).check();
  return wizard;
}

const messages = wizard => wizard.getByLabel(/^Mensagem do slide \d+$/);
// Biblioteca: o projeto com roteiro pendente leva o selo, também no nome acessível do cartão.
async function enterPlanReviewFromHome(page) {
  const list = await openProjectLibrary(page);
  await expect(list.getByTestId('projeto-roteiro-para-revisar')).toHaveText('Roteiro para revisar');
  await sizedShots(page, 'biblioteca-selo');
  await list.getByRole('button', { name: `Abrir ${NAME}, roteiro para revisar`, exact: true }).click();
  await expect(page.locator('[data-vc-tour="account-home"]')).toHaveCount(0);
}
const footer = wizard => wizard.locator('footer.vc-create-footer');
const footerBack = wizard => footer(wizard).getByRole('button', { name: 'Voltar', exact: true });
// A ação principal do editor existe duas vezes, com o mesmo rótulo: no rodapé fixo e no fim da lista.
const writeInFooter = (wizard, count) => footer(wizard).getByRole('button', { name: `Escrever a apresentação (${count} slides)`, exact: true });
const writeInList = (wizard, count) => wizard.locator('.vc-plan-review-footer').getByRole('button', { name: `Escrever a apresentação (${count} slides)`, exact: true });
// Marca se a tela de geração ("Criando seu projeto.") apareceu, mesmo por um instante.
const watchGeneratingScreen = page => page.evaluate(() => {
  window.__sawGenerating = false;
  window.__generatingObserver?.disconnect();
  window.__generatingObserver = new MutationObserver(() => { if (document.getElementById('vc-create-title')?.textContent === 'Criando seu projeto.') window.__sawGenerating = true; });
  window.__generatingObserver.observe(document.body, { subtree: true, childList: true, characterData: true });
});
const sawGeneratingScreen = page => page.evaluate(() => window.__sawGenerating);
const draftKeys = doc => doc?.presentationPlanReview?.draft?.slides?.map(slide => slide.key);
// Capturas da conferência visual (QA_SHOTS=1): passo 7 e editor, desktop e celular.
const SHOTS = process.env.QA_SHOTS ? path.resolve('.superpowers/sdd/2026-12-01-roteiro-editavel/shots') : null;
// Uma captura por tamanho, sem rolar (telas fora do assistente ou um estado pontual).
async function sizedShots(page, name, prepare) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const original = page.viewportSize();
  for (const [label, size] of [['1440x900', { width: 1440, height: 900 }], ['390x844', { width: 390, height: 844 }]]) {
    await page.setViewportSize(size);
    if (prepare) await prepare();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, `${name}-${label}.png`), animations: 'disabled' });
  }
  await page.setViewportSize(original);
}
async function shots(page, wizard, name, { focus } = {}) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const original = page.viewportSize();
  const main = wizard.locator('main');
  for (const [label, size] of [['1440x900', { width: 1440, height: 900 }], ['390x844', { width: 390, height: 844 }]]) {
    await page.setViewportSize(size);
    // A área do assistente rola por dentro: topo, meio e fim mostram a tela inteira.
    const positions = await main.evaluate(node => { const max = node.scrollHeight - node.clientHeight; return max > 40 ? [0, Math.round(max / 2), max] : [0]; });
    for (const [index, top] of positions.entries()) {
      await main.evaluate((node, value) => { node.scrollTop = value; }, top);
      // A pintura depois da rolagem leva um instante; sem a espera o fim da tela saía incompleto.
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `${name}-${label}-${['topo', 'meio', 'fim'][index]}.png`), animations: 'disabled' });
    }
    await main.evaluate(node => { node.scrollTop = 0; });
    if (focus) {
      // Foco por teclado (Tab até o controle): o anel precisa aparecer uma vez só.
      await focus();
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `${name}-${label}-foco-teclado.png`), animations: 'disabled' });
    }
  }
  await page.setViewportSize(original);
}

test(`roteiro revisado: editar, reordenar, excluir, recarregar e escrever sem refazer o roteiro (${V2 ? 'V2' : 'legado'})`, async ({ page }) => {
  test.setTimeout(180_000);
  const { cloud, calls, images, runtimeErrors, kinds, events } = await setup(page);
  let wizard = await toReviewStep(page, { images: true });

  // 1. A pessoa escolheu revisar o roteiro; o botão principal diz o que vai acontecer.
  await expect(wizard.getByRole('radio', { name: /^Revisar o roteiro antes/ })).toBeChecked();
  await expect(wizard.getByRole('radio', { name: /^Gerar a apresentação completa/ })).not.toBeChecked();
  // Com "Revisar o roteiro antes", o clique só faz o roteiro: a linha de custo diz isso.
  const cost = wizard.locator('.vc-create-generation-cost');
  await expect(cost).toHaveText('Agora o Moont faz só o roteiro. O texto e as imagens vêm depois que você aprovar.');
  await wizard.getByRole('radio', { name: /^Gerar a apresentação completa/ }).check();
  await expect(cost).toContainText('Antes de gerar: tempo estimado de');
  await expect(cost).toContainText('até 10 créditos de imagem');
  await wizard.getByRole('radio', { name: /^Revisar o roteiro antes/ }).check();
  await shots(page, wizard, 'passo7-escolha', { focus: async () => {
    await wizard.getByRole('radio', { name: /^Revisar o roteiro antes/ }).focus();
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp');
  } });
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();

  // 2. Uma única chamada, a do planejador; o editor mostra as 10 mensagens.
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await expect(messages(wizard)).toHaveCount(10);
  expect(kinds()).toEqual(['plan']);
  expect(calls[0].system).toContain('planejador editorial');
  expect(images, 'o roteiro não gasta imagem').toHaveLength(0);
  // A etapa do roteiro abre e fecha os próprios eventos; não fica uma geração aberta no funil.
  expect(await events()).toEqual(['carousel_plan_start', 'carousel_plan_success']);
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview?.status).toBe('awaiting');
  const planned = (await entry(page)).doc;
  expect(planned.slides, 'os slides do projeto não mudam na etapa do roteiro').toHaveLength(1);
  expect(planned.presentationPlanReview.context.generation.planFirst, 'planFirst não é gravado').toBeUndefined();
  expect(planned.presentationPlanReview.context.sources.map(item => item.id)).toEqual(['request', 'source-base']);
  // Com o roteiro esperando, o resumo não mostra um rádio sem efeito.
  // A ação principal fica no rodapé fixo (sem rolar) e no fim da lista, com o mesmo texto.
  await expect(writeInFooter(wizard, 10)).toBeVisible();
  await expect(writeInFooter(wizard, 10)).toBeInViewport();
  await expect(writeInList(wizard, 10)).toHaveCount(1);
  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  await expect(wizard.getByRole('group', { name: 'Como você quer criar?' })).toHaveCount(0);
  // Nada mudou: o editor reabre na hora, sem passar pela tela de geração.
  await watchGeneratingScreen(page);
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await expect(messages(wizard)).toHaveCount(10);
  expect(await sawGeneratingScreen(page), 'reabrir sem escolha nova não mostra "Criando seu projeto."').toBe(false);
  expect(kinds(), 'reabrir o roteiro sem mudar as escolhas não chama a IA').toEqual(['plan']);
  // "Voltar" do rodapé, com o editor aberto, é "Voltar às escolhas": fecha o editor e fica no passo 7.
  await footerBack(wizard).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toHaveCount(0);
  await expect(wizard.getByRole('heading', { name: 'Tudo pronto para criar.' })).toBeVisible();
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await expect(messages(wizard)).toHaveCount(10);

  // 3. Edita a mensagem do slide 3, desce o slide 2 e exclui o slide 5.
  await wizard.getByLabel('Mensagem do slide 3', { exact: true }).fill(EDITED);
  await wizard.getByRole('button', { name: 'Descer slide 2', exact: true }).click();
  await wizard.getByRole('button', { name: 'Excluir slide 5', exact: true }).click();
  await expect(messages(wizard)).toHaveCount(9);
  await expect(wizard.getByLabel('Mensagem do slide 2', { exact: true })).toHaveValue(EDITED);
  const ORDER = ['1', '3', '2', '4', '6', '7', '8', '9', '10'];
  await expect.poll(async () => draftKeys((await entry(page))?.doc)).toEqual(ORDER);
  await shots(page, wizard, 'editor-roteiro', { focus: async () => {
    await wizard.getByLabel('Pergunta do slide 2', { exact: true }).focus();
    await page.keyboard.press('Shift+Tab');
  } });
  if (SHOTS) {
    // Campo vazio: aviso junto do campo e os dois "Escrever" desligados.
    const question = wizard.getByLabel('Pergunta do slide 3', { exact: true });
    const text = await question.inputValue();
    await question.fill('');
    await sizedShots(page, 'editor-roteiro-campo-vazio', () => question.scrollIntoViewIfNeeded());
    await question.fill(text);
  }
  // Botão desabilitado (capa não se move) não mostra a mãozinha.
  const disabledIcon = wizard.getByRole('button', { name: 'Subir slide 2', exact: true });
  await expect(disabledIcon).toBeDisabled();
  expect(await disabledIcon.evaluate(node => getComputedStyle(node).cursor)).toBe('default');

  // 4. Recarrega e entra pelo projeto: o editor volta com as edições, e o
  // registro está no documento gravado (neste navegador e na conta simulada).
  await expect.poll(() => draftKeys([...cloud.rows.values()].find(row => row.entry.name === NAME)?.entry.doc), { timeout: 30_000 }).toEqual(ORDER);
  await page.reload();
  await enterPlanReviewFromHome(page);
  wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible();
  await expect(messages(wizard)).toHaveCount(9);
  await expect(wizard.getByLabel('Mensagem do slide 2', { exact: true })).toHaveValue(EDITED);
  await expect(wizard.getByLabel('Pergunta do slide 2', { exact: true })).toHaveValue(QUESTIONS[2]);
  await expect(wizard.getByLabel('Pergunta do slide 3', { exact: true })).toHaveValue(QUESTIONS[1]);
  await expect(wizard.getByLabel('Pergunta do slide 5', { exact: true })).toHaveValue(QUESTIONS[5]);
  for (const [where, doc] of [['navegador', (await entry(page)).doc], ['conta', [...cloud.rows.values()].find(row => row.entry.name === NAME).entry.doc]]) {
    expect(doc.presentationPlanReview.status, `${where}: roteiro esperando`).toBe('awaiting');
    expect(draftKeys(doc), `${where}: ordem editada`).toEqual(ORDER);
    expect(doc.presentationPlanReview.draft.slides[1].keyMessage, `${where}: texto editado`).toBe(EDITED);
    expect(doc.presentationPlanReview.originalPlan.slides, `${where}: roteiro original inteiro`).toHaveLength(10);
  }
  // "Voltar às escolhas" depois da recarga mostra o que a pessoa escolheu.
  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  const review = wizard.locator('dl.vc-create-review');
  await expect(review).toContainText(NAME);
  await expect(review).toContainText(fixture.editorialTopic);
  await expect(review).toContainText('10 slides');
  await expect(review).toContainText('Gerar texto e imagens');
  // Tempo e imagens do resumo seguem o roteiro revisado (9), não a quantidade pedida no início (10).
  await expect(wizard.locator('.vc-create-generation-cost')).toContainText('até 9 créditos de imagem');
  await watchGeneratingScreen(page);
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await expect(messages(wizard)).toHaveCount(9);
  expect(await sawGeneratingScreen(page), 'depois da recarga também reabre na hora').toBe(false);
  expect(kinds(), 'nada disso chama a IA').toEqual(['plan']);

  // 5. Escreve: nenhuma chamada nova de roteiro; 9 slides na ordem editada.
  await writeInFooter(wizard, 9).click();
  await expect(wizard).toHaveCount(0, { timeout: 90_000 });
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0, { timeout: 60_000 });
  await expect.poll(async () => (await entry(page))?.doc?.slides?.length).toBe(9);
  await expect.poll(async () => (await entry(page))?.doc?.presentationQuality?.renderCheckStatus, { timeout: 30_000 }).toMatch(/^(passed|needs_attention)$/);
  expect(kinds().filter(kind => kind === 'plan'), 'escrever nunca refaz o roteiro').toHaveLength(1);
  expect(kinds().slice(1, 4), 'três lotes para nove slides').toEqual(['write', 'write', 'write']);
  const writes = calls.filter(call => call.kind === 'write');
  expect(writes[0].prompt, 'o texto da pessoa entra como fonte da redação').toContain('Roteiro revisado pela pessoa');
  expect(writes[0].prompt).toContain('deck 16:9) de 9 slides');
  expect(writes[0].prompt, 'o material vem das fontes gravadas').toContain('FONTE source-base — Conteúdo base:');
  const done = (await entry(page)).doc;
  expect(done.presentationPlanReview ?? null, 'o registro sai quando a apresentação fica pronta').toBeNull();
  expect(await events()).toEqual(['carousel_plan_start', 'carousel_plan_success', 'carousel_generate_start', 'carousel_generate_success']);
  expect(done.quickCardCount).toBe(9);
  expect(done.presentationPlan.slides.map(slide => slide.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const origins = [0, 2, 1, 3, 5, 6, 7, 8, 9];
  expect(done.slides.map(slide => slide.presentationPlan.question), 'cada posição leva o slide que a pessoa pôs ali').toEqual(origins.map(index => QUESTIONS[index]));
  expect(done.slides.map(slide => slide.title)).toEqual(origins.map(index => plain(fixture.slides[index].title)));
  expect(done.slides[1].subtitle, 'o apoio da posição trocada é a mensagem editada').toBe(EDITED);
  expect(done.slides[1].presentationPlan.scene, 'a cena acompanha o slide').toEqual(planTop.slides[2].scene);
  // A etapa narrativa é a da posição nova (calculada pela posição), não a que o slide tinha.
  const stages = getPresentationPath('auto').stages;
  const stageAt = index => stages[Math.round(index * (stages.length - 1) / 8)] || {};
  expect(done.slides.map(slide => [slide.presentationStageId, slide.presentationStageLabel]))
    .toEqual(done.slides.map((_, index) => [stageAt(index).id || null, stageAt(index).label || '']));
  expect(done.slides.some(slide => [slide.title, slide.subtitle, slide.bodyAfterImage].join(' ').includes('R$ 2 mi'))).toBe(true);
  expect(JSON.stringify(done.editorialReviewIssues || []), 'o número digitado pela pessoa não vai para conferência').not.toContain('R$ 2 mi');
  expect(done.editorialReviewIssues.filter(issue => issue.slideIndex === 1 && issue.kind === 'factual')).toEqual([]);
  // Imagens: no máximo uma por slide do roteiro aprovado, nunca a quantidade antiga.
  expect(images.length).toBeGreaterThan(0);
  expect(images.length).toBeLessThanOrEqual(9);
  for (const image of images) expect(image.usageContext?.cardNumber).toBeLessThanOrEqual(9);
  await expect(page.locator('main [data-vc-card-surface]')).toHaveCount(9);
  // Com a apresentação escrita, o selo sai da biblioteca.
  await page.reload();
  const list = await openProjectLibrary(page);
  await expect(list.getByRole('button', { name: `Abrir ${NAME}`, exact: true }).first()).toBeVisible();
  await expect(list.getByTestId('projeto-roteiro-para-revisar')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

test('gerar a apresentação completa segue o caminho de hoje: um roteiro, lotes e revisão', async ({ page }) => {
  test.setTimeout(120_000);
  const { calls, runtimeErrors, kinds, events } = await setup(page);
  // Sem tocar na escolha: "Gerar a apresentação completa" é o padrão do passo 7.
  const wizard = await toReviewStep(page, { planFirst: false });
  await expect(wizard.getByRole('radio', { name: /^Gerar a apresentação completa/ })).toBeChecked();
  await expect(wizard.locator('.vc-create-generation-cost')).toContainText('Antes de gerar: tempo estimado de 2–5 min · nenhum crédito de imagem.');
  await wizard.getByRole('button', { name: 'Criar e gerar 10 slides', exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 70_000 });
  await expect.poll(async () => (await entry(page))?.doc?.slides?.length).toBe(10);
  await expect.poll(async () => (await entry(page))?.doc?.presentationQuality?.renderCheckStatus, { timeout: 30_000 }).toMatch(/^(passed|needs_attention)$/);
  // A mesma sequência do assistente de apresentação antes do roteiro editável:
  // 1 roteiro, 4 lotes de redação (3+3+3+1) e a revisão.
  expect(kinds()).toEqual(['plan', 'write', 'write', 'write', 'write', 'review']);
  const doc = (await entry(page)).doc;
  expect(doc.presentationPlanReview ?? null).toBeNull();
  expect(doc.slides.map(slide => slide.presentationPlan.question)).toEqual(QUESTIONS);
  // A escolha do passo 7 não chega a nenhum pedido nem ao projeto gravado.
  for (const call of calls) {
    expect(call.raw).not.toContain('planFirst');
    expect(call.raw).not.toContain('Roteiro revisado pela pessoa');
  }
  expect(JSON.stringify(doc)).not.toContain('planFirst');
  expect(calls[1].prompt).toContain('deck 16:9) de 10 slides');
  expect(await events(), 'os eventos da geração completa são os de sempre').toEqual(['carousel_generate_start', 'carousel_generate_success']);
  // QA_DUMP_REQUESTS grava os pedidos para comparar byte a byte com a versão anterior.
  if (process.env.QA_DUMP_REQUESTS) fs.writeFileSync(process.env.QA_DUMP_REQUESTS, JSON.stringify(calls.map(call => JSON.parse(call.raw)), null, 2));
  expect(runtimeErrors).toEqual([]);
});

test('redação que falha antes do primeiro slide devolve o roteiro com as edições e a nova tentativa não refaz o roteiro', async ({ page }) => {
  test.setTimeout(120_000);
  let failing = true;
  const { calls, kinds } = await setup(page, { failWriting: () => failing });
  const wizard = await toReviewStep(page);
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await wizard.getByLabel('Mensagem do slide 3', { exact: true }).fill(EDITED);
  await wizard.getByRole('button', { name: 'Excluir slide 5', exact: true }).click();
  // Campo vazio: os dois "Escrever" esperam e o aviso, junto do campo, diz qual slide falta.
  const fourth = wizard.getByLabel('Mensagem do slide 4', { exact: true });
  const fourthText = await fourth.inputValue();
  await fourth.fill('');
  const hint = wizard.getByText('Preencha a pergunta e a mensagem do slide 4 para escrever.', { exact: true });
  await expect(hint).toBeVisible();
  expect(await fourth.getAttribute('aria-describedby')).toBe(await hint.getAttribute('id'));
  await expect(writeInList(wizard, 9)).toBeDisabled();
  await expect(writeInFooter(wizard, 9)).toBeDisabled();
  await fourth.fill(fourthText);
  await expect(hint).toHaveCount(0);
  await expect(writeInFooter(wizard, 9)).toBeEnabled();
  await writeInList(wizard, 9).click();

  // A redação devolve 500 até desistir do primeiro slide: erro visível e o editor de volta.
  const alert = wizard.getByRole('alert');
  await expect(alert).toContainText('não foi possível escrever os primeiros slides', { timeout: 60_000 });
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible();
  await expect(messages(wizard)).toHaveCount(9);
  await expect(wizard.getByLabel('Mensagem do slide 3', { exact: true })).toHaveValue(EDITED);
  expect(kinds().filter(kind => kind === 'write').length, 'a redação foi tentada mais de uma vez').toBeGreaterThanOrEqual(2);
  // O projeto gravado volta a esperar, com as edições (o salvamento automático tem um pequeno atraso).
  await expect.poll(async () => {
    const review = (await entry(page))?.doc?.presentationPlanReview;
    return { status: review?.status, slides: review?.draft?.slides?.length, edited: review?.draft?.slides?.find(slide => slide.key === '3')?.keyMessage };
  }).toEqual({ status: 'awaiting', slides: 9, edited: EDITED });
  expect((await entry(page)).doc.slides, 'nenhum slide foi gravado').toHaveLength(1);

  // Nova tentativa: conclui com o mesmo roteiro, sem outra chamada de planejamento.
  failing = false;
  const before = calls.length;
  await writeInFooter(wizard, 9).click();
  await expect(wizard).toHaveCount(0, { timeout: 70_000 });
  await expect.poll(async () => (await entry(page))?.doc?.slides?.length).toBe(9);
  expect(kinds().filter(kind => kind === 'plan'), 'o roteiro foi pedido uma única vez').toHaveLength(1);
  expect(calls.slice(before).map(call => call.kind).filter(kind => kind !== 'review')).toEqual(['write', 'write', 'write']);
  const done = (await entry(page)).doc;
  expect(done.presentationPlanReview ?? null).toBeNull();
  expect(done.slides[2].subtitle).toBe(EDITED);
});

test('voltar às escolhas: mudar o tema ou a quantidade pede confirmação; tom e identidade mantêm o roteiro', async ({ page }) => {
  test.setTimeout(120_000);
  let planCount = 10;
  const { kinds } = await setup(page, { planCount: () => planCount });
  const wizard = await toReviewStep(page);
  const next = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await wizard.getByLabel('Mensagem do slide 3', { exact: true }).fill(EDITED);

  // Tema novo: o roteiro foi feito para outro pedido, e a pessoa decide.
  const dialogCopy = 'Mudar o tema, a quantidade, o material ou o estilo descarta este roteiro. O Moont fará outro.';
  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  await wizard.getByRole('button', { name: 'Alterar tema', exact: true }).click();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill(`${fixture.editorialTopic} para patrocinadores`);
  await forwardToReview(wizard);
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Fazer outro roteiro?' })).toContainText(dialogCopy);
  await page.getByRole('dialog', { name: 'Fazer outro roteiro?' }).getByRole('button', { name: 'Manter este roteiro', exact: true }).click();
  await expect(messages(wizard)).toHaveCount(10);
  expect(kinds(), 'manter o roteiro depois de trocar o tema não chama a IA').toEqual(['plan']);
  expect((await entry(page)).doc.presentationPlanReview.context.generation.topic, 'o tema do roteiro mantido não muda').toBe(fixture.editorialTopic);
  // Tema de volta ao original: nada mudou, o editor reabre sem pergunta.
  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  await wizard.getByRole('button', { name: 'Alterar tema', exact: true }).click();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill(fixture.editorialTopic);
  await forwardToReview(wizard);
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await expect(messages(wizard)).toHaveCount(10);
  await expect(page.getByRole('dialog', { name: 'Fazer outro roteiro?' })).toHaveCount(0);

  // Quantidade nova: o roteiro não serve mais, e a pessoa decide.
  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  await wizard.getByRole('button', { name: 'Alterar quantidade', exact: true }).click();
  await wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true }).fill('8');
  await next(); await next();
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Fazer outro roteiro?' });
  await expect(dialog).toContainText('Mudar o tema, a quantidade, o material ou o estilo descarta este roteiro. O Moont fará outro.');
  await dialog.getByRole('button', { name: 'Manter este roteiro', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(messages(wizard)).toHaveCount(10);
  await expect(wizard.getByLabel('Mensagem do slide 3', { exact: true })).toHaveValue(EDITED);
  expect(kinds(), 'manter o roteiro não chama a IA').toEqual(['plan']);
  expect((await entry(page)).doc.presentationPlanReview.context.generation.count, 'as escolhas do roteiro mantido não mudam').toBe(10);

  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  planCount = 8;
  await dialog.getByRole('button', { name: 'Fazer outro roteiro', exact: true }).click();
  await expect(messages(wizard)).toHaveCount(8, { timeout: 30_000 });
  expect(kinds(), 'o roteiro novo custa outra chamada, e só ela').toEqual(['plan', 'plan']);
  await expect(wizard.getByLabel('Mensagem do slide 3', { exact: true })).toHaveValue(MESSAGES[2]);
  await expect.poll(async () => {
    const review = (await entry(page))?.doc?.presentationPlanReview;
    return { status: review?.status, count: review?.context?.generation?.count, slides: review?.draft?.slides?.length, planFirst: review?.context?.generation?.planFirst };
  }).toEqual({ status: 'awaiting', count: 8, slides: 8, planFirst: undefined });

  // Só o tom de voz e a identidade: o roteiro continua, sem chamada de IA.
  await wizard.getByLabel('Mensagem do slide 2', { exact: true }).fill(EDITED);
  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  await wizard.getByRole('button', { name: 'Alterar tom de voz', exact: true }).click();
  await wizard.getByRole('radio', { name: /^Personalizar agora/ }).click();
  await wizard.getByLabel(/^Como a marca deve falar\?/).fill('bem direto, sem rodeios');
  for (let step = 0; step < 5; step += 1) await next();
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(messages(wizard)).toHaveCount(8);
  await expect(wizard.getByLabel('Mensagem do slide 2', { exact: true })).toHaveValue(EDITED);
  expect(kinds()).toEqual(['plan', 'plan']);
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview?.context?.generation?.tone).toBe('bem direto, sem rodeios');
  expect((await entry(page)).doc.presentationPlanReview.draft.slides[1].keyMessage).toBe(EDITED);
});

test('recarregar com a escrita em curso devolve o projeto ao editor do roteiro', async ({ page }) => {
  test.setTimeout(120_000);
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const { kinds } = await setup(page, { holdWriting: hold });
  let wizard = await toReviewStep(page);
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await wizard.getByLabel('Mensagem do slide 3', { exact: true }).fill(EDITED);
  await writeInList(wizard, 10).click();
  // A escrita começou (o projeto gravado diz `writing`) e a aba é recarregada no meio.
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview?.status).toBe('writing');
  await expect.poll(() => kinds().includes('write')).toBe(true);
  await page.reload();
  release();
  await enterPlanReviewFromHome(page);
  wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible();
  await expect(messages(wizard)).toHaveCount(10);
  await expect(wizard.getByLabel('Mensagem do slide 3', { exact: true })).toHaveValue(EDITED);
  await expect(writeInFooter(wizard, 10)).toBeEnabled();
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview?.status).toBe('awaiting');
  expect(kinds().filter(kind => kind === 'plan')).toHaveLength(1);
});

test(`Livre com referência: a leitura da referência acontece uma vez, no roteiro, e segue até a apresentação (${V2 ? 'V2' : 'legado'})`, async ({ page }) => {
  test.setTimeout(180_000);
  const SYNTHESIS = APOTEOSE_REFERENCE_VISUAL_ANALYSIS.synthesis;
  const { calls, visuals, kinds, images } = await setup(page, { brand: referenceBrand });
  let wizard = await toReviewStep(page, { brand: referenceBrand, images: true });
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await expect(messages(wizard)).toHaveCount(10);
  expect(visuals, 'uma leitura multimodal, antes do roteiro').toHaveLength(1);
  expect(kinds()).toEqual(['plan']);
  expect(calls[0].prompt).toContain('presentation-plan-v3');
  expect(calls[0].prompt, 'padrão: o pedido do roteiro fica como era').not.toContain('QUANTIDADE DE IMAGENS');
  // O roteiro guarda a leitura e a direção de arte; o kit guarda a mesma leitura.
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview?.status).toBe('awaiting');
  const planned = (await entry(page)).doc;
  expect(planned.presentationPlanReview.context.referenceVisualRecord.analysis.synthesis).toBe(SYNTHESIS);
  expect(planned.presentationPlanReview.originalPlan.referenceVisualAnalysis.synthesis).toBe(SYNTHESIS);
  expect(planned.presentationPlanReview.originalPlan.deckDesign).toBeTruthy();
  expect(planned.styleKit.referenceVisual?.analysis?.synthesis, 'a leitura fica no kit já na etapa do roteiro').toBe(SYNTHESIS);

  await wizard.getByLabel('Mensagem do slide 3', { exact: true }).fill(EDITED);
  await wizard.getByRole('button', { name: 'Excluir slide 5', exact: true }).click();
  await expect.poll(async () => draftKeys((await entry(page))?.doc)).toEqual(['1', '2', '3', '4', '6', '7', '8', '9', '10']);
  // Recarrega: a conta pode ter trocado os IDs das referências nesse meio tempo.
  await page.reload();
  await enterPlanReviewFromHome(page);
  wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  await expect(messages(wizard)).toHaveCount(9);
  await writeInList(wizard, 9).click();
  await expect(wizard).toHaveCount(0, { timeout: 90_000 });
  await expect.poll(async () => (await entry(page))?.doc?.slides?.length).toBe(9);
  await expect.poll(async () => (await entry(page))?.doc?.presentationQuality?.renderCheckStatus, { timeout: 30_000 }).toMatch(/^(passed|needs_attention)$/);

  expect(visuals, 'escrever não lê a referência de novo').toHaveLength(1);
  expect(kinds().filter(kind => kind === 'plan'), 'nem refaz o roteiro').toHaveLength(1);
  const done = (await entry(page)).doc;
  expect(done.presentationPlanReview ?? null).toBeNull();
  expect(done.visualPreset).toBe('presentation_free');
  expect(done.presentationPlan.schemaVersion).toBe(3);
  expect(done.presentationPlan.referenceVisualAnalysis?.synthesis, 'a leitura segue no roteiro gravado').toBe(SYNTHESIS);
  expect(done.styleKit.referenceVisual?.analysis?.synthesis, 'e no kit, para refazer uma imagem depois').toBe(SYNTHESIS);
  expect(done.presentationDeckDesign?.palette?.bg, 'o deck nasce da direção de arte do roteiro').toBe('#2B2158');
  for (const [index, slide] of done.slides.entries()) expect(slide.presentationFreeDesign, `slide ${index + 1}: página do Livre`).toBeTruthy();
  // O slide que subiu uma posição (era o 6) leva a pergunta e o design dele;
  // a cena agora é a dirigida (diretor criativo, 02/12).
  expect(done.slides[4].presentationPlan.question).toBe(QUESTIONS[5]);
  expect(done.slides[2].subtitle).toContain('R$ 2 mi');

  // Diretor criativo (02/12): "Escrever" roda o diretor uma vez, depois da
  // redação e da revisão, sobre o texto final das páginas com foto.
  const order = kinds();
  expect(order.filter(kind => kind === 'director'), 'uma chamada do diretor').toHaveLength(1);
  expect(order.indexOf('director'), 'depois da última redação').toBeGreaterThan(order.lastIndexOf('write'));
  expect(order.indexOf('director'), 'depois da revisão').toBeGreaterThan(order.lastIndexOf('review'));
  const directorPrompt = calls.find(call => call.kind === 'director').prompt;
  const photoPositions = done.presentationPlan.slides.filter(slide => slide.scene && slide.design?.photo !== 'none').map(slide => slide.index);
  expect(photoPositions).toHaveLength(6);
  expect(directorPrompt, 'o pedido declara as páginas com foto').toContain(`exatamente estes index: ${JSON.stringify(photoPositions)}`);
  for (const index of photoPositions) {
    expect(directorPrompt, `texto final da página ${index} no pedido`).toContain(JSON.stringify(plain(done.slides[index - 1].title).replace(/\s+/g, ' ').trim()));
  }
  expect(done.presentationPlan.creativeDirection).toMatchObject({ status: 'applied', attempts: 1, issuesAfter: 0,
    centralIdea: 'A festa reúne gente diferente em torno da mesma música.' });
  expect(done.presentationPlan.cast).toHaveLength(6);
  expect(done.presentationQuality?.creativeDirection?.status, 'diagnóstico no projeto').toBe('applied');
  for (const [position, slide] of done.slides.entries()) {
    const planned = done.presentationPlan.slides[position];
    if (!photoPositions.includes(planned.index)) {
      expect(slide.presentationPlan.scene?.director, `slide ${position + 1}: sem foto, sem cena dirigida`).toBeUndefined();
      continue;
    }
    expect(planned.scene).toMatchObject({ director: true, pageIdea: `Ideia da página ${planned.index}` });
    expect(planned.scene.action).toContain('visual metaphor: ');
    // A cena dirigida chega aos campos que a imagem usa.
    expect(slide.presentationPlan.scene, `slide ${position + 1}: cena dirigida no card`).toEqual(planned.scene);
    expect(slide.imageQuery, `slide ${position + 1}: pedido de imagem da cena dirigida`).toBe(presentationSceneQuery(planned.scene));
  }
  // Fotos do lote: cena dirigida e, com a leitura gravada, sem o flyer anexado.
  const photos = images.filter(image => image.usageContext?.cardId !== 'deck-art');
  expect(photos.length, 'as fotos saem depois do diretor').toBeGreaterThan(0);
  for (const image of photos) {
    expect(image.imageList || [], `foto ${image.usageContext?.cardNumber}: sem a foto de estilo`).toEqual([]);
    expect(image.prompt, `foto ${image.usageContext?.cardNumber}: cena dirigida`).toContain('visual metaphor:');
  }
});

// Quantidade de imagens (02/12, depois do ZEUS 7): "Na maioria dos slides"
// pede imagem ao roteiro e o código garante o piso. No roteiro de teste, as
// 7 páginas com foto viram 9; só a tabela (block comparison) fica sem foto.
test('Livre com "Na maioria dos slides": o roteiro pede imagem e o piso dá foto a todas as páginas menos a tabela', async ({ page }) => {
  test.setTimeout(180_000);
  const { calls, kinds, images } = await setup(page, { brand: referenceBrand });
  const wizard = await toReviewStep(page, { brand: referenceBrand, images: true, imagesOnMost: true });
  await expect(wizard.getByText('Gerar texto e imagens · na maioria dos slides')).toBeVisible();
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  expect(kinds()).toEqual(['plan']);
  expect(calls[0].prompt).toContain('QUANTIDADE DE IMAGENS (escolha da pessoa): imagem na maioria dos slides.');
  // A escolha vai com a geração gravada no roteiro, para valer na escrita.
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview?.context?.generation?.imageDensity).toBe('most');
  expect(await page.evaluate(() => localStorage.getItem('vc_image_density')), 'preferência do aparelho').toBe('most');

  await writeInList(wizard, 10).click();
  await expect(wizard).toHaveCount(0, { timeout: 90_000 });
  await expect.poll(async () => (await entry(page))?.doc?.slides?.length).toBe(10);
  await expect.poll(async () => (await entry(page))?.doc?.presentationQuality?.renderCheckStatus, { timeout: 30_000 }).toMatch(/^(passed|needs_attention)$/);
  const done = (await entry(page)).doc;
  expect(done.presentationPlan.imageDensity).toEqual({ density: 'most', raised: 2, drafted: 2 });
  const planned = done.presentationPlan.slides.filter(slide => slide.scene && slide.design?.photo !== 'none').map(slide => slide.index);
  expect(planned).toEqual([1, 2, 3, 4, 5, 6, 7, 9, 10]);
  // O diretor recebe as 9 páginas, inclusive as 2 com cena de rascunho.
  const directorPrompt = calls.find(call => call.kind === 'director').prompt;
  expect(directorPrompt).toContain(`exatamente estes index: ${JSON.stringify(planned)}`);
  // O layout decide: cada página que ficou com foto pede uma imagem, nenhuma a mais.
  const drawn = done.slides.flatMap((slide, index) => (slide.presentationFreeDesign?.photo !== 'none' ? [index + 1] : []));
  expect(drawn.length, 'mais páginas com foto do que as 7 de antes').toBeGreaterThan(7);
  expect(drawn).not.toContain(8);
  await expect.poll(() => images.filter(image => image.usageContext?.cardId !== 'deck-art').length, { timeout: 60_000 }).toBe(drawn.length);
  const photoCards = images.filter(image => image.usageContext?.cardId !== 'deck-art').map(image => image.usageContext?.cardNumber).sort((a, b) => a - b);
  expect(photoCards).toEqual(drawn);
});

// Rodada de correção 1.
// "Voltar" do rodapé até o campo pedido aparecer (o número de passos depende de onde a pessoa está).
async function backUntil(wizard, target) {
  for (let step = 0; step < 7 && !await target.isVisible(); step += 1) await footerBack(wizard).click();
  await expect(target).toBeVisible();
}
async function forwardToReview(wizard) {
  const heading = wizard.getByRole('heading', { name: 'Tudo pronto para criar.' });
  for (let step = 0; step < 7 && !await heading.isVisible(); step += 1) await wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(heading).toBeVisible();
}

test('escolha trocada pelo Voltar do rodapé ou pela barra de etapas não é ignorada', async ({ page }) => {
  test.setTimeout(120_000);
  const { kinds } = await setup(page);
  const wizard = await toReviewStep(page);
  const editor = wizard.getByRole('heading', { name: 'Roteiro para revisar' });
  const count = wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Fazer outro roteiro?' });
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await wizard.getByLabel('Mensagem do slide 3', { exact: true }).fill(EDITED);

  // Quantidade trocada saindo do editor pelo "Voltar" do rodapé: na volta, o resumo e a confirmação.
  await backUntil(wizard, count);
  await count.fill('8');
  await forwardToReview(wizard);
  await expect(editor, 'a volta passa pelo resumo, não reabre o editor por baixo').toHaveCount(0);
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await expect(dialog).toContainText('Mudar o tema, a quantidade, o material ou o estilo descarta este roteiro. O Moont fará outro.');
  await dialog.getByRole('button', { name: 'Manter este roteiro', exact: true }).click();
  await expect(messages(wizard)).toHaveCount(10);

  // Só o tom de voz, de novo pelo rodapé (a quantidade volta a 10): sem confirmação e sem IA.
  await backUntil(wizard, count);
  await count.fill('10');
  const custom = wizard.getByRole('radio', { name: /^Personalizar agora/ });
  await backUntil(wizard, custom);
  await custom.click();
  await wizard.getByLabel(/^Como a marca deve falar\?/).fill('seco e objetivo');
  await forwardToReview(wizard);
  await expect(editor).toHaveCount(0);
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await expect(messages(wizard)).toHaveCount(10);
  await expect(dialog).toHaveCount(0);
  await expect(wizard.getByLabel('Mensagem do slide 3', { exact: true })).toHaveValue(EDITED);
  expect(kinds(), 'nenhuma chamada além do primeiro roteiro').toEqual(['plan']);
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview?.context?.generation?.tone).toBe('seco e objetivo');

  // Barra de etapas com o editor aberto: sair do passo 7 também fecha o editor.
  await wizard.getByRole('navigation', { name: 'Etapas da criação' }).getByRole('button', { name: '6. Visual', exact: true }).click();
  await forwardToReview(wizard);
  await expect(editor).toHaveCount(0);
  await expect(wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true })).toBeVisible();
});

test('abrir o rascunho de um projeto que já tem slides não devolve a pessoa ao assistente', async ({ page }) => {
  test.setTimeout(150_000);
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const { images, kinds } = await setup(page, { holdImages: hold });
  const wizard = await toReviewStep(page, { images: true, planFirst: false });
  const cards = page.locator('main [data-vc-card-surface]');
  // Geração completa cancelada na fase das imagens: o texto já está no projeto e o assistente continua aberto.
  await wizard.getByRole('radio', { name: /^Gerar a apresentação completa/ }).check();
  await wizard.getByRole('button', { name: 'Criar e gerar 10 slides', exact: true }).click();
  await expect.poll(() => images.length, { timeout: 60_000 }).toBeGreaterThan(0);
  await footer(wizard).getByRole('button', { name: 'Cancelar geração', exact: true }).click();
  await expect(wizard.getByRole('button', { name: 'Abrir rascunho no editor', exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await entry(page))?.doc?.slides?.length).toBe(10);
  // Com os slides prontos, a pessoa pede um roteiro novo e depois prefere abrir o que já tem.
  await wizard.getByRole('radio', { name: /^Revisar o roteiro antes/ }).check();
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await page.getByRole('dialog', { name: 'Substituir os cards?' }).getByRole('button', { name: 'Substituir', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  expect(kinds().filter(kind => kind === 'plan')).toHaveLength(2);
  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  await wizard.getByRole('button', { name: 'Abrir rascunho no editor', exact: true }).click();
  await expect(cards).toHaveCount(10);
  await page.waitForTimeout(800);
  await expect(wizard, 'o editor do projeto fica aberto; o assistente não volta').toHaveCount(0);
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview ?? null, { message: 'o roteiro pendente sai junto' }).toBeNull();
  release();
  // Pela biblioteca, o projeto com slides abre no editor.
  await page.reload();
  await enterEditorFromHome(page, NAME);
  await expect(cards).toHaveCount(10);
  await expect(wizard).toHaveCount(0);
});

test('desfazer depois de escrever volta ao projeto vazio, nunca ao assistente, e refazer devolve os slides', async ({ page }) => {
  test.setTimeout(150_000);
  await setup(page);
  const wizard = await toReviewStep(page);
  const cards = page.locator('main [data-vc-card-surface]');
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await wizard.getByLabel('Mensagem do slide 3', { exact: true }).fill(EDITED);
  await page.waitForTimeout(700); // a edição e a escrita ficam em passos separados do histórico
  await writeInFooter(wizard, 10).click();
  await expect(wizard).toHaveCount(0, { timeout: 70_000 });
  await expect(cards).toHaveCount(10);
  await expect.poll(async () => (await entry(page))?.doc?.presentationQuality?.renderCheckStatus, { timeout: 30_000 }).toMatch(/^(passed|needs_attention)$/);
  const undo = page.getByRole('button', { name: 'Desfazer', exact: true }).first();
  const redo = page.getByRole('button', { name: 'Refazer', exact: true }).first();
  let steps = 0;
  while (steps < 15 && await cards.count() > 0 && await undo.isEnabled()) {
    await undo.click(); steps += 1;
    await page.waitForTimeout(150);
    await expect(wizard, `desfazer ${steps}: o assistente não reabre`).toHaveCount(0);
  }
  // O projeto de antes da escrita é o projeto vazio (a tela de começo do editor), como na geração completa.
  await expect(cards, 'desfazer atravessou a escrita').toHaveCount(0);
  await expect(page.getByText('Escolha como sua ideia')).toBeVisible();
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview ?? null, { message: 'o estado desfeito não tem roteiro pendente' }).toBeNull();
  await expect(undo, 'não há passo anterior com o roteiro em revisão').toBeDisabled();
  for (let step = 0; step < steps; step += 1) await redo.click();
  await expect(cards).toHaveCount(10);
  await expect(wizard).toHaveCount(0);
});

// Onda final de correções.
test('cancelar a escrita depois do primeiro lote: o rascunho parcial fica ao alcance e o projeto guarda a quantidade aprovada', async ({ page }) => {
  test.setTimeout(150_000);
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const { kinds } = await setup(page, { holdWriting: hold, holdWritingFrom: 1 });
  const wizard = await toReviewStep(page);
  const cards = page.locator('main [data-vc-card-surface]');
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await wizard.getByRole('button', { name: 'Excluir slide 5', exact: true }).click();
  await writeInFooter(wizard, 9).click();
  // O primeiro lote (3 slides) chegou; o segundo está em curso quando a pessoa cancela.
  await expect.poll(() => kinds().filter(kind => kind === 'write').length, { timeout: 60_000 }).toBe(2);
  await footer(wizard).getByRole('button', { name: 'Cancelar geração', exact: true }).click();
  // O roteiro volta a esperar e o que já foi escrito fica ao alcance, sem passar por "Voltar às escolhas".
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  const openDraft = wizard.getByRole('button', { name: 'Abrir rascunho no editor', exact: true });
  await expect(openDraft).toBeVisible();
  await expect(openDraft).toBeInViewport();
  await expect.poll(async () => (await entry(page))?.doc?.presentationPlanReview?.status).toBe('awaiting');
  await openDraft.click();
  await expect(wizard).toHaveCount(0);
  await expect(cards).toHaveCount(3);
  await expect.poll(async () => {
    const doc = (await entry(page))?.doc;
    return { slides: doc?.slides?.length, review: doc?.presentationPlanReview ?? null, count: doc?.quickCardCount,
      incomplete: doc?.presentationQuality?.incomplete, total: doc?.presentationQuality?.totalCount };
  }).toEqual({ slides: 3, review: null, count: 9, incomplete: true, total: 9 });
  release();
});

test('escrita que para no meio grava os slides prontos e a quantidade do roteiro aprovado', async ({ page }) => {
  test.setTimeout(150_000);
  // O primeiro lote responde; daí em diante a redação falha até a geração parar com 3 de 9.
  await setup(page, { failWriting: index => index >= 1 });
  const wizard = await toReviewStep(page);
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await wizard.getByRole('button', { name: 'Excluir slide 5', exact: true }).click();
  await writeInFooter(wizard, 9).click();
  await expect(wizard).toHaveCount(0, { timeout: 90_000 });
  await expect(page.locator('main [data-vc-card-surface]')).toHaveCount(3);
  await expect.poll(async () => {
    const doc = (await entry(page))?.doc;
    return { slides: doc?.slides?.length, review: doc?.presentationPlanReview ?? null, count: doc?.quickCardCount,
      incomplete: doc?.presentationQuality?.incomplete, total: doc?.presentationQuality?.totalCount };
  }).toEqual({ slides: 3, review: null, count: 9, incomplete: true, total: 9 });
});

test('padrão do passo 7 é gerar a apresentação completa; revisar o roteiro é opção, lembrada depois de recarregar', async ({ page }) => {
  test.setTimeout(180_000);
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const { kinds, events } = await setup(page, { holdPlanOnce: hold });
  const stored = () => page.evaluate(() => localStorage.getItem('vc_plan_first'));
  let wizard = await toReviewStep(page, { planFirst: false });
  const complete = () => wizard.getByRole('radio', { name: /^Gerar a apresentação completa/ });
  const reviewFirst = () => wizard.getByRole('radio', { name: /^Revisar o roteiro antes/ });
  // Sem nenhuma preferência gravada: gerar tudo vem marcado e é a primeira opção.
  expect(await stored()).toBeNull();
  await expect(complete()).toBeChecked();
  await expect(reviewFirst()).not.toBeChecked();
  const choices = wizard.getByRole('group', { name: 'Como você quer criar?' }).getByRole('radio');
  await expect(choices).toHaveCount(2);
  await expect(choices.first()).toHaveAccessibleName(/^Gerar a apresentação completa/);
  await expect(choices.last()).toHaveAccessibleName(/^Revisar o roteiro antes/);
  await expect(wizard.getByRole('button', { name: 'Criar e gerar 10 slides', exact: true })).toBeVisible();
  await shots(page, wizard, 'passo7-padrao');
  // Revisar o roteiro é uma escolha da pessoa: muda o botão e fica gravada no aparelho.
  await reviewFirst().check();
  await expect(wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true })).toBeVisible();
  expect(await stored()).toBe('1');
  // Depois de recarregar, o assistente lembra a escolha.
  await page.reload();
  wizard = await toReviewStep(page, { planFirst: false });
  await expect(reviewFirst()).toBeChecked();
  await expect(complete()).not.toBeChecked();
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect.poll(() => kinds()).toEqual(['plan']);
  // A etapa que só faz o roteiro tem um passo.
  await expect(wizard.getByText('Etapa 1 de 1 · Organizando o roteiro e as evidências', { exact: true })).toBeVisible();
  await footer(wizard).getByRole('button', { name: 'Cancelar geração', exact: true }).click();
  // De volta ao passo 7, com as escolhas e sem roteiro gravado.
  await expect(wizard.getByRole('heading', { name: 'Tudo pronto para criar.' })).toBeVisible({ timeout: 30_000 });
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toHaveCount(0);
  await expect(reviewFirst()).toBeChecked();
  const review = wizard.locator('dl.vc-create-review');
  await expect(review).toContainText(NAME);
  await expect(review).toContainText(fixture.editorialTopic);
  await expect(review).toContainText('10 slides');
  await expect(wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true })).toBeEnabled();
  const cancelled = (await entry(page))?.doc;
  expect(cancelled?.presentationPlanReview ?? null, 'cancelar o roteiro não deixa registro').toBeNull();
  release();
  // A pessoa volta a gerar tudo de uma vez; a escolha nova também fica gravada.
  await complete().check();
  expect(await stored()).toBe('0');
  await wizard.getByRole('button', { name: 'Criar e gerar 10 slides', exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 70_000 });
  await expect.poll(async () => (await entry(page))?.doc?.slides?.length).toBe(10);
  expect(kinds()).toEqual(['plan', 'plan', 'write', 'write', 'write', 'write', 'review']);
  expect((await entry(page)).doc.presentationPlanReview ?? null).toBeNull();
  expect(await events()).toEqual(['carousel_plan_start', 'carousel_generate_start', 'carousel_generate_success']);
});

test('trocar para carrossel com o roteiro esperando avisa que o roteiro será descartado', async ({ page }) => {
  test.setTimeout(120_000);
  const { kinds } = await setup(page);
  const wizard = await toReviewStep(page);
  await wizard.getByRole('button', { name: 'Criar roteiro de 10 slides', exact: true }).click();
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await wizard.getByRole('navigation', { name: 'Etapas da criação' }).getByRole('button', { name: '1. Projeto', exact: true }).click();
  await wizard.getByRole('radio', { name: /^Carrossel para redes/ }).click();
  await forwardToReview(wizard);
  await wizard.getByRole('button', { name: /^Criar e gerar \d+ cards$/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Descartar o roteiro?' });
  await expect(dialog).toContainText('Trocar para carrossel descarta este roteiro.');
  await expect(dialog).not.toContainText('O Moont fará outro');
  await expect(dialog.getByRole('button', { name: 'Descartar e continuar', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Manter este roteiro', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(kinds(), 'manter o roteiro não chama a IA').toEqual(['plan']);
  expect((await entry(page)).doc.presentationPlanReview?.status).toBe('awaiting');
});

// Versão nova no ar (03/12, ZEUS 8): a aba aberta antes da publicação gerava
// com as regras antigas. Antes de gerar, o app pergunta; OK recarrega sem
// nenhum pedido de IA, Cancelar gera com a versão da aba.
const NEW_VERSION_HTML = '<!doctype html><html><head><script type="module" crossorigin src="/assets/index-VERSAONOVA.js"></script></head><body></body></html>';
async function routeNewVersion(page) {
  const seen = { checks: 0 };
  await page.route(/\/\?vc_version_check=\d+$/, route => { seen.checks += 1; return route.fulfill({ status: 200, contentType: 'text/html', body: NEW_VERSION_HTML }); });
  return seen;
}

test('versão nova no ar: OK recarrega antes de qualquer pedido de IA, com o projeto salvo', async ({ page }) => {
  test.setTimeout(180_000);
  const { calls } = await setup(page);
  const seen = await routeNewVersion(page);
  const dialogs = [];
  page.once('dialog', dialog => { dialogs.push(dialog.message()); return dialog.accept(); });
  const wizard = await toReviewStep(page, { images: true, planFirst: false });
  const reloaded = page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() });
  await wizard.getByRole('button', { name: /^Criar e gerar 10 slides/ }).click();
  await reloaded;
  expect(dialogs).toHaveLength(1);
  expect(dialogs[0]).toContain('Há uma versão nova do Moont no ar');
  expect(seen.checks).toBe(1);
  expect(calls).toHaveLength(0);
  await expect.poll(async () => !!(await entry(page))).toBe(true);
});

test('versão nova no ar: Cancelar gera com a versão desta aba', async ({ page }) => {
  test.setTimeout(180_000);
  const { calls } = await setup(page);
  await routeNewVersion(page);
  const dialogs = [];
  page.on('dialog', dialog => { dialogs.push(dialog.message()); return dialog.dismiss(); });
  const wizard = await toReviewStep(page, { images: false, planFirst: false });
  await wizard.getByRole('button', { name: /^Criar e gerar 10 slides/ }).click();
  await expect.poll(() => calls.length, { timeout: 60_000 }).toBeGreaterThan(0);
  expect(dialogs).toHaveLength(1);
});

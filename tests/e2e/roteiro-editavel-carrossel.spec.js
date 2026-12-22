// Roteiro editável no carrossel (03/12): assistente -> roteiro de cards ->
// revisão (reordenar, excluir, escrever um fato) -> recarga -> redação presa ao
// roteiro aprovado, com gráfico automático e quantidade de imagens. Também: o
// caminho padrão (gerar completo) sem chamada extra e o aviso ao trocar o tema.
// Toda chamada de IA, imagem e conta é simulada; nenhum crédito real.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { withNarrativeRoles } from './helpers/narrative-roles.js';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { openProjectLibrary } from './helpers/project-entry.js';
import { creativeDirectorReply, isCreativeDirectorPrompt } from './helpers/creative-director.js';

test.use({ viewport: { width: 1440, height: 900 } });
const session = { ...SESSAO_ATIVA, tier: 'creator', imageQuota: { limit: 50, used: 0, remaining: 50 } };
const photo = fs.readFileSync(new URL('../../public/landing/moont-v3/source/01-founder-editorial.webp', import.meta.url)).toString('base64');
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const TEMA = 'Ocupação das salas da sede em agosto e setembro';
const MATERIAL = 'Relatório de ocupação das salas da sede. Cedro: 60% em agosto e 75% em setembro. Ipê: 50% em agosto e 55% em setembro. Araucária: 30% em agosto e 25% em setembro. A equipe quer reservar as salas com antecedência e liberar horários parados.';
const SHOTS = 'test-results/roteiro-editavel-carrossel';
const FATO = 'A sede tem 42 pessoas.';

const deckDesign = {
  palette: { bg: '#F4F0E7', surface: '#FFFFFF', ink: '#17364B', muted: '#3E5566', accent: '#B4235A', accent2: '#75BED0', inverse: '#17364B', inverseInk: '#F4F0E7' },
  fonts: { display: 'Inter', text: 'Inter' }, mood: 'Clara e direta.',
};
const visualDirection = { palette: [{ role: 'base', hex: '#F4F0E7' }, { role: 'accent', hex: '#B4235A' }], finish: 'Fotografia natural.', atmosphere: 'Calma.', graphics: 'none', avoid: 'Texto na imagem.' };
const scene = subject => ({ subject, wardrobe: '', action: 'People talking', expression: '', setting: 'Bright office', light: 'Soft daylight', graphics: 'none', shot: 'medium' });
const design = extra => ({ family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: [], icons: [], ...extra });
// Os seis cards que a redação simulada escreve; o roteiro simulado tem uma ideia para cada um.
const CARDS = [
  { title: 'Como usamos as salas', subtitle: 'Dois meses de ocupação na sede.', bodyAfterImage: '', imageQuery: '', eyebrow: '', avoid: [],
    scene: scene('Empty meeting room with chairs'), design: design({ family: 'cinema', ground: 'photo', photo: 'full' }), presentationBlocks: [] },
  { title: 'A equipe quer reservar antes', subtitle: 'Reservar com antecedência libera horários parados.', bodyAfterImage: '', imageQuery: '', eyebrow: 'SALAS', avoid: [],
    scene: scene('Team booking a room on a tablet'), design: design({ photo: 'half' }), presentationBlocks: [] },
  { title: 'Três salas no relatório', subtitle: 'Cedro, Ipê e Araucária.', bodyAfterImage: '', imageQuery: '', eyebrow: 'SALAS', avoid: [],
    scene: scene('Three doors in a corridor'), design: design({ photo: 'half' }), presentationBlocks: [] },
  { title: 'Ocupação por sala', subtitle: 'Cedro subiu em setembro.', bodyAfterImage: '', imageQuery: '', eyebrow: 'OCUPAÇÃO', avoid: [], scene: null,
    design: design({ family: 'swiss', block: 'comparison' }),
    presentationBlocks: [{ type: 'comparison', headers: ['Sala', 'Agosto', 'Setembro'], rows: [['Cedro', '60%', '75%'], ['Ipê', '50%', '55%'], ['Araucária', '30%', '25%']] }] },
  { title: 'Horários parados', subtitle: 'A Araucária tem horários parados.', bodyAfterImage: '', imageQuery: '', eyebrow: 'HORÁRIOS', avoid: [],
    scene: scene('Quiet meeting room in the afternoon'), design: design({ photo: 'half' }), presentationBlocks: [] },
  { title: 'Reserve sua sala', subtitle: 'Comente qual sala você usa mais.', bodyAfterImage: '', imageQuery: '', eyebrow: 'SALAS', avoid: [],
    scene: scene('Hand opening a meeting room door'), design: design({ photo: 'half' }), presentationBlocks: [] },
];
const IDEIAS = [
  'Como a sede usou as salas em agosto e setembro.',
  'A equipe quer reservar as salas com antecedência.',
  'Três salas aparecem no relatório.',
  'A ocupação de cada sala nos dois meses.',
  'A Araucária tem horários parados.',
  'Chamada para reservar a sala com antecedência.',
];
const roteiro = () => ({
  thesis: 'Reservar com antecedência libera os horários parados da sede.',
  cards: IDEIAS.map((idea, i) => ({ role: ['cover', 'development', 'development', 'proof', 'turn', 'closing'][i], idea })),
  gaps: ['Quantas pessoas usam cada sala.'],
});
const draft = slides => ({ deckDesign, visualDirection, caption: 'Ocupação das salas em dois meses.', signature: '', slides: structuredClone(slides) });
// Redação a partir do roteiro aprovado: cada card vem do item de mesma ideia;
// ideia reescrita pela pessoa leva o fato dela para o apoio do card.
function writeFromPlan(prompt) {
  const line = prompt.split('\n').find(value => value.startsWith('CARDS DO ROTEIRO APROVADO: '));
  const cards = JSON.parse(line.slice('CARDS DO ROTEIRO APROVADO: '.length));
  return draft(cards.map(({ ideia }) => {
    const origin = IDEIAS.findIndex(idea => ideia.startsWith(idea));
    if (origin < 0) throw new Error(`Ideia fora do roteiro de teste: ${ideia}`);
    return ideia === IDEIAS[origin] ? CARDS[origin] : { ...CARDS[origin], subtitle: FATO };
  }));
}

async function setup(page) {
  const calls = [], images = [];
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) || !/^https?:$/.test(url.protocol) ? route.continue() : route.abort('blockedbyclient');
  });
  await mockApi(page, { session, extra: {
    '/api/ai/compatible': route => {
      const body = route.request().postDataJSON();
      const system = body.payload.messages.find(message => message.role === 'system')?.content || '';
      const prompt = body.payload.messages.find(message => message.role === 'user').content;
      // Diretor criativo do carrossel (03/12): depois da revisão, antes das imagens.
      const kind = system.includes('roteirista de carrossel') ? 'plan' : isCreativeDirectorPrompt(prompt) ? 'director' : /^(REVISÃO|REPARO)/.test(prompt) ? 'review'
        : prompt.includes('CARDS DO ROTEIRO APROVADO: ') ? 'write' : 'write-direct';
      calls.push({ kind, prompt, maxTokens: body.payload.max_tokens });
      const value = kind === 'plan' ? roteiro() : kind === 'director' ? creativeDirectorReply(prompt) : kind === 'review' ? { edits: [] } : kind === 'write' ? writeFromPlan(prompt) : withNarrativeRoles(prompt, draft(CARDS));
      return route.fulfill({ json: completion(value) });
    },
    '/api/ai/sjinn-image': route => {
      images.push(route.request().postDataJSON());
      return route.fulfill({ json: { b64_json: photo, mime: 'image/webp' } });
    },
  } });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('roteiro-carrossel-started')) return;
    sessionStorage.setItem('roteiro-carrossel-started', '1');
    localStorage.setItem('vc_library', '[]');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
  });
  await page.goto('/?app=1');
  const cookies = page.getByRole('dialog', { name: 'Cookies de medição', exact: true });
  if (await cookies.isVisible()) await cookies.getByRole('button', { name: 'Recusar', exact: true }).click();
  return { calls, images, kinds: () => calls.map(call => call.kind) };
}

// Assistente do carrossel até o passo 7: Livre social, 6 cards, texto e imagens na maioria dos cards.
async function toReviewStep(page, name) {
  await page.getByRole('button', { name: 'Criar um projeto', exact: true }).click();
  const wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  const next = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await wizard.getByRole('radio', { name: /^Carrossel para redes/ }).click();
  await wizard.getByLabel(/^Nome do projeto/).fill(name); await next();
  await next();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill(TEMA);
  await wizard.getByLabel(/^Texto de apoio/).fill(MATERIAL); await next();
  await wizard.getByRole('radio', { name: /^Explicar com autoridade/ }).click(); await next();
  await wizard.getByLabel('Quantidade de cards', { exact: true }).fill('6');
  await wizard.getByRole('radio', { name: /^Balanceado/ }).click(); await next();
  await wizard.getByRole('group', { name: 'Estilos para começar' }).getByRole('button', { name: /^Livre: o Moont decide/ }).click();
  await wizard.getByRole('radio', { name: /^Gerar texto e imagens/ }).click();
  await wizard.getByRole('radiogroup', { name: 'Quantidade de imagens' }).getByRole('radio', { name: /^Na maioria dos cards/ }).click();
  await next();
  await expect(wizard.getByRole('heading', { name: 'Tudo pronto para criar.' })).toBeVisible();
  return wizard;
}
async function forwardToReview(wizard) {
  const heading = wizard.getByRole('heading', { name: 'Tudo pronto para criar.' });
  for (let step = 0; step < 7 && !await heading.isVisible(); step += 1) await wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(heading).toBeVisible();
}
const ideas = wizard => wizard.getByLabel(/^Ideia do card \d+$/);
const entry = (page, name) => page.evaluate(projectName => JSON.parse(localStorage.getItem('vc_library') || '[]').find(item => item.name === projectName), name);
const draftKeys = doc => doc?.presentationPlanReview?.draft?.slides?.map(slide => slide.key);

// Capturas do editor do roteiro em 1440 e 390: a área do assistente rola por dentro (topo, meio e fim).
async function shots(page, wizard, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  // Aviso do mock de testes (sincronização sem rota simulada): fora da captura.
  const mockNotice = page.getByText(/^E2E: endpoint não mockado/);
  if (await mockNotice.count()) await mockNotice.first().locator('xpath=..').getByRole('button').first().click().catch(() => {});
  const main = wizard.locator('main');
  for (const [label, size] of [['1440', { width: 1440, height: 900 }], ['390', { width: 390, height: 844 }]]) {
    await page.setViewportSize(size);
    const positions = await main.evaluate(node => { const max = node.scrollHeight - node.clientHeight; return max > 40 ? [0, Math.round(max / 2), max] : [0]; });
    for (const [index, top] of positions.entries()) {
      await main.evaluate((node, value) => { node.scrollTop = value; }, top);
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `${name}-${label}-${['topo', 'meio', 'fim'][index]}.png`), animations: 'disabled' });
    }
    await main.evaluate(node => { node.scrollTop = 0; });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

test('carrossel: revisar o roteiro, reordenar, excluir, escrever um fato, recarregar e escrever sem refazer o roteiro', async ({ page }) => {
  test.setTimeout(180_000);
  const NAME = 'Salas — roteiro revisado';
  const { calls, images, kinds } = await setup(page);
  let wizard = await toReviewStep(page, NAME);

  // 1. Padrão: gerar o carrossel completo. A pessoa escolhe revisar o roteiro.
  await expect(wizard.getByRole('radio', { name: /^Gerar o carrossel completo/ })).toBeChecked();
  await wizard.getByRole('radio', { name: /^Revisar o roteiro antes/ }).check();
  await expect(wizard.locator('.vc-create-generation-cost')).toHaveText('Agora o Moont faz só o roteiro. O texto e as imagens vêm depois que você aprovar.');
  await shots(page, wizard, 'passo7-escolha');
  await wizard.getByRole('button', { name: 'Criar roteiro de 6 cards', exact: true }).click();

  // 2. Uma chamada, a do roteiro; o editor mostra papel e ideia dos 6 cards.
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible({ timeout: 30_000 });
  await expect(ideas(wizard)).toHaveCount(6);
  await expect(wizard.getByText('O roteiro está pronto. Confira a sequência antes de o Moont escrever os cards.', { exact: true })).toBeVisible();
  expect(kinds()).toEqual(['plan']);
  expect(calls[0].maxTokens, 'o roteiro conta 1 pedido de texto').toBeLessThanOrEqual(8192);
  expect(calls[0].prompt).toContain('ETAPA DE ROTEIRO — NÃO ESCREVA OS CARDS AGORA.');
  expect(calls[0].prompt).toContain('FIDELIDADE AO MATERIAL');
  expect(images, 'o roteiro não gasta imagem').toHaveLength(0);
  await expect(wizard.getByText('4 · Prova', { exact: true })).toBeVisible();
  await expect(wizard.getByText('5 · Virada', { exact: true })).toBeVisible();
  await expect(wizard.getByText('Quantas pessoas usam cada sala.', { exact: true })).toBeVisible();
  await expect.poll(async () => (await entry(page, NAME))?.doc?.presentationPlanReview?.status).toBe('awaiting');
  const planned = (await entry(page, NAME)).doc;
  expect(planned.presentationPlanReview.originalPlan.kind).toBe('carousel_plan');
  expect(planned.productKind).toBe('carrossel');
  expect(planned.slides, 'os cards do projeto não mudam na etapa do roteiro').toHaveLength(1);
  expect(planned.slides[0].title).toBe('Seu título aqui');

  // 3. Sobe o card 4 (a tabela), exclui o card 2 e escreve um fato na ideia do card 3.
  await wizard.getByRole('button', { name: 'Subir card 4', exact: true }).click();
  await wizard.getByRole('button', { name: 'Excluir card 2', exact: true }).click();
  await expect(ideas(wizard)).toHaveCount(5);
  await expect(wizard.getByLabel('Ideia do card 2', { exact: true })).toHaveValue(IDEIAS[3]);
  await expect(wizard.getByText('2 · Prova', { exact: true })).toBeVisible();
  await wizard.getByLabel('Ideia do card 3', { exact: true }).fill(`${IDEIAS[2]} ${FATO}`);
  const ORDER = ['1', '4', '3', '5', '6'];
  await expect.poll(async () => draftKeys((await entry(page, NAME))?.doc)).toEqual(ORDER);
  await shots(page, wizard, 'editor-roteiro');
  // Ideia vazia: aviso no card e escrever espera.
  await wizard.getByLabel('Ideia do card 4', { exact: true }).fill('');
  await expect(wizard.getByText('Preencha a ideia do card 4 para escrever.', { exact: true })).toBeVisible();
  await expect(wizard.locator('footer.vc-create-footer').getByRole('button', { name: 'Escrever o carrossel (5 cards)', exact: true })).toBeDisabled();
  await wizard.getByLabel('Ideia do card 4', { exact: true }).fill(IDEIAS[4]);

  // 4. Recarrega: o selo da biblioteca leva de volta ao editor, com as edições.
  await page.reload();
  const list = await openProjectLibrary(page);
  await expect(list.getByTestId('projeto-roteiro-para-revisar')).toHaveText('Roteiro para revisar');
  await list.getByRole('button', { name: `Abrir ${NAME}, roteiro para revisar`, exact: true }).click();
  wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  await expect(wizard.getByRole('heading', { name: 'Roteiro para revisar' })).toBeVisible();
  await expect(ideas(wizard)).toHaveCount(5);
  await expect(wizard.getByLabel('Ideia do card 3', { exact: true })).toHaveValue(`${IDEIAS[2]} ${FATO}`);
  // As escolhas voltam como carrossel: 6 cards pedidos, imagens na maioria; custo pelo roteiro revisado (5).
  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  const review = wizard.locator('dl.vc-create-review');
  await expect(review).toContainText('6 cards');
  await expect(review).toContainText('Gerar texto e imagens');
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await expect(ideas(wizard)).toHaveCount(5);
  expect(kinds(), 'recarregar e reabrir não chamam a IA').toEqual(['plan']);

  // 5. Escreve: nenhum roteiro novo; 5 cards na ordem aprovada, com o fato da pessoa.
  await wizard.locator('footer.vc-create-footer').getByRole('button', { name: 'Escrever o carrossel (5 cards)', exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 90_000 });
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0, { timeout: 70_000 });
  await expect.poll(async () => (await entry(page, NAME))?.doc?.slides?.length).toBe(5);
  expect(kinds().filter(kind => kind === 'plan'), 'escrever nunca refaz o roteiro').toHaveLength(1);
  expect(kinds()).not.toContain('write-direct');
  // Diretor criativo: uma chamada, a última, com o papel e a ideia aprovados de cada card.
  expect(kinds().filter(kind => kind === 'director')).toHaveLength(1);
  expect(kinds().at(-1)).toBe('director');
  const directorCall = calls.find(call => call.kind === 'director');
  expect(directorCall.prompt).toContain('Ideia central do roteiro: Reservar com antecedência libera os horários parados da sede.');
  expect(directorCall.prompt).toContain(FATO);
  const write = calls.find(call => call.kind === 'write');
  expect(write.prompt).toContain('Gere exatamente 5 cards, nesta ordem.');
  expect(write.prompt).toContain('Crie um carrossel de 5 slides');
  expect(write.prompt, 'o texto da pessoa vale como fonte factual').toContain(`Roteiro revisado pela pessoa (fatos e números escritos por ela):\n${IDEIAS[2]} ${FATO}`);
  expect(write.prompt, 'o roteiro aprovado substitui a sequência do modo').not.toContain('ROTEIRO DO MODO «');
  expect(calls[0].prompt, 'o roteiro vê a sequência do modo escolhido').toContain('ROTEIRO DO MODO «');
  const done = (await entry(page, NAME)).doc;
  expect(done.slides.map(slide => slide.title.replace(/\*\*/g, ''))).toEqual([CARDS[0].title, CARDS[3].title, CARDS[2].title, CARDS[4].title, CARDS[5].title]);
  expect(done.slides[2].subtitle.replace(/\*\*/g, ''), 'o fato escrito no roteiro fica no card').toContain('42 pessoas');
  // Gráfico automático: a tabela de números do material vira barras.
  expect(done.slides[1].presentationBlocks[0]).toMatchObject({ type: 'comparison', chart: 'bar' });
  // Quantidade de imagens (maioria): a tabela fica só com texto; os outros cards pedem imagem.
  expect(images.length).toBeGreaterThan(0);
  expect(images.length).toBeLessThanOrEqual(4);
  expect(done.presentationPlanReview ?? null, 'o roteiro sai quando o carrossel fica pronto').toBeNull();
  expect(done.quickCardCount).toBe(5);
});

test('carrossel: gerar completo continua o padrão, sem chamada de roteiro', async ({ page }) => {
  test.setTimeout(120_000);
  const NAME = 'Salas — completo';
  const { calls, kinds } = await setup(page);
  const wizard = await toReviewStep(page, NAME);
  await expect(wizard.getByRole('radio', { name: /^Gerar o carrossel completo/ })).toBeChecked();
  await wizard.getByRole('button', { name: 'Criar e gerar 6 cards', exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 70_000 });
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0, { timeout: 70_000 });
  await expect.poll(async () => (await entry(page, NAME))?.doc?.slides?.length).toBe(6);
  expect(kinds()).not.toContain('plan');
  expect(kinds()[0]).toBe('write-direct');
  expect(calls[0].prompt).not.toContain('ROTEIRO APROVADO PELA PESSOA');
  expect(calls[0].prompt).not.toContain('Roteiro revisado pela pessoa');
  expect((await entry(page, NAME)).doc.presentationPlanReview ?? null).toBeNull();
});

test('carrossel: trocar o tema avisa; manter o roteiro não chama a IA', async ({ page }) => {
  test.setTimeout(120_000);
  const NAME = 'Salas — tema trocado';
  const { kinds } = await setup(page);
  const wizard = await toReviewStep(page, NAME);
  await wizard.getByRole('radio', { name: /^Revisar o roteiro antes/ }).check();
  await wizard.getByRole('button', { name: 'Criar roteiro de 6 cards', exact: true }).click();
  await expect(ideas(wizard)).toHaveCount(6, { timeout: 30_000 });

  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  await wizard.getByRole('button', { name: 'Alterar tema', exact: true }).click();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill(`${TEMA} para a diretoria`);
  await forwardToReview(wizard);
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Fazer outro roteiro?' });
  await expect(dialog).toContainText('Mudar o tema, a quantidade, o material ou a narrativa descarta este roteiro. O Moont fará outro.');
  await dialog.getByRole('button', { name: 'Manter este roteiro', exact: true }).click();
  await expect(ideas(wizard)).toHaveCount(6);
  expect(kinds()).toEqual(['plan']);
  expect((await entry(page, NAME)).doc.presentationPlanReview.context.generation.topic).toBe(TEMA);

  // Trocar a narrativa também avisa; confirmar faz outro roteiro (uma chamada nova).
  await wizard.getByRole('button', { name: 'Voltar às escolhas', exact: true }).click();
  await wizard.getByRole('button', { name: 'Alterar narrativa', exact: true }).click();
  // O material não tem dois momentos ligados: "Contar uma história" pararia na
  // barreira do modo (MO-03). Aqui o que se prova é o aviso ao trocar.
  await wizard.getByRole('radio', { name: /^Ensinar passo a passo/ }).click();
  await forwardToReview(wizard);
  await wizard.getByRole('button', { name: 'Revisar o roteiro', exact: true }).click();
  await dialog.getByRole('button', { name: 'Fazer outro roteiro', exact: true }).click();
  await expect(ideas(wizard)).toHaveCount(6, { timeout: 30_000 });
  expect(kinds()).toEqual(['plan', 'plan']);
});

// Diretor criativo no carrossel (03/12): depois da redação e da revisão, antes
// das imagens, uma chamada lê o texto final dos cards com imagem e reescreve o
// pedido de imagem de cada um. Caminho público do assistente; toda chamada de
// IA e de imagem é simulada (nenhum crédito real).
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { withNarrativeRoles } from './helpers/narrative-roles.js';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { creativeDirectorReply, isCreativeDirectorPrompt } from './helpers/creative-director.js';

test.use({ viewport: { width: 1600, height: 1100 } });
const session = { ...SESSAO_ATIVA, tier: 'creator', imageQuota: { limit: 50, used: 0, remaining: 50 } };
const photo = fs.readFileSync(new URL('../../public/landing/moont-v3/source/01-founder-editorial.webp', import.meta.url)).toString('base64');
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const TEMA = 'Bateria da escola de samba se prepara para o desfile';
const MATERIAL = 'A bateria ensaia às quintas no galpão. Os ritmistas afinam os instrumentos antes do ensaio. A costureira termina as fantasias na véspera. O desfile sai às 22h da concentração.';

const deckDesign = {
  palette: { bg: '#F4F0E7', surface: '#FFFFFF', ink: '#17364B', muted: '#3E5566', accent: '#B4235A', accent2: '#75BED0', inverse: '#17364B', inverseInk: '#F4F0E7' },
  fonts: { display: 'Inter', text: 'Inter' }, mood: 'Festa.',
};
const visualDirection = { palette: [{ role: 'base', hex: '#F4F0E7' }, { role: 'accent', hex: '#B4235A' }], finish: 'Fotografia natural.', atmosphere: 'Festa.', graphics: 'none', avoid: 'Texto na imagem.' };
const scene = subject => ({ subject, wardrobe: '', action: 'Person smiling', expression: '', setting: 'Office', light: 'Warm light', graphics: 'none', shot: 'medium' });
const design = extra => ({ family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: [], icons: [], ...extra });
const TEXT = [
  ['A bateria acorda o bairro', 'Quinta é dia de ensaio no galpão.'],
  ['Afinar antes de tocar', 'Os ritmistas afinam cada instrumento.'],
  ['Fantasias na véspera', 'A costureira fecha a última peça.'],
  ['O que muda no desfile', 'Tudo que foi ensaiado sai na avenida.'],
  ['Concentração às 22h', 'Comente qual ala você vai ver.'],
];
const livreDraft = () => ({
  deckDesign, visualDirection, caption: 'O desfile começa no ensaio.', signature: '',
  slides: TEXT.map(([title, subtitle], index) => ({
    title, subtitle, bodyAfterImage: '', imageQuery: '', eyebrow: index ? 'BATERIA' : '', avoid: [],
    // Card 4 sem foto: o diretor não dirige card sem imagem.
    scene: index === 3 ? null : scene('Person at work'),
    design: index === 3 ? design() : design(index === 0 ? { family: 'cinema', ground: 'photo', photo: 'full' } : { photo: 'half' }),
    presentationBlocks: [],
  })),
});
const fixedDraft = () => ({
  caption: 'O desfile começa no ensaio.',
  slides: TEXT.map(([title, subtitle]) => ({ title, subtitle, bodyAfterImage: '', imageQuery: 'person working at a desk with a laptop' })),
});

async function createCarousel(page, { name, style = 'livre', images = true, draft = livreDraft, director = 'ok' }) {
  const requests = [];
  const calls = [];
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) || !/^https?:$/.test(url.protocol) ? route.continue() : route.abort('blockedbyclient');
  });
  await mockApi(page, { session, extra: {
    '/api/ai/compatible': route => {
      const body = route.request().postDataJSON();
      const prompt = body.payload.messages.find(message => message.role === 'user').content;
      const system = body.payload.messages.find(message => message.role === 'system')?.content || '';
      if (isCreativeDirectorPrompt(prompt)) {
        calls.push({ kind: 'director', prompt, system, maxTokens: body.payload.max_tokens });
        if (director === 'fail') return route.fulfill({ status: 500, json: { error: { message: 'Falha simulada.' } } });
        return route.fulfill({ json: completion(creativeDirectorReply(prompt)) });
      }
      const review = /^(REVISÃO|REPARO)/.test(prompt);
      calls.push({ kind: review ? 'review' : 'writing', prompt });
      return route.fulfill({ json: completion(review ? { edits: [] } : withNarrativeRoles(prompt, draft())) });
    },
    '/api/ai/sjinn-image': route => {
      requests.push(route.request().postDataJSON());
      return route.fulfill({ json: { b64_json: photo, mime: 'image/webp' } });
    },
  } });
  await page.addInitScript(() => { if (localStorage.getItem('vc_library') === null) localStorage.setItem('vc_library', '[]'); });
  await page.goto('/?app=1');
  const cookies = page.getByRole('dialog', { name: 'Cookies de medição', exact: true });
  if (await cookies.isVisible()) await cookies.getByRole('button', { name: 'Recusar', exact: true }).click();
  await page.getByRole('button', { name: 'Criar um projeto', exact: true }).click();
  const wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  const next = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await wizard.getByRole('radio', { name: /^Carrossel para redes/ }).click();
  await wizard.getByLabel(/^Nome do projeto/).fill(name); await next();
  await next();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill(TEMA);
  await wizard.getByLabel(/^Texto de apoio/).fill(MATERIAL);
  await next();
  await wizard.getByRole('radio', { name: /^Explicar com autoridade/ }).click(); await next();
  await wizard.getByLabel('Quantidade de cards', { exact: true }).fill('5');
  await wizard.getByRole('radio', { name: /^Feed 4:5/ }).click();
  await wizard.getByRole('radio', { name: /^Balanceado/ }).click(); await next();
  const styles = wizard.getByRole('group', { name: 'Estilos para começar' });
  if (style === 'livre') await styles.getByRole('button', { name: /^Livre: o Moont decide/ }).click();
  else await styles.getByRole('button').filter({ hasNotText: /Livre/ }).first().click();
  await wizard.getByRole('radio', { name: images ? /^Gerar texto e imagens/ : /^Criar o texto primeiro/ }).click();
  await next();
  await wizard.getByRole('button', { name: 'Criar e gerar 5 cards', exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 70_000 });
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0, { timeout: 70_000 });
  await expect.poll(() => page.evaluate(projectName => JSON.parse(localStorage.getItem('vc_library') || '[]')
    .find(entry => entry.name === projectName)?.doc?.slides?.length, name)).toBe(5);
  const doc = await page.evaluate(projectName => JSON.parse(localStorage.getItem('vc_library') || '[]').find(entry => entry.name === projectName).doc, name);
  return { doc, requests, calls };
}

test('Livre social: o diretor roda depois da revisão e as cenas dirigidas chegam ao pedido de imagem', async ({ page }) => {
  test.setTimeout(150_000);
  const { doc, requests, calls } = await createCarousel(page, { name: 'Diretor no Livre social' });
  const kinds = calls.map(call => call.kind);
  expect(kinds.filter(kind => kind === 'director')).toHaveLength(1);
  expect(kinds.at(-1)).toBe('director');
  expect(kinds.indexOf('review')).toBeLessThan(kinds.indexOf('director'));
  const director = calls.find(call => call.kind === 'director');
  expect(director.system).toContain('diretor criativo das imagens de um carrossel');
  // Só os cards com imagem; o texto final dos cards vai no pedido.
  expect(director.prompt).toContain('exatamente estes index: [1,2,3,5]');
  expect(director.prompt).toContain('Fantasias na véspera');
  expect(director.maxTokens).toBeLessThanOrEqual(8192);
  // Texto dos cards intacto.
  expect(doc.slides.map(slide => [slide.title, slide.subtitle])).toEqual(TEXT);
  const withImage = [0, 1, 2, 4];
  for (const index of withImage) {
    const slide = doc.slides[index];
    expect(slide.scene.director, `card ${index + 1}`).toBe(true);
    expect(slide.socialPlan.scene).toEqual(slide.scene);
    expect(slide.scene.subject).not.toMatch(/\bc\d\b/);
  }
  expect(doc.slides[3].scene).toBeNull();
  // Card 4 do pedido do diretor (posição 5) é a cena sem elenco: sem gente.
  expect(doc.slides[4].scene.subject).toContain('nobody in the frame');
  expect(doc.slides[0].scene.subject).toMatch(/^drummer, 50s/);
  expect(doc.carouselCreativeDirection).toMatchObject({ status: 'applied', attempts: 1, centralIdea: 'A festa reúne gente diferente em torno da mesma música.' });
  // As imagens pedidas levam a cena dirigida.
  await expect.poll(() => requests.length).toBeGreaterThanOrEqual(4);
  const prompts = requests.map(body => String(body.prompt || ''));
  expect(prompts.some(prompt => prompt.includes('drummer, 50s'))).toBe(true);
  expect(prompts.some(prompt => prompt.includes('nobody in the frame'))).toBe(true);
  expect(prompts.every(prompt => !prompt.includes('Person at work'))).toBe(true);
});

test('estilo fixo: o pedido de imagem curto vem do diretor; texto intacto', async ({ page }) => {
  test.setTimeout(150_000);
  const { doc, requests, calls } = await createCarousel(page, { name: 'Diretor no estilo fixo', style: 'fixo', draft: fixedDraft });
  expect(calls.filter(call => call.kind === 'director')).toHaveLength(1);
  expect(doc.slides.map(slide => [slide.title, slide.subtitle])).toEqual(TEXT);
  const queries = doc.slides.map(slide => String(slide.imageQuery || ''));
  expect(queries.filter(Boolean).every(query => query.length <= 280 && !query.includes('desk with a laptop'))).toBe(true);
  expect(queries[0]).toMatch(/^drummer, 50s/);
  expect(doc.carouselCreativeDirection).toMatchObject({ status: 'applied' });
  await expect.poll(() => requests.length).toBeGreaterThanOrEqual(1);
  expect(requests.some(body => String(body.prompt || '').includes('drummer, 50s'))).toBe(true);
});

test('criar só o texto: nenhuma chamada do diretor', async ({ page }) => {
  test.setTimeout(150_000);
  const { doc, requests, calls } = await createCarousel(page, { name: 'Sem imagens', images: false });
  expect(calls.filter(call => call.kind === 'director')).toHaveLength(0);
  expect(doc.carouselCreativeDirection).toBeNull();
  expect(requests).toHaveLength(0);
});

test('diretor fora do ar: a geração segue com as cenas da redação e o motivo fica no projeto', async ({ page }) => {
  test.setTimeout(150_000);
  const { doc, requests } = await createCarousel(page, { name: 'Diretor falhou', director: 'fail' });
  expect(doc.slides.map(slide => [slide.title, slide.subtitle])).toEqual(TEXT);
  expect(doc.slides[0].scene.director).toBeUndefined();
  expect(doc.carouselCreativeDirection).toMatchObject({ status: 'failed' });
  await expect.poll(() => requests.length).toBeGreaterThanOrEqual(4);
});

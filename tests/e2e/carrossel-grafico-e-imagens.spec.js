// Carrossel (03/12): gráfico automático a partir da tabela de números e
// escolha de quantas imagens. Caminho público do assistente; toda chamada de
// IA e de imagem é simulada (nenhum crédito real).
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import JSZip from 'jszip';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';

test.use({ viewport: { width: 1600, height: 1100 } });
const session = { ...SESSAO_ATIVA, tier: 'creator', imageQuota: { limit: 50, used: 0, remaining: 50 } };
const photo = fs.readFileSync(new URL('../../public/landing/moont-v3/source/01-founder-editorial.webp', import.meta.url)).toString('base64');
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const TEMA = 'Ocupação das salas da sede em agosto e setembro';
const MATERIAL = 'Relatório de ocupação das salas da sede. Cedro: 60% em agosto e 75% em setembro. Ipê: 50% em agosto e 55% em setembro. Araucária: 30% em agosto e 25% em setembro. A equipe quer reservar as salas com antecedência e liberar horários parados.';
const FORMATS = { carrossel: 'Feed 4:5', quadrado: 'Quadrado', stories: 'Stories' };

const deckDesign = {
  palette: { bg: '#F4F0E7', surface: '#FFFFFF', ink: '#17364B', muted: '#3E5566', accent: '#B4235A', accent2: '#75BED0', inverse: '#17364B', inverseInk: '#F4F0E7' },
  fonts: { display: 'Inter', text: 'Inter' }, mood: 'Clara e direta.',
};
const visualDirection = { palette: [{ role: 'base', hex: '#F4F0E7' }, { role: 'accent', hex: '#B4235A' }], finish: 'Fotografia natural.', atmosphere: 'Calma.', graphics: 'none', avoid: 'Texto na imagem.' };
const scene = subject => ({ subject, wardrobe: '', action: 'People talking', expression: '', setting: 'Bright office', light: 'Soft daylight', graphics: 'none', shot: 'medium' });
const design = extra => ({ family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: [], icons: [], ...extra });
const livreDraft = () => ({
  deckDesign, visualDirection, caption: 'Ocupação das salas em dois meses.', signature: '',
  slides: [
    { title: 'Como usamos as salas', subtitle: 'Dois meses de ocupação na sede.', bodyAfterImage: '', imageQuery: '', eyebrow: '', avoid: [],
      scene: scene('Empty meeting room with chairs'), design: design({ family: 'cinema', ground: 'photo', photo: 'full' }), presentationBlocks: [] },
    { title: 'A equipe quer reservar antes', subtitle: 'Reservar com antecedência libera horários parados.', bodyAfterImage: '', imageQuery: '', eyebrow: 'SALAS', avoid: [],
      scene: scene('Team booking a room on a tablet'), design: design({ photo: 'half' }), presentationBlocks: [] },
    { title: 'Três salas no relatório', subtitle: '', bodyAfterImage: '', imageQuery: '', eyebrow: 'SALAS', avoid: [],
      scene: scene('Three doors in a corridor'), design: design({ block: 'steps', photo: 'small' }),
      presentationBlocks: [{ type: 'steps', items: [{ title: 'Cedro', body: 'A sala mais usada.' }, { title: 'Ipê', body: 'Uso estável.' }, { title: 'Araucária', body: 'Horários parados.' }] }] },
    { title: 'Ocupação por sala', subtitle: 'Cedro subiu em setembro.', bodyAfterImage: '', imageQuery: '', eyebrow: 'OCUPAÇÃO', avoid: [], scene: null,
      design: design({ family: 'swiss', block: 'comparison' }),
      presentationBlocks: [{ type: 'comparison', headers: ['Sala', 'Agosto', 'Setembro'], rows: [['Cedro', '60%', '75%'], ['Ipê', '50%', '55%'], ['Araucária', '30%', '25%']] }] },
    { title: 'Horários parados', subtitle: 'A Araucária tem horários parados.', bodyAfterImage: '', imageQuery: '', eyebrow: 'HORÁRIOS', avoid: [],
      scene: scene('Quiet meeting room in the afternoon'), design: design({ photo: 'half' }), presentationBlocks: [] },
    { title: 'Reserve sua sala', subtitle: 'Comente qual sala você usa mais.', bodyAfterImage: '', imageQuery: '', eyebrow: 'SALAS', avoid: [],
      scene: scene('Hand opening a meeting room door'), design: design({ photo: 'half' }), presentationBlocks: [] },
  ],
});
const fixedDraft = () => ({
  caption: 'Ocupação das salas.',
  slides: livreDraft().slides.map(slide => ({ title: slide.title, subtitle: slide.subtitle || 'Cedro: 60% em agosto e 75% em setembro.', bodyAfterImage: '',
    imageQuery: slide.scene ? `${slide.scene.subject}, natural light` : 'meeting room table with notes' })),
});

async function createCarousel(page, { name, format = 'carrossel', count = 6, style = 'livre', density = null, cardStyle = null, draft = livreDraft, onVisual = null }) {
  const requests = [];
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) || !/^https?:$/.test(url.protocol) ? route.continue() : route.abort('blockedbyclient');
  });
  await mockApi(page, { session, extra: {
    '/api/ai/compatible': route => {
      const body = route.request().postDataJSON();
      const prompt = body.payload.messages.find(message => message.role === 'user').content;
      return route.fulfill({ json: completion(/^(REVISÃO|REPARO)/.test(prompt) ? { edits: [] } : draft()) });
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
  await wizard.getByLabel('Quantidade de cards', { exact: true }).fill(String(count));
  await wizard.getByRole('radio', { name: new RegExp(`^${FORMATS[format]}`) }).click();
  await wizard.getByRole('radio', { name: /^Balanceado/ }).click(); await next();
  const styles = wizard.getByRole('group', { name: 'Estilos para começar' });
  if (style === 'livre') await styles.getByRole('button', { name: /^Livre: o Moont decide/ }).click();
  else await styles.getByRole('button').filter({ hasNotText: /Livre/ }).first().click();
  await wizard.getByRole('radio', { name: /^Gerar texto e imagens/ }).click();
  if (density) await wizard.getByRole('radiogroup', { name: 'Quantidade de imagens' }).getByRole('radio', { name: new RegExp(`^${density}`) }).click();
  if (cardStyle) {
    await wizard.getByText('Organização da foto e do texto — opcional').click();
    await wizard.getByRole('radio', { name: new RegExp(`^${cardStyle}`) }).click();
  }
  if (onVisual) await onVisual(wizard);
  await next();
  return { wizard, requests, generate: async () => {
    await wizard.getByRole('button', { name: `Criar e gerar ${count} cards`, exact: true }).click();
    await expect(wizard).toHaveCount(0, { timeout: 70_000 });
    await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0, { timeout: 70_000 });
    await expect.poll(() => page.evaluate(projectName => JSON.parse(localStorage.getItem('vc_library') || '[]')
      .find(entry => entry.name === projectName)?.doc?.slides?.length, name)).toBe(count);
    return page.evaluate(projectName => JSON.parse(localStorage.getItem('vc_library') || '[]').find(entry => entry.name === projectName).doc, name);
  } };
}

const cards = page => page.locator('main [data-vc-card-surface]');

for (const format of Object.keys(FORMATS)) {
  test(`gráfico automático no Livre social, legível no ${FORMATS[format]}`, async ({ page }, testInfo) => {
    test.setTimeout(150_000);
    const { generate } = await createCarousel(page, { name: `Gráfico ${format}`, format });
    const doc = await generate();
    expect(doc.slides[3].presentationBlocks[0]).toMatchObject({ type: 'comparison', chart: 'bar' });
    const card = cards(page).nth(3);
    await card.scrollIntoViewIfNeeded();
    const zone = card.locator('[data-vc-quality-zone="evidence"]');
    await expect(zone.locator('[data-vc-chart="bar"]')).toBeVisible();
    await expect(zone.locator('table')).toHaveCount(0);
    await expect(zone.locator('[data-vc-chart-bar]')).toHaveCount(6);
    // Tudo dentro do quadro e no piso de leitura de 28 px no formato de 1080.
    const fit = await card.evaluate((surface) => {
      const box = surface.getBoundingClientRect();
      const scale = box.width / 1080;
      const area = surface.querySelector('[data-vc-quality-zone="evidence"]').getBoundingClientRect();
      const texts = [...surface.querySelectorAll('[data-vc-chart] [data-vc-chart-category], [data-vc-chart-legend] span, [data-vc-chart-bar]')];
      const outside = texts.filter((node) => {
        const r = node.getBoundingClientRect();
        return r.top < area.top - 1 || r.bottom > area.bottom + 1 || r.left < area.left - 1 || r.right > area.right + 1;
      }).length;
      const sizes = [...surface.querySelectorAll('[data-vc-chart] [data-vc-chart-category], [data-vc-chart-legend] span')]
        .map(node => parseFloat(getComputedStyle(node).fontSize) / scale).filter(Number.isFinite);
      const bars = [...surface.querySelectorAll('[data-vc-chart-bar]')].map(node => node.getBoundingClientRect().height / scale);
      return { outside, minFont: Math.min(...sizes), tallest: Math.max(...bars) };
    });
    expect(fit.outside).toBe(0);
    expect(fit.minFont).toBeGreaterThanOrEqual(27.5);
    expect(fit.tallest).toBeGreaterThanOrEqual(80);
    await card.screenshot({ path: testInfo.outputPath(`grafico-${format}.png`) });

    if (format === 'carrossel') {
      // No PNG exportado, a barra mais alta sai com a cor da tela.
      const options = page.getByRole('button', { name: 'Opções de download', exact: true });
      await options.click();
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Todos os .* cards/ }).click()]);
      const chunks = []; for await (const chunk of await download.createReadStream()) chunks.push(chunk);
      const zip = await JSZip.loadAsync(Buffer.concat(chunks));
      const pngs = Object.keys(zip.files).filter(file => file.endsWith('.png')).sort();
      expect(pngs).toHaveLength(6);
      const png = await zip.file(pngs[3]).async('nodebuffer');
      fs.writeFileSync(testInfo.outputPath('grafico-carrossel-exportado.png'), png);
      const sample = await card.evaluate(async (surface, src) => {
        const bars = [...surface.querySelectorAll('[data-vc-chart-bar]')];
        const bar = bars.sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0];
        const box = surface.getBoundingClientRect(); const r = bar.getBoundingClientRect();
        const img = new Image(); img.src = src; await img.decode();
        const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
        const context = canvas.getContext('2d'); context.drawImage(img, 0, 0);
        const px = Math.round(((r.left + r.width / 2 - box.left) / box.width) * img.width);
        const py = Math.round(((r.top + r.height / 2 - box.top) / box.height) * img.height);
        return { got: Array.from(context.getImageData(px, py, 1, 1).data).slice(0, 3), want: getComputedStyle(bar).backgroundColor.match(/\d+/g).slice(0, 3).map(Number) };
      }, `data:image/png;base64,${png.toString('base64')}`);
      expect(sample.got.every((channel, i) => Math.abs(channel - sample.want[i]) <= 12), JSON.stringify(sample)).toBe(true);

      // Alternância do editor também no card do carrossel.
      await zone.hover();
      const control = card.getByRole('group', { name: 'Formato do quadro' });
      await expect(control.getByRole('button', { name: 'Barras' })).toHaveAttribute('aria-pressed', 'true');
      await control.getByRole('button', { name: 'Tabela' }).click();
      await expect(zone.locator('table')).toHaveCount(1);
      await zone.hover();
      await control.getByRole('button', { name: 'Linha' }).click();
      await expect(zone.locator('[data-vc-chart="line"]')).toBeVisible();
      await expect(control.getByRole('button', { name: 'Rosca' })).toBeDisabled();
    }
  });
}

test('só onde ajudam: capa, fecho e a arte do deck; o resto sem foto e sem espaço vazio', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const { wizard, requests, generate } = await createCarousel(page, { name: 'Imagens só onde ajudam', density: 'Só onde ajudam' });
  // 6 cards: teto 2 + ⌊4/3⌋ = 3 imagens. No Livre, card do miolo sem foto e
  // sem quadro ganha a arte do deck, que ocupa uma das vagas.
  await expect(wizard.getByText(/até 3 créditos de imagem/)).toBeVisible();
  await expect(wizard.getByText('Gerar texto e imagens · só onde ajudam')).toBeVisible();
  const doc = await generate();
  await expect.poll(() => requests.length).toBe(3);
  await page.waitForTimeout(1500);
  expect(requests).toHaveLength(3);
  expect(requests.map(body => body.usageContext?.cardNumber ?? body.usageContext?.cardId).map(String).sort()).toEqual(['1', '6', 'deck-art']);
  expect(doc.slides.map(slide => slide.socialFreeDesign.photo !== 'none')).toEqual([true, false, false, false, false, true]);
  expect(doc.slides.map(slide => !!String(slide.imageQuery || '').trim())).toEqual([true, false, false, false, false, true]);
  for (const index of [1, 2, 4]) {
    const card = cards(page).nth(index);
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator('[data-vc-photo-placeholder]')).toHaveCount(0);
    await card.screenshot({ path: testInfo.outputPath(`sem-foto-livre-${index + 1}.png`) });
  }
});

test('estilo fixo com foto no topo: card sem imagem perde a faixa da foto', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const { wizard, requests, generate } = await createCarousel(page, { name: 'Fixo na maioria', style: 'fixo', density: 'Na maioria dos cards', cardStyle: 'Foto no topo', draft: fixedDraft });
  // 6 cards: teto 6 − 2 = 4 imagens.
  await expect(wizard.getByText(/até 4 créditos de imagem/)).toBeVisible();
  const doc = await generate();
  await expect.poll(() => requests.length).toBe(4);
  await page.waitForTimeout(1500);
  expect(requests).toHaveLength(4);
  // Balanceado no estilo fixo é o Perso Hybrid: os dois primeiros cards são
  // foto de tela cheia e ficam; depois o fecho e uma cena do miolo.
  const withImage = doc.slides.map(slide => !!String(slide.imageQuery || '').trim());
  expect(withImage).toEqual([true, true, false, true, false, true]);
  // A posição da foto agora é da composição (`photoBand` e zonas), não do
  // layout clássico: com imagem, a foto fica inteira acima do título.
  doc.slides.forEach((slide, index) => {
    const { photo, title } = slide.canvas.zones;
    if (!withImage[index]) { expect(photo?.h > 2 && photo?.w > 2).toBe(false); return; }
    expect(slide.socialArt.photoBand).toBe('top');
    expect(photo.h).toBeGreaterThanOrEqual(20);
    expect(photo.y + photo.h).toBeLessThanOrEqual(title.y);
  });
  const empty = withImage.findIndex(value => !value);
  const card = cards(page).nth(empty);
  await card.scrollIntoViewIfNeeded();
  await expect(card.getByText('Toque para inserir foto')).toHaveCount(0);
  await card.screenshot({ path: testInfo.outputPath(`sem-foto-fixo-${empty + 1}.png`) });
});

test('padrão "Em todos os cards": o pedido e as imagens de antes', async ({ page }) => {
  test.setTimeout(150_000);
  const { wizard, requests, generate } = await createCarousel(page, { name: 'Todos os cards', onVisual: async (step) => {
    await expect(step.getByRole('radiogroup', { name: 'Quantidade de imagens' }).getByRole('radio', { name: /^Em todos os cards/ })).toHaveAttribute('aria-checked', 'true');
  } });
  await expect(wizard.getByText('Gerar texto e imagens · em todos os cards')).toBeVisible();
  await expect(wizard.getByText(/até 6 créditos de imagem/)).toBeVisible();
  const doc = await generate();
  // Cards com cena: todos menos a tabela (a IA a deixou sem foto).
  await expect.poll(() => requests.length).toBe(5);
  expect(doc.slides.map(slide => slide.socialFreeDesign.photo !== 'none')).toEqual([true, true, true, false, true, true]);
});

// Reteste 21d1877 (04/12, projetos "TESTE INGRID 0412"): mudar o fundo do card
// pela conversa no carrossel Livre social.
// M1: "muda o BG para azul marinho" no card de texto escuro deixava o título e
// o apoio em rgb(43,36,32) sobre #1B2A4A (1,07:1); a miniatura mostrava branco.
// M2: "deixe o fundo marrom" no card com arte de fundo e proteção creme mudava
// só a cor por baixo das camadas; editor e PNG continuavam creme.
// Toda chamada de IA e de conta é simulada; fontes de sistema (Arial).
import { test, expect } from '@playwright/test';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome } from './helpers/project-entry.js';
import { applyFreeSocialDesign } from '../../src/utils/social-free-design.js';
import { wcagContrast } from '../../src/utils/wcag.js';

test.use({ viewport: { width: 1500, height: 1000 } });

const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const svg = content => `data:image/svg+xml;base64,${Buffer.from(content).toString('base64')}`;
// Arte de fundo do deck: papel creme com um grafismo na borda direita.
const ART = svg('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="#EFE6DA"/><circle cx="1010" cy="300" r="140" fill="#C25B3F"/></svg>');
const BRAND = { bg: '#F5F0EB', titleColor: '#2B2420', subtitleColor: '#2B2420', textColor: '#5A4E45', accent: '#C25B3F',
  titleFont: 'Arial', subtitleFont: 'Arial', bodyFont: 'Arial', subtitleCase: 'normal', showHandle: false, showPageBadge: false };
const DECK = { palette: { bg: '#F5F0EB', surface: '#E8DFD4', ink: '#2B2420', muted: '#5A4E45', accent: '#C25B3F', accent2: '#1B3A2F', inverse: '#2B2420', inverseInk: '#F5F0EB' },
  fonts: { display: 'Arial', text: 'Arial' }, mood: 'Quente e claro.' };
const cards = () => {
  const list = [
    { title: 'Oficina de cerâmica', subtitle: 'Bem-vinda à oficina.' },
    { title: 'O que você vai precisar', subtitle: 'Avental, toalha velha e unhas curtas.' },
    { title: 'Como são os encontros', subtitle: 'Centralizar o barro.\nPuxar as paredes.\nAcabamento e forno.' },
    { title: 'Eu achava que não tinha jeito pra isso', subtitle: 'Ana, aluna de março' },
    { title: 'Turmas de sábado', subtitle: 'Das 9h às 12h.' },
    { title: 'Garanta sua vaga', subtitle: 'Escreva para a oficina.' },
  ].map((item, i) => ({ id: `c${i + 1}`, bodyAfterImage: '', caption: '', ...item }));
  return applyFreeSocialDesign(list, { preset: 'social_free', brand: BRAND, formato: 'carrossel', deckDesign: DECK })
    .map(slide => (slide.socialFreeDesign?.ground === 'art' ? { ...slide, presentationArtImage: ART } : slide));
};
const DOC = () => ({ fmt: 'carrossel', productKind: 'carrossel', creativePreset: 'livre', visualPreset: 'social_free', slideTextDensity: '1_5',
  brand: BRAND, caption: 'Legenda.', captionScope: 'publication', slides: cards() });

async function open(page, replies) {
  const queue = [...replies];
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) || !/^https?:$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await mockApi(page, { session: { ...SESSAO_ATIVA, tier: 'essential' }, extra: {
    '/api/ai/compatible': route => route.fulfill({ json: completion(queue.length ? queue.shift() : { reply: 'Nada a fazer.', edits: [], outOfScope: 'other' }) }),
  } });
  await page.addInitScript(({ seed }) => {
    if (localStorage.getItem('fundo-seeded')) return;
    localStorage.setItem('fundo-seeded', '1');
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_active_doc_id', JSON.stringify('fundo'));
    localStorage.setItem('vc_library', JSON.stringify([{ id: 'fundo', name: 'Fundo pela conversa', doc: seed }]));
  }, { seed: DOC() });
  await page.goto('/?app=1');
  await enterEditorFromHome(page);
}

async function ask(page, index, text) {
  await page.getByLabel('Ir para o card', { exact: true }).selectOption(String(index));
  await page.getByRole('tab', { name: 'Texto', exact: true }).first().click();
  const chat = page.locator('[data-vc-slide-chat]');
  await expect(chat).toBeVisible();
  const field = chat.getByLabel('Peça uma mudança');
  await field.fill(text);
  await field.press('Enter');
  return chat;
}

const docSlide = async (page, id) => page.evaluate(slideId => JSON.parse(localStorage.getItem('vc_library') || '[]')
  .find(item => item.id === 'fundo').doc.slides.find(item => item.id === slideId), id);

const rgbToHex = value => {
  const [r, g, b] = (String(value).match(/\d+(\.\d+)?/g) || []).map(Number);
  return `#${[r, g, b].map(n => Math.round(n).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
};

/** Cor de cada texto visível de uma zona do card no editor. */
const zoneInks = (card, zone) => card.locator(`[data-vc-zone="${zone}"]`).first().evaluate((root) => {
  const out = new Set();
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3 && child.textContent.trim()) out.add(getComputedStyle(node).color);
      else if (child.nodeType === 1) walk(child);
    }
  };
  walk(root);
  return [...out];
});

/** Cor mais frequente num quadrado de 40 px no meio da imagem (escala 1080). */
async function middleColor(page, png) {
  return page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const W = 1080, H = Math.round(W * img.height / img.width);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, W, H);
    const { data } = ctx.getImageData(W / 2 - 20, H / 2 - 20, 40, 40);
    const count = new Map();
    for (let i = 0; i < data.length; i += 4) {
      const key = [data[i], data[i + 1], data[i + 2]].map(n => n.toString(16).padStart(2, '0')).join('');
      count.set(key, (count.get(key) || 0) + 1);
    }
    return `#${[...count.entries()].sort((a, b) => b[1] - a[1])[0][0]}`.toUpperCase();
  }, `data:image/png;base64,${png.toString('base64')}`);
}
const near = (a, b) => [1, 3, 5].every(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 6);
const read = async (download) => {
  const chunks = []; for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  return Buffer.concat(chunks);
};

test('M1: fundo azul marinho e verde escuro pela conversa deixam título e apoio legíveis, igual na miniatura', async ({ page }) => {
  test.setTimeout(150_000);
  const CASES = [
    { index: 2, id: 'c3', color: '#1B2A4A', ask: 'muda o BG para azul marinho', reply: 'Mudei o fundo para azul marinho.' },
    { index: 4, id: 'c5', color: '#1B3A2F', ask: 'muda o fundo para verde escuro', reply: 'Mudei o fundo para verde escuro.' },
  ];
  await open(page, CASES.map(c => ({ reply: c.reply, edits: [], visual: [{ slideId: c.id, patch: { customBg: c.color } }], outOfScope: '' })));
  for (const c of CASES) {
    const chat = await ask(page, c.index, c.ask);
    await expect(chat.getByText(c.reply)).toBeVisible();
    await expect.poll(async () => (await docSlide(page, c.id)).customBg).toBe(c.color);
    const card = page.locator(`main [data-vc-card-surface="${c.id}"]`);
    for (const zone of ['title', 'subtitle']) {
      const inks = await zoneInks(card, zone);
      expect(inks.length, `${c.id} ${zone}: sem texto`).toBeGreaterThan(0);
      for (const ink of inks) {
        const ratio = wcagContrast(rgbToHex(ink), c.color);
        expect(ratio, `${c.id} ${zone} ${ink} sobre ${c.color}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      }
    }
    // Miniatura e editor com o mesmo fundo e a mesma cor de título.
    const thumbCard = page.locator(`[data-vc-card-thumbnail][data-vc-slide-id="${c.id}"]`).first();
    expect(rgbToHex(await thumbCard.evaluate(node => getComputedStyle(node).backgroundColor))).toBe(c.color);
    const thumbInk = await thumbCard.locator('[data-vc-thumbnail-title]').evaluate(node => getComputedStyle(node).color);
    expect(rgbToHex(thumbInk), `${c.id}: miniatura`).toBe(rgbToHex((await zoneInks(card, 'title'))[0]));
  }
});
test('M2: fundo marrom pela conversa vale no card com arte e proteção creme, no editor e no PNG', async ({ page }, info) => {
  test.setTimeout(150_000);
  const BROWN = '#5C4033';
  await open(page, [{ reply: 'Mudei o fundo para marrom.', edits: [], visual: [{ slideId: 'c2', patch: { customBg: BROWN } }], outOfScope: '' }]);
  const chat = await ask(page, 1, 'deixe o fundo marrom');
  await expect(chat.getByText('Mudei o fundo para marrom.')).toBeVisible();
  await expect.poll(async () => (await docSlide(page, 'c2')).customBg).toBe(BROWN);
  const card = page.locator('main [data-vc-card-surface="c2"]');
  await expect(card).toBeVisible();
  const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
  while (await notices.count()) await notices.first().click();
  await page.mouse.move(5, 5);
  const preview = await card.screenshot({ path: info.outputPath('editor.png'), style: '[data-vc-card-surface] button{visibility:hidden!important}' });
  const editorMiddle = await middleColor(page, preview);
  expect(near(editorMiddle, BROWN), `editor: meio do card ${editorMiddle}, pedido ${BROWN}`).toBe(true);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Baixar card 2', exact: true }).first().click(),
  ]);
  const png = await read(download);
  await download.saveAs(info.outputPath('exportado.png'));
  const pngMiddle = await middleColor(page, png);
  expect(near(pngMiddle, BROWN), `PNG: meio do card ${pngMiddle}, pedido ${BROWN}`).toBe(true);
  // Miniatura com o mesmo fundo; título e apoio legíveis sobre ele.
  const thumb = page.locator('[data-vc-card-thumbnail][data-vc-slide-id="c2"]').first();
  expect(rgbToHex(await thumb.evaluate(node => getComputedStyle(node).backgroundColor))).toBe(BROWN);
  for (const zone of ['title', 'subtitle']) {
    for (const ink of await zoneInks(card, zone)) expect(wcagContrast(rgbToHex(ink), BROWN), `${zone} ${ink}`).toBeGreaterThanOrEqual(4.5);
  }
});

// M3: card 4 laranja (#C25B3F), sem área branca. "pinta a área branca de
// vinho" pintava o fundo inteiro e a resposta dizia "Pintei a área branca de
// vinho". A resposta passa a dizer o que foi feito de verdade.
test('M3: área branca que não existe: a resposta diz que o fundo inteiro mudou', async ({ page }) => {
  test.setTimeout(120_000);
  const WINE = '#6B1F2A';
  await open(page, [{ reply: 'Pintei a área branca de vinho.', edits: [], visual: [{ slideId: 'c3', patch: { customBg: WINE } }], outOfScope: '' }]);
  expect((await docSlide(page, 'c3')).customBg).toBe('#C25B3F');
  const chat = await ask(page, 2, 'pinta a área branca de vinho');
  await expect(chat.getByText('O card 3 não tem área branca: mudei o fundo inteiro de #C25B3F para #6B1F2A.')).toBeVisible();
  await expect(chat.getByText('Pintei a área branca de vinho.')).toHaveCount(0);
  await expect.poll(async () => (await docSlide(page, 'c3')).customBg).toBe(WINE);
});

// Editar por conversa (docs/superpowers/specs/2026-12-01-editar-por-conversa-design.md):
// a conversa da aba Texto altera texto e quadro do slide, mostra o que mudou e
// deixa desfazer. Toda chamada de IA e de conta é simulada.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome } from './helpers/project-entry.js';
import { applyFreeSocialDesign } from '../../src/utils/social-free-design.js';

test.use({ viewport: { width: 1440, height: 900 } });
const SHOTS = 'test-results/editar-por-conversa';
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const library = page => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]'));
const docOf = async page => (await library(page)).find(p => p.id === 'conversa').doc;

const TRACAO = 'Em 2025 foram 120 clientes. Em 2026, 310 clientes. A meta de 2027 é 500.';
const slide = (i, extra = {}) => ({
  id: `s${i + 1}`, title: i === 1 ? 'Tração do produto' : `Assunto ${i + 1}`,
  subtitle: i === 1 ? TRACAO : `Texto de apoio do slide ${i + 1}, com uma frase completa sobre o assunto.`,
  bodyAfterImage: '', caption: '', layout: 'tl', align: 'left', elementsUnlocked: true, titleSize: 42, subSize: 68, titleCase: 'normal',
  presentationCompositionId: 'presentation_content', presentationComposition: 'content', presentationArtDirectionVersion: 2, presentationDesignFamily: 'executive',
  presentationQualityVersion: 1, presentationSuppressPhoto: true, presentationBlocks: [],
  canvas: { source: 'presentation-preset', applied: true, variant: 'classic', preserveZones: true, zones: {
    photo: { x: 96, y: 94, w: 1, h: 1 }, title: { x: 6, y: 12, w: 88, h: 16 }, subtitle: { x: 6, y: 34, w: 70, h: 30 },
  } },
  ...extra,
});
const DOC = (count = 8, overrides = {}) => ({
  fmt: 'apresentacao', productKind: 'apresentacao', creativePreset: 'apresentacao', visualPreset: 'presentation_executive_minimal',
  brand: { bg: '#F7F3EA', titleColor: '#1A1712', subtitleColor: '#1A1712', textColor: '#1A1712', accent: '#B4235A',
    titleFont: 'Arial', subtitleFont: 'Arial', bodyFont: 'Arial', subtitleCase: 'normal', showHandle: false, showPageBadge: false },
  slides: Array.from({ length: count }, (_, i) => slide(i, overrides[i] || {})),
});

async function open(page, { doc = DOC(), replies = [], delayMs = 0, mode = 'studio' } = {}) {
  const prompts = [];
  const payloads = [];
  const queue = [...replies];
  await mockApi(page, { session: { ...SESSAO_ATIVA, tier: 'essential' }, extra: {
    '/api/ai/compatible': async route => {
      const { payload } = route.request().postDataJSON();
      const prompt = payload.messages.find(m => m.role === 'user').content;
      prompts.push(prompt);
      payloads.push(payload);
      const next = queue.length ? queue.shift() : { reply: 'Nada a fazer.', edits: [], outOfScope: 'other' };
      if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
      return route.fulfill({ json: completion(typeof next === 'function' ? next(prompt) : next) });
    },
  } });
  await page.addInitScript(({ seed, appMode }) => {
    if (localStorage.getItem('conversa-seeded')) return;
    localStorage.setItem('conversa-seeded', '1');
    localStorage.setItem('vc_app_mode', JSON.stringify(appMode));
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_active_doc_id', JSON.stringify('conversa'));
    localStorage.setItem('vc_library', JSON.stringify([{ id: 'conversa', name: 'Conversa', doc: seed }]));
  }, { seed: doc, appMode: mode });
  await page.goto('/?app=1');
  await enterEditorFromHome(page);
  return { prompts, queue, payloads };
}
const goTo = async (page, index) => {
  await page.getByLabel('Ir para o card', { exact: true }).selectOption(String(index));
};
const openTexto = async page => {
  const mobile = (page.viewportSize()?.width || 1440) < 768;
  if (mobile) await page.getByRole('button', { name: 'Abrir aba Texto', exact: true }).click();
  else await page.getByRole('tab', { name: 'Texto', exact: true }).first().click();
  const chat = page.locator('[data-vc-slide-chat]');
  await expect(chat).toBeVisible();
  return chat;
};
const chatPrompts = prompts => prompts.filter(p => p.startsWith('EDIÇÃO POR CONVERSA'));

test('mais curto, em tabela, desfazer e edição manual depois', async ({ page }) => {
  test.setTimeout(120_000);
  fs.mkdirSync(SHOTS, { recursive: true });
  const shorter = { reply: 'Encurtei o apoio.', edits: [{ slideId: 's2', subtitle: 'Em 2026, 310 clientes.' }], outOfScope: '' };
  const table = { reply: 'Montei a tabela.', edits: [{ slideId: 's2', subtitle: 'Clientes por ano.', presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2025', '120'], ['2026', '310']] }] }], outOfScope: '' };
  const invented = { reply: 'Ajustei.', edits: [{ slideId: 's2', subtitle: 'Em 2026 foram 900 clientes.' }], outOfScope: '' };
  const { prompts } = await open(page, { replies: [shorter, table, invented] });
  await goTo(page, 1);
  const chat = await openTexto(page);
  // A seção vem antes das fontes do card.
  const order = await page.evaluate(() => {
    const chatBox = document.querySelector('[data-vc-slide-chat]');
    const fonts = [...document.querySelectorAll('section, div')].find(node => /Tipografia do card/.test(node.textContent || '') && !node.contains(chatBox));
    return chatBox && fonts ? chatBox.compareDocumentPosition(fonts) & Node.DOCUMENT_POSITION_FOLLOWING : -1;
  });
  expect(order).toBeTruthy();
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    if (w === 390) await openTexto(page);
    const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
    while (await notices.count()) await notices.first().click();
    await page.locator('[data-vc-slide-chat]').scrollIntoViewIfNeeded();
    await page.locator('[data-vc-slide-chat]').screenshot({ path: `${SHOTS}/secao-${w}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1. Mais curto: uma chamada, resumo com as contagens, Desfazer devolve o texto exato.
  await chat.getByRole('button', { name: 'Mais curto', exact: true }).click();
  await expect(chat.getByText('Encurtei o apoio.')).toBeVisible();
  expect(chatPrompts(prompts)).toHaveLength(1);
  await expect(chat.getByText(/Slide 2: apoio \d+ → 22 caracteres\./)).toBeVisible();
  await expect.poll(async () => (await docOf(page)).slides[1].subtitle).toBe('Em 2026, 310 clientes.');
  await chat.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(async () => (await docOf(page)).slides[1].subtitle).toBe(TRACAO);

  // 2. Em tabela: quadro no slide, sem sobrepor o título; Desfazer devolve texto e layout.
  const card = page.locator('main [data-vc-card-surface="s2"]');
  await card.screenshot({ path: `${SHOTS}/antes-tabela.png` });
  const beforeTable = (await docOf(page)).slides[1];
  await chat.getByRole('button', { name: 'Em tabela', exact: true }).click();
  await expect(card.locator('[data-vc-presentation-block="comparison"]')).toBeVisible();
  const overlap = await card.evaluate((root) => {
    const a = root.querySelector('[data-vc-quality-zone="title"]')?.getBoundingClientRect();
    const b = root.querySelector('[data-vc-quality-zone="evidence"]')?.getBoundingClientRect();
    if (!a || !b) return 'faltou zona';
    return Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) * Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  });
  expect(overlap).toBe(0);
  await card.screenshot({ path: `${SHOTS}/depois-tabela.png` });
  await expect.poll(async () => (await docOf(page)).slides[1].presentationBlocks?.[0]?.type).toBe('comparison');
  const withTable = (await docOf(page)).slides[1];
  expect(withTable.presentationBlocks[0].type).toBe('comparison');
  expect(withTable.caption).toContain('A meta de 2027 é 500.');
  await chat.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(async () => (await docOf(page)).slides[1]).toEqual(beforeTable);

  // 4. Número inventado: nada muda e a mensagem aponta o trecho.
  await chat.getByRole('textbox', { name: 'Peça uma mudança' }).fill('Deixe mais impactante');
  await chat.getByRole('textbox', { name: 'Peça uma mudança' }).press('Enter');
  await expect(chat.getByText(/Não apliquei: ".*900.*" não está no slide/)).toBeVisible();
  expect((await docOf(page)).slides[1]).toEqual(beforeTable);
});

test('resposta cortada ou fora do formato ganha uma nova tentativa (teste real 02/12)', async ({ page }) => {
  const shorter = { reply: 'Encurtei o apoio.', edits: [{ slideId: 's2', subtitle: 'Em 2026, 310 clientes.' }], outOfScope: '' };
  const { prompts, payloads } = await open(page, { replies: ['{"reply":"Encurtei', shorter] });
  await goTo(page, 1);
  const chat = await openTexto(page);
  await chat.getByRole('button', { name: 'Mais curto', exact: true }).click();
  await expect(chat.getByText('Encurtei o apoio.')).toBeVisible();
  expect(chatPrompts(prompts)).toHaveLength(2);
  // Mesmo teto da geração: o raciocínio do modelo não come a resposta.
  expect(payloads.filter(p => p.messages.some(m => m.role === 'user' && m.content.startsWith('EDIÇÃO POR CONVERSA'))).every(p => p.max_tokens === 8192)).toBe(true);
  await expect.poll(async () => (await docOf(page)).slides[1].subtitle).toBe('Em 2026, 310 clientes.');
});

test('edição manual depois da conversa: o Desfazer da mensagem fica inativo', async ({ page }) => {
  const shorter = { reply: 'Encurtei.', edits: [{ slideId: 's2', subtitle: 'Em 2026, 310 clientes.' }], outOfScope: '' };
  await open(page, { replies: [shorter] });
  await goTo(page, 1);
  const chat = await openTexto(page);
  await chat.getByRole('button', { name: 'Mais curto', exact: true }).click();
  await expect(chat.getByRole('button', { name: 'Desfazer', exact: true })).toBeVisible();
  const title = page.locator('main [data-vc-card-surface="s2"] [data-vc-quality-zone="title"] [contenteditable], main [data-vc-card-surface="s2"] h1').first();
  await title.dblclick();
  await page.keyboard.press('End');
  await page.keyboard.type(' agora');
  await page.mouse.click(5, 5);
  await expect.poll(async () => (await docOf(page)).slides[1].title).toContain('agora');
  await expect(chat.getByRole('button', { name: 'Desfazer', exact: true })).toHaveCount(0);
  await expect(chat.getByText(/Para desfazer, use (Ctrl\+Z|⌘Z)/)).toBeVisible();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect.poll(async () => (await docOf(page)).slides[1]).toMatchObject({ title: 'Tração do produto', subtitle: 'Em 2026, 310 clientes.' });
});

test('deck inteiro: dois lotes, um falha, aplicar tudo e desfazer tudo', async ({ page }) => {
  const okBatch = prompt => {
    const ids = [...prompt.matchAll(/"slideId":"(s\d+)"/g)].map(m => m[1]);
    return { reply: 'Deixei mais direto.', edits: ids.map(id => ({ slideId: id, subtitle: `Texto direto do ${id}.` })).filter(edit => edit.slideId !== 's2'), outOfScope: '' };
  };
  // O lote que falha ganha uma nova tentativa e falha de novo.
  const { prompts } = await open(page, { replies: [okBatch, 'resposta inválida', 'resposta inválida'] });
  const chat = await openTexto(page);
  await chat.getByRole('combobox').selectOption('deck');
  const before = await docOf(page);
  await chat.getByRole('button', { name: 'Mais direto', exact: true }).click();
  await expect(chat.getByRole('button', { name: 'Aplicar tudo', exact: true })).toBeVisible();
  expect(chatPrompts(prompts)).toHaveLength(3);
  await expect(chat.getByText('Slides 7 a 8: não alterados (resposta inválida).')).toBeVisible();
  expect(await docOf(page)).toEqual(before);
  await chat.getByRole('button', { name: 'Aplicar tudo', exact: true }).click();
  await expect.poll(async () => (await docOf(page)).slides[0].subtitle).toBe('Texto direto do s1.');
  expect((await docOf(page)).slides[6].subtitle).toBe(before.slides[6].subtitle);
  await chat.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(async () => (await docOf(page)).slides.map(s => s.subtitle)).toEqual(before.slides.map(s => s.subtitle));
});

test('slide organizado à mão: pergunta antes de reorganizar', async ({ page }) => {
  const table = { reply: 'Montei a tabela.', edits: [{ slideId: 's2', subtitle: 'Clientes por ano.', presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2025', '120'], ['2026', '310']] }] }], outOfScope: '' };
  const manual = { 1: { canvas: { ...slide(1).canvas, enabled: true } } };
  await open(page, { doc: DOC(8, manual), replies: [table, table] });
  await goTo(page, 1);
  const chat = await openTexto(page);
  const before = (await docOf(page)).slides[1];
  await chat.getByRole('button', { name: 'Em tabela', exact: true }).click();
  await expect(chat.getByText('Este slide foi organizado à mão. Transformar em quadro reorganiza a página.')).toBeVisible();
  await chat.getByRole('button', { name: 'Manter como está', exact: true }).click();
  expect((await docOf(page)).slides[1]).toEqual(before);
  await chat.getByRole('button', { name: 'Em tabela', exact: true }).click();
  await chat.getByRole('button', { name: 'Reorganizar', exact: true }).last().click();
  await expect.poll(async () => (await docOf(page)).slides[1].presentationBlocks[0]?.type).toBe('comparison');
});

test('trocar de slide com a resposta pendente: a alteração cai no slide de origem', async ({ page }) => {
  const shorter = { reply: 'Encurtei.', edits: [{ slideId: 's2', subtitle: 'Em 2026, 310 clientes.' }], outOfScope: '' };
  await open(page, { replies: [shorter], delayMs: 1500 });
  await goTo(page, 1);
  const chat = await openTexto(page);
  await chat.getByRole('button', { name: 'Mais curto', exact: true }).click();
  await goTo(page, 4);
  await expect(chat.getByText('Encurtei.')).toBeVisible({ timeout: 10_000 });
  await expect.poll(async () => (await docOf(page)).slides[1].subtitle).toBe('Em 2026, 310 clientes.');
  expect((await docOf(page)).slides[4].subtitle).toBe(slide(4).subtitle);
});

test('campo: Enter envia, Shift+Enter quebra linha, vazio não envia; recarregar zera a conversa', async ({ page }) => {
  const shorter = { reply: 'Encurtei.', edits: [{ slideId: 's2', subtitle: 'Em 2026, 310 clientes.' }], outOfScope: '' };
  const { prompts } = await open(page, { replies: [shorter] });
  await goTo(page, 1);
  const chat = await openTexto(page);
  const field = chat.getByRole('textbox', { name: 'Peça uma mudança' });
  await field.press('Enter');
  expect(chatPrompts(prompts)).toHaveLength(0);
  await field.fill('Deixe');
  await field.press('Shift+Enter');
  await field.type('mais curto');
  await expect(field).toHaveValue('Deixe\nmais curto');
  await field.press('Enter');
  await expect(chat.getByText('Encurtei.')).toBeVisible();
  expect(chatPrompts(prompts)).toHaveLength(1);
  await expect.poll(async () => (await docOf(page)).slides[1].subtitle).toBe('Em 2026, 310 clientes.');
  await page.reload();
  await enterEditorFromHome(page);
  const reopened = await openTexto(page);
  await expect(reopened.getByText('Peça em uma frase. O Moont altera o texto ou o quadro, e você pode desfazer.')).toBeVisible();
  expect((await docOf(page)).slides[1].subtitle).toBe('Em 2026, 310 clientes.');
});

test('Refinar com IA do painel do slide manda para a conversa', async ({ page }) => {
  const shorter = { reply: 'Encurtei.', edits: [{ slideId: 's2', subtitle: 'Em 2026, 310 clientes.' }], outOfScope: '' };
  const { prompts } = await open(page, { replies: [shorter] });
  await goTo(page, 1);
  await page.getByRole('tab', { name: 'Narrativa', exact: true }).first().click();
  await page.getByRole('button', { name: /Editar Card/ }).first().click();
  await page.getByRole('button', { name: 'Refinar com IA', exact: true }).first().click();
  await page.getByRole('button', { name: 'Mais curto', exact: true }).first().click();
  await expect.poll(() => chatPrompts(prompts).length).toBe(1);
  const chat = await openTexto(page);
  await expect(chat.getByText('Encurtei.')).toBeVisible();
  await expect(chat.getByRole('button', { name: 'Desfazer', exact: true })).toBeVisible();
});

// Carrossel (03/12): a mesma conversa nos cards, com os limites do contrato
// social da densidade do projeto e o excesso na legenda do post.
const CARD_TRACAO = 'Em 2025 foram 120 clientes. Em 2026, 310 clientes. A meta de 2027 é 500.';
const card = (i, extra = {}) => ({ id: `c${i + 1}`, title: i === 1 ? 'Tração do produto' : `Assunto ${i + 1}`,
  subtitle: i === 1 ? CARD_TRACAO : `Apoio do card ${i + 1}.`, bodyAfterImage: '', caption: '', ...extra });
const CAROUSEL = (cards, extra = {}) => ({ fmt: 'carrossel', productKind: 'carrossel', creativePreset: 'livre', visualPreset: null, slideTextDensity: '1_5',
  brand: DOC(1).brand, caption: 'Legenda original.\n\n#moont', captionScope: 'publication', slides: cards, ...extra });

test('carrossel: conversa nos cards, limites do carrossel, excesso na legenda e desfazer', async ({ page }) => {
  const reorder = { reply: 'Comecei pelo ano atual.', edits: [{ slideId: 'c2', subtitle: 'Em 2026, 310 clientes. A meta de 2027 é 500. Em 2025 foram 120 clientes.' }], outOfScope: '' };
  const { prompts } = await open(page, { doc: CAROUSEL([0, 1, 2, 3].map(i => card(i))), replies: [reorder] });
  await goTo(page, 1);
  const chat = await openTexto(page);
  await expect(chat.getByRole('combobox')).toContainText('Este card (2 de 4)');
  // Card fora do Livre social não desenha quadro: sem atalhos de quadro.
  await expect(chat.getByRole('button', { name: 'Em tabela', exact: true })).toHaveCount(0);
  const before = await docOf(page);
  const field = chat.getByLabel('Peça uma mudança');
  await field.fill('Comece pelo ano atual');
  await field.press('Enter');
  await expect(chat.getByText('Comecei pelo ano atual.')).toBeVisible();
  const prompt = chatPrompts(prompts)[0];
  expect(prompt.startsWith('EDIÇÃO POR CONVERSA DE UM CARROSSEL')).toBe(true);
  expect(prompt).toContain('densidade Essencial');
  expect(prompt).not.toContain('speakerNotes');
  await expect(chat.getByText('Parte do texto foi para a legenda do post.')).toBeVisible();
  await expect(chat.getByText(/^Card 2: apoio \d+ → \d+ caracteres\.$/)).toBeVisible();
  await expect.poll(async () => (await docOf(page)).slides[1].subtitle).toBe('Em 2026, 310 clientes. A meta de 2027 é 500.');
  expect((await docOf(page)).caption).toBe('Legenda original.\n\nEm 2025 foram 120 clientes.\n\n#moont');
  expect((await docOf(page)).slides[1].caption).toBe('');
  await chat.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(async () => (await docOf(page)).slides[1].subtitle).toBe(CARD_TRACAO);
  expect((await docOf(page)).caption).toBe(before.caption);
});

test('carrossel Livre social: em tabela recompõe o card e mostra o quadro', async ({ page }) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const cards = applyFreeSocialDesign([0, 1, 2, 3].map(i => card(i)), { preset: 'social_free', brand: DOC(1).brand, formato: 'carrossel' });
  const table = { reply: 'Montei a tabela.', edits: [{ slideId: 'c2', subtitle: 'Clientes por ano.', presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2025', '120'], ['2026', '310']] }] }], outOfScope: '' };
  await open(page, { doc: CAROUSEL(cards, { visualPreset: 'social_free', slideTextDensity: '1_1' }), replies: [table] });
  await goTo(page, 1);
  const chat = await openTexto(page);
  await chat.getByRole('button', { name: 'Em tabela', exact: true }).click();
  const surface = page.locator('main [data-vc-card-surface="c2"]');
  await expect(surface.locator('[data-vc-presentation-block="comparison"]')).toBeVisible();
  await expect.poll(async () => (await docOf(page)).slides[1].socialFreeDesign?.block).toBe('comparison');
  const saved = await docOf(page);
  expect(saved.slides[1].canvas.zones.evidence).toBeTruthy();
  // A meta de 2027 não coube na tabela: foi para a legenda do post.
  expect(saved.caption).toContain('A meta de 2027 é 500.');
  const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
  while (await notices.count()) await notices.first().click();
  await page.mouse.move(5, 5);
  await surface.screenshot({ path: `${SHOTS}/carrossel-livre-tabela.png` });
});

// Item 2 do plano repetido em outras famílias e no Livre, com captura de cada uma.
for (const variant of ['editorial', 'modular', 'livre']) {
  test(`em tabela na família ${variant}`, async ({ page }) => {
    fs.mkdirSync(SHOTS, { recursive: true });
    const table = { reply: 'Montei a tabela.', edits: [{ slideId: 's2', subtitle: 'Clientes por ano.', presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2025', '120'], ['2026', '310']] }] }], outOfScope: '' };
    const livre = variant === 'livre';
    const base = DOC(4);
    const doc = livre
      ? { ...base, visualPreset: 'presentation_free', presentationDeckDesign: {
          palette: { bg: '#F7F3EA', surface: '#E2D7C1', ink: '#1A1712', muted: '#4E4738', accent: '#1F4E5F', accent2: '#B4235A', inverse: '#1A1712', inverseInk: '#F7F3EA' },
          fonts: { display: 'Space Grotesk', text: 'IBM Plex Sans' }, mood: 'Warm light.' },
        slides: base.slides.map(item => ({ ...item, presentationPresetId: 'presentation_free',
          presentationPlan: { visualRole: 'content', design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: [], icons: [], items: 0 } } })) }
      : { ...base, slides: base.slides.map(item => ({ ...item, presentationDesignFamily: variant })) };
    await open(page, { doc, replies: [table] });
    await goTo(page, 1);
    const chat = await openTexto(page);
    await chat.getByRole('button', { name: 'Em tabela', exact: true }).click();
    const card = page.locator('main [data-vc-card-surface="s2"]');
    await expect(card.locator('[data-vc-presentation-block="comparison"]')).toBeVisible();
    const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
    while (await notices.count()) await notices.first().click();
    await page.mouse.move(5, 5);
    await card.screenshot({ path: `${SHOTS}/tabela-${variant}.png` });
    if (livre) await expect.poll(async () => (await docOf(page)).slides[1].presentationPlan?.design?.block).toBe('comparison');
  });
}

// Ajustes visuais pela conversa (03/12, capa do ZEUS 9): "tire o degradê da
// foto" zera o escurecimento do slide; o texto não muda e Desfazer devolve.
test('tire o degradê da foto: a conversa zera o escurecimento e Desfazer devolve', async ({ page }) => {
  test.setTimeout(120_000);
  const reply = { reply: 'Tirei o degradê da foto.', edits: [], visual: [{ slideId: 's1', patch: { overlay: 0 } }], outOfScope: '' };
  const { prompts } = await open(page, { doc: DOC(8, { 0: { overlay: 75, overlayMode: 'side', overlaySide: 'left', overlayReach: 68, overlayColor: '#1631FC' } }), replies: [reply] });
  await goTo(page, 0);
  const chat = await openTexto(page);
  const field = chat.getByLabel('Peça uma mudança');
  await field.fill('TIRE O DEGRADE DA FOTO');
  await field.press('Enter');
  await expect(chat.getByText('Tirei o degradê da foto.')).toBeVisible();
  await expect(chat.getByText('Slide 1: degradê da foto 75 → 0.')).toBeVisible();
  expect(chatPrompts(prompts)[0]).toContain('"visual":{"overlay":75');
  await expect.poll(async () => (await docOf(page)).slides[0].overlay).toBe(0);
  expect((await docOf(page)).slides[0].title).toBe('Assunto 1');
  await chat.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(async () => (await docOf(page)).slides[0].overlay).toBe(75);
});

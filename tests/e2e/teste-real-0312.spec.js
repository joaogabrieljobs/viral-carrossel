// Defeitos do teste real 03/12 (Chrome Mac, conta Max). Toda chamada de IA e
// de conta é simulada; nenhuma geração real.
//  1. Provedor de IA sem saldo: mensagem própria, na criação e no editor.
//  2. PDF: texto real (camada invisível) e logo escura clara sobre fundo escuro.
//  3. Livre: cor de fundo e fontes escolhidas no passo Marca.
//  4. Gerar durante outra geração: sempre avisa.
import { inflateSync } from 'node:zlib';
import { test, expect } from '@playwright/test';
import { mockApi, mockEditorApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome, selectEditorMode } from './helpers/project-entry.js';
import { presentationBatch } from './helpers/presentation-batches.js';
import { creativeDirectorReply, isCreativeDirectorPrompt } from './helpers/creative-director.js';
import { mockOutfitFont } from './helpers/outfit-font.js';
import { PRESENTATION_PLAN_FREE_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';

const INDISPONIVEL = 'A IA de texto está indisponível no momento. Já estamos verificando.';
const OCUPADO = 'Há outra operação de IA em andamento. Conclua ou cancele antes de iniciar uma nova geração.';
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const semSaldo = route => route.fulfill({ status: 503, json: { error: { message: INDISPONIVEL, code: 'ai_provider_unavailable' } } });
const library = page => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]'));

test.describe('1. provedor de IA sem saldo', () => {
  test('criação: a mensagem própria aparece, sem o inglês do provedor e sem trocar de modelo', async ({ page }) => {
    test.setTimeout(60_000);
    let calls = 0;
    await mockEditorApi(page, { session: { ...SESSAO_ATIVA, tier: 'creator', imageQuota: { limit: 50, remaining: 50, used: 0 } }, extra: {
      '/api/ai/compatible': route => { calls += 1; return semSaldo(route); },
    } });
    await page.goto('/?app=1');
    await enterEditorFromHome(page);
    await selectEditorMode(page, 'diretor');
    await page.getByRole('button', { name: 'Gerar carrossel com IA', exact: true }).first().click();
    const modal = page.locator('.modal-panel');
    await modal.getByLabel('Sobre o que é o conteúdo?', { exact: true }).fill('Como organizar um briefing antes de criar conteúdo');
    for (let step = 0; step < 2; step++) await modal.getByRole('button', { name: /Continuar/i }).click();
    await modal.getByRole('radio', { name: 'Só texto', exact: true }).check();
    await modal.getByRole('button', { name: /Continuar/i }).click();
    await modal.getByRole('button', { name: 'Gerar só texto', exact: true }).click();
    await expect(modal.getByText(INDISPONIVEL)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Insufficient|outro jeito/i)).toHaveCount(0);
    expect(calls).toBe(1);
  });

  test('editor: a conversa mostra que o serviço está indisponível, não "Tente pedir de outro jeito"', async ({ page }) => {
    const doc = {
      fmt: 'carrossel', productKind: 'carrossel', creativePreset: 'livre',
      brand: { bg: '#F7F3EA', titleColor: '#1A1712', subtitleColor: '#1A1712', textColor: '#1A1712', titleFont: 'Arial', bodyFont: 'Arial', showHandle: false },
      slides: [{ id: 's1', title: 'Organize o briefing', subtitle: 'Comece pelo objetivo do conteúdo.', layout: 'bc', canvas: null }],
    };
    let calls = 0;
    await mockApi(page, { session: { ...SESSAO_ATIVA, tier: 'max' }, extra: {
      '/api/ai/compatible': route => { calls += 1; return semSaldo(route); },
    } });
    await page.addInitScript(seed => {
      if (localStorage.getItem('saldo-seeded')) return;
      localStorage.setItem('saldo-seeded', '1');
      localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
      localStorage.setItem('vc_shell_view', JSON.stringify('project'));
      localStorage.setItem('vc_active_doc_id', JSON.stringify('saldo'));
      localStorage.setItem('vc_library', JSON.stringify([{ id: 'saldo', name: 'Saldo', doc: seed }]));
    }, doc);
    await page.goto('/?app=1');
    await enterEditorFromHome(page);
    await page.getByRole('tab', { name: 'Texto', exact: true }).first().click();
    const chat = page.locator('[data-vc-slide-chat]');
    await expect(chat).toBeVisible();
    await chat.getByRole('textbox', { name: 'Peça uma mudança' }).fill('Deixe mais curto');
    await chat.getByRole('textbox', { name: 'Peça uma mudança' }).press('Enter');
    await expect(chat.getByText(INDISPONIVEL)).toBeVisible();
    await expect(chat.getByText(/outro jeito/)).toHaveCount(0);
    expect(calls).toBe(1);
  });
});

test.describe('2. PDF exportado', () => {
  test('texto real selecionável e logo escura clara sobre fundo escuro', async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await mockApi(page, { session: SESSAO_ATIVA });
    await mockOutfitFont(page);
    await page.addInitScript(() => {
      if (localStorage.getItem('pdf-seeded')) return;
      localStorage.setItem('pdf-seeded', '1');
      // Logo preta com transparência: some num fundo quase preto sem a regra de contraste.
      const c = document.createElement('canvas'); c.width = 100; c.height = 100;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#000000'; ctx.fillRect(25, 25, 50, 50);
      localStorage.setItem('vc_app_mode', JSON.stringify('criador'));
      localStorage.setItem('vc_shell_view', JSON.stringify('project'));
      localStorage.setItem('vc_active_doc_id', JSON.stringify('pdf-texto'));
      localStorage.setItem('vc_library', JSON.stringify([{ id: 'pdf-texto', name: 'PDF texto', doc: {
        fmt: 'carrossel', productKind: 'carrossel', creativePreset: 'livre',
        brand: { bg: '#101010', titleColor: '#ffffff', subtitleColor: '#ffffff', textColor: '#ffffff', titleFont: 'Arial', subtitleFont: 'Arial', bodyFont: 'Arial',
          logo: c.toDataURL('image/png'), logoPosition: 'tl', logoSize: 200, logoOpacity: 100, showHandle: false, showPageBadge: false },
        slides: [
          { id: 's1', title: 'Coração da operação', subtitle: 'Ação concreta para a equipe.', layout: 'bc', canvas: null, photoRegion: 'full', customBg: '#101010', textShadow: false },
          { id: 's2', title: 'Próximo passo', subtitle: 'Uma decisão por semana.', layout: 'bc', canvas: null, photoRegion: 'full', customBg: '#101010', textShadow: false },
        ],
      } }]));
    });
    await page.goto('/?app=1');
    await enterEditorFromHome(page);
    // Regra do editor: logo escura em fundo escuro fica clara; o export segue a mesma.
    await expect(page.locator('[data-vc-export-tree] img[data-vc-logo-tone="light"]')).toHaveCount(2);

    const options = page.getByRole('button', { name: 'Opções de download', exact: true });
    await options.click();
    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menu').getByRole('menuitem', { name: 'Carrossel em PDF', exact: true }).click(),
    ]);
    await pdf.saveAs(testInfo.outputPath('carrossel.pdf'));
    const chunks = []; for await (const chunk of await pdf.createReadStream()) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('latin1');
    // Só os fluxos de conteúdo de página (com BT/ET); os de imagem ficam de fora.
    const pages = [...raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map(([, body]) => {
      try { return inflateSync(Buffer.from(body, 'latin1')).toString('latin1'); } catch { return ''; }
    }).filter(content => content.includes('BT') && content.length < 200_000);
    // Texto invisível (3 Tr) por cima da imagem de cada página, com acentos.
    expect(pages.filter(content => /3 Tr/.test(content))).toHaveLength(2);
    const text = pages.flatMap(content => [...content.matchAll(/\((.*?)\) Tj/g)].map(([, t]) => t)).join(' ')
      .replace(/\s+/g, ' ').toLowerCase();
    await testInfo.attach('texto-do-pdf.txt', { body: Buffer.from(text, 'latin1').toString('utf8') });
    expect(text).toContain('cora\xe7\xe3o da opera\xe7\xe3o');
    expect(text).toContain('pr\xf3ximo passo');
    expect(text).toContain('uma decis\xe3o por semana.');
    expect(raw.match(/\/Type \/Page\b/g)).toHaveLength(2);

    // A logo sai clara no arquivo (mesma captura do PDF e do PNG).
    await expect(options).toBeEnabled();
    const logo = page.locator('[data-vc-export-tree]').locator('[data-vc-card-surface="s1"]').first().locator('img[data-vc-brand-logo]');
    const point = await logo.evaluate(img => {
      const root = img.closest('[data-vc-card-surface]').getBoundingClientRect();
      const box = img.getBoundingClientRect();
      return { x: box.left - root.left + box.width / 2, y: box.top - root.top + box.height / 2, rootWidth: root.width };
    });
    const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /baixar card 1/i }).click()]);
    const bytes = []; for await (const chunk of await png.createReadStream()) bytes.push(chunk);
    const pixel = await page.evaluate(async ({ encoded, point: p }) => {
      const image = new Image(); image.src = `data:image/png;base64,${encoded}`; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
      const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
      const k = image.width / p.rootWidth;
      return [...ctx.getImageData(Math.round(p.x * k), Math.round(p.y * k), 1, 1).data];
    }, { encoded: Buffer.concat(bytes).toString('base64'), point });
    expect(pixel.slice(0, 3).every(channel => channel > 230)).toBe(true);
  });
});

test.describe('3. Livre e o passo Marca', () => {
  const COUNT = 5;
  const plano = () => ({
    schemaVersion: 3, promptVersion: PRESENTATION_PLAN_FREE_PROMPT_VERSION,
    objective: 'Apresentar o festival.', audience: 'Patrocinadores.', thesis: 'O festival move a cidade.', rules: [], evidence: [], gaps: [],
    deckDesign: {
      palette: { bg: '#F7F3EA', surface: '#E2D7C1', ink: '#1A1712', muted: '#4E4738', accent: '#B4235A', accent2: '#1F4E5F', inverse: '#1A1712', inverseInk: '#F7F3EA' },
      fonts: { display: 'Space Grotesk', text: 'Inter Tight' }, mood: 'Warm light.',
    },
    slides: Array.from({ length: COUNT }, (_, i) => ({
      index: i + 1, visualRole: i === 0 ? 'cover' : i === COUNT - 1 ? 'closing' : 'content',
      purpose: i === 0 ? 'introduction' : i === COUNT - 1 ? 'decision' : 'context',
      question: `Pergunta ${i + 1}?`, keyMessage: `Mensagem ${i + 1}.`, evidenceIds: [], scene: null, avoid: '',
      design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: [], icons: [] },
    })),
  });
  const TEMA = 'Apresentar o Festival de verão da cidade: uma semana de música e comida nas praças do centro, 12 noites de programação.';
  const redacao = () => ({
    slides: Array.from({ length: COUNT }, (_, i) => ({ title: ['Festival de verão', 'Música nas praças', 'Comida do centro', 'São 12 noites', 'Venha para a praça'][i],
      subtitle: 'Uma semana de música e comida nas praças do centro.', bodyAfterImage: '', imageQuery: '', presentationBlocks: [], speakerNotes: '' })),
    caption: 'Festival de verão.',
  });

  test('cor de fundo da Marca vale no Livre e o passo avisa que Source Sans será trocada', async ({ page }) => {
    test.setTimeout(90_000);
    await mockApi(page, { session: { ...SESSAO_ATIVA, tier: 'max', imageQuota: { limit: 0, used: 0, remaining: 0 } }, extra: {
      '/api/ai/compatible': route => {
        const prompt = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
        const value = prompt.startsWith('PLANEJAMENTO ESTRUTURADO') ? plano()
          : prompt.startsWith('REVISÃO DE APRESENTAÇÃO') ? { edits: [] }
            : isCreativeDirectorPrompt(prompt) ? creativeDirectorReply(prompt)
              : { ...redacao(), slides: presentationBatch(prompt, redacao().slides) };
        return route.fulfill({ json: completion(value) });
      },
    } });
    await page.addInitScript(() => {
      if (sessionStorage.getItem('livre-marca')) return;
      sessionStorage.setItem('livre-marca', '1');
      localStorage.setItem('vc_library', '[]');
      localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    });
    await page.goto('/?app=1');
    await page.getByRole('button', { name: 'Criar um projeto', exact: true }).click();
    const wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
    const continuar = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
    await wizard.getByRole('radio', { name: /^Apresentação/ }).click();
    await wizard.getByLabel(/^Nome do projeto/).fill('Livre com marca');
    await continuar();
    // Passo Marca: cor de fundo e fonte do texto.
    await wizard.getByRole('radio', { name: /^Personalizar agora/ }).click();
    await wizard.getByText('Cores e fontes — opcional', { exact: true }).click();
    await wizard.getByLabel('Cor de fundo', { exact: true }).fill('#0b1f3a');
    await wizard.locator('label').filter({ hasText: /^Fonte do texto/ }).locator('select').selectOption({ label: 'Source Sans' });
    const aviso = wizard.locator('[data-vc-free-identity-notice]');
    await expect(aviso).toContainText('Source Sans será trocada');
    await expect(aviso).toContainText('cor de fundo escolhida vira a base');
    await continuar();
    await wizard.getByLabel(/^Sobre o que vamos criar/).fill(TEMA);
    await continuar();
    await wizard.getByRole('radio', { name: /^Deixar o Moont organizar/ }).click();
    await continuar();
    await wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true }).fill(String(COUNT));
    await continuar();
    // Etapa Visual: clicar no Livre não apaga o que foi escolhido na Marca.
    const livre = wizard.getByRole('group', { name: 'Estilos para começar' }).getByRole('button').first();
    await expect(livre).toHaveAccessibleName(/^Livre: o Moont decide\./);
    await livre.click();
    await expect(wizard.locator('[data-vc-free-identity-notice]')).toContainText('Source Sans será trocada');
    await wizard.getByRole('radio', { name: /^Criar o texto primeiro/ }).click();
    await continuar();
    await wizard.getByRole('button', { name: `Criar e gerar ${COUNT} slides`, exact: true }).click();
    await expect(wizard).toHaveCount(0, { timeout: 45_000 });
    await expect.poll(async () => (await library(page)).find(p => p.name === 'Livre com marca')?.doc?.slides?.length, { timeout: 30_000 }).toBe(COUNT);
    const doc = (await library(page)).find(p => p.name === 'Livre com marca').doc;
    expect(String(doc.brand.bg).toUpperCase()).toBe('#0B1F3A');
    expect(String(doc.presentationDeckDesign?.palette?.bg || '').toUpperCase()).toBe('#0B1F3A');
  });
});

test.describe('4. gerar durante outra geração', () => {
  test('o segundo pedido avisa e não começa outra geração', async ({ page }) => {
    test.setTimeout(60_000);
    let release;
    const holding = new Promise(resolve => { release = resolve; });
    let drafts = 0;
    await mockEditorApi(page, { session: { ...SESSAO_ATIVA, tier: 'max', imageQuota: { limit: 50, remaining: 50, used: 0 } }, extra: {
      '/api/ai/compatible': async route => {
        const prompt = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
        if (prompt.startsWith('REVISÃO EDITORIAL')) { await holding; return route.fulfill({ json: completion({ edits: [] }) }); }
        drafts += 1;
        return route.fulfill({ json: completion({ slides: [1, 2, 3].map(i => ({ title: `Briefing ${i}`, subtitle: ['Defina o objetivo.', 'Liste o público.', 'Feche o prazo.'][i - 1], imageQuery: '' })), caption: 'Briefing.' }) });
      },
    } });
    await page.goto('/?app=1');
    await enterEditorFromHome(page);
    await selectEditorMode(page, 'criador');
    const prompt = page.locator('[data-vc-center-prompt], [data-vc-quick-prompt]').first();
    await prompt.fill('Como organizar um briefing');
    const gerar = page.getByRole('button', { name: 'Escrever o pedido e gerar', exact: true }).first();
    await gerar.click();
    await expect.poll(() => drafts).toBe(1);
    // Com a primeira geração em curso, o segundo clique avisa (antes, nada acontecia).
    await gerar.click();
    await expect(page.getByText(OCUPADO)).toBeVisible();
    expect(drafts).toBe(1);
    release();
  });
});

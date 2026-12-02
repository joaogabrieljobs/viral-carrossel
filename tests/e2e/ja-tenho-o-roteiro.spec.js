// "Já tenho o roteiro" (docs/superpowers/specs/2026-12-01-ja-tenho-o-roteiro-design.md):
// a pessoa cola um bloco por slide, clica em Usar como roteiro e recebe o deck
// diagramado com o próprio texto, inteiro. Toda chamada de IA e de conta é
// simulada; nenhuma geração real.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { presentationBatch } from './helpers/presentation-batches.js';
import { enterEditorFromHome } from './helpers/project-entry.js';
import { PRESENTATION_PLAN_FREE_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';
import { auditOwnScriptFidelity, composeOwnScriptSlide } from '../../src/utils/own-script.js';

const session = { ...SESSAO_ATIVA, tier: 'essential', imageQuota: { limit: 0, used: 0, remaining: 0 } };
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const library = page => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]'));
const SHOTS = 'test-results/ja-tenho-o-roteiro';
const PREAMBULO = 'Pitch para patrocinadores locais do festival.';
const LISTA = 2;
const LONGO = 4;
const BLOCOS = [
  'Título: Festival de verão\nUma semana de música, comida e encontro nas praças do centro.',
  'Título: Quem vem\nMais de 40 mil pessoas por edição chegam de todos os bairros.',
  'Título: Como o festival age\nQuatro atitudes guiam cada edição.\n- Conversa com o público\n- Age nas praças\n- Lembra quem voltou\n- Pede licença aos moradores',
  'Título: Programação\nA data de abertura está a confirmar.',
  `Título: Detalhes da edição\n${Array.from({ length: 30 }, (_, i) => `A noite ${i + 1} reúne palco aberto, feira e oficinas nas praças.`).join(' ')}`,
  'Título: Patrocine a próxima edição\nEscolha a cota que combina com a sua marca.',
];
const material = (blocks = BLOCOS) => `${PREAMBULO}\n\n${blocks.map((text, i) => `Slide ${i + 1}\n${text}`).join('\n\n')}`;
const ICONES = ['users', 'music', 'clock', 'shield'];
const plano = count => ({
  schemaVersion: 3, promptVersion: PRESENTATION_PLAN_FREE_PROMPT_VERSION,
  objective: 'Apresentar o festival aos patrocinadores.', audience: 'Patrocinadores locais.', thesis: 'O festival move a cidade.',
  rules: [], evidence: [], gaps: [],
  deckDesign: {
    palette: { bg: '#F7F3EA', surface: '#E2D7C1', ink: '#1A1712', muted: '#4E4738', accent: '#B4235A', accent2: '#1F4E5F', inverse: '#1A1712', inverseInk: '#F7F3EA' },
    fonts: { display: 'Space Grotesk', text: 'IBM Plex Sans' },
    mood: 'Warm dusk light over crowded streets, magenta accents, documentary framing.',
  },
  slides: Array.from({ length: count }, (_, i) => ({
    index: i + 1, visualRole: i === 0 ? 'cover' : i === count - 1 ? 'closing' : 'content',
    purpose: i === 0 ? 'introduction' : i === count - 1 ? 'decision' : 'context',
    question: 'Qual é a contribuição desta posição?', keyMessage: `Bloco ${i + 1} da pessoa.`, evidenceIds: [], scene: null, avoid: '',
    design: i === LISTA && count > LISTA + 1
      ? { family: 'modular', ground: 'bg', photo: 'none', block: 'icons', emphasis: [], icons: ICONES, items: 4 }
      : { family: ['editorial', 'swiss', 'typographic', 'executive'][i % 4], ground: ['bg', 'surface', 'inverse', 'bg'][i % 4], photo: 'none', block: 'none', emphasis: [], icons: [], items: 0 },
  })),
});
// Redação simulada que só distribui o texto de cada bloco; a lista vira ícones.
const redacao = blocks => ({
  slides: blocks.map((text, i) => {
    if (i !== LISTA || blocks.length <= LISTA + 1) return { ...composeOwnScriptSlide(text), imageQuery: '' };
    const lines = text.split('\n');
    return { title: 'Como o festival age', subtitle: lines[1], bodyAfterImage: '', eyebrow: '', imageQuery: '', speakerNotes: '',
      presentationBlocks: [{ type: 'icons', items: lines.slice(2).map((line, n) => ({ icon: ICONES[n], title: line.replace(/^- /, ''), body: '' })) }] };
  }),
  caption: '',
});

async function setup(page, blocks = BLOCOS) {
  const prompts = [];
  await mockApi(page, { session, extra: {
    '/api/ai/compatible': route => {
      const prompt = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      prompts.push(prompt);
      const value = prompt.startsWith('PLANEJAMENTO ESTRUTURADO') ? plano(blocks.length)
        : prompt.startsWith('REVISÃO DE APRESENTAÇÃO') ? { edits: [] }
          : { ...redacao(blocks), slides: presentationBatch(prompt, redacao(blocks).slides) };
      return route.fulfill({ json: completion(value) });
    },
  } });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('ja-tenho-fixture')) return;
    sessionStorage.setItem('ja-tenho-fixture', '1');
    localStorage.setItem('vc_library', '[]');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
  });
  await page.goto('/?app=1');
  await page.getByRole('button', { name: 'Criar um projeto', exact: true }).click();
  const wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  const continuar = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  return { prompts, wizard, continuar };
}

async function toContent(wizard, continuar, name, text) {
  await wizard.getByRole('radio', { name: /^Apresentação/ }).click();
  await wizard.getByLabel(/^Nome do projeto/).fill(name);
  await continuar();
  await continuar();
  await wizard.getByRole('textbox', { name: /^Texto de apoio/ }).fill(text);
}

async function finishWizard(wizard, continuar, count) {
  const cartoes = wizard.getByRole('group', { name: 'Estilos para começar' }).getByRole('button');
  await expect(cartoes.first()).toHaveAccessibleName(/^Livre: o Moont decide\./);
  await cartoes.first().click();
  await wizard.getByRole('radio', { name: /^Criar o texto primeiro/ }).click();
  await continuar();
  await wizard.getByRole('button', { name: `Criar e gerar ${count} slides`, exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 60_000 });
}

test('roteiro próprio: o texto de cada bloco chega inteiro ao deck, sem revisão', async ({ page }) => {
  test.setTimeout(150_000);
  const NOME = 'Festival roteiro próprio';
  fs.mkdirSync(SHOTS, { recursive: true });
  const { prompts, wizard, continuar } = await setup(page);
  await toContent(wizard, continuar, NOME, material());

  // Conteúdo: o aviso oferece o modo; a pessoa clica.
  const aviso = wizard.locator('[data-vc-own-script-notice]');
  await expect(aviso).toContainText('Roteiro reconhecido: 6 slides.');
  await wizard.getByRole('button', { name: 'Usar como roteiro', exact: true }).click();
  await expect(aviso).toContainText('O texto de cada bloco será mantido, na ordem informada.');
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await aviso.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/conteudo-${w}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await continuar();

  // Narrativa: a opção vem primeiro e está marcada.
  const opcao = wizard.getByRole('radio', { name: /^Já tenho o roteiro/ });
  await expect(opcao).toHaveAttribute('aria-checked', 'true');
  await expect(wizard.locator('[data-vc-own-script-guide]')).toContainText('Cole o texto no campo Texto de apoio');
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await opcao.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/narrativa-${w}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await continuar();

  // Quantidade travada nos 6 blocos.
  const quantidade = wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true });
  await expect(quantidade).toHaveValue('6');
  await expect(quantidade).toBeDisabled();
  await expect(wizard.getByText('Para mudar a quantidade, adicione ou remova blocos "Slide" no conteúdo.')).toBeVisible();
  await continuar();
  // Revisão: sem a pausa do roteiro e com a narrativa do modo.
  const cartoes = wizard.getByRole('group', { name: 'Estilos para começar' }).getByRole('button');
  await cartoes.first().click();
  await wizard.getByRole('radio', { name: /^Criar o texto primeiro/ }).click();
  await continuar();
  await expect(wizard.getByRole('group', { name: 'Como você quer criar?' })).toHaveCount(0);
  await expect(wizard.getByText('Já tenho o roteiro · texto mantido')).toBeVisible();
  await expect(wizard.getByText('O Moont diagrama o seu texto na ordem dos blocos, sem reescrever.', { exact: false })).toBeVisible();
  await expect(wizard.getByText('revisa o texto', { exact: false })).toHaveCount(0);
  page.on('dialog', dialog => dialog.dismiss());
  await wizard.getByRole('button', { name: 'Criar e gerar 6 slides', exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 60_000 });
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME)?.doc?.presentationQuality?.renderCheckStatus, { timeout: 45_000 }).toMatch(/^(passed|needs_attention)$/);

  // Chamadas: um roteiro pelos blocos (com o contexto antes do Slide 1) e a
  // redação literal; nenhuma revisão nem reparo de render.
  const planos = prompts.filter(p => p.startsWith('PLANEJAMENTO ESTRUTURADO'));
  const lotes = prompts.filter(p => p.includes('POSIÇÕES DESTA CHAMADA: '));
  expect(planos).toHaveLength(1);
  expect(planos[0]).toContain('ROTEIRO ENTREGUE PELA PESSOA');
  expect(planos[0]).toContain(PREAMBULO);
  expect(planos[0]).not.toContain('INTENÇÃO DE ');
  expect(lotes).toHaveLength(2);
  for (const lote of lotes) expect(lote).toContain('TEXTO LITERAL DA PESSOA');
  expect(prompts).toHaveLength(planos.length + lotes.length);

  // Projeto: 6 slides na ordem, cada bloco inteiro no slide ou nas notas.
  const salvo = (await library(page)).find(p => p.name === NOME).doc;
  expect(salvo.slides).toHaveLength(6);
  salvo.slides.forEach((slide, i) => {
    const audit = auditOwnScriptFidelity({ ...slide, speakerNotes: undefined }, BLOCOS[i]);
    expect(audit, `slide ${i + 1}`).toEqual({ ok: true, missing: [], added: [] });
  });
  expect(salvo.slides[LISTA].presentationBlocks[0].items).toHaveLength(4);
  expect(salvo.slides[3].subtitle).toContain('a confirmar');
  expect(salvo.slides[LONGO].caption.length).toBeGreaterThan(0);
  expect(salvo.presentationQuality.reviewStatus).toBe('literal');
  // O aviso das notas (painel do editor e notificação, como em toda geração)
  // cita só o slide longo.
  const notas = page.getByText(/No slide 5, parte do texto não cabia e foi para as notas do slide\./);
  await expect(notas.first()).toBeVisible();
  await expect(page.getByText(/Nos slides .* parte do texto não cabia/)).toHaveCount(0);
  expect(salvo.presentationQuality.movedToNotesSlideIds).toEqual([salvo.slides[LONGO].id]);

  // Capturas dos 6 slides em 1920 × 1080, do projeto reaberto.
  const cards = page.locator('main [data-vc-card-surface]');
  await page.reload();
  await enterEditorFromHome(page, NOME);
  await expect(cards).toHaveCount(6);
  await page.setViewportSize({ width: 2560, height: 1540 });
  await page.getByLabel('Ir para o card', { exact: true }).selectOption('0');
  await cards.first().scrollIntoViewIfNeeded();
  const width = await cards.first().evaluate(node => node.getBoundingClientRect().width);
  const viewport = page.locator('#vc-cards-viewport');
  const bounds = await viewport.boundingBox();
  await viewport.dispatchEvent('wheel', { ctrlKey: true, deltaY: -Math.log(1920 / width) / 0.008, clientX: bounds.x + 200, clientY: bounds.y + 200 });
  await expect.poll(() => cards.first().evaluate(node => Math.round(node.getBoundingClientRect().width))).toBe(1920);
  await page.evaluate(() => document.fonts.ready);
  const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
  while (await notices.count()) await notices.first().click();
  for (let i = 0; i < 6; i += 1) {
    await page.getByLabel('Ir para o card', { exact: true }).selectOption(String(i));
    await cards.nth(i).scrollIntoViewIfNeeded();
    await page.mouse.move(10, 10);
    await page.waitForTimeout(300);
    await cards.nth(i).screenshot({ path: `${SHOTS}/slide-0${i + 1}.png` });
  }
});

test('sem clicar em Usar como roteiro, o texto é material e a geração é a de hoje', async ({ page }) => {
  test.setTimeout(120_000);
  const NOME = 'Festival como material';
  const { prompts, wizard, continuar } = await setup(page);
  await toContent(wizard, continuar, NOME, material());
  await expect(wizard.getByRole('button', { name: 'Usar como roteiro', exact: true })).toBeVisible();
  await continuar();
  await wizard.getByRole('radio', { name: /^Apresentar um negócio/ }).click();
  await continuar();
  await wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true }).fill('6');
  await continuar();
  await finishWizard(wizard, continuar, 6);
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME)?.doc?.presentationQuality?.renderCheckStatus, { timeout: 45_000 }).toMatch(/^(passed|needs_attention)$/);
  const planos = prompts.filter(p => p.startsWith('PLANEJAMENTO ESTRUTURADO'));
  expect(planos[0]).not.toContain('ROTEIRO ENTREGUE PELA PESSOA');
  expect(planos[0]).toContain('INTENÇÃO DE ');
  expect(prompts.some(p => p.includes('TEXTO LITERAL DA PESSOA'))).toBe(false);
  expect(prompts.some(p => p.startsWith('REVISÃO DE APRESENTAÇÃO'))).toBe(true);
});

test('roteiro de 3 blocos gera 3 slides', async ({ page }) => {
  test.setTimeout(120_000);
  const NOME = 'Festival em 3';
  const tres = [BLOCOS[0], BLOCOS[1], BLOCOS[5]];
  const { wizard, continuar } = await setup(page, tres);
  await toContent(wizard, continuar, NOME, material(tres));
  await wizard.getByRole('button', { name: 'Usar como roteiro', exact: true }).click();
  await continuar();
  await continuar();
  await expect(wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true })).toHaveValue('3');
  await continuar();
  await finishWizard(wizard, continuar, 3);
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME)?.doc?.slides?.length, { timeout: 45_000 }).toBe(3);
});

test('apagar os blocos desmarca o modo; marcado sem blocos, a Narrativa não continua', async ({ page }) => {
  const { wizard, continuar } = await setup(page);
  await toContent(wizard, continuar, 'Festival sem blocos', material());
  await wizard.getByRole('button', { name: 'Usar como roteiro', exact: true }).click();
  await wizard.getByRole('textbox', { name: /^Texto de apoio/ }).fill('Só um parágrafo sobre o festival de verão.');
  await expect(wizard.locator('[data-vc-own-script-notice]')).toHaveCount(0);
  await continuar();
  const opcao = wizard.getByRole('radio', { name: /^Já tenho o roteiro/ });
  await expect(opcao).toHaveAttribute('aria-checked', 'false');
  await expect(wizard.getByRole('radio', { name: /^Deixar o Moont organizar/ })).toHaveAttribute('aria-checked', 'true');
  await opcao.click();
  await expect(wizard.getByText('Ainda não encontrei os blocos "Slide 1", "Slide 2"… no Texto de apoio.')).toBeVisible();
  await expect(wizard.getByRole('button', { name: 'Continuar', exact: true })).toBeDisabled();
  await wizard.getByRole('button', { name: 'Ir para o Conteúdo', exact: true }).click();
  await expect(wizard.getByRole('textbox', { name: /^Texto de apoio/ })).toBeVisible();
});

test('desistir do roteiro próprio devolve o caminho e uma quantidade válida', async ({ page }) => {
  const tres = [BLOCOS[0], BLOCOS[1], BLOCOS[5]];
  const { wizard, continuar } = await setup(page, tres);
  await toContent(wizard, continuar, 'Festival desistiu', material(tres));
  await continuar();
  await wizard.getByRole('radio', { name: /^Apresentar um negócio/ }).click();
  await wizard.getByRole('radio', { name: /^Já tenho o roteiro/ }).click();
  await continuar();
  await expect(wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true })).toHaveValue('3');
  await wizard.getByRole('button', { name: 'Voltar', exact: true }).click();
  await wizard.getByRole('button', { name: 'Voltar', exact: true }).click();
  await wizard.getByRole('button', { name: 'Não usar como roteiro', exact: true }).click();
  await continuar();
  await expect(wizard.getByRole('radio', { name: /^Apresentar um negócio/ })).toHaveAttribute('aria-checked', 'true');
  await continuar();
  const quantidade = wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true });
  await expect(quantidade).toBeEnabled();
  expect(Number(await quantidade.inputValue())).toBeGreaterThanOrEqual(5);
  await expect(wizard.getByRole('button', { name: 'Continuar', exact: true })).toBeEnabled();
});

test('com o modo marcado, a escolha de revisar o roteiro some e volta ao desmarcar', async ({ page }) => {
  const { wizard, continuar } = await setup(page);
  await toContent(wizard, continuar, 'Festival sem pausa', material());
  await wizard.getByRole('button', { name: 'Usar como roteiro', exact: true }).click();
  for (let i = 0; i < 4; i += 1) await continuar();
  await expect(wizard.getByRole('group', { name: 'Como você quer criar?' })).toHaveCount(0);
  await expect(wizard.getByRole('button', { name: 'Criar e gerar 6 slides', exact: true })).toBeVisible();
  await wizard.getByRole('button', { name: 'Alterar material', exact: true }).click();
  await wizard.getByRole('button', { name: 'Não usar como roteiro', exact: true }).click();
  for (let i = 0; i < 4; i += 1) {
    if (await wizard.getByRole('button', { name: 'Continuar', exact: true }).isDisabled()) break;
    await continuar();
  }
  await expect(wizard.getByRole('group', { name: 'Como você quer criar?' })).toHaveCount(1);
});

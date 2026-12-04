// "Já tenho o roteiro", teste real de 03/12 (Café Ladeira, 7 slides): a
// redação simulada repete os defeitos vistos em produção (lista cortada com
// "4." sozinho, citação partida no meio da frase, números e pedido em texto
// corrido com metade nas notas). O deck sai com etapas, citação e números em
// quadro, o pedido inteiro no slide e só o excesso real nas notas, que volta
// para o slide pelo botão. Toda chamada de IA e de conta é simulada.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { presentationBatch } from './helpers/presentation-batches.js';
import { PRESENTATION_PLAN_FREE_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';
import { auditOwnScriptFidelity, ownScriptKeepsUnits } from '../../src/utils/own-script.js';
import { CAFE_BLOCKS } from '../unit/fixtures/cafe-ladeira-roteiro.js';

const session = { ...SESSAO_ATIVA, tier: 'essential', imageQuota: { limit: 0, used: 0, remaining: 0 } };
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const library = page => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]'));
const SHOTS = 'test-results/ja-tenho-o-roteiro-cafe';
const NOME = 'Café Ladeira roteiro';
// O último bloco antes do fecho ganha um anexo longo: esse excesso é real e vai para as notas.
const ANEXO = Array.from({ length: 30 }, (_, i) => `O item ${i + 1} do orçamento detalha reforma, máquina e estoque da loja nova.`).join(' ');
const BLOCOS = CAFE_BLOCKS.map((text, i) => (i === 5 ? `${text}\n${ANEXO}` : text));
const material = `Roteiro do Café Ladeira para investidores.\n\n${BLOCOS.map((text, i) => `Slide ${i + 1}\n${text}`).join('\n\n')}`;

const plano = count => ({
  schemaVersion: 3, promptVersion: PRESENTATION_PLAN_FREE_PROMPT_VERSION,
  objective: 'Captar investimento.', audience: 'Investidores.', thesis: 'Uma segunda loja do Café Ladeira.',
  rules: [], evidence: [], gaps: [],
  deckDesign: {
    palette: { bg: '#F6F1E7', surface: '#E5D9C3', ink: '#1E1812', muted: '#4D4336', accent: '#9C4A1A', accent2: '#2F4A3A', inverse: '#1E1812', inverseInk: '#F6F1E7' },
    fonts: { display: 'Space Grotesk', text: 'IBM Plex Sans' },
    mood: 'Warm morning light in a small coffee roastery, documentary framing.',
  },
  slides: Array.from({ length: count }, (_, i) => ({
    index: i + 1, visualRole: i === 0 ? 'cover' : i === count - 1 ? 'closing' : 'content',
    purpose: i === 0 ? 'introduction' : i === count - 1 ? 'decision' : 'context',
    question: 'Qual é a contribuição desta posição?', keyMessage: `Bloco ${i + 1} da pessoa.`, evidenceIds: [], scene: null, avoid: '',
    design: { family: ['editorial', 'swiss', 'typographic', 'executive'][i % 4], ground: ['bg', 'surface', 'bg', 'bg'][i % 4], photo: 'none', block: 'none', emphasis: [], icons: [], items: 0 },
  })),
});
const steps = BLOCOS[2].split('\n');
const ask = BLOCOS[5].split('\n');
// O que a redação devolveu no teste real.
const REDACAO = [
  { title: 'Café Ladeira', subtitle: 'Café especial torrado no alto da ladeira, desde 2019.' },
  { title: 'Quem somos', subtitle: BLOCOS[1].split('\n').slice(1).join('\n') },
  { title: steps[0], subtitle: `${steps.slice(1, 4).join('\n')}\n4.`, speakerNotes: 'Espere o seu nome no painel.\n5. Retire o café no balcão.' },
  { title: 'Foi o melhor café que tomei na vida, e voltei todos os dias do primeiro', subtitle: 'mês.\n— Ana Souza, cliente desde 2021' },
  { title: 'Números da casa', subtitle: BLOCOS[4].split('\n').slice(1).join('\n') },
  { title: ask[0], subtitle: 'Queremos abrir a segunda loja no centro até março. Precisamos de R$ 180 mil para reforma, máquina e estoque inicial.',
    speakerNotes: `Em troca, oferecemos participação de 8% e café de graça para a equipe do investidor durante um ano. O retorno estimado vem em 30 meses, com a mesma margem da primeira loja.\n${ANEXO}` },
  { title: 'Vamos conversar?', subtitle: 'Escreva para contato@cafeladeira.com.br.' },
].map(slide => ({ bodyAfterImage: '', eyebrow: '', imageQuery: '', presentationBlocks: [], speakerNotes: '', ...slide }));

test('Café Ladeira: quadros pela forma do bloco, nada cortado no meio e notas que voltam para o slide', async ({ page }) => {
  test.setTimeout(180_000);
  fs.mkdirSync(SHOTS, { recursive: true });
  const prompts = [];
  await mockApi(page, { session, extra: {
    '/api/ai/compatible': route => {
      const prompt = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      prompts.push(prompt);
      const value = prompt.startsWith('PLANEJAMENTO ESTRUTURADO') ? plano(BLOCOS.length)
        : prompt.startsWith('REVISÃO DE APRESENTAÇÃO') ? { edits: [] }
          : { slides: presentationBatch(prompt, REDACAO), caption: '' };
      return route.fulfill({ json: completion(value) });
    },
  } });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('cafe-fixture')) return;
    sessionStorage.setItem('cafe-fixture', '1');
    localStorage.setItem('vc_library', '[]');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
  });
  await page.goto('/?app=1');
  await page.getByRole('button', { name: 'Criar um projeto', exact: true }).click();
  const wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  const continuar = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await wizard.getByRole('radio', { name: /^Apresentação/ }).click();
  await wizard.getByLabel(/^Nome do projeto/).fill(NOME);
  await continuar();
  await continuar();
  await wizard.getByRole('textbox', { name: /^Texto de apoio/ }).fill(material);
  // "Tela 1", "Tela 2" dentro do Slide 2 não viram blocos: 7 slides.
  await expect(wizard.locator('[data-vc-own-script-notice]')).toContainText('Roteiro reconhecido: 7 slides.');
  await wizard.getByRole('button', { name: 'Usar como roteiro', exact: true }).click();
  await continuar();
  await continuar();
  await expect(wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true })).toHaveValue('7');
  await continuar();
  const cartoes = wizard.getByRole('group', { name: 'Estilos para começar' }).getByRole('button');
  await cartoes.first().click();
  await wizard.getByRole('radio', { name: /^Criar o texto primeiro/ }).click();
  await continuar();
  page.on('dialog', dialog => dialog.dismiss());
  await wizard.getByRole('button', { name: 'Criar e gerar 7 slides', exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 60_000 });
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME)?.doc?.presentationQuality?.renderCheckStatus, { timeout: 60_000 }).toMatch(/^(passed|needs_attention)$/);

  expect(prompts.filter(p => p.startsWith('REVISÃO DE APRESENTAÇÃO'))).toHaveLength(0);
  const salvo = (await library(page)).find(p => p.name === NOME).doc;
  expect(salvo.slides).toHaveLength(7);
  salvo.slides.forEach((slide, i) => {
    expect(auditOwnScriptFidelity({ ...slide, speakerNotes: undefined }, BLOCOS[i]).ok, `slide ${i + 1}`).toBe(true);
    expect(ownScriptKeepsUnits(slide, BLOCOS[i]), `slide ${i + 1}`).toBe(true);
    expect(`${slide.subtitle}\n${slide.caption || ''}`, `slide ${i + 1}`).not.toMatch(/(^|\n)\s*\d{1,2}\.\s*($|\n)/u);
  });
  expect(salvo.slides[2].presentationBlocks[0]).toMatchObject({ type: 'steps' });
  expect(salvo.slides[2].presentationBlocks[0].items).toHaveLength(5);
  expect(salvo.slides[3].presentationBlocks[0]).toMatchObject({ type: 'quote', author: 'Ana Souza, cliente desde 2021',
    text: 'Foi o melhor café que tomei na vida, e voltei todos os dias do primeiro mês.' });
  expect(salvo.slides[4].presentationBlocks[0]).toMatchObject({ type: 'metrics' });
  // O pedido fica inteiro no slide; só o anexo longo vai para as notas, em frases inteiras.
  expect(salvo.slides[5].subtitle.startsWith(ask[1])).toBe(true);
  expect(salvo.slides[5].caption.length).toBeGreaterThan(0);
  expect(salvo.slides[5].caption).toMatch(/^O item \d+ do orçamento/u);
  [0, 1, 2, 3, 4, 6].forEach(i => expect(salvo.slides[i].caption || '', `slide ${i + 1}`).toBe(''));
  expect(salvo.presentationQuality.movedToNotesSlideIds).toEqual([salvo.slides[5].id]);
  expect(salvo.slides[5].notesFromSlide?.length).toBeGreaterThan(0);

  // Notas do slide 6: "Trazer de volta para o slide" devolve o texto; Desfazer leva de volta às notas.
  const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
  while (await notices.count()) await notices.first().click();
  const cards = page.locator('main [data-vc-card-surface]');
  for (let i = 0; i < 7; i += 1) {
    await page.getByLabel('Ir para o card', { exact: true }).selectOption(String(i));
    await cards.nth(i).scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await cards.nth(i).screenshot({ path: `${SHOTS}/slide-0${i + 1}.png` });
  }
  await page.getByLabel('Ir para o card', { exact: true }).selectOption('5');
  await page.getByRole('button', { name: 'Notas do slide 6', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Notas do slide 6' });
  const notas = dialog.getByRole('textbox');
  await expect(notas).not.toHaveValue('');
  await page.screenshot({ path: `${SHOTS}/notas-antes.png` });
  await dialog.getByRole('button', { name: 'Trazer de volta para o slide', exact: true }).click();
  await expect(notas).toHaveValue('');
  await expect(dialog.getByRole('button', { name: 'Trazer de volta para o slide', exact: true })).toHaveCount(0);
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME).doc.slides[5].subtitle).toBe(`${ask[1]}\n${ANEXO}`);
  const devolvido = (await library(page)).find(p => p.name === NOME).doc.slides[5];
  expect(auditOwnScriptFidelity({ ...devolvido, speakerNotes: undefined }, BLOCOS[5]).ok).toBe(true);
  await dialog.getByRole('button', { name: 'Feito', exact: true }).click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME).doc.slides[5].caption).toBe(salvo.slides[5].caption);
  await page.screenshot({ path: `${SHOTS}/depois-desfazer.png` });
});

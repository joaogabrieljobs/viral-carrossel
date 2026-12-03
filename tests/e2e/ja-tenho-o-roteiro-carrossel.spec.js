// "Já tenho o roteiro" no carrossel (03/12): a pessoa cola um bloco por card,
// clica em Usar como roteiro e recebe o carrossel com o próprio texto, inteiro;
// o que não cabe no card vai para a Legenda da publicação. Toda chamada de IA
// e de conta é simulada; nenhuma geração real.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { auditOwnScriptFidelity } from '../../src/utils/own-script.js';

const session = { ...SESSAO_ATIVA, tier: 'essential', imageQuota: { limit: 0, used: 0, remaining: 0 } };
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const library = page => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]'));
const SHOTS = 'test-results/ja-tenho-o-roteiro-carrossel';
const LONGO = 2;
const BLOCOS = [
  'Título: Sua agenda em ordem\nUm app para a rotina da clínica.',
  'Título: Ocupação das salas\nSala Agosto Setembro\nCedro 60% 75%\nIpê 50% 55%',
  `Título: Detalhes do piloto\n${Array.from({ length: 6 }, (_, i) => `A frase ${i + 1} do piloto conta como a equipe usa a agenda.`).join(' ')}`,
  'Título: Comece hoje\nComente AGENDA para receber o link.',
];
const LINHA = '---';
const material = (blocks = BLOCOS, separator = false) => (separator
  ? blocks.join(`\n${LINHA}\n`)
  : blocks.map((text, i) => `Card ${i + 1}\n${text}`).join('\n\n'));
const table = { type: 'comparison', headers: ['Sala', 'Agosto', 'Setembro'], rows: [['Cedro', '60%', '75%'], ['Ipê', '50%', '55%']] };
// Redação simulada literal: título e apoio de cada bloco; a tabela da pessoa vira quadro.
const redacao = blocks => ({
  caption: 'Organize a agenda da clínica.',
  slides: blocks.map((text, i) => {
    const [first, ...rest] = text.split('\n');
    const base = { title: first.replace(/^Título: /, ''), subtitle: rest.join('\n'), bodyAfterImage: '', imageQuery: '', eyebrow: '', avoid: [], scene: null,
      design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: [], icons: [] }, presentationBlocks: [] };
    return text.includes('Sala Agosto') ? { ...base, subtitle: '', design: { ...base.design, block: 'comparison' }, presentationBlocks: [table] } : base;
  }),
});
const reescrita = count => ({ caption: 'Legenda.', slides: Array.from({ length: count }, (_, i) => ({ title: `Card reescrito ${i + 1}`, subtitle: `Apoio reescrito ${i + 1}.`, bodyAfterImage: '', imageQuery: '' })) });

async function setup(page, blocks = BLOCOS) {
  const prompts = [];
  await mockApi(page, { session, extra: {
    '/api/ai/compatible': route => {
      const prompt = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      prompts.push(prompt);
      const value = prompt.startsWith('REVISÃO') ? { edits: [] }
        : prompt.includes('TEXTO LITERAL DA PESSOA — REGRA DESTE CARROSSEL') ? redacao(blocks) : reescrita(blocks.length);
      return route.fulfill({ json: completion(value) });
    },
  } });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('ja-tenho-carrossel-fixture')) return;
    sessionStorage.setItem('ja-tenho-carrossel-fixture', '1');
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
  await wizard.getByLabel(/^Nome do projeto/).fill(name);
  await continuar();
  await continuar();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill('Agenda da clínica.');
  await wizard.getByRole('textbox', { name: /^Texto de apoio/ }).fill(text);
}

async function finishWizard(wizard, continuar, count) {
  await wizard.getByRole('radio', { name: /^Criar o texto primeiro/ }).click();
  await continuar();
  await wizard.getByRole('button', { name: `Criar e gerar ${count} cards`, exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 60_000 });
}

test('roteiro próprio no carrossel: o texto de cada bloco chega inteiro, sem revisão; o excesso vai para a legenda', async ({ page }) => {
  test.setTimeout(150_000);
  const NOME = 'Clínica roteiro próprio';
  fs.mkdirSync(SHOTS, { recursive: true });
  const { prompts, wizard, continuar } = await setup(page);
  await toContent(wizard, continuar, NOME, material());

  // Conteúdo: o aviso do roteiro explícito continua; a oferta do texto literal vem junto.
  await expect(wizard.getByText('Roteiro reconhecido: 4 cards.', { exact: true })).toBeVisible();
  const aviso = wizard.locator('[data-vc-own-script-notice]');
  await expect(aviso).toContainText('Quer manter o texto de cada card exatamente como está, sem reescrever?');
  await wizard.getByRole('button', { name: 'Usar como roteiro', exact: true }).click();
  await expect(aviso).toContainText('O texto de cada bloco será mantido, na ordem informada, sem reescrever.');
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await aviso.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/conteudo-${w}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await continuar();

  // Narrativa: a opção vem primeiro e está marcada; nenhuma narrativa marcada.
  const opcao = wizard.getByRole('radio', { name: /^Já tenho o roteiro/ });
  await expect(opcao).toHaveAttribute('aria-checked', 'true');
  await expect(wizard.getByRole('radiogroup', { name: 'Como contar sua ideia' }).locator('[aria-checked="true"]')).toHaveCount(0);
  await expect(wizard.locator('[data-vc-own-script-guide]')).toContainText('O que não couber no card vai para a Legenda da publicação.');
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await opcao.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/narrativa-${w}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await continuar();

  // Quantidade travada nos 4 blocos.
  const quantidade = wizard.getByRole('spinbutton', { name: 'Quantidade de cards', exact: true });
  await expect(quantidade).toHaveValue('4');
  await expect(quantidade).toBeDisabled();
  await expect(wizard.getByText('Para mudar a quantidade, adicione ou remova blocos no conteúdo.', { exact: false })).toBeVisible();
  await continuar();
  // Visual: Livre social (padrão). Revisão: a narrativa do modo.
  await expect(wizard.getByRole('group', { name: 'Estilos para começar', exact: true }).getByRole('button', { name: /^Livre: o Moont decide/ })).toHaveAttribute('aria-pressed', 'true');
  await wizard.getByRole('radio', { name: /^Criar o texto primeiro/ }).click();
  await continuar();
  await expect(wizard.getByText('Já tenho o roteiro · texto mantido')).toBeVisible();
  await expect(wizard.getByText('O Moont diagrama o seu texto na ordem dos blocos, sem reescrever.', { exact: false })).toBeVisible();
  await wizard.getByRole('button', { name: 'Criar e gerar 4 cards', exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 60_000 });
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME)?.doc?.slides?.length, { timeout: 45_000 }).toBe(4);

  // Chamadas: uma redação literal, sem revisão nem reparo.
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).toContain('TEXTO LITERAL DA PESSOA — REGRA DESTE CARROSSEL');
  expect(prompts[0]).not.toContain('ROTEIRO EXPLÍCITO POR CARD');

  // Projeto: 4 cards na ordem; cada bloco inteiro no card ou na legenda.
  const salvo = (await library(page)).find(p => p.name === NOME).doc;
  expect(salvo.editorialReviewStatus).toBe('literal');
  salvo.slides.forEach((slide, i) => {
    const audit = auditOwnScriptFidelity({ ...slide, caption: undefined, speakerNotes: i === LONGO ? salvo.caption : '' }, BLOCOS[i]);
    expect(audit.missing, `card ${i + 1}`).toEqual([]);
    if (i !== LONGO) expect(audit, `card ${i + 1}`).toEqual({ ok: true, missing: [], added: [] });
  });
  expect(salvo.slides[1].presentationBlocks[0]).toMatchObject({ type: 'comparison', chart: 'bar' });
  expect(salvo.caption.startsWith('Organize a agenda da clínica.\n\n')).toBe(true);
  expect(salvo.caption).toContain('A frase 6 do piloto conta como a equipe usa a agenda.');
  expect(salvo.materialNotice).toContain('No card 3, parte do seu texto não cabia e foi para a Legenda da publicação.');
  await expect(page.getByText('No card 3, parte do seu texto não cabia e foi para a Legenda da publicação.', { exact: false }).first()).toBeVisible();

  const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
  while (await notices.count()) await notices.first().click();
  const cards = page.locator('main [data-vc-card-surface]');
  await expect(cards).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  for (let i = 0; i < 4; i += 1) {
    await page.getByLabel('Ir para o card', { exact: true }).selectOption(String(i));
    await cards.nth(i).scrollIntoViewIfNeeded();
    await page.mouse.move(10, 10);
    await page.waitForTimeout(300);
    await cards.nth(i).screenshot({ path: `${SHOTS}/card-0${i + 1}.png` });
  }
});

test('blocos separados por "---": estilo fixo, sem quadro; cards na ordem e sem revisão', async ({ page }) => {
  test.setTimeout(120_000);
  const NOME = 'Clínica com traços';
  const tres = [BLOCOS[0], BLOCOS[3], 'Título: Obrigado\nSiga a clínica para mais dicas.'];
  const { prompts, wizard, continuar } = await setup(page, tres);
  await toContent(wizard, continuar, NOME, material(tres, true));
  // Sem rótulo: o aviso traz o reconhecimento e a oferta.
  await expect(wizard.locator('[data-vc-own-script-notice]')).toContainText('Roteiro reconhecido: 3 cards.');
  await wizard.getByRole('button', { name: 'Usar como roteiro', exact: true }).click();
  await continuar();
  await continuar();
  await expect(wizard.getByRole('spinbutton', { name: 'Quantidade de cards', exact: true })).toHaveValue('3');
  await continuar();
  await wizard.getByRole('button', { name: /^Design recomendado pelo Moont/ }).click();
  await finishWizard(wizard, continuar, 3);
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME)?.doc?.slides?.length, { timeout: 45_000 }).toBe(3);
  const salvo = (await library(page)).find(p => p.name === NOME).doc;
  salvo.slides.forEach((slide, i) => expect(auditOwnScriptFidelity({ ...slide, caption: undefined }, tres[i]), `card ${i + 1}`).toEqual({ ok: true, missing: [], added: [] }));
  expect(prompts).toHaveLength(1);
});

test('sem clicar em Usar como roteiro, o texto é roteiro explícito e a geração é a de hoje', async ({ page }) => {
  test.setTimeout(120_000);
  const NOME = 'Clínica como material';
  const { prompts, wizard, continuar } = await setup(page);
  await toContent(wizard, continuar, NOME, material());
  await continuar();
  await wizard.getByRole('radio', { name: /^Ensinar passo a passo/ }).click();
  await continuar();
  await continuar();
  await finishWizard(wizard, continuar, 4);
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME)?.doc?.slides?.length, { timeout: 45_000 }).toBe(4);
  expect(prompts[0]).toContain('ROTEIRO EXPLÍCITO POR CARD');
  expect(prompts.some(p => p.includes('TEXTO LITERAL DA PESSOA'))).toBe(false);
  expect(prompts.some(p => p.startsWith('REVISÃO'))).toBe(true);
});

test('desistir do roteiro próprio devolve a narrativa e a quantidade escolhidas', async ({ page }) => {
  const tres = [BLOCOS[0], BLOCOS[3], 'Título: Obrigado\nSiga a clínica.'];
  const { wizard, continuar } = await setup(page, tres);
  await toContent(wizard, continuar, 'Clínica desistiu', material(tres, true));
  await continuar();
  await wizard.getByRole('radio', { name: /^Contar uma história/ }).click();
  await continuar();
  await wizard.getByRole('spinbutton', { name: 'Quantidade de cards', exact: true }).fill('7');
  await wizard.getByRole('button', { name: 'Voltar', exact: true }).click();
  await wizard.getByRole('radio', { name: /^Já tenho o roteiro/ }).click();
  await expect(wizard.getByRole('radio', { name: /^Contar uma história/ })).toHaveAttribute('aria-checked', 'false');
  await continuar();
  await expect(wizard.getByRole('spinbutton', { name: 'Quantidade de cards', exact: true })).toHaveValue('3');
  await wizard.getByRole('button', { name: 'Voltar', exact: true }).click();
  await wizard.getByRole('button', { name: 'Voltar', exact: true }).click();
  await wizard.getByRole('button', { name: 'Não usar como roteiro', exact: true }).click();
  await continuar();
  await expect(wizard.getByRole('radio', { name: /^Contar uma história/ })).toHaveAttribute('aria-checked', 'true');
  await expect(wizard.getByRole('radio', { name: /^Já tenho o roteiro/ })).toHaveAttribute('aria-checked', 'false');
  await continuar();
  const quantidade = wizard.getByRole('spinbutton', { name: 'Quantidade de cards', exact: true });
  await expect(quantidade).toBeEnabled();
  await expect(quantidade).toHaveValue('7');
});

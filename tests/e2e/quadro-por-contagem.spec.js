// Quadro pela quantidade de itens (docs/superpowers/specs/2026-12-01-quadro-por-contagem-design.md).
// O caso do ZEUS: o roteiro do Livre pede ícones para uma mensagem com 5
// itens. O código troca por passos antes da redação, a redação recebe o
// quadro certo e o deck de 15 slides sai inteiro, sem tentativa extra.
// Toda chamada de IA e de conta é simulada; nenhuma geração real.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { presentationBatch } from './helpers/presentation-batches.js';
import { enterEditorFromHome } from './helpers/project-entry.js';
import { PRESENTATION_PLAN_FREE_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';

const session = { ...SESSAO_ATIVA, tier: 'essential', imageQuota: { limit: 0, used: 0, remaining: 0 } };
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const COUNT = 15;
const POSICAO = 3; // slide 4
const NOME = 'Festival quadro por contagem';
const TEMA = 'Apresentar o Festival de verão da cidade para patrocinadores: uma semana de música, comida e encontro nas praças do centro, mais de 40 mil pessoas por edição, 12 noites de programação, palcos abertos, feira de produtores e oficinas para crianças. O festival conversa com o público, age na cidade, lembra quem voltou, trabalha com os bairros e pede licença aos moradores.';
const FAMILIAS = ['cinematic', 'editorial', 'typographic', 'photo', 'swiss', 'executive', 'modular'];
const FUNDOS = ['bg', 'surface', 'inverse', 'bg', 'accent', 'surface', 'bg'];
const design = i => (i === POSICAO
  ? { family: 'modular', ground: 'bg', photo: 'none', block: 'icons', emphasis: [], icons: ['message-circle', 'zap', 'lightbulb', 'clock'], items: 5 }
  : { family: FAMILIAS[i % FAMILIAS.length], ground: FUNDOS[i % FUNDOS.length], photo: 'none', block: 'none', emphasis: [], icons: [], items: 0 });
const plano = () => ({
  schemaVersion: 3, promptVersion: PRESENTATION_PLAN_FREE_PROMPT_VERSION,
  objective: 'Apresentar o festival aos patrocinadores.', audience: 'Patrocinadores locais.', thesis: 'O festival move a cidade.',
  rules: [], evidence: [], gaps: [],
  deckDesign: {
    palette: { bg: '#F7F3EA', surface: '#E2D7C1', ink: '#1A1712', muted: '#4E4738', accent: '#B4235A', accent2: '#1F4E5F', inverse: '#1A1712', inverseInk: '#F7F3EA' },
    fonts: { display: 'Space Grotesk', text: 'IBM Plex Sans' },
    mood: 'Warm dusk light over crowded streets, magenta accents, documentary framing.',
  },
  slides: Array.from({ length: COUNT }, (_, i) => ({
    index: i + 1, visualRole: i === 0 ? 'cover' : i === COUNT - 1 ? 'closing' : 'content',
    purpose: i === 0 ? 'introduction' : i === COUNT - 1 ? 'decision' : 'context',
    question: `Qual é a contribuição desta posição para o patrocínio?`, keyMessage: `O festival move a cidade, parte ${i + 1}.`, evidenceIds: [],
    scene: null, avoid: '', design: design(i),
  })),
});
const TEXTO = [
  ['Festival de verão na cidade', 'Uma semana de música, comida e encontro nas praças do centro.'],
  ['Mais de 40 mil pessoas por edição', 'O público chega de todos os bairros da cidade.'],
  ['A cidade vira palco', 'Cada praça recebe uma programação própria.'],
  ['Como o festival age', 'Cinco atitudes guiam cada edição.'],
  ['Palcos abertos', 'Música em cada praça do centro.'],
  ['Feira de produtores', 'Comida da região, perto de quem visita.'],
  ['Oficinas para crianças', 'Atividades para famílias durante a tarde.'],
  ['São 12 noites de programação', 'Uma agenda longa para a cidade inteira.'],
  ['Encontro nas praças', 'O centro volta a ser lugar de convivência.'],
  ['Quem vem, volta', 'Famílias, estudantes e turistas voltam com amigos.'],
  ['Bairros juntos', 'O festival trabalha com quem mora perto das praças.'],
  ['Moradores em primeiro lugar', 'O festival pede licença antes de ocupar a rua.'],
  ['Marca perto do público', 'Patrocinar é estar onde a cidade se encontra.'],
  ['Uma semana de presença', 'Música, comida e encontro durante toda a edição.'],
  ['Patrocine a próxima edição', 'Escolha a cota que combina com a sua marca.'],
];
const PASSOS = { type: 'steps', items: [
  { title: 'Conversa', body: 'Escuta o público antes de programar.' }, { title: 'Age', body: 'Ocupa as praças do centro.' },
  { title: 'Lembra', body: 'Reconhece quem voltou.' }, { title: 'Trabalha com os bairros', body: 'Programa junto de quem mora perto.' },
  { title: 'Pede licença', body: 'Combina cada noite com os moradores.' },
] };
const redacao = () => ({
  slides: TEXTO.map(([title, subtitle], i) => ({
    title, subtitle, bodyAfterImage: '', imageQuery: '', presentationBlocks: i === POSICAO ? [PASSOS] : [], speakerNotes: '',
  })),
  caption: 'Festival de verão.',
});
const library = page => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]'));
const SHOTS = 'test-results/quadro-por-contagem';

test('Livre: ícones com 5 itens viram passos no roteiro e o deck de 15 sai sem tentativa extra', async ({ page }) => {
  test.setTimeout(120_000);
  const prompts = [];
  await mockApi(page, { session, extra: {
    '/api/ai/compatible': route => {
      const prompt = route.request().postDataJSON().payload.messages.find(m => m.role === 'user').content;
      prompts.push(prompt);
      const value = prompt.startsWith('PLANEJAMENTO ESTRUTURADO') ? plano()
        : prompt.startsWith('REVISÃO DE APRESENTAÇÃO') ? { edits: [] }
          : { ...redacao(), slides: presentationBatch(prompt, redacao().slides) };
      return route.fulfill({ json: completion(value) });
    },
  } });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('quadro-contagem-fixture')) return;
    sessionStorage.setItem('quadro-contagem-fixture', '1');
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
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill(TEMA);
  await continuar();
  await wizard.getByRole('radio', { name: /^Deixar o Moont organizar/ }).click();
  await continuar();
  await wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true }).fill(String(COUNT));
  await continuar();
  const cartoes = wizard.getByRole('group', { name: 'Estilos para começar' }).getByRole('button');
  await expect(cartoes.first()).toHaveAccessibleName(/^Livre: o Moont decide\./);
  await cartoes.first().click();
  await wizard.getByRole('radio', { name: /^Criar o texto primeiro/ }).click();
  await continuar();
  await wizard.getByRole('button', { name: `Criar e gerar ${COUNT} slides`, exact: true }).click();
  await expect(wizard).toHaveCount(0, { timeout: 60_000 });
  await expect.poll(async () => (await library(page)).find(p => p.name === NOME)?.doc?.presentationQuality?.renderCheckStatus, { timeout: 45_000 }).toBe('passed');

  // 1. Um roteiro e os lotes de redação, sem nova tentativa para a posição 4.
  const planos = prompts.filter(p => p.startsWith('PLANEJAMENTO ESTRUTURADO'));
  const lotes = prompts.filter(p => p.includes('POSIÇÕES DESTA CHAMADA: '));
  expect(planos).toHaveLength(1);
  expect(planos[0]).toContain('- items: quantos itens paralelos');
  expect(lotes).toHaveLength(Math.ceil(COUNT / 3));
  expect(lotes.some(p => p.includes('A resposta anterior deste lote não pôde ser utilizada'))).toBe(false);
  // A redação recebeu o quadro trocado, não os ícones.
  const lote4 = lotes.find(p => p.split('\n').find(l => l.startsWith('POSIÇÕES DESTA CHAMADA: ')).includes('"index":4'));
  expect(lote4).toContain('"block":"steps"');
  expect(lote4).toContain('"items":5');

  // 2 e 3. Projeto salvo com 15 slides, passos no slide 4 e a troca registrada.
  const salvo = (await library(page)).find(p => p.name === NOME).doc;
  expect(salvo.slides).toHaveLength(COUNT);
  expect(salvo.slides[POSICAO].presentationBlocks[0].type).toBe('steps');
  expect(salvo.slides[POSICAO].presentationBlocks[0].items).toHaveLength(5);
  expect(salvo.presentationQuality.writingDiagnostics.some(item => item.outcome === 'block_dropped')).toBe(false);
  expect(salvo.presentationQuality.planBlockFits).toEqual([{ slideIndex: POSICAO, from: 'icons', to: 'steps', items: 5 }]);
  expect(salvo.slides[POSICAO].presentationPlan.design).toMatchObject({ block: 'steps', items: 5 });

  // 4. Captura do slide 4 em 1920 × 1080 para a conferência visual.
  // Reaberto antes, como na captura do Teste 7: a imagem retrata o projeto salvo.
  fs.mkdirSync(SHOTS, { recursive: true });
  const cards = page.locator('main [data-vc-card-surface]');
  await page.reload();
  await enterEditorFromHome(page, NOME);
  await expect(cards).toHaveCount(COUNT);
  await page.setViewportSize({ width: 2560, height: 1540 });
  // Mesmo zoom da captura do Teste 7: mede o primeiro card e amplia para 1920 px.
  await page.getByLabel('Ir para o card', { exact: true }).selectOption('0');
  await cards.first().scrollIntoViewIfNeeded();
  const width = await cards.first().evaluate(node => node.getBoundingClientRect().width);
  const viewport = page.locator('#vc-cards-viewport');
  const bounds = await viewport.boundingBox();
  await viewport.dispatchEvent('wheel', { ctrlKey: true, deltaY: -Math.log(1920 / width) / 0.008, clientX: bounds.x + 200, clientY: bounds.y + 200 });
  await expect.poll(() => cards.first().evaluate(node => Math.round(node.getBoundingClientRect().width))).toBe(1920);
  await page.evaluate(() => document.fonts.ready);
  await page.getByLabel('Ir para o card', { exact: true }).selectOption(String(POSICAO));
  await cards.nth(POSICAO).scrollIntoViewIfNeeded();
  const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
  while (await notices.count()) await notices.first().click();
  await page.mouse.move(10, 10);
  await page.waitForTimeout(400);
  const box = await cards.nth(POSICAO).boundingBox();
  expect(Math.round(box.width)).toBe(1920);
  expect(Math.round(box.height)).toBe(1080);
  await cards.nth(POSICAO).screenshot({ path: `${SHOTS}/slide-04.png` });
});

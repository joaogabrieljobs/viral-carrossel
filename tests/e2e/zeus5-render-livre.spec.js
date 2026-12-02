// ZEUS 5 (01/12/2026): quatro defeitos de render do Livre no PDF exportado.
// Assistente -> roteiro v3 -> redação -> fotos -> revisão renderizada ->
// salvar/reabrir -> capturas 1920×1080 das quinze páginas. As APIs e a IA são
// simuladas (sem crédito). Nenhum diretor ou compositor do produto é chamado
// pelo teste: a fixture traz só o roteiro e a redação, como a IA devolveria.
// D1: superfície do deck vinda de uma cor de sombra da referência (marrom).
// D2: grade técnica/suíça por cima do texto.
// D3: bloco translúcido do Cultural sobre a foto da capa.
// D4: página sem foto com o texto preso no alto e metade da página vazia.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { mockOutfitFont } from './helpers/outfit-font.js';
import { presentationBatch } from './helpers/presentation-batches.js';
import { enterEditorFromHome } from './helpers/project-entry.js';
import { socialFreeCloud, localSocialAssets } from './helpers/social-free-harness.js';
import { captureTeste8Deck } from './helpers/apoteose-teste8-harness.js';
import { referenceVisualAnalysisReply } from './helpers/reference-visual-analysis.js';
import { creativeDirectorReply, isCreativeDirectorPrompt } from './helpers/creative-director.js';

const V2 = process.env.VITE_PROJECTS_V2 === 'true';
const NAME = 'ZEUS 5 — reprodução do render Livre';
const REF_ID = 'zeus5-referencia';
const zeus = JSON.parse(fs.readFileSync(new URL('../fixtures/zeus5-livre.json', import.meta.url), 'utf8'));
const flyer = fs.readFileSync(new URL('../fixtures/apoteose-flyer-referencia.png', import.meta.url)).toString('base64');
const photo = fs.readFileSync(new URL('../../public/landing/moont-v3/source/02-crossing-evening.webp', import.meta.url)).toString('base64');
const session = { ...SESSAO_ATIVA, tier: 'creator', imageQuota: { limit: 50, used: 0, remaining: 50 } };
const completion = value => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
const readEntry = page => page.evaluate(name => JSON.parse(localStorage.getItem('vc_library') || '[]')
  .find(project => project.name === name), NAME);
const BROWN = '#7B664A';
const BASE = '#1631FC';

const brand = { id: 'zeus5-brand', name: 'ZEUS — referência', styleKit: {
  ...zeus.styleKit,
  referencePalette: { colors: zeus.styleKit.referencePalette.colors, refIds: [REF_ID] },
  refImages: [{ id: REF_ID, assetId: REF_ID, name: 'Referência ZEUS', dataUrl: 'data:image/png;base64,' + flyer }],
} };

// Cor RGB de um hex, para comparar com o computed style.
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
// Mesma família de matiz que a base azul: canal azul dominante.
const bluish = ([r, g, b]) => b > r + 60 && b > g + 60;

async function openAccount(page) {
  await page.addInitScript(({ brand }) => {
    if (sessionStorage.getItem('zeus5-started')) return;
    sessionStorage.setItem('zeus5-started', '1');
    localStorage.setItem('vc_library', '[]');
    localStorage.setItem('vc_brands', JSON.stringify([brand]));
    localStorage.setItem('vc_active_brand_id', JSON.stringify(brand.id));
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
  }, { brand });
  await page.goto('/?app=1');
  const cookieChoices = page.getByRole('dialog', { name: 'Cookies de medição', exact: true });
  if (await cookieChoices.isVisible()) await cookieChoices.getByRole('button', { name: 'Recusar', exact: true }).click();
}

async function startGeneration(page) {
  await page.getByRole('button', { name: 'Criar um projeto', exact: true }).click();
  const wizard = page.getByRole('region', { name: 'Criar novo projeto', exact: true });
  const next = () => wizard.getByRole('button', { name: 'Continuar', exact: true }).click();
  await wizard.getByRole('radio', { name: /^Apresentação/ }).click();
  await wizard.getByLabel(/^Nome do projeto/).fill(NAME); await next();
  await wizard.getByRole('radio', { name: /^Usar um preset salvo/ }).click();
  await wizard.getByLabel(/^Marca deste projeto/).selectOption(brand.id);
  await expect(wizard.getByText(/1 referências visuais/)).toBeVisible(); await next();
  await wizard.getByLabel(/^Sobre o que vamos criar/).fill('Pitch do ZEUS, assistente de IA para pequenos negócios');
  await wizard.getByLabel(/^Texto de apoio/).fill(zeus.material); await next();
  await wizard.getByRole('radio', { name: /^Deixar o Moont organizar/ }).click(); await next();
  await wizard.getByRole('spinbutton', { name: 'Quantidade de slides', exact: true }).fill('15'); await next();
  await wizard.getByRole('group', { name: 'Estilos para começar' }).getByRole('button', { name: /^Livre: o Moont decide/ }).click();
  await wizard.getByRole('radio', { name: /^Gerar texto e imagens/ }).click(); await next();
  await wizard.getByRole('button', { name: 'Criar e gerar 15 slides', exact: true }).click();
  return wizard;
}

/**
 * Geometria renderizada de cada página: caixas das linhas de texto (título,
 * apoio, bloco, rótulo e fólio), linhas da grade e blocos por cima da foto.
 * Mede o DOM do editor em 1920×1080 depois das capturas.
 */
async function renderedFacts(cards) {
  return cards.evaluateAll(roots => roots.map(root => {
    const frame = root.getBoundingClientRect();
    const sx = 1920 / frame.width, sy = 1080 / frame.height;
    const box = r => ({ x: (r.left - frame.left) * sx, y: (r.top - frame.top) * sy, w: r.width * sx, h: r.height * sy });
    const textBoxes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      // Controles do editor sobre o slide selecionado (ex.: Tabela/Barras/Linha
      // do quadro, desde 02/12) não são texto do slide.
      if (node.parentElement?.closest('button, [role="toolbar"], [role="group"]')) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) textBoxes.push(box(r));
    }
    const grid = [...root.querySelectorAll('[data-vc-art-device^="grid-"]')].map(node => ({
      ...box(node.getBoundingClientRect()), opacity: Number(getComputedStyle(node).opacity),
    }));
    const photoZone = root.querySelector('[data-vc-photo-zone]');
    return { textBoxes, grid, photo: photoZone ? box(photoZone.getBoundingClientRect()) : null };
  }));
}

test('ZEUS 5: Livre de 15 páginas sem superfície marrom, grade sobre texto, faixa sobre a foto nem texto preso no alto (' + (V2 ? 'V2' : 'legado') + ')', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const directory = process.env.QA_ZEUS5_OUTPUT_DIR || testInfo.outputPath('zeus5');
  fs.mkdirSync(directory, { recursive: true });
  const { cloud, routes } = socialFreeCloud({ brand, session, useV2: V2 });
  const runtimeErrors = [];
  let art = '';
  page.on('pageerror', error => runtimeErrors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) || !/^https?:$/.test(url.protocol)
      ? route.continue() : route.abort('blockedbyclient');
  });
  await mockApi(page, { session, extra: {
    ...routes,
    '/api/ai/compatible': route => {
      const body = route.request().postDataJSON();
      if (body.purpose === 'reference_visual_analysis') return route.fulfill({ json: completion(referenceVisualAnalysisReply()) });
      const content = body.payload.messages.find(message => message.role === 'user')?.content;
      const prompt = Array.isArray(content) ? content.filter(part => part.type === 'text').map(part => part.text).join('\n') : String(content || '');
      // Diretor criativo (02/12): roda depois da revisão no Livre com foto.
      const value = prompt.startsWith('PLANEJAMENTO ESTRUTURADO') ? structuredClone(zeus.plan)
        : isCreativeDirectorPrompt(prompt) ? creativeDirectorReply(prompt)
        : /^(REVISÃO|REPARO)/.test(prompt) ? { edits: [] }
          : { slides: presentationBatch(prompt, structuredClone(zeus.draft)), caption: zeus.plan.signature };
      return route.fulfill({ json: completion(value) });
    },
    '/api/ai/sjinn-image': route => {
      const body = route.request().postDataJSON();
      const isArt = body.usageContext?.cardId === 'deck-art';
      return route.fulfill({ json: { b64_json: isArt ? art : photo, mime: isArt ? 'image/png' : 'image/webp' } });
    },
  } });
  await mockOutfitFont(page);
  await openAccount(page);
  art = (await localSocialAssets(page)).art;
  const wizard = await startGeneration(page);
  await expect(wizard).toHaveCount(0, { timeout: 120_000 });
  await expect(page.getByRole('region', { name: 'Geração em andamento' })).toHaveCount(0, { timeout: 60_000 });
  await expect.poll(async () => (await readEntry(page))?.doc?.slides?.length).toBe(15);
  await expect.poll(async () => (await readEntry(page))?.doc?.presentationQuality?.renderCheckStatus, { timeout: 60_000 })
    .toMatch(/^(passed|needs_attention)$/);
  await page.getByRole('button', { name: 'Salvar projeto agora', exact: true }).click();
  await expect.poll(() => cloud.writes.some(entry => entry.name === NAME && entry.doc.slides?.length === 15), { timeout: 30_000 }).toBe(true);
  const saved = (await readEntry(page)).doc;
  fs.writeFileSync(path.join(directory, 'persistido.json'), JSON.stringify(saved, null, 2));

  await page.reload();
  await enterEditorFromHome(page, NAME);
  const cards = page.locator('main [data-vc-card-surface]');
  await expect(cards).toHaveCount(15);
  await page.evaluate(() => document.fonts.ready);
  await captureTeste8Deck(page, path.join(directory, 'capturas'), 15);
  const facts = await renderedFacts(cards);
  fs.writeFileSync(path.join(directory, 'geometria.json'), JSON.stringify(facts, null, 2));

  const slides = saved.slides;
  const designs = slides.map(s => s.presentationFreeDesign || {});
  fs.writeFileSync(path.join(directory, 'designs.json'), JSON.stringify(slides.map((s, i) => ({
    page: i + 1, family: s.presentationDesignFamily, design: designs[i], customBg: s.customBg, zones: s.canvas?.zones,
    chrome: (s.presentationChrome?.chrome || []).filter(d => ['grid', 'block'].includes(d.t)),
  })), null, 2));

  // O deck reproduz os casos: as famílias e fundos planejados chegaram ao slide.
  // Decisão do João em 02/12: no Livre com imagens a capa é sempre foto de tela cheia com o texto por cima.
  expect.soft(designs[0], 'capa em foto de tela cheia').toMatchObject({ photo: 'full', ground: 'photo' });
  expect.soft(['cinematic', 'photo'], 'capa Cinematográfica ou Fotográfica').toContain(designs[0].family);
  expect.soft(designs[5], 'página 6: Técnico invertido').toMatchObject({ family: 'technical', ground: 'inverse' });
  expect.soft(designs[9], 'página 10: Técnico em superfície').toMatchObject({ family: 'technical', ground: 'surface' });
  expect.soft(designs[13], 'página 14: Suíço em superfície').toMatchObject({ family: 'swiss', ground: 'surface' });
  expect.soft(saved.presentationQuality?.renderedIssues || [], 'auditoria renderizada vazia').toEqual([]);
  expect.soft(runtimeErrors).toEqual([]);

  // D1: a superfície é uma variação azul da base, nunca a sombra marrom.
  const surface = saved.presentationDeckDesign.palette.surface;
  expect.soft(surface, 'D1: superfície não é a sombra da referência').not.toBe(BROWN);
  expect.soft(bluish(rgbOf(surface)), 'D1: superfície ' + surface + ' na família de matiz da base').toBe(true);
  expect.soft(surface, 'D1: superfície distinta da base').not.toBe(BASE);
  for (const index of [3, 9, 13]) {
    expect.soft(slides[index].customBg, 'D1: fundo da página ' + (index + 1)).not.toBe(BROWN);
  }

  // D2: a grade não cruza nenhuma linha de texto e é sutil.
  for (const index of [5, 9, 13]) {
    const { grid, textBoxes } = facts[index];
    expect.soft(grid.length, 'D2: grade presente na página ' + (index + 1)).toBeGreaterThan(0);
    for (const line of grid) {
      expect.soft(line.opacity, 'D2: opacidade da grade na página ' + (index + 1)).toBeLessThanOrEqual(0.3);
      const crossing = textBoxes.filter(t => line.x < t.x + t.w && line.x + line.w > t.x && line.y < t.y + t.h && line.y + line.h > t.y);
      expect.soft(crossing.length, 'D2: grade cruza texto na página ' + (index + 1)).toBe(0);
    }
  }

  // D3: nenhum bloco por cima da foto da capa.
  const cover = slides[0];
  const photoZone = cover.canvas?.zones?.photo;
  const overPhoto = (cover.presentationChrome?.chrome || []).filter(d => d.t === 'block' && d.z === 'over'
    && d.x < photoZone.x + photoZone.w && d.x + d.w > photoZone.x && d.y < photoZone.y + photoZone.h && d.y + d.h > photoZone.y);
  for (const d of overPhoto) {
    // Só uma faixa fina na borda, fora do miolo da foto.
    expect.soft(Math.min(d.w, d.h), 'D3: faixa sobre a foto é fina').toBeLessThanOrEqual(2);
  }

  // D4: nas páginas de dados sem foto, o grupo de texto fica no meio da
  // altura (centro entre 36% e 60%) e não tem um vão interno maior que 18%.
  for (const index of [4, 12, 13]) {
    const boxes = facts[index].textBoxes.filter(t => t.y > 20 && t.y + t.h < 1000).sort((a, b) => a.y - b.y);
    const top = boxes[0].y, bottom = Math.max(...boxes.map(t => t.y + t.h));
    let reach = boxes[0].y + boxes[0].h, gap = 0;
    for (const box of boxes.slice(1)) { gap = Math.max(gap, box.y - reach); reach = Math.max(reach, box.y + box.h); }
    expect.soft((top + bottom) / 2 / 1080, 'D4: centro do grupo na página ' + (index + 1)).toBeGreaterThan(0.36);
    expect.soft((top + bottom) / 2 / 1080, 'D4: centro do grupo na página ' + (index + 1)).toBeLessThan(0.6);
    expect.soft(gap / 1080, 'D4: vão interno na página ' + (index + 1)).toBeLessThanOrEqual(0.18);
  }
});

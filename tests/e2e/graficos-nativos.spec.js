// Gráficos nativos, Task 6 (docs/superpowers/plans/2026-12-01-graficos-nativos.md):
// tabelas com `chart` aparecem como gráfico na tela e no arquivo exportado,
// alternam pelo controle do quadro e voltam à tabela quando um valor deixa de
// ser número. Toda chamada de conta é simulada.
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';
import { writeFileSync } from 'node:fs';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome } from './helpers/project-entry.js';

test.use({ viewport: { width: 1600, height: 1100 } });
const read = async (download) => {
  const chunks = []; for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  return Buffer.concat(chunks);
};
const library = page => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library') || '[]'));

const BLOCKS = [
  { type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2023', 'R$ 400 mil'], ['2024', 'R$ 800 mil'], ['2025', 'R$ 1,2 mi']], chart: 'bar' },
  { type: 'comparison', headers: ['Mês', 'Clientes'], rows: [['Jan', '120'], ['Fev', '180'], ['Mar', '260'], ['Abr', '340']], chart: 'line' },
  { type: 'comparison', headers: ['Canal', 'Parte'], rows: [['Indicação', '50%'], ['Busca', '30%'], ['Eventos', '20%']], chart: 'donut' },
  { type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2024', 'a definir'], ['2025', 'R$ 2 mi']], chart: 'bar' },
];
const TITLES = ['Receita em três anos', 'Clientes por mês', 'De onde vêm os clientes', 'Meta do próximo ano'];

function seed(page) {
  return page.addInitScript(({ blocks, titles }) => {
    if (localStorage.getItem('graficos-seeded')) return;
    localStorage.setItem('graficos-seeded', '1');
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_active_doc_id', JSON.stringify('graficos'));
    localStorage.setItem('vc_library', JSON.stringify([{ id: 'graficos', name: 'Gráficos', doc: {
      fmt: 'apresentacao', productKind: 'apresentacao', creativePreset: 'apresentacao',
      brand: { bg: '#F7F3EA', titleColor: '#1A1712', subtitleColor: '#1A1712', textColor: '#1A1712', accent: '#B4235A',
        titleFont: 'Arial', subtitleFont: 'Arial', bodyFont: 'Arial', subtitleCase: 'normal', showHandle: false, showPageBadge: false },
      slides: blocks.map((block, i) => ({ id: `grafico-${i + 1}`, title: titles[i], subtitle: '', bodyAfterImage: '', layout: 'tl', align: 'left', elementsUnlocked: true,
        titleSize: 42, subSize: 68, titleCase: 'normal',
        presentationCompositionId: 'presentation_data', presentationComposition: 'data', presentationArtDirectionVersion: 2, presentationDesignFamily: 'executive',
        presentationQualityVersion: 1, presentationSuppressPhoto: true, presentationBlocks: [block],
        canvas: { source: 'presentation-preset', applied: true, variant: 'classic', preserveZones: true, zones: {
          photo: { x: 96, y: 94, w: 1, h: 1 }, title: { x: 6, y: 10, w: 88, h: 14 },
          subtitle: { x: 6, y: 26, w: 88, h: 6 }, evidence: { x: 6, y: 36, w: 88, h: 56 },
        } } })),
    } }]));
  }, { blocks: BLOCKS, titles: TITLES });
}

// Cor de um ponto do elemento no PNG exportado, comparada com a cor do mesmo ponto na tela.
async function sampleExported(page, png, cardIndex, selector, pick) {
  return page.evaluate(async ({ src, cardIndex, selector, pick }) => {
    const card = document.querySelectorAll('main [data-vc-card-surface]')[cardIndex];
    const box = card.getBoundingClientRect();
    const target = card.querySelector(selector);
    let x; let y; let expected;
    if (pick === 'slice') {
      const svg = target.ownerSVGElement;
      const bounds = target.getBBox();
      for (let gy = 0; gy < 40 && x === undefined; gy += 1) for (let gx = 0; gx < 40 && x === undefined; gx += 1) {
        const point = new DOMPoint(bounds.x + (bounds.width * (gx + 0.5)) / 40, bounds.y + (bounds.height * (gy + 0.5)) / 40);
        if (target.isPointInFill(point)) { const screen = point.matrixTransform(svg.getScreenCTM()); x = screen.x; y = screen.y; }
      }
      expected = getComputedStyle(target).fill;
    } else {
      const rect = target.getBoundingClientRect();
      x = rect.left + rect.width / 2; y = rect.top + rect.height / 2;
      expected = pick === 'point' ? getComputedStyle(target).fill : getComputedStyle(target).backgroundColor;
    }
    const img = new Image(); img.src = src; await img.decode();
    const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
    const context = canvas.getContext('2d'); context.drawImage(img, 0, 0);
    const px = Math.round(((x - box.left) / box.width) * img.width);
    const py = Math.round(((y - box.top) / box.height) * img.height);
    const got = Array.from(context.getImageData(px, py, 1, 1).data).slice(0, 3);
    const want = expected.match(/\d+/g).slice(0, 3).map(Number);
    return { got, want };
  }, { src: `data:image/png;base64,${png.toString('base64')}`, cardIndex, selector, pick });
}

test('gráficos na tela, no PNG e no PDF; alternar e voltar à tabela', async ({ page }, info) => {
  test.setTimeout(150_000);
  await mockApi(page, { session: SESSAO_ATIVA });
  await seed(page);
  await page.goto('/?app=1');
  await enterEditorFromHome(page);
  const cards = page.locator('main [data-vc-card-surface]');
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0).locator('[data-vc-chart="bar"]')).toBeVisible();
  await expect(cards.nth(1).locator('[data-vc-chart="line"]')).toBeVisible();
  await expect(cards.nth(2).locator('[data-vc-chart="donut"]')).toBeVisible();
  await expect(cards.nth(3).getByRole('table', { name: 'Comparação' })).toBeVisible();
  await expect(cards.nth(3).locator('[data-vc-chart]')).toHaveCount(0);
  const saved = (await library(page)).find(p => p.id === 'graficos').doc;
  expect(saved.slides.map(slide => slide.presentationBlocks[0].chart)).toEqual(['bar', 'line', 'donut', 'bar']);

  // ZIP de PNGs: barra, ponto da linha e fatia da rosca com a cor da tela.
  const options = page.getByRole('button', { name: 'Opções de download', exact: true });
  await options.click();
  const [zipDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Todos os .* slides/ }).click()]);
  const zip = await JSZip.loadAsync(await read(zipDownload));
  const pngs = Object.keys(zip.files).filter(name => name.endsWith('.png')).sort();
  expect(pngs).toHaveLength(4);
  const buffers = await Promise.all(pngs.map(name => zip.file(name).async('nodebuffer')));
  buffers.forEach((buffer, i) => writeFileSync(info.outputPath(`grafico-${i + 1}.png`), buffer));
  const near = ({ got, want }) => got.every((channel, i) => Math.abs(channel - want[i]) <= 12);
  const tallest = await cards.nth(0).locator('[data-vc-chart-bar]').evaluateAll(bars => bars.map(bar => bar.getBoundingClientRect().height).indexOf(Math.max(...bars.map(bar => bar.getBoundingClientRect().height))));
  const bar = await sampleExported(page, buffers[0], 0, `[data-vc-chart-bar][data-index="${tallest}"]`, 'bar');
  expect(near(bar), `barra ${JSON.stringify(bar)}`).toBe(true);
  const point = await sampleExported(page, buffers[1], 1, '[data-vc-chart] circle', 'point');
  expect(near(point), `ponto ${JSON.stringify(point)}`).toBe(true);
  const slice = await sampleExported(page, buffers[2], 2, '[data-vc-chart-slice="0"]', 'slice');
  expect(near(slice), `fatia ${JSON.stringify(slice)}`).toBe(true);

  // PDF com as 4 páginas.
  await expect(options).toBeEnabled();
  await options.click();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Apresentação em PDF', exact: true }).click()]);
  const pdfText = (await read(pdf)).toString('latin1');
  expect(pdfText.match(/\/Type \/Page\b/g)).toHaveLength(4);

  // Alternar pelo controle do quadro, pelo teclado.
  const first = cards.nth(0);
  await first.locator('[data-vc-chart="bar"]').hover();
  const format = page.getByRole('group', { name: 'Formato do quadro' }).first();
  await format.getByRole('button', { name: 'Tabela', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(first.getByRole('table', { name: 'Comparação' })).toBeVisible();
  await expect.poll(async () => (await library(page)).find(p => p.id === 'graficos').doc.slides[0].presentationBlocks[0].chart).toBeUndefined();
  await format.getByRole('button', { name: 'Barras', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(first.locator('[data-vc-chart="bar"]')).toBeVisible();
  await expect.poll(async () => (await library(page)).find(p => p.id === 'graficos').doc.slides[0].presentationBlocks[0]).toEqual(BLOCKS[0]);

  // Um valor vira "a definir": tabela, com o pedido de gráfico guardado; volta a número: gráfico.
  const value = first.getByLabel('Editar linha 1, coluna 2', { exact: true });
  await value.dblclick();
  await value.fill('a definir');
  await value.press('Control+Enter');
  await expect(first.getByRole('table', { name: 'Comparação' })).toBeVisible();
  await expect.poll(async () => (await library(page)).find(p => p.id === 'graficos').doc.slides[0].presentationBlocks[0]).toMatchObject({ chart: 'bar', rows: [['2023', 'a definir'], ['2024', 'R$ 800 mil'], ['2025', 'R$ 1,2 mi']] });
  const tableValue = first.getByLabel('Editar linha 1, coluna 2', { exact: true });
  await tableValue.dblclick();
  await tableValue.fill('R$ 400 mil');
  await tableValue.press('Control+Enter');
  await expect(first.locator('[data-vc-chart="bar"]')).toBeVisible();
});

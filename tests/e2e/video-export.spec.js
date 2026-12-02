// Card com vídeo exporta o card inteiro em vídeo (relato do João, 02/12: "ao
// exportar o card só baixa o vídeo, não vem o card com os textos").
import { test, expect } from '@playwright/test';
import path from 'node:path';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome, selectEditorMode } from './helpers/project-entry.js';

const VIDEO = path.resolve('tests/e2e/fixtures/video-vermelho.webm');
const PROJECT = { id: 'video-export', name: 'Carrossel com vídeo para exportar', doc: { fmt: 'carrossel', slides: [
  { id: 've-1', num: 1, title: 'TEXTO GRANDE DO CARD', subtitle: 'Subtítulo que precisa sair no vídeo.', layout: 'bl' },
] } };

test('baixar card com vídeo entrega o card com os textos em vídeo', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 960 });
  await mockApi(page, { session: SESSAO_ATIVA });
  await page.addInitScript((entry) => {
    if (localStorage.getItem('video-export-seeded')) return;
    localStorage.setItem('video-export-seeded', '1');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
    localStorage.setItem('vc_active_doc_id', JSON.stringify(entry.id));
    localStorage.setItem('vc_library', JSON.stringify([entry]));
  }, PROJECT);
  await page.goto('/?app=1');
  await enterEditorFromHome(page, PROJECT.name);
  await selectEditorMode(page, 'studio');
  await page.getByRole('tab', { name: 'Imagem', exact: true }).click();
  await page.locator('input[type="file"][accept="video/*"]').setInputFiles(VIDEO);
  await expect(page.locator('main [data-vc-card-surface="ve-1"] video')).toHaveCount(1);

  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: /baixar card 1/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^slide-01\.(mp4|webm)$/);
  if (process.env.VIDEO_EXPORT_DEBUG) await download.saveAs(process.env.VIDEO_EXPORT_DEBUG + '/' + download.suggestedFilename());
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const file = Buffer.concat(chunks);
  expect(file.length).toBeGreaterThan(2000);

  // Abre o arquivo baixado e olha um quadro: vídeo vermelho no fundo e texto
  // por cima (antes vinha só o vídeo, todo vermelho).
  const frame = await page.evaluate(async ({ b64, type }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const v = document.createElement('video');
    v.muted = true; v.src = URL.createObjectURL(new Blob([bytes], { type }));
    await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('vídeo ilegível')); });
    v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    await new Promise((r) => { v.onseeked = r; setTimeout(r, 1500); });
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let red = 0, ink = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 150 && d[i + 1] < 110 && d[i + 2] < 110) red++;
      if (Math.max(d[i], d[i + 1], d[i + 2]) < 70 || Math.min(d[i], d[i + 1], d[i + 2]) > 215) ink++;
    }
    return { w: c.width, h: c.height, red: red / (d.length / 4), ink };
  }, { b64: file.toString('base64'), type: download.suggestedFilename().endsWith('mp4') ? 'video/mp4' : 'video/webm' });
  expect(frame.w).toBeGreaterThanOrEqual(1000);
  expect(frame.h / frame.w).toBeCloseTo(1350 / 1080, 1);
  expect(frame.red, 'o vídeo aparece no fundo do card').toBeGreaterThan(0.2);
  expect(frame.ink, 'o texto (claro ou escuro) aparece por cima do vídeo').toBeGreaterThan(400);
});

const DECK = { id: 'video-export-deck', name: 'Apresentação com vídeo para exportar', doc: {
  fmt: 'apresentacao', productKind: 'apresentacao', creativePreset: 'apresentacao',
  slides: [{ id: 'vd-1', title: 'Slide com vídeo', subtitle: 'O vídeo fica só na metade direita.', layout: 'tl', align: 'left',
    presentationCompositionId: 'presentation_editorial:content', presentationQualityVersion: 1,
    canvas: { source: 'presentation-preset', applied: true, variant: 'classic', preserveZones: true, zones: {
      photo: { x: 50, y: 0, w: 50, h: 100 }, title: { x: 6, y: 25, w: 40, h: 20 }, subtitle: { x: 6, y: 50, w: 40, h: 20 },
    } } }],
} };

test('slide com vídeo na zona da foto sai com o vídeo só na zona', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 960 });
  await mockApi(page, { session: SESSAO_ATIVA });
  await page.addInitScript((entry) => {
    if (localStorage.getItem('video-export-deck-seeded')) return;
    localStorage.setItem('video-export-deck-seeded', '1');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
    localStorage.setItem('vc_active_doc_id', JSON.stringify(entry.id));
    localStorage.setItem('vc_library', JSON.stringify([entry]));
  }, DECK);
  await page.goto('/?app=1');
  await enterEditorFromHome(page, DECK.name);
  await selectEditorMode(page, 'studio');
  await page.getByRole('tab', { name: 'Imagem', exact: true }).click();
  await page.locator('input[type="file"][accept="video/*"]').setInputFiles(VIDEO);
  await expect(page.locator('main [data-vc-card-surface="vd-1"] video')).toHaveCount(1);

  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: /baixar (slide|card) 1/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/slide-01\.(mp4|webm)$/);
  if (process.env.VIDEO_EXPORT_DEBUG) await download.saveAs(process.env.VIDEO_EXPORT_DEBUG + '/deck-' + download.suggestedFilename());
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const file = Buffer.concat(chunks);
  const halves = await page.evaluate(async ({ b64, type }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const v = document.createElement('video');
    v.muted = true; v.src = URL.createObjectURL(new Blob([bytes], { type }));
    await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('vídeo ilegível')); });
    v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    await new Promise((r) => { v.onseeked = r; setTimeout(r, 1500); });
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0);
    const frac = (x0, x1) => {
      const d = ctx.getImageData(x0, 0, x1 - x0, c.height).data; let red = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 110 && d[i + 2] < 110) red++;
      return red / (d.length / 4);
    };
    return { w: c.width, h: c.height, left: frac(0, Math.round(c.width * 0.45)), right: frac(Math.round(c.width * 0.55), c.width) };
  }, { b64: file.toString('base64'), type: download.suggestedFilename().endsWith('mp4') ? 'video/mp4' : 'video/webm' });
  expect(halves.w / halves.h).toBeCloseTo(16 / 9, 1);
  expect(halves.right, 'vídeo ocupa a zona da foto').toBeGreaterThan(0.8);
  expect(halves.left, 'vídeo não vaza para a coluna do texto').toBeLessThan(0.05);
});

test('o vídeo exportado anda: dois quadros diferentes, não uma foto parada', async ({ page }) => {
  test.setTimeout(120_000);
  const project = { ...PROJECT, id: 'video-export-mov', name: 'Carrossel com vídeo em movimento' };
  await page.setViewportSize({ width: 1440, height: 960 });
  await mockApi(page, { session: SESSAO_ATIVA });
  await page.addInitScript((entry) => {
    if (localStorage.getItem('video-export-mov-seeded')) return;
    localStorage.setItem('video-export-mov-seeded', '1');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
    localStorage.setItem('vc_active_doc_id', JSON.stringify(entry.id));
    localStorage.setItem('vc_library', JSON.stringify([entry]));
  }, project);
  await page.goto('/?app=1');
  await enterEditorFromHome(page, project.name);
  await selectEditorMode(page, 'studio');
  await page.getByRole('tab', { name: 'Imagem', exact: true }).click();
  await page.locator('input[type="file"][accept="video/*"]').setInputFiles(path.resolve('tests/e2e/fixtures/video-movimento.webm'));
  await expect(page.locator('main [data-vc-card-surface="ve-1"] video')).toHaveCount(1);
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: /baixar card 1/i }).click();
  const download = await downloadPromise;
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const file = Buffer.concat(chunks);
  const diff = await page.evaluate(async ({ b64, type }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const v = document.createElement('video');
    v.muted = true; v.src = URL.createObjectURL(new Blob([bytes], { type }));
    await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('vídeo ilegível')); });
    const grab = async (t) => {
      v.currentTime = t;
      await new Promise((r) => { v.onseeked = r; setTimeout(r, 1500); });
      const c = document.createElement('canvas'); c.width = 270; c.height = Math.round(270 * v.videoHeight / v.videoWidth);
      const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0, c.width, c.height);
      return ctx.getImageData(0, 0, c.width, Math.round(c.height * 0.5)).data;
    };
    const a = await grab(0.2), b = await grab(1.1);
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) changed++;
    return changed / (a.length / 4);
  }, { b64: file.toString('base64'), type: download.suggestedFilename().endsWith('mp4') ? 'video/mp4' : 'video/webm' });
  expect(diff, 'parte de cima do card muda entre dois instantes').toBeGreaterThan(0.01);
});

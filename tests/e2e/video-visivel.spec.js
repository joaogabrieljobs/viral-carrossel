// Vídeo importado aparece no card (bug 02/12: "ao importar vídeo fica tela
// preta"). O <video> só era desenhado no layout sanduíche do estilo Cultura;
// em qualquer outro layout a importação apagava a foto e nada era desenhado.
import { test, expect } from '@playwright/test';
import path from 'node:path';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome, selectEditorMode } from './helpers/project-entry.js';

const VIDEO = path.resolve('tests/e2e/fixtures/video-vermelho.webm');

const PROJECTS = {
  carrossel: { id: 'video-carrossel', name: 'Carrossel com vídeo', doc: { fmt: 'carrossel', slides: [
    { id: 'vc-1', num: 1, title: 'Card com vídeo', subtitle: 'O vídeo ocupa o fundo.', layout: 'bl' },
  ] } },
  apresentacao: { id: 'video-apresentacao', name: 'Apresentação com vídeo', doc: {
    fmt: 'apresentacao', productKind: 'apresentacao', creativePreset: 'apresentacao',
    slides: [{ id: 'vp-1', title: 'Slide com vídeo', subtitle: 'O vídeo ocupa a zona da foto.', layout: 'tl', align: 'left',
      presentationCompositionId: 'presentation_editorial:content', presentationQualityVersion: 1,
      canvas: { source: 'presentation-preset', applied: true, variant: 'classic', preserveZones: true, zones: {
        photo: { x: 50, y: 0, w: 50, h: 100 }, title: { x: 6, y: 25, w: 40, h: 20 }, subtitle: { x: 6, y: 50, w: 40, h: 20 },
      } } }],
  } },
};

async function open(page, project) {
  await page.setViewportSize({ width: 1440, height: 960 });
  await mockApi(page, { session: SESSAO_ATIVA });
  await page.addInitScript((entry) => {
    if (localStorage.getItem('video-visivel-seeded')) return;
    localStorage.setItem('video-visivel-seeded', '1');
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
    localStorage.setItem('vc_active_doc_id', JSON.stringify(entry.id));
    localStorage.setItem('vc_library', JSON.stringify([entry]));
  }, project);
  await page.goto('/?app=1');
  await enterEditorFromHome(page, project.name);
  await expect(page.locator('#vc-cards-viewport')).toBeVisible();
  await selectEditorMode(page, 'studio');
}

async function importVideo(page) {
  await page.getByRole('tab', { name: 'Imagem', exact: true }).click();
  await page.locator('input[type="file"][accept="video/*"]').setInputFiles(VIDEO);
}

for (const kind of ['carrossel', 'apresentacao']) {
  test(`vídeo importado aparece no card (${kind})`, async ({ page }) => {
    const project = PROJECTS[kind];
    await open(page, project);
    await importVideo(page);
    const slideId = project.doc.slides[0].id;
    const card = page.locator(`main [data-vc-card-surface="${slideId}"]`);
    const video = card.locator('video');
    await expect(video).toHaveCount(1);
    // Decodifica quadros e ocupa área de verdade no card (não um ponto escondido).
    await expect.poll(() => video.evaluate(v => v.readyState)).toBeGreaterThanOrEqual(2);
    const [cardBox, videoBox] = [await card.boundingBox(), await video.boundingBox()];
    expect(videoBox.width * videoBox.height).toBeGreaterThan(cardBox.width * cardBox.height * 0.25);
    // O quadro é vermelho: o vídeo não está atrás de um fundo opaco.
    const center = { x: videoBox.x + videoBox.width * 0.75, y: videoBox.y + videoBox.height * 0.5 };
    const shot = await page.screenshot({ clip: { x: center.x - 2, y: center.y - 2, width: 4, height: 4 } });
    const pixel = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0); return [...ctx.getImageData(1, 1, 1, 1).data];
    }, shot.toString('base64'));
    expect(pixel[0]).toBeGreaterThan(150);
    expect(pixel[1]).toBeLessThan(110);
    expect(pixel[2]).toBeLessThan(110);
  });
}

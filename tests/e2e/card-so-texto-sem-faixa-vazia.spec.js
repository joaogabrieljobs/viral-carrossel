import { test, expect } from '@playwright/test';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome } from './helpers/project-entry.js';

// Aceite 16/12: estilo social com zona de foto em cima, projeto só de texto.
// O PNG não pode sair com a metade de cima vazia: o texto vai para o meio.
const brand = { bg: '#111114', titleColor: '#ffffff', subtitleColor: '#ffffff', textColor: '#dddddd',
  titleFont: 'Arial', subtitleFont: 'Arial', bodyFont: 'Arial', showHandle: false, showPageBadge: false, subtitleVisible: true };
const slide = { id: 'so-texto', num: 1, title: 'Moont: criar, organizar e aprimorar seus conteúdos',
  subtitle: 'No feed, cada card precisa dar vontade de ver o próximo.', layout: 'bl', align: 'left',
  photoRegion: 'full', textShadow: false, socialZoneAnchors: { title: 'end', subtitle: 'start' }, imageQuery: 'pessoa editando um carrossel',
  canvas: { source: 'social-preset', enabled: true, applied: true, variant: 'classic', zones: {
    photo: { x: 0, y: 0, w: 100, h: 72 },
    title: { x: 6, y: 40, w: 88, h: 30 },
    subtitle: { x: 6, y: 71, w: 88, h: 18 },
  } } };

test('card só de texto: PNG sem a faixa da foto vazia', async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) || !/^https?:$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await mockApi(page, { session: SESSAO_ATIVA });
  await page.addInitScript(({ slide, brand }) => {
    if (localStorage.getItem('vc_library')) return;
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_active_doc_id', JSON.stringify('so-texto'));
    localStorage.setItem('vc_library', JSON.stringify([{ id: 'so-texto', name: 'Só texto', doc: {
      fmt: 'carrossel', productKind: 'carrossel', creativePreset: 'livre', brand, slides: [slide] } }]));
  }, { slide, brand });
  await page.goto('/?app=1');
  await expect(page.locator('[data-vc-tour="account-home"]')).toBeVisible({ timeout: 30_000 });
  await enterEditorFromHome(page);
  const card = page.locator('main [data-vc-card-surface]').first();
  await expect(card).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /baixar card 1/i }).click(),
  ]);
  const path = info.outputPath('exportado.png');
  await download.saveAs(path);
  // Linhas com tinta clara (texto branco sobre fundo escuro): o bloco precisa
  // começar acima de 45% da altura.
  const firstInkRow = await page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    let first = -1, last = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x += 2) {
      const i = (y * c.width + x) * 4; if (data[i] > 200 && data[i + 1] > 200 && data[i + 2] > 200) { if (first < 0) first = y; last = y; break; }
    }
    return [first / c.height, last / c.height];
  }, `data:image/png;base64,${(await import('node:fs')).readFileSync(path).toString('base64')}`);
  const [topo, base] = firstInkRow;
  console.log(`TEXTO DE ${(topo * 100).toFixed(1)}% A ${(base * 100).toFixed(1)}%`);
  // Bloco no meio: margem de cima e de baixo parecidas.
  expect(Math.abs(topo - (1 - base))).toBeLessThan(0.06);
});

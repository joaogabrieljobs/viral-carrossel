import { enterEditorFromHome } from './helpers/project-entry.js';
import { test, expect } from '@playwright/test';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';

// 03/12: "Trocar logo nas mesmas posições" troca só o arquivo, em todos os cards.
test('trocar logo nas mesmas posições mantém posição, tamanho, opacidade e oculto de cada card', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) || !/^https?:$/.test(url.protocol)
      ? route.continue() : route.abort('blockedbyclient');
  });
  await mockApi(page, { session: SESSAO_ATIVA, extra: {
    '/api/library-sync': route => route.fulfill({ status: 503, json: { error: 'E2E: nuvem offline.' } }),
  } });
  await page.addInitScript(({ owner }) => {
    if (localStorage.getItem('vc_library')) return;
    const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 120;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(80, 20, 560, 80);
    const old = canvas.toDataURL('image/png');
    const brand = { id: 'b1', name: 'Marca de teste', logo: old, bg: '#101010', logoPosition: 'tr', logoSize: 260, logoOpacity: 90, showHandle: false };
    const slides = [
      { id: 's1', title: 'Card com logo própria', logoImage: old, logoPosition: 'bl', logoSize: 300, logoOpacity: 70, logoSizeChosen: true },
      { id: 's2', title: 'Card com logo oculta', logoImage: old, logoHidden: true, logoPosition: 'tl' },
      { id: 's3', title: 'Card que segue a marca' },
    ];
    localStorage.setItem('vc_library', JSON.stringify([{ id: 'troca', name: 'Troca de logo', updatedAt: 1000,
      doc: { fmt: 'feed', brand, slides, styleKit: { refImages: [] } } }]));
    localStorage.setItem('vc_brands', JSON.stringify([brand]));
    localStorage.setItem('vc_active_doc_id', JSON.stringify('troca'));
    localStorage.setItem('vc_active_brand_id', JSON.stringify('b1'));
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
    localStorage.setItem('vc_data_owner', JSON.stringify(owner));
  }, { owner: `email:${SESSAO_ATIVA.email}` });
  await page.goto('/?app=1');
  await enterEditorFromHome(page);
  await page.getByRole('tab', { name: /^Marca$/ }).first().click();
  await page.getByText('Logo nos cards', { exact: true }).click();
  await expect(page.locator('[data-vc-logo-swap]')).toBeVisible();
  const source = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 120;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#12bfcf'; ctx.fillRect(80, 20, 560, 80);
    return canvas.toDataURL('image/png');
  });
  await page.getByLabel('Arquivo da logo nova para trocar em todos os cards', { exact: true }).setInputFiles({
    name: 'logo-nova.png', mimeType: 'image/png', buffer: Buffer.from(source.split(',')[1], 'base64'),
  });
  const saved = () => page.evaluate(() => {
    const doc = JSON.parse(localStorage.getItem('vc_library') || '[]').find(entry => entry.id === 'troca')?.doc;
    const brand = JSON.parse(localStorage.getItem('vc_brands') || '[]')[0];
    return { slides: doc?.slides?.map(({ id, logoImageId, logoPosition, logoSize, logoOpacity, logoHidden }) => ({ id, logoImageId, logoPosition, logoSize, logoOpacity, logoHidden })),
      brand: { logoImageId: brand?.logoImageId, logoPosition: brand?.logoPosition, logoSize: brand?.logoSize, logoOpacity: brand?.logoOpacity } };
  });
  await expect.poll(async () => (await saved()).brand.logoImageId).toMatch(/^img_/);
  const after = await saved();
  const id = after.brand.logoImageId;
  expect(after.brand).toEqual({ logoImageId: id, logoPosition: 'tr', logoSize: 260, logoOpacity: 90 });
  // Com a nuvem desligada neste teste, a gravação local passa pela tentativa
  // na conta antes; no CI isso levou mais que os 5 s padrão (04/12).
  await expect.poll(async () => (await saved()).slides, { timeout: 20_000 }).toEqual([
    { id: 's1', logoImageId: id, logoPosition: 'bl', logoSize: 300, logoOpacity: 70 },
    { id: 's2', logoImageId: id, logoPosition: 'tl', logoHidden: true },
    { id: 's3' },
  ]);
  // O card aberto mostra a logo nova, no canto que já tinha.
  const logo = page.locator('main [data-vc-card-surface="s1"] img[data-vc-brand-logo]').first();
  await expect(logo).toBeAttached();
  await expect.poll(() => logo.evaluate(async img => {
    await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    return [...ctx.getImageData(360, 60, 1, 1).data];
  })).toEqual([18, 191, 207, 255]);
  expect(errors).toEqual([]);
});

// Celular em pé: o painel do botão "Formato" precisa aparecer e receber o toque
// de verdade. O teste antigo usa click() do Playwright, que rola o cabeçalho
// (overflow hidden) até a opção e por isso passava com o painel cortado.
import { test, expect } from '@playwright/test';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome, selectEditorMode } from './helpers/project-entry.js';

const semear = (page, fmt) => page.addInitScript((formato) => {
  if (localStorage.getItem('vc_library') !== null) return;
  localStorage.setItem('vc_library', JSON.stringify([{
    id: 'formato-toque', name: 'Projeto do formato', updatedAt: Date.now(),
    doc: {
      fmt: formato,
      ...(formato === 'apresentacao' ? { productKind: 'apresentacao' } : {}),
      slides: [1, 2, 3].map((n) => ({ id: `ft-${n}`, num: n, title: `Título ${n}`, subtitle: 'Texto de apoio.', layout: 'mc', align: 'center', textShadow: false })),
    },
  }]));
  localStorage.setItem('vc_active_doc_id', JSON.stringify('formato-toque'));
}, fmt);

test.use({ isMobile: true, hasTouch: true });

async function abrirEditor(page, { width = 390, fmt = 'stories', mode = 'studio' } = {}) {
  await page.setViewportSize({ width, height: 844 });
  await mockApi(page, { session: SESSAO_ATIVA, extra: {
    '/api/library-sync': (route) => route.fulfill({ json: { ok: true, empty: true, manifest: null, meta: null } }),
  } });
  await semear(page, fmt);
  await page.goto('/?app=1');
  await enterEditorFromHome(page);
  await expect(page.locator('[data-canvas-active="true"]')).toBeVisible();
  if (mode !== 'criador') await selectEditorMode(page, mode);
  for (const fechar of await page.getByRole('button', { name: 'Fechar notificação' }).all()) await fechar.click().catch(() => {});
}

test('teclado: Tab sai do botão Formato direto para a primeira opção, Escape fecha', async ({ page }) => {
  await abrirEditor(page);
  const gatilho = page.locator('[data-vc-format-trigger]:visible').first();
  await gatilho.focus();
  await page.keyboard.press('Enter');
  const opcoes = page.getByRole('group', { name: 'Formato do card (exportação)' });
  await expect(opcoes).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('Feed 4:5');
  await page.keyboard.press('Escape');
  await expect(opcoes).toHaveCount(0);
});

test('gaveta aberta: o painel some junto com o cabeçalho', async ({ page }) => {
  await abrirEditor(page);
  await page.locator('[data-vc-format-trigger]:visible').first().tap();
  const opcoes = page.getByRole('group', { name: 'Formato do card (exportação)' });
  await expect(opcoes).toBeVisible();
  await page.getByRole('navigation', { name: 'Abas do editor' }).getByRole('button', { name: 'Abrir aba Marca' }).tap();
  await expect(opcoes).toBeHidden();
});

for (const width of [375, 390, 430]) {
  for (const [fmt, mode] of [['stories', 'studio'], ['apresentacao', 'studio'], ['carrossel', 'criador']]) {
    test(`${width} px, ${fmt}, ${mode}: as quatro opções do Formato ficam visíveis e recebem o toque`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await mockApi(page, { session: SESSAO_ATIVA, extra: {
        '/api/library-sync': (route) => route.fulfill({ json: { ok: true, empty: true, manifest: null, meta: null } }),
      } });
      await semear(page, fmt);
      await page.goto('/?app=1');
      await enterEditorFromHome(page);
      await expect(page.locator('[data-canvas-active="true"]')).toBeVisible();
      if (mode !== 'criador') await selectEditorMode(page, mode);
      for (const fechar of await page.getByRole('button', { name: 'Fechar notificação' }).all()) await fechar.click().catch(() => {});

      const gatilho = page.locator('[data-vc-format-trigger]:visible').first();
      await gatilho.tap();
      const opcoes = page.getByRole('group', { name: 'Formato do card (exportação)' });
      await expect(opcoes).toBeVisible();
      // Sem rolar nada: o ponto central de cada opção tem de pertencer à própria opção.
      const alvo = await opcoes.getByRole('button').evaluateAll((bs) => bs.map((b) => {
        const c = b.getBoundingClientRect();
        const x = c.left + c.width / 2; const y = c.top + c.height / 2;
        const el = document.elementFromPoint(x, y);
        return { nome: b.getAttribute('aria-label'), x, y, recebe: !!el && (el === b || b.contains(el)), dentroDaTela: c.top >= 0 && c.bottom <= window.innerHeight && c.left >= 0 && c.right <= window.innerWidth };
      }));
      expect(alvo.map((a) => a.nome)).toEqual(['Feed 4:5', 'Quadrado', 'Stories', 'Apresentação 16:9']);
      for (const a of alvo) {
        expect(a.dentroDaTela, `${a.nome} dentro da tela`).toBe(true);
        expect(a.recebe, `${a.nome} recebe o toque`).toBe(true);
      }
      // Toque de dedo na coordenada (não o click() que rola o contêiner).
      const quadrado = alvo.find((a) => a.nome === 'Quadrado');
      await page.touchscreen.tap(quadrado.x, quadrado.y);
      await expect(gatilho).toContainText('1:1');
      await expect(opcoes).toHaveCount(0);
    });
  }
}

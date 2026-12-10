// Editor no celular (João, 10/12/2026): os atalhos que ficavam dentro de
// "Mais" ganham uma linha própria na barra inferior. Em cima, Início · Marca ·
// Visual · Layout; embaixo, Narrativa · Texto · Imagem e Exportar. Abaixo do
// card, setas e contador juntos, zoom ao lado, e as seis ferramentas com rótulo.
// Spec: docs/product/navegacao-mobile.md.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome, selectEditorMode, chooseFormat } from './helpers/project-entry.js';

const fx = JSON.parse(readFileSync(new URL('../fixtures/apoteose10-slide9.json', import.meta.url), 'utf8'));

const semear = (page, fmt) => page.addInitScript((formato) => {
  if (localStorage.getItem('vc_library') !== null) return;
  localStorage.setItem('vc_library', JSON.stringify([{
    id: 'atalhos', name: 'Projeto dos atalhos', updatedAt: Date.now(),
    doc: {
      fmt: formato,
      ...(formato === 'apresentacao' ? { productKind: 'apresentacao' } : {}),
      slides: [1, 2, 3].map((n) => ({
        id: `at-${n}`, num: n, title: `Título ${n}`, subtitle: 'Texto de apoio.', layout: 'mc', align: 'center', textShadow: false,
      })),
    },
  }]));
  localStorage.setItem('vc_active_doc_id', JSON.stringify('atalhos'));
}, fmt);

async function abrir(page, { width = 390, fmt = 'apresentacao', mode = 'studio' } = {}) {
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

const barra = (page) => page.getByRole('navigation', { name: 'Abas do editor' });
const rotulos = (locator) => locator.getByRole('button', { name: /^Abrir aba / }).allTextContents();

test.use({ isMobile: true, hasTouch: true });

test.describe('Atalhos do editor no celular', () => {
  for (const width of [375, 390, 430]) {
    for (const fmt of ['apresentacao', 'carrossel']) {
      test(`${width} px, ${fmt}: duas linhas, sem "Mais", nada coberto pela barra e sem rolagem lateral`, async ({ page }) => {
        await abrir(page, { width, fmt });
        const nav = barra(page);
        const atalhos = nav.locator('[data-vc-mobile-shortcuts]');
        expect(await rotulos(atalhos)).toEqual(['Início', 'Marca', 'Visual', 'Layout']);
        expect(await rotulos(nav)).toEqual(['Início', 'Marca', 'Visual', 'Layout', 'Narrativa', 'Texto', 'Imagem']);
        await expect(nav.getByRole('button', { name: 'Abrir aba Mais' })).toHaveCount(0);
        await expect(nav.getByRole('button', { name: 'Opções de download' })).toBeVisible();

        // Os quatro atalhos dividem a linha em partes iguais e têm alvo de toque.
        const caixas = await Promise.all((await atalhos.getByRole('button').all()).map((b) => b.boundingBox()));
        for (const caixa of caixas) {
          expect(caixa.height).toBeGreaterThanOrEqual(44);
          expect(Math.abs(caixa.width - caixas[0].width)).toBeLessThanOrEqual(1);
        }

        // A barra não cobre o card nem a linha de setas e zoom.
        const topoBarra = (await nav.boundingBox()).y;
        const card = await page.locator('main [data-canvas-active="true"] [data-vc-card-surface]').first().boundingBox();
        const linha = await page.locator('[data-vc-mobile-card-nav]').boundingBox();
        expect(card.y + card.height).toBeLessThanOrEqual(topoBarra);
        expect(linha.y + linha.height).toBeLessThanOrEqual(topoBarra);

        // O resto (ferramentas, Gerar imagem, Direção) é alcançável rolando o quadro.
        const quadro = page.locator('#vc-cards-viewport');
        await quadro.evaluate((el) => { el.scrollTop = el.scrollHeight; });
        const ferramentas = await page.locator('[data-vc-mobile-card-tools]').boundingBox();
        expect(ferramentas.y + ferramentas.height).toBeLessThanOrEqual((await nav.boundingBox()).y);

        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      });
    }
  }

  test('cada atalho abre, num toque, o mesmo painel que a aba abria; fechar volta ao mesmo card', async ({ page }) => {
    await abrir(page);
    await page.getByRole('button', { name: 'Próximo slide' }).click();
    await expect(page.locator('[data-vc-mobile-counter]')).toHaveText('02 / 03');
    for (const rotulo of ['Início', 'Marca', 'Visual', 'Layout', 'Narrativa', 'Texto', 'Imagem']) {
      await page.getByRole('button', { name: `Abrir aba ${rotulo}`, exact: true }).click();
      await expect(page.getByRole('tab', { name: rotulo, exact: true })).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('Escape');
      await expect(barra(page)).toBeVisible();
      await expect(page.locator('[data-vc-mobile-counter]')).toHaveText('02 / 03');
    }
  });

  test('Início abre o painel de projetos da marca, com o seletor e "Gerenciar"', async ({ page }) => {
    await abrir(page);
    await page.getByRole('button', { name: 'Abrir aba Início', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Gerenciar marcas', exact: true })).toBeVisible();
    await expect(page.getByText('Abra um projeto desta marca, ou crie outro.')).toBeVisible();
  });

  test('Controle profissional mostra só os atalhos do modo (sem Layout); Criar rápido segue com Início e Ajustes', async ({ page }) => {
    await abrir(page, { mode: 'diretor' });
    expect(await rotulos(barra(page).locator('[data-vc-mobile-shortcuts]'))).toEqual(['Início', 'Marca', 'Visual']);
    await selectEditorMode(page, 'criador');
    expect(await rotulos(barra(page))).toEqual(['Início', 'Ajustes']);
    await expect(barra(page).locator('[data-vc-mobile-shortcuts]')).toHaveCount(0);
  });

  test('setas e contador juntos, zoom ao lado fora da arte, ferramentas com rótulo e estado real', async ({ page }) => {
    await abrir(page);
    const linha = page.locator('[data-vc-mobile-card-nav]');
    await expect(linha.locator('[data-vc-mobile-counter]')).toHaveText('01 / 03');
    await linha.getByRole('button', { name: 'Próximo slide' }).click();
    await expect(linha.locator('[data-vc-mobile-counter]')).toHaveText('02 / 03');
    await linha.getByRole('button', { name: 'Slide anterior' }).click();
    await expect(linha.locator('[data-vc-mobile-counter]')).toHaveText('01 / 03');

    // O zoom é o mesmo da pinça: o indicador "Ajustar" aparece fora de 100%.
    const zoom = linha.getByRole('group', { name: 'Zoom do card' });
    const card = page.locator('main [data-canvas-active="true"] [data-vc-card-surface]').first();
    const zoomBox = await zoom.boundingBox();
    const cardBox = await card.boundingBox();
    expect(zoomBox.y).toBeGreaterThanOrEqual(cardBox.y + cardBox.height);
    await expect(zoom).toContainText('100%');
    await zoom.getByRole('button', { name: 'Aumentar zoom do card' }).click();
    await expect(zoom).toContainText('110%');
    await expect(page.getByLabel('Zoom da área de trabalho')).toHaveText('110%');
    await page.getByRole('button', { name: 'Ajustar card à tela' }).click();
    await expect(zoom).toContainText('100%');

    const ferramentas = page.locator('[data-vc-mobile-card-tools]');
    await expect(ferramentas).toContainText('Ampliar');
    await expect(ferramentas).toContainText('Notas');
    await expect(ferramentas).toContainText('Excluir');
    await expect(ferramentas).toContainText('Baixar');
    await expect(ferramentas).toContainText('Grade');
    await expect(ferramentas).toContainText('Celular');
    const grade = ferramentas.getByRole('button', { name: 'Mostrar grade' });
    await grade.click();
    await expect(ferramentas.getByRole('button', { name: 'Esconder grade' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('formato compacto mostra a proporção ativa e troca entre as quatro', async ({ page }) => {
    await abrir(page, { fmt: 'carrossel' });
    const gatilho = page.locator('[data-vc-format-trigger]');
    await expect(gatilho).toContainText('4:5');
    await gatilho.click();
    const opcoes = page.getByRole('group', { name: 'Formato do card (exportação)' });
    expect(await opcoes.getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label'))))
      .toEqual(['Feed 4:5', 'Quadrado', 'Stories', 'Apresentação 16:9']);
    await opcoes.getByRole('button', { name: 'Quadrado', exact: true }).click();
    await expect(gatilho).toContainText('1:1');
    await chooseFormat(page, 'Stories');
    await expect(gatilho).toContainText('9:16');
    const card = await page.locator('main [data-canvas-active="true"] [data-vc-card-surface]').first().boundingBox();
    expect(card.height / card.width).toBeGreaterThan(1.7);
    expect(card.y + card.height).toBeLessThanOrEqual((await barra(page).boundingBox()).y);
  });

  test('desfazer e refazer seguem na fila de páginas com o estado certo', async ({ page }) => {
    await abrir(page);
    const historico = page.getByRole('group', { name: 'Histórico de alterações' }).first();
    await expect(historico.getByRole('button', { name: 'Desfazer', exact: true })).toBeDisabled();
    await expect(historico.getByRole('button', { name: 'Refazer', exact: true })).toBeDisabled();
    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('[data-vc-mobile-card-tools]').getByRole('button', { name: /Excluir/ }).click();
    await expect(page.locator('[data-vc-mobile-counter]')).toHaveText('01 / 02');
    await historico.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(page.locator('[data-vc-mobile-counter]')).toHaveText(/\/ 03$/);
    await expect(historico.getByRole('button', { name: 'Refazer', exact: true })).toBeEnabled();
  });

  test('aviso (toast) fica acima da barra de duas linhas', async ({ page }) => {
    await abrir(page);
    const nav = await barra(page).boundingBox();
    // A barra publica a própria altura; a pilha de avisos usa esse valor.
    const reserva = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--vc-mobile-bar-h'));
    expect(parseFloat(reserva)).toBeGreaterThanOrEqual(nav.height);
  });

  test('"Foto inteira" e "Preencher" só aparecem com a foto selecionada, sobre o card, fora da linha de atalhos', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApi(page, { session: SESSAO_ATIVA, extra: {
      '/api/library-sync': (route) => route.fulfill({ json: { ok: true, empty: true, manifest: null, meta: null } }),
    } });
    // Mesmo card com zona de foto do teste de toque na moldura.
    await page.addInitScript((fixture) => {
      if (localStorage.getItem('vc_library') !== null) return;
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><rect width="1080" height="1920" fill="#2ab5d7"/></svg>';
      localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
      localStorage.setItem('vc_active_doc_id', JSON.stringify('foto'));
      localStorage.setItem('vc_library', JSON.stringify([{ id: 'foto', name: 'Foto', updatedAt: Date.now(), doc: {
        fmt: 'stories', creativePreset: 'apresentacao', productKind: 'apresentacao', visualPreset: 'presentation_free', mode: 'editorial',
        brand: fixture.brand,
        slides: [{ ...fixture.slide, bgImage: `data:image/svg+xml;base64,${btoa(svg)}` }, { ...fixture.slide, id: 'outro', title: 'Outro card' }],
        formatViews: { stories: { brand: {}, slides: { [fixture.slide.id]: fixture.stories, outro: fixture.stories } }, apresentacao: { brand: {} } },
      } }]));
    }, fx);
    await page.goto('/?app=1');
    await enterEditorFromHome(page);
    const card = page.locator(`main [data-vc-card-surface="${fx.slide.id}"]`).first();
    await expect(card).toBeVisible();
    for (const fechar of await page.getByRole('button', { name: 'Fechar notificação' }).all()) await fechar.click().catch(() => {});
    const encaixe = page.getByRole('group', { name: 'Encaixe da foto na moldura' });
    await expect(encaixe).toHaveCount(0);
    const b = await card.boundingBox();
    const cdp = await context.newCDPSession(page);
    const tap = async (x, y) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await tap(b.x + b.width / 2, b.y + b.height * 0.45);
    await expect(encaixe).toBeVisible();
    await expect(encaixe.getByRole('button', { name: 'Foto inteira', exact: true })).toBeVisible();
    await expect(encaixe.getByRole('button', { name: 'Preencher', exact: true })).toBeVisible();
    // Sobre o card, não na barra inferior.
    const e = await encaixe.boundingBox();
    expect(e.y).toBeGreaterThanOrEqual(b.y);
    expect(e.y + e.height).toBeLessThanOrEqual(b.y + b.height);
    await expect(barra(page).getByRole('button', { name: 'Foto inteira' })).toHaveCount(0);
    expect(await rotulos(barra(page).locator('[data-vc-mobile-shortcuts]'))).toEqual(['Início', 'Marca', 'Visual', 'Layout']);
    // A seleção é limpa ao trocar de card; os dois botões somem e não voltam
    // sozinhos ao retornar.
    await page.getByRole('button', { name: 'Próximo slide' }).click();
    await expect(encaixe).toHaveCount(0);
    await page.getByRole('button', { name: 'Slide anterior' }).click();
    await expect(card).toBeVisible();
    await expect(encaixe).toHaveCount(0);
  });
});

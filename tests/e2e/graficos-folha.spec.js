// Gráficos nativos, Task 6: folha de conferência visual. Para as 10 famílias,
// barras, linha, rosca e o caso R$, R$ e % (40 quadros) em 1920 × 1080, mais
// as páginas do PDF da família Executiva rasterizadas ao lado da tela.
// Gera arquivos em test-results/graficos-nativos/ para abrir em tamanho real.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome } from './helpers/project-entry.js';

const OUT = 'test-results/graficos-nativos';
const FAMILIES = ['editorial', 'executive', 'swiss', 'cinematic', 'luxury', 'typographic', 'cultural', 'technical', 'photo', 'modular'];
const CASES = [
  ['Receita em três anos', { type: 'comparison', headers: ['Ano', 'Receita'], rows: [['2023', 'R$ 400 mil'], ['2024', 'R$ 800 mil'], ['2025', 'R$ 1,2 mi']], chart: 'bar' }],
  ['Clientes por mês', { type: 'comparison', headers: ['Mês', 'Clientes'], rows: [['Jan', '120'], ['Fev', '180'], ['Mar', '260'], ['Abr', '340'], ['Mai', '410']], chart: 'line' }],
  ['De onde vêm os clientes', { type: 'comparison', headers: ['Canal', 'Parte'], rows: [['Indicação', '50%'], ['Busca', '30%'], ['Eventos', '20%']], chart: 'donut' }],
  ['Receita, custo e margem', { type: 'comparison', headers: ['Ano', 'Receita', 'Custo', 'Margem'], rows: [['2024', 'R$ 1 mi', 'R$ 700 mil', '30%'], ['Assinaturas corporativas anuais', 'R$ 2 mi', 'R$ 1,1 mi', '45%']], chart: 'bar' }],
];
const read = async (download) => {
  const chunks = []; for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  return Buffer.concat(chunks);
};

test('folha de conferência dos gráficos nas 10 famílias', async ({ page }) => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  await page.setViewportSize({ width: 2560, height: 1540 });
  await mockApi(page, { session: SESSAO_ATIVA });
  const slides = FAMILIES.flatMap(family => CASES.map(([title, block], i) => ({ id: `${family}-${i + 1}`, title, subtitle: '', bodyAfterImage: '', layout: 'tl', align: 'left', elementsUnlocked: true,
    titleSize: 42, subSize: 68, titleCase: 'normal', presentationCompositionId: 'presentation_data', presentationComposition: 'data', presentationArtDirectionVersion: 2, presentationDesignFamily: family,
    presentationQualityVersion: 1, presentationSuppressPhoto: true, presentationBlocks: [block],
    canvas: { source: 'presentation-preset', applied: true, variant: 'classic', preserveZones: true, zones: {
      photo: { x: 96, y: 94, w: 1, h: 1 }, title: { x: 6, y: 10, w: 88, h: 14 }, subtitle: { x: 6, y: 26, w: 88, h: 6 }, evidence: { x: 6, y: 36, w: 88, h: 56 },
    } } })));
  await page.addInitScript((seedSlides) => {
    if (localStorage.getItem('graficos-folha')) return;
    localStorage.setItem('graficos-folha', '1');
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
    localStorage.setItem('vc_shell_view', JSON.stringify('project'));
    localStorage.setItem('vc_active_doc_id', JSON.stringify('folha'));
    localStorage.setItem('vc_library', JSON.stringify([{ id: 'folha', name: 'Folha de gráficos', doc: {
      fmt: 'apresentacao', productKind: 'apresentacao', creativePreset: 'apresentacao',
      brand: { bg: '#F7F3EA', titleColor: '#1A1712', subtitleColor: '#1A1712', textColor: '#1A1712', accent: '#B4235A',
        titleFont: 'Arial', subtitleFont: 'Arial', bodyFont: 'Arial', subtitleCase: 'normal', showHandle: false, showPageBadge: false },
      slides: seedSlides,
    } }]));
  }, slides);
  await page.goto('/?app=1');
  await enterEditorFromHome(page);
  const cards = page.locator('main [data-vc-card-surface]');
  await expect(cards).toHaveCount(slides.length);
  await page.getByLabel('Ir para o card', { exact: true }).selectOption('0');
  await cards.first().scrollIntoViewIfNeeded();
  const width = await cards.first().evaluate(node => node.getBoundingClientRect().width);
  const viewport = page.locator('#vc-cards-viewport');
  const bounds = await viewport.boundingBox();
  await viewport.dispatchEvent('wheel', { ctrlKey: true, deltaY: -Math.log(1920 / width) / 0.008, clientX: bounds.x + 200, clientY: bounds.y + 200 });
  await expect.poll(() => cards.first().evaluate(node => Math.round(node.getBoundingClientRect().width))).toBe(1920);
  await page.evaluate(() => document.fonts.ready);
  const notices = page.getByRole('button', { name: 'Fechar notificação', exact: true });
  for (const [index, slide] of slides.entries()) {
    await page.getByLabel('Ir para o card', { exact: true }).selectOption(String(index));
    await cards.nth(index).scrollIntoViewIfNeeded();
    while (await notices.count()) await notices.first().click();
    await page.mouse.move(5, 5);
    await page.waitForTimeout(150);
    // Nenhum texto do gráfico fora da área do quadro.
    const outside = await cards.nth(index).evaluate((card) => {
      const zone = card.querySelector('[data-vc-quality-zone="evidence"]')?.getBoundingClientRect();
      if (!zone) return ['sem quadro'];
      return [...card.querySelectorAll('[data-vc-chart] [data-vc-evidence-cell]')].filter((cell) => {
        const r = cell.getBoundingClientRect();
        return r.left < zone.left - 1 || r.right > zone.right + 1 || r.top < zone.top - 1 || r.bottom > zone.bottom + 1;
      }).map(cell => cell.textContent);
    });
    expect(outside, slide.id).toEqual([]);
    await cards.nth(index).screenshot({ path: `${OUT}/${slide.id}.png` });
  }

  // PDF: páginas da família Executiva (5 a 8) rasterizadas ao lado da tela.
  if (!existsSync('/opt/homebrew/bin/pdftoppm')) return;
  await page.setViewportSize({ width: 1600, height: 1100 });
  const options = page.getByRole('button', { name: 'Opções de download', exact: true });
  await options.click();
  const [pdf] = await Promise.all([page.waitForEvent('download', { timeout: 240_000 }), page.getByRole('menuitem', { name: 'Apresentação em PDF', exact: true }).click()]);
  const file = `${OUT}/folha.pdf`;
  writeFileSync(file, await read(pdf));
  execFileSync('/opt/homebrew/bin/pdftoppm', ['-png', '-r', '72', '-f', '5', '-l', '8', file, `${OUT}/pdf-executive`]);
});

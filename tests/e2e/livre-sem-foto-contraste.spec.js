// Revisão de tela 21/12/2026, item 1: "Criar o texto primeiro" no visual Livre
// deixava título e apoio brancos no fundo creme, no editor e no PNG.
// Renderer e exportação reais; nenhuma IA é chamada.
import fs from 'node:fs';
import JSZip from 'jszip';
import { test, expect } from '@playwright/test';
import { applyFreeSocialDesign } from '../../src/utils/social-free-design.js';
import { wcagContrast } from '../../src/utils/wcag.js';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome } from './helpers/project-entry.js';

test.use({ viewport: { width: 1600, height: 1000 } });
const BG = '#F5EFE6';
const DECK = {
  palette: { bg: BG, surface: '#EAE3D7', ink: '#1B1916', muted: '#5C554D', accent: '#A8321E', accent2: '#1B1916', inverse: '#1B1916', inverseInk: BG },
  fonts: { display: 'Fraunces', text: 'Inter' },
};
const BRAND = { bg: BG, titleColor: '#1B1916', subtitleColor: '#1B1916', textColor: '#1B1916', accent: '#A8321E',
  titleFont: 'Arial', subtitleFont: 'Arial', bodyFont: 'Arial', subtitleCase: 'normal', showHandle: false, showPageBadge: false };
const FAMILIES = ['editorial', 'revista', 'cinema', 'documental', 'poster', 'swiss'];
const TITLES = ['O pão que acorda o bairro', 'Tudo começa às três da manhã', 'Fermentar é esperar', 'A primeira fornada', 'Quem compra volta', 'Encomende seu pão pelo WhatsApp'];

function project() {
  const cards = TITLES.map((title, i) => ({ id: `padaria-${i + 1}`, title, subtitle: 'Fermentação natural, farinha local e **tempo** de forno.',
    bodyAfterImage: '', caption: '', eyebrow: i ? 'A PADARIA' : '', imageQuery: 'baker hands shaping dough, warm light' }));
  const plan = { deckDesign: DECK, cards: cards.map((_, index) => ({ index, eyebrow: index ? 'A PADARIA' : '',
    design: { family: FAMILIES[index], ground: 'photo', photo: 'full', block: 'none' } })) };
  const slides = applyFreeSocialDesign(cards, { preset: 'social_free', brand: BRAND, formato: 'carrossel', plan });
  return { id: 'padaria-texto-primeiro', name: 'Padaria', doc: { fmt: 'carrossel', productKind: 'carrossel', creativePreset: 'livre',
    visualPreset: 'social_free', slideTextDensity: '1_5', brand: BRAND, caption: '', captionScope: 'publication', slides } };
}

async function openCarousel(page, project) {
  await mockApi(page, { session: SESSAO_ATIVA });
  await page.addInitScript(project => {
    if (localStorage.getItem('vc_library')) return;
    localStorage.setItem('vc_library', JSON.stringify([project]));
    localStorage.setItem('vc_active_doc_id', JSON.stringify(project.id));
    localStorage.setItem('vc_app_mode', JSON.stringify('studio'));
  }, project);
  await page.goto('/?app=1');
  await expect(page.locator('[data-vc-tour="account-home"]')).toBeVisible({ timeout: 30_000 });
  await enterEditorFromHome(page);
  const cards = page.locator('main [data-vc-card-surface]');
  await expect(cards).toHaveCount(project.doc.slides.length);
  await page.evaluate(() => document.fonts.ready);
  return cards;
}

test('texto primeiro no Livre: título e apoio leem no editor e no PNG', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const doc = project();
  const cards = await openCarousel(page, doc);
  for (let i = 0; i < TITLES.length; i += 1) {
    const inks = await cards.nth(i).evaluate(root => [...root.querySelectorAll('*')]
      .filter(el => !el.closest('button, [data-vc-photo-placeholder], [role="toolbar"], [role="group"]')
        && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
      .map(el => ({ text: el.textContent.trim().slice(0, 30), color: getComputedStyle(el).color })));
    expect(inks.map(x => x.text).join(' ')).toContain(TITLES[i].slice(0, 8));
    for (const { text, color } of inks) {
      const hex = '#' + color.match(/\d+/g).slice(0, 3).map(n => Number(n).toString(16).padStart(2, '0')).join('');
      expect(wcagContrast(hex, doc.doc.slides[i].customBg), `card ${i + 1} · ${text}: ${hex}`).toBeGreaterThanOrEqual(4.5);
    }
    await cards.nth(i).screenshot({ path: testInfo.outputPath(`editor-${i + 1}.png`) });
  }

  await page.getByRole('button', { name: 'Opções de download', exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Todos os .* cards/ }).click()]);
  const chunks = []; for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const zip = await JSZip.loadAsync(Buffer.concat(chunks));
  const pngs = Object.keys(zip.files).filter(file => file.endsWith('.png')).sort();
  expect(pngs).toHaveLength(TITLES.length);
  for (const [i, name] of pngs.entries()) {
    const png = await zip.file(name).async('nodebuffer');
    fs.writeFileSync(testInfo.outputPath(`png-${i + 1}.png`), png);
    const zone = doc.doc.slides[i].canvas.zones.title;
    // Dentro da zona do título tem de haver traço escuro sobre o creme.
    const dark = await page.evaluate(async ({ src, zone }) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(zone.x / 100 * c.width, zone.y / 100 * c.height, zone.w / 100 * c.width, zone.h / 100 * c.height).data;
      let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] < 240) n += 1;
      return n / (d.length / 4);
    }, { src: `data:image/png;base64,${png.toString('base64')}`, zone });
    expect(dark, `PNG ${i + 1}: título sem traço escuro`).toBeGreaterThan(0.02);
  }
});

test('foto que carrega mantém o título claro; foto que falha volta à tinta do fundo', async ({ page }) => {
  const doc = project();
  const good = `data:image/jpeg;base64,${fs.readFileSync(new URL('../../public/landing/hero-creator-photo.jpg', import.meta.url)).toString('base64')}`;
  doc.doc.slides[1].bgImage = good;
  doc.doc.slides[3].bgImage = 'data:image/png;base64,AAAA';
  const cards = await openCarousel(page, doc);
  const ink = i => cards.nth(i).getByText(TITLES[i]).first().evaluate(el => getComputedStyle(el).color);
  await expect.poll(() => ink(3)).toBe('rgb(27, 25, 22)');
  await expect.poll(() => ink(1)).toBe('rgb(255, 255, 255)');
});

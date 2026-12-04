// Reteste 21d1877 (04/12), carrossel Livre social da Oficina da Lu, renderer
// real do editor com os cards compostos pelo diretor do Livre social do app
// (applyFreeSocialDesign) e gravados na biblioteca. Nenhuma IA é chamada.
// M7: no Quadrado, o fio horizontal do card 1 (foto em cima, texto embaixo)
// cortava a primeira linha do título ("Oficina de cerâmica").
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { mockApi, SESSAO_ATIVA } from './helpers/api-mock.js';
import { enterEditorFromHome } from './helpers/project-entry.js';
import { applyFreeSocialDesign } from '../../src/utils/social-free-design.js';

test.use({ viewport: { width: 1600, height: 1000 } });
const photo = `data:image/jpeg;base64,${readFileSync(new URL('../../public/landing/hero-creator-photo.jpg', import.meta.url)).toString('base64')}`;
const DECK = {
  palette: { bg: '#F3EEE6', surface: '#EAE3D7', ink: '#1B1916', muted: '#5C554D', accent: '#A8321E', accent2: '#1B1916', inverse: '#1B1916', inverseInk: '#F3EEE6' },
  fonts: { display: 'Fraunces', text: 'Inter' },
};
const BRAND = { bg: '#F3EEE6', titleColor: '#1B1916', subtitleColor: '#1B1916', textColor: '#1B1916', accent: '#A8321E',
  titleFont: 'Arial', subtitleFont: 'Arial', bodyFont: 'Arial', subtitleCase: 'normal', showHandle: false, showPageBadge: false };
const CARDS = [
  { title: 'Oficina de cerâmica da Lu, pra mandar pros alunos novos', subtitle: 'Bem-vinda à Oficina da Lu! Aqui você aprende a fazer sua primeira peça em 4 encontros', bgImage: photo },
  { title: 'O que você vai precisar', subtitle: 'avental, toalha velha, unha curta\n(a argila e o forno são por nossa conta)' },
  { title: 'Encontro 1 modelagem à mão', subtitle: 'Encontro 2 torno\nEncontro 3 acabamento e engobe\nEncontro 4 queima e esmalte', eyebrow: 'O encontro' },
  { title: 'Como são as turmas', subtitle: 'terças 19h ou sábados 9h\nvalor: R$ 450 os 4 encontros, material incluso\n8 alunos por turma no máximo' },
  { title: 'Depois do curso', subtitle: 'As peças ficam prontas em duas semanas e você leva tudo pra casa.' },
  { title: 'Inscrição pelo WhatsApp', subtitle: '(71) 99999-0000' },
];
export const FORMATS = [['carrossel', 'Feed 4:5', 1350], ['quadrado', 'Quadrado', 1080], ['stories', 'Stories', 1920]];

/** Carrossel Livre composto em Feed, com uma família para todos os cards. */
export function oficinaProject(family = 'editorial', { photoSlots = false } = {}) {
  const source = photoSlots ? CARDS.map((c, i) => (i === 2 ? { ...c, title: '', subtitle: `${c.title}\n${c.subtitle}`, eyebrow: '' } : c)) : CARDS;
  const cards = source.map((c, i) => ({ id: `lu-${family}-${i + 1}`, bodyAfterImage: '', caption: '', eyebrow: '',
    imageQuery: photoSlots && i > 0 && i < CARDS.length - 1 ? 'mãos modelando argila numa oficina de cerâmica' : '', ...c }));
  const plan = { deckDesign: DECK, cards: cards.map((c, index) => ({ index,
    design: { family, ground: index === 1 ? 'surface' : 'bg', photo: c.bgImage ? 'half' : photoSlots && index > 0 && index < cards.length - 1 ? 'full' : 'none', block: 'none' } })) };
  const slides = applyFreeSocialDesign(cards, { preset: 'social_free', brand: BRAND, formato: 'carrossel', plan });
  return { id: `oficina-${family}${photoSlots ? '-foto' : ''}`, name: `Oficina da Lu ${family}`, doc: { fmt: 'carrossel', productKind: 'carrossel', creativePreset: 'livre',
    visualPreset: 'social_free', slideTextDensity: '1_5', brand: BRAND, caption: '', captionScope: 'publication', slides } };
}

export async function openCarousel(page, project) {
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

export async function chooseFormat(page, id, label) {
  await page.getByRole('group', { name: 'Formato do card (exportação)' }).first().getByRole('button', { name: label, exact: true }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('vc_library'))[0].doc.fmt)).toBe(id);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

/** Linhas de texto e adornos finos de cada card, em px do formato (largura 1080). */
export async function cardBoxes(cards, height) {
  return cards.evaluateAll((roots, height) => roots.map(root => {
    const frame = root.getBoundingClientRect();
    const sx = 1080 / frame.width, sy = height / frame.height;
    const box = r => ({ x: (r.left - frame.left) * sx, y: (r.top - frame.top) * sy, w: r.width * sx, h: r.height * sy });
    const texts = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      if (node.parentElement?.closest('button, [role="toolbar"], [role="group"], [data-vc-art-device]')) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) texts.push({ ...box(r), text: node.textContent.trim().slice(0, 40) });
    }
    const devices = [...root.querySelectorAll('[data-vc-art-device]')].map(node => ({
      key: node.getAttribute('data-vc-art-device'), text: (node.textContent || '').trim(), ...box(node.getBoundingClientRect()),
    })).filter(d => !d.text && /^(rule|grid|block)-/.test(d.key) && Math.min(d.w, d.h) <= 12 && Math.max(d.w, d.h) > 12);
    return { texts, devices, height };
  }), height);
}

const crossings = ({ texts, devices }) => devices.flatMap(d => texts.flatMap(t => {
  const w = Math.min(d.x + d.w, t.x + t.w) - Math.max(d.x, t.x);
  const h = Math.min(d.y + d.h, t.y + t.h) - Math.max(d.y, t.y);
  return w > 0 && h > 0 ? [{ device: d.key, text: t.text, area: Math.round(w * h) }] : [];
}));

for (const family of ['editorial', 'executive', 'luxury']) {
  test(`M7: fio não cruza texto em Feed, Quadrado e Stories (${family})`, async ({ page }, info) => {
    test.setTimeout(150_000);
    const cards = await openCarousel(page, oficinaProject(family));
    let measured = 0;
    for (const [id, label, height] of FORMATS) {
      await chooseFormat(page, id, label);
      const facts = await cardBoxes(cards, height);
      measured += facts.reduce((n, f) => n + f.devices.length, 0);
      facts.forEach((f, i) => expect.soft(crossings(f), `${label}, card ${i + 1}: fio sobre texto`).toEqual([]));
      await cards.first().screenshot({ path: info.outputPath(`card-01-${family}-${id}.png`) });
    }
    // Guarda contra falso verde: algum fio foi desenhado e medido.
    expect(measured, 'nenhum fio medido').toBeGreaterThan(0);
  });
}

// M10: nos cards de texto (2 a 5) o texto terminava entre 36 e 40% da altura
// no Feed e 34 a 41% no Stories, com o resto do card vazio.
for (const family of ['editorial', 'executive', 'luxury']) {
  test(`M10: cards de texto ocupam o card em Feed e Stories (${family})`, async ({ page }, info) => {
    test.setTimeout(150_000);
    const cards = await openCarousel(page, oficinaProject(family));
    for (const [id, label, height] of FORMATS.filter(([id]) => id !== 'quadrado')) {
      await chooseFormat(page, id, label);
      const facts = await cardBoxes(cards, height);
      for (const index of [1, 2, 3, 4]) {
        const texts = facts[index].texts;
        expect(texts.length, `${label}, card ${index + 1}: sem texto medido`).toBeGreaterThan(1);
        const end = Math.max(...texts.map(t => t.y + t.h)) / height;
        expect.soft(end, `${label}, card ${index + 1}: fim do último texto / altura do card`).toBeGreaterThanOrEqual(0.65);
        await cards.nth(index).screenshot({ path: info.outputPath(`card-0${index + 1}-${family}-${id}.png`) });
      }
    }
  });
}

// Reteste real 04/12 (4c1e180, "Criar o texto primeiro"): os cards 2 a 5 vêm
// com a área da foto acima do texto, ainda sem foto. No Stories o texto
// terminava em 60 a 63% da altura, com a lista em letra de apoio e 40% vazio.
// Famílias com a área da foto acima do texto (no Executivo ela fica abaixo).
for (const family of ['editorial', 'luxury']) {
  test(`M10: card com área de foto ocupa o Stories (${family})`, async ({ page }, info) => {
    test.setTimeout(150_000);
    const cards = await openCarousel(page, oficinaProject(family, { photoSlots: true }));
    const [id, label, height] = FORMATS.find(([format]) => format === 'stories');
    await chooseFormat(page, id, label);
    const facts = await cardBoxes(cards, height);
    for (const index of [1, 2, 3, 4]) {
      const texts = facts[index].texts;
      expect(texts.length, `card ${index + 1}: sem texto medido`).toBeGreaterThan(0);
      const end = Math.max(...texts.map(t => t.y + t.h)) / height;
      await cards.nth(index).screenshot({ path: info.outputPath(`card-0${index + 1}-${family}-stories-foto.png`) });
      expect.soft(end, `card ${index + 1}: fim do último texto / altura do card`).toBeGreaterThanOrEqual(0.65);
    }
  });
}

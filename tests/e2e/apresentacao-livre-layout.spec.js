// Reteste 21d1877 (04/12), Apresentação Livre do Café Ladeira, renderer real
// do editor com o deck composto pelo diretor de arte do app (sem IA).
// M6: no slide 6 ("Loja atual: ... / Loja nova: ..." sem quadro) o fio
// vertical do Editorial cortava "manhã e tarde" e "almoço".
import { test, expect } from '@playwright/test';
import { CAFE_SLIDES, cafeFamilies, cafeProject, openSeededProject, slideBoxes, crossings } from './helpers/cafe-livre-deck.js';

test.use({ viewport: { width: 1600, height: 1000 } });

for (let round = 0; round < 5; round += 1) {
  test(`M6: nenhum fio ou adorno fino cruza texto em nenhum slide (rodada ${round + 1})`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const project = cafeProject({ round });
    const cards = await openSeededProject(page, project);
    const facts = await slideBoxes(cards);
    // Guarda contra falso verde: há fios desenhados e texto medido.
    expect(facts.reduce((n, f) => n + f.devices.length, 0), 'nenhum adorno medido').toBeGreaterThan(0);
    expect(facts[5].texts.some(t => t.text.includes('Loja atual')), 'slide 6 sem o texto da comparação').toBe(true);
    facts.forEach((f, i) => expect.soft(crossings(f), `slide ${i + 1}: adorno sobre texto`).toEqual([]));
    await cards.nth(5).screenshot({ path: info.outputPath(`slide-06-rodada-${round + 1}.png`) });
  });
}

// M9: slide 5 com cinco etapas (grade 3 + 2) e sem texto de apoio: a grade
// ficava à direita da coluna vazia do apoio, com 30 a 40% da largura vazia à
// esquerda. Cada rodada usa uma família com quadro ao lado do apoio.
const STEP_FAMILIES = ['editorial', 'cultural', 'technical', 'luxury', 'cinematic'];
for (const [round, family] of STEP_FAMILIES.entries()) {
  test(`M9: grade de etapas usa a largura útil do slide (${family})`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const families = cafeFamilies(round);
    families[4] = family;
    const project = cafeProject({ round, families, id: `cafe-etapas-${family}` });
    const cards = await openSeededProject(page, project);
    const card = cards.nth(4);
    const grid = card.locator('[data-vc-evidence-surface]');
    await expect(grid).toHaveCount(1);
    await expect(grid).toContainText('Lançar o almoço');
    const band = await card.evaluate(root => {
      const frame = root.getBoundingClientRect();
      const surface = root.querySelector('[data-vc-evidence-surface]');
      // Caixa real da grade: a união das linhas de texto das etapas.
      const rects = [];
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        const range = document.createRange(); range.selectNodeContents(node);
        rects.push(...[...range.getClientRects()].filter(r => r.width > 1));
      }
      const title = root.querySelector('h1').getBoundingClientRect();
      const left = Math.min(...rects.map(r => r.left)), right = Math.max(...rects.map(r => r.right));
      return { left: (left - frame.left) / frame.width, right: (frame.right - right) / frame.width,
        titleLeft: (title.left - frame.left) / frame.width };
    });
    await card.screenshot({ path: info.outputPath(`slide-05-${family}.png`) });
    expect(band.left, `faixa vazia à esquerda da grade (${JSON.stringify(band)})`).toBeLessThan(0.15);
    expect(band.right, `faixa vazia à direita da grade (${JSON.stringify(band)})`).toBeLessThan(0.15);
  });
}

// M8: slide 4 do roteiro com cinco números (grade 3 + 2). A zona do quadro ia
// de 35% a 88% da altura, mas as duas linhas ficavam coladas no topo e o
// último número terminava em 65% (reteste real 04/12, ed262a4). As linhas
// dividem a altura da zona: o conteúdo ocupa pelo menos 70% dela.
const FIVE_METRICS = [{ value: 'R$ 1,2 milhão', label: 'Faturamento' }, { value: '18%', label: 'Margem' },
  { value: '64%', label: 'Clientes que voltam toda semana' }, { value: '4,9 com 1.840 notas', label: 'Avaliação no Google' },
  { value: '1º', label: 'lugar no bairro em café da manhã' }];
for (const [round, family] of STEP_FAMILIES.entries()) {
  test(`M8: cinco números ocupam a zona do quadro (${family})`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const script = CAFE_SLIDES.map((item, i) => (i === 2 ? { ...item, title: 'Os números de 2025', blocks: [{ type: 'metrics', items: FIVE_METRICS }] } : item));
    const families = cafeFamilies(round);
    families[2] = family;
    const project = cafeProject({ round, families, script, id: `cafe-numeros-${family}` });
    const cards = await openSeededProject(page, project);
    const card = cards.nth(2);
    const zone = card.locator('[data-vc-presentation-block="metrics"]');
    await expect(zone).toHaveCount(1);
    await expect(zone).toContainText('lugar no bairro');
    const fill = await zone.evaluate(root => {
      const box = root.getBoundingClientRect();
      const rects = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        const range = document.createRange(); range.selectNodeContents(node);
        rects.push(...[...range.getClientRects()].filter(r => r.width > 1));
      }
      const bottom = Math.max(...rects.map(r => r.bottom));
      return { share: (bottom - box.top) / box.height, zone: box.height };
    });
    await card.screenshot({ path: info.outputPath(`slide-04-${family}.png`) });
    expect(fill.share, `conteúdo do quadro / altura da zona (${JSON.stringify(fill)})`).toBeGreaterThanOrEqual(0.7);
  });
}

// Reteste 21d1877 (04/12), Apresentação Livre do Café Ladeira, renderer real
// do editor com o deck composto pelo diretor de arte do app (sem IA).
// M6: no slide 6 ("Loja atual: ... / Loja nova: ..." sem quadro) o fio
// vertical do Editorial cortava "manhã e tarde" e "almoço".
import { test, expect } from '@playwright/test';
import { cafeProject, openSeededProject, slideBoxes, crossings } from './helpers/cafe-livre-deck.js';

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

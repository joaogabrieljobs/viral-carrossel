// Aceite 16/12 (modo 6, card 4): "A Moont organiza a narrativa" em Fraunces
// 76 px desenha 911 px no navegador; a tabela estimava 828 e a composição
// reservava uma linha só numa coluna de 854 px. O card encolhia o título
// para 48 px e quebrava a escala do grupo (MO-09).
import { describe, expect, it } from 'vitest';
import { socialFreeFormatPatch, socialTitleLines } from '../../src/utils/social-free-design.js';

describe('linhas do título do Livre social', () => {
  it('conta as duas linhas que o navegador desenha', () => {
    expect(socialTitleLines('A Moont organiza a narrativa', 1080 * 0.85 - 64, 76, 'Fraunces')).toBe(2);
  });
  it('título curto continua numa linha', () => {
    expect(socialTitleLines('Revise com liberdade', 1080 * 0.85 - 64, 76, 'Fraunces')).toBe(1);
  });
});

// 19/12: com a folga do título, a capa do Stories (foto inteira, marca em cima
// e rodapé alto) dava ao apoio 131 px; o navegador precisava de 145 e cortava.
describe('capa do Stories com cabeçalho e rodapé da marca', () => {
  it('o apoio tem sobra além da altura estimada', () => {
    const patch = socialFreeFormatPatch({
      id: 'capa', title: 'O Carnaval começa antes', subtitle: 'Apoteose: pré-Carnaval em São Paulo.',
      bodyAfterImage: 'Como se o Carnaval não fosse suficiente.', bgImage: 'data:image/webp;base64,UklGRg==',
      socialPresetId: 'social_free', visualPresetId: 'social_free',
      socialFreeDesign: { family: 'cinema', ground: 'photo', photo: 'full', block: 'none', emphasis: [], icons: [] },
      socialDeckDesign: { palette: { bg: '#F4F0E7', surface: '#FFFFFF', ink: '#17364B', muted: '#3E5566', accent: '#B4235A', accent2: '#75BED0', inverse: '#17364B', inverseInk: '#F4F0E7' }, fonts: { display: 'Syne', text: 'Inter Tight' } },
      socialArt: { fn: 'cover', variant: 0, index: 0, count: 8, formato: 'carrossel', footer: { stories: 24.828125 }, topReserve: { stories: 28.791666 },
        brandLead: { stories: { x: 5, y: 17.15, w: 64.2, h: 10.4 } }, header: { stories: { x: 5, y: 14, w: 64.2, h: 3.15 } }, logo: { pos: 'tr', size: 260, drop: false } },
    }, 'stories');
    const { title, subtitle } = patch.canvas.zones;
    expect(subtitle.h / 100 * 1920).toBeGreaterThanOrEqual(150);
    expect(subtitle.y).toBeGreaterThanOrEqual(title.y + title.h);
    expect(subtitle.y + subtitle.h).toBeLessThanOrEqual(75.18);
  });
});

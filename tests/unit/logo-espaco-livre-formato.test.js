import { describe, expect, it } from 'vitest';
import { presentationForSocialFormat, SOCIAL_LOGO_SIZE } from '../../src/utils/presentation-format.js';
import { FORMAT_SPECS } from '../../src/utils/presentation-families.js';

// Prints do ZEUS 9 (03/12): no Quadrado e no Feed a logo fixa no canto
// superior esquerdo caía sobre o título.
const SOCIAL = { carrossel: '4:5', quadrado: '1:1', stories: '9:16' };
const base = { id: 's', presentationArtDirectionVersion: 2, presentationDesignFamily: 'modular', bgImageId: 'x', presentationComposition: 'data' };
const icons = { ...base,
  title: 'A IA de hoje **conversa muito e faz pouco**',
  subtitle: 'O dono de uma pequena empresa já usa IA, mas espalhada em ferramentas que não se falam: esquece tudo, só responde, paga caro e não dá para confiar.',
  presentationBlocks: [{ type: 'icons', items: ['Esquece tudo', 'Só responde', 'Paga caro', 'Sem confiança'].map(title => ({ title, body: 'Cada conversa começa do zero', icon: 'zap' })) }] };
const steps = { ...base,
  title: 'Cada pedido vai para o **modelo mais barato**',
  subtitle: 'O ZEUS classifica cada mensagem antes de chamar qualquer IA.',
  presentationBlocks: [{ type: 'steps', items: ['Grátis e local', 'Padrão', 'Avançado', 'Aprende com o uso'].map(title => ({ title, body: 'Modelos pagos de custo baixo para tarefas comuns.' })) }] };

function logoBox(position, format) {
  const { w, h } = FORMAT_SPECS[format];
  const px = SOCIAL_LOGO_SIZE * w / 1080; const m = w * 0.045;
  return { x: (position.endsWith('r') ? w - m - px : m) / w * 100, y: (position.startsWith('b') ? h - m - px : m) / h * 100, w: px / w * 100, h: px / h * 100 };
}
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;

const wide = { ...icons, title: '**Vários provedores**, nenhum ponto único de falha',
  subtitle: 'O ZEUS trabalha com vários provedores ao mesmo tempo: Anthropic, OpenAI, Google, modelos abertos e locais. Se um cai, fica sem crédito ou muda de preço, o ZEUS **segue com outro**.' };

describe('logo das páginas recompostas procura espaço vazio', () => {
  for (const [name, slide] of Object.entries({ icons, steps, wide })) {
    for (const fmt of ['quadrado', 'carrossel', 'stories']) {
      it(`${name} em ${fmt}: a logo não toca título, apoio nem quadro`, () => {
        const page = presentationForSocialFormat(slide, fmt);
        const box = logoBox(page.logoPosition, SOCIAL[fmt]);
        const { title, subtitle, evidence } = page.canvas.zones;
        for (const zone of [title, subtitle, evidence].filter(Boolean)) expect(overlaps(box, zone)).toBe(false);
      });
    }
  }
  it('Stories continua com a logo no canto superior esquerdo e o título na largura toda', () => {
    const page = presentationForSocialFormat(icons, 'stories');
    expect(page.logoPosition).toBe('tl');
    expect(page.canvas.zones.title.w).toBe(88);
  });
  it('Quadrado: a logo vai para a direita e o título termina antes dela', () => {
    const page = presentationForSocialFormat(icons, 'quadrado');
    expect(page.logoPosition).toBe('tr');
    const box = logoBox('tr', '1:1');
    expect(page.canvas.zones.title.x + page.canvas.zones.title.w).toBeLessThanOrEqual(box.x);
  });
  it('título largo: ganha altura ao lado da logo e o quadro abaixo desce sem encostar nele', () => {
    const page = presentationForSocialFormat(wide, 'quadrado');
    const { title, subtitle, evidence, photo } = page.canvas.zones;
    const block = evidence || photo;
    expect(page.logoPosition).toBe('tr');
    expect(title.h).toBeGreaterThan(15);
    expect(subtitle.y).toBeGreaterThanOrEqual(title.y + title.h - 0.01);
    expect(block.y).toBeGreaterThanOrEqual(subtitle.y + subtitle.h - 0.01);
    expect(block.y + block.h).toBeLessThanOrEqual(94.01);
  });
});

// Regra geral (03/12): vale para qualquer projeto, não só para o ZEUS 9.
describe('varredura: todas as famílias, páginas e formatos sociais', () => {
  const FAMILIES = ['editorial', 'executive', 'swiss', 'cinematic', 'luxury', 'typographic', 'cultural', 'technical', 'photo', 'modular'];
  const titles = ['Curto', 'Um título médio de duas linhas aqui', '**Vários provedores**, nenhum ponto único de falha com texto longo'];
  const blocks = [{ type: 'icons', items: [1, 2, 3, 4].map(i => ({ icon: 'zap', title: `Item ${i}`, body: 'Uma linha de apoio do item.' })) }];
  const backdrop = r => r && r.x === 0 && r.y === 0 && r.w === 100;
  it('a logo não cobre título, apoio, quadro nem foto recortada em mais de 1% das páginas', () => {
    const misses = []; let total = 0;
    for (const family of FAMILIES) for (const kind of ['cover', 'content', 'data', 'closing', 'divider']) for (const photo of [true, false]) for (const title of titles) for (const fmt of Object.keys(SOCIAL)) {
      const page = presentationForSocialFormat({ ...base, presentationDesignFamily: family, presentationComposition: kind, title,
        subtitle: 'Enviar, comprar, apagar ou publicar sempre pede confirmação, mostrando o que vai acontecer de fato.',
        bgImageId: photo ? 'x' : undefined, presentationBlocks: kind === 'data' ? blocks : [] }, fmt);
      if (!page) continue;
      total += 1;
      const box = logoBox(page.logoPosition, SOCIAL[fmt]);
      const { title: t, subtitle, evidence, photo: p } = page.canvas.zones;
      const hit = [t, subtitle, evidence].some(z => z && overlaps(box, z))
        || (!page.presentationSuppressPhoto && p && p.w > 1 && !backdrop(p) && overlaps(box, p));
      if (hit) misses.push(`${fmt} ${family} ${kind} foto=${photo} ${title.slice(0, 14)}`);
    }
    expect(total).toBeGreaterThan(500);
    expect(misses.length, misses.join('\n')).toBeLessThanOrEqual(Math.ceil(total * 0.01));
  });
  it('texto sobre foto de sangria fica no pé e o degradê sobe até o topo do texto', () => {
    const cover = { ...base, presentationDesignFamily: 'cinematic', presentationComposition: 'cover',
      title: 'O cliente **fecha o app** e o **ZEUS continua**',
      subtitle: 'Tarefas agendadas, gatilhos e trabalho em segundo plano rodam mesmo com o app fechado.',
      bodyAfterImage: 'As aprovações chegam por botão no Telegram.' };
    for (const fmt of ['quadrado', 'carrossel', 'stories']) {
      const page = presentationForSocialFormat(cover, fmt);
      const { title, subtitle } = page.canvas.zones;
      expect(title.y, fmt).toBeGreaterThan(40);
      expect(subtitle.y + subtitle.h, fmt).toBeGreaterThan(80);
      if (page.overlayMode === 'scrim') expect(page.socialScrimTop, fmt).toBeLessThanOrEqual(title.y);
    }
  });
  it('com quadro, o apoio ganha a altura da leitura e o quadro desce sem sobrepor', () => {
    const page = presentationForSocialFormat(icons, 'quadrado');
    const { subtitle, evidence, photo } = page.canvas.zones;
    const below = evidence || photo;
    expect(page.presentationReadingFloor).toBe(true);
    expect(below.y).toBeGreaterThanOrEqual(subtitle.y + subtitle.h - 0.01);
  });
});

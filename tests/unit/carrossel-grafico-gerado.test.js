// Gráfico automático no carrossel (03/12): a regra da apresentação
// (generatedTableChart, 1ae7cf8) vale também para o Livre social. Tabela só de
// números escritos no material ganha barras ou linha; o resto fica tabela.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { withGeneratedTableCharts } from '../../src/utils/chart-data.js';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { buildSocialFreePrompt } from '../../src/utils/social-free-prompt.js';
import { applyFreeSocialDesign } from '../../src/utils/social-free-design.js';
import PresentationBlocks from '../../src/components/PresentationBlocks.jsx';
import { DEFAULT_DECK_DESIGN, freePaletteOverrides } from '../../src/utils/free-design.js';

const table = (headers, rows, extra = {}) => ({ type: 'comparison', headers, rows, ...extra });
const salas = (extra = {}) => table(['Sala', 'Agosto', 'Setembro'], [['Cedro', '60%', '75%'], ['Ipê', '50%', '55%'], ['Araucária', '30%', '25%']], extra);
const MATERIAL = 'Ocupação das salas. Cedro: 60% em agosto e 75% em setembro. Ipê: 50% e 55%. Araucária: 30% e 25%.';

describe('withGeneratedTableCharts', () => {
  it('só o card com uma tabela de números do material ganha chart; os outros voltam iguais', () => {
    const slides = [
      { title: 'Capa', presentationBlocks: [] },
      { title: 'Ocupação', presentationBlocks: [salas()] },
      { title: 'Critérios', presentationBlocks: [table(['Critério', 'A'], [['Preço', 'Alto'], ['Prazo', 'Curto']])] },
      { title: 'Já escolhido', presentationBlocks: [salas({ chart: 'donut' })] },
    ];
    const { slides: next, conversions } = withGeneratedTableCharts(slides, { source: MATERIAL });
    expect(next[1].presentationBlocks[0].chart).toBe('bar');
    expect(next[0]).toBe(slides[0]);
    expect(next[2]).toBe(slides[2]);
    expect(next[3]).toBe(slides[3]);
    expect(conversions).toEqual([{ slideIndex: 1, from: 'comparison', to: 'chart', chart: 'bar', items: 3 }]);
  });

  it('número que não está no material fica tabela; sem conversão devolve a mesma lista', () => {
    const slides = [{ title: 'Ocupação', presentationBlocks: [salas()] }];
    const result = withGeneratedTableCharts(slides, { source: 'Cedro teve boa ocupação.' });
    expect(result.slides).toBe(slides);
    expect(result.conversions).toEqual([]);
  });

  it('três ou mais períodos viram linha', () => {
    const block = table(['Mês', 'Pedidos'], [['Jan', '40'], ['Fev', '52'], ['Mar', '61']]);
    const { slides } = withGeneratedTableCharts([{ presentationBlocks: [block] }], { source: 'Pedidos: Jan 40, Fev 52, Mar 61.' });
    expect(slides[0].presentationBlocks[0].chart).toBe('line');
  });
});

const deckDesign = {
  palette: { bg: '#17364B', surface: '#24536A', ink: '#FFFFFF', muted: '#E0E9EE', accent: '#E6BC65', accent2: '#75BED0', inverse: '#F4F0E7', inverseInk: '#17364B' },
  fonts: { display: 'Open Sans', text: 'Inter' }, mood: 'Calm.',
};
const visualDirection = { palette: [{ role: 'base', hex: '#17364B' }], finish: 'Matte.', atmosphere: 'Calm.', graphics: 'none', avoid: '' };
const scene = subject => ({ subject, wardrobe: '', action: '', expression: '', setting: 'Office', light: 'Daylight', graphics: 'none', shot: 'medium' });
const socialDraft = (block = salas()) => ({
  deckDesign, visualDirection, caption: 'Ocupação das salas.',
  slides: [
    { title: 'Ocupação das salas', subtitle: 'Dois meses de uso.', bodyAfterImage: '', imageQuery: '', scene: scene('Empty meeting room'), avoid: [], eyebrow: '',
      design: { family: 'editorial', ground: 'photo', photo: 'full', block: 'none', emphasis: [], icons: [] }, presentationBlocks: [] },
    { title: 'Cedro lidera', subtitle: 'Setembro subiu.', bodyAfterImage: '', imageQuery: '', scene: null, avoid: [], eyebrow: 'OCUPAÇÃO',
      design: { family: 'swiss', ground: 'bg', photo: 'none', block: 'comparison', emphasis: [], icons: [] }, presentationBlocks: [block] },
    { title: 'Reserve sua sala', subtitle: 'Comente qual sala você usa.', bodyAfterImage: '', imageQuery: '', scene: scene('Hands on a desk'), avoid: [], eyebrow: 'SALAS',
      design: { family: 'editorial', ground: 'bg', photo: 'half', block: 'none', emphasis: [], icons: [] }, presentationBlocks: [] },
  ],
});
const config = { count: 3, presetId: 'livre', densityId: '1_1', narrativeMode: 'editorial', factualSource: MATERIAL };

describe('geração do Livre social', () => {
  it('tabela de números do material sai como gráfico e o diagnóstico registra a troca', async () => {
    const ai = vi.fn().mockResolvedValueOnce(socialDraft()).mockResolvedValueOnce({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: MATERIAL, config, socialFree: { formato: 'carrossel' } }, ai);
    expect(output.result.slides[1].presentationBlocks[0]).toMatchObject({ type: 'comparison', chart: 'bar' });
    expect(output.blockConversions).toEqual([{ slideIndex: 1, from: 'comparison', to: 'chart', chart: 'bar', items: 3 }]);
    // A revisão recebe o quadro com o gráfico e o devolve sem `chart`: o gráfico volta (keepChart).
    const review = vi.fn().mockResolvedValueOnce(socialDraft()).mockResolvedValueOnce({ edits: [{ slideIndex: 1, reason: 'Texto da célula', presentationBlocks: [salas()] }] });
    const reviewed = await generateReviewedCarousel({ prompt: MATERIAL, config, socialFree: { formato: 'carrossel' } }, review);
    expect(reviewed.result.slides[1].presentationBlocks[0].chart).toBe('bar');
  });

  it('número fora do material fica tabela e não há diagnóstico', async () => {
    const ai = vi.fn().mockResolvedValueOnce(socialDraft()).mockResolvedValueOnce({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: 'Salas', config: { ...config, factualSource: 'Salas da sede.' }, socialFree: { formato: 'carrossel' } }, ai);
    expect(output.result.slides[1].presentationBlocks[0].chart).toBeUndefined();
    expect(output.blockConversions).toBeUndefined();
  });

  it('estilos fixos do carrossel continuam sem quadro e sem gráfico', async () => {
    const draft = { caption: '', slides: socialDraft().slides.map(({ title, subtitle, presentationBlocks }) => ({ title, subtitle, imageQuery: 'meeting room', presentationBlocks })) };
    const ai = vi.fn().mockResolvedValueOnce(draft).mockResolvedValue({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: MATERIAL, config }, ai);
    expect(output.blockConversions).toBeUndefined();
    expect(output.result.slides[1].presentationBlocks?.[0]?.chart).toBeUndefined();
  });

  it('o pedido do Livre social conhece o campo chart, sem pedir número inventado', () => {
    const prompt = buildSocialFreePrompt({ formato: 'carrossel' });
    expect(prompt).toMatch(/"chart": "bar" \(comparação entre itens\), "line" \(evolução no tempo, 3 ou mais pontos\) ou "donut"/);
    expect(prompt).toMatch(/escritos no material/);
    expect(prompt).toMatch(/nunca calcule nem invente número para o gráfico/);
  });
});

describe('desenho no card social', () => {
  const palette = freePaletteOverrides(DEFAULT_DECK_DESIGN);
  const FRAMES = { carrossel: { w: 1080, h: 1350 }, quadrado: { w: 1080, h: 1080 }, stories: { w: 1080, h: 1920 } };
  const render = (frame, extra = {}) => renderToStaticMarkup(React.createElement(PresentationBlocks, {
    blocks: [salas({ chart: 'bar' })], rect: { x: 7, y: 40, w: 86, h: 45 }, frame, ink: palette.muted, strongInk: palette.ink, background: palette.surface,
    fontFamily: 'Inter, sans-serif', family: 'swiss', accent: palette.accent, paletteOverrides: palette, artDirectionVersion: 2,
    minFontPx: 28, minimumTextContrast: 4.5, allowChart: true, onChange: () => {}, ...extra,
  }));

  it.each(Object.entries(FRAMES))('%s: barras com rótulos no piso de 28 px e o controle de formato', (_, frame) => {
    const html = render(frame);
    expect(html).toContain('data-vc-chart="bar"');
    expect(html).not.toContain('<table');
    expect(html).toContain('aria-label="Formato do quadro"');
    // Só o quadro conta: o controle de formato é interface do editor, fora da arte.
    const chart = html.slice(html.indexOf('data-vc-quality-zone="evidence"'));
    const sizes = [...chart.matchAll(/font-size:([\d.]+)px/g)].map(match => Number(match[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(28);
  });

  it('o card do Livre social libera o gráfico; o carrossel adaptado da apresentação continua tabela', () => {
    const source = readFileSync(new URL('../../src/components/card/SlideCardInner.jsx', import.meta.url), 'utf8');
    expect(source).toContain("allowChart={fmt === 'apresentacao' ? !slide.socialFreeDesign : !!slide.socialFreeDesign}");
  });

  it('a composição reserva altura para o gráfico nos três formatos', () => {
    for (const formato of ['carrossel', 'quadrado', 'stories']) {
      const slides = socialDraft().slides.map((slide, index) => ({
        id: `s${index}`, ...slide, presentationBlocks: index === 1 ? [salas({ chart: 'bar' })] : [], socialFreeDesign: slide.design, socialPresetId: 'social_free',
        socialPlan: { index, kind: 'social_free', design: slide.design, scene: slide.scene }, socialDeckDesign: deckDesign,
      }));
      const [, card] = applyFreeSocialDesign(slides, { preset: { id: 'social_free' }, formato, deckDesign });
      const evidence = card.canvas.zones.evidence;
      const height = { carrossel: 1350, quadrado: 1080, stories: 1920 }[formato];
      // Legenda, valores, barras e categorias: pelo menos ~330 px reais no formato de 1080.
      expect(evidence.h / 100 * height).toBeGreaterThanOrEqual(330);
    }
  });
});

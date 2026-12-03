// "Já tenho o roteiro" no carrossel (03/12): reconhecimento com regra única,
// encaixe nos limites do card, legenda da publicação e geração literal sem revisão.
import { describe, expect, it, vi } from 'vitest';
import { auditOwnScriptFidelity, ownScriptFromText, presentationOwnScript } from '../../src/utils/own-script.js';
import {
  buildOwnScriptCarouselRule, composeOwnScriptCard, cutToFit, fitOwnScriptCard, ownScriptCarouselNotice, ownScriptPostCaption,
} from '../../src/utils/own-script-carousel.js';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { auditSocialTextDensity } from '../../src/utils/social-generation.js';

describe('roteiro próprio: reconhecimento com regra única', () => {
  it('rótulos "Card N:" e "Slide N" valem para os dois produtos', () => {
    const cards = 'Card 1: Abertura forte.\nCard 2: O problema.\nCard 3: Convite final.';
    expect(ownScriptFromText({ content: cards })).toMatchObject({ count: 3, format: 'labels', blocks: [{ number: 1, text: 'Abertura forte.' }, { number: 2 }, { number: 3 }] });
    expect(presentationOwnScript({ content: 'Slide 1\nA.\n\nSlide 2\nB.' })).toMatchObject({ count: 2, format: 'labels' });
  });

  it('sem rótulo, linha "---" separa os blocos', () => {
    const text = 'Título: Abertura\nUm texto.\n---\nSegundo card.\n\n***\nTerceiro card.';
    const script = ownScriptFromText({ content: text });
    expect(script).toMatchObject({ count: 3, format: 'separator', preamble: '' });
    expect(script.blocks.map(block => block.text)).toEqual(['Título: Abertura\nUm texto.', 'Segundo card.', 'Terceiro card.']);
    expect(ownScriptFromText({ content: '---\nSó um bloco.\n---' })).toBeNull();
  });

  it('sem rótulo, parágrafos "1.", "2."… em sequência; lista dentro do bloco não abre card', () => {
    const text = 'Roteiro do post.\n\n1. Abertura\nTexto da abertura.\n- item a\n- item b\n\n2) Meio\nPassos:\n1. Fazer\n2. Medir\n\n3. Fecho\nComente.';
    const script = ownScriptFromText({ content: text });
    expect(script).toMatchObject({ count: 3, format: 'numbered', preamble: 'Roteiro do post.' });
    expect(script.blocks[1].text).toBe('Meio\nPassos:\n1. Fazer\n2. Medir');
    // Lista corrida (sem linha em branco) é lista, não roteiro.
    expect(ownScriptFromText({ content: 'Itens:\n1. Um\n2. Dois\n3. Três' })).toBeNull();
    // Numeração quebrada não vale.
    expect(ownScriptFromText({ content: '1. A\n\n3. C' })).toBeNull();
    // Ano e preço no começo do parágrafo não são marcadores.
    expect(ownScriptFromText({ content: '2026. Foi um ano.\n\n1.299,90 por mês.' })).toBeNull();
  });

  it('limites de 2 a 24 blocos', () => {
    const many = Array.from({ length: 25 }, (_, i) => `Bloco ${i + 1}.`).join('\n---\n');
    expect(ownScriptFromText({ content: many })).toBeNull();
    expect(ownScriptFromText({ content: '' }, 'Card 1: A.\nCard 2: B.')).toMatchObject({ count: 2 });
  });
});

describe('roteiro próprio: card dentro dos limites do carrossel', () => {
  const long = 'Primeira frase do apoio com detalhes. Segunda frase continua a ideia do card. Terceira frase fecha o raciocínio com um exemplo concreto.';
  it('apoio acima do limite: o excesso vai para as notas, sem mudar palavra', () => {
    const block = `Título: Um card\n${long}`;
    const card = fitOwnScriptCard({ title: 'Um card', subtitle: long, bodyAfterImage: '' }, { densityId: '1_4', bodyAllowed: false });
    expect(card.subtitle.length).toBeLessThanOrEqual(90);
    expect(card.speakerNotes).not.toBe('');
    expect(auditSocialTextDensity([card], { presetId: 'livre', densityId: '1_4' })).toEqual([]);
    expect(auditOwnScriptFidelity(card, block).ok).toBe(true);
  });

  it('título longo: o resto do título abre o apoio; corpo sem lugar no layout vai para o apoio', () => {
    const title = 'Um título muito longo que passa de todas as palavras permitidas no card social';
    const card = fitOwnScriptCard({ title, subtitle: 'Apoio.', bodyAfterImage: 'Corpo.' }, { densityId: '1_5', bodyAllowed: false });
    expect(card.title.split(' ').length).toBeLessThanOrEqual(8);
    expect(card.bodyAfterImage).toBe('');
    expect(auditOwnScriptFidelity(card, `${title}\nApoio.\nCorpo.`).ok).toBe(true);
  });

  it('negrito cortado fica fechado nos dois lados', () => {
    const [kept, rest] = cutToFit('Um **destaque muito longo aqui** e mais', { maxChars: 18 });
    expect(kept).toBe('Um **destaque**');
    expect(rest).toBe('**muito longo aqui** e mais');
  });

  it('montagem em código: título da primeira linha, apoio no limite, nada perdido', () => {
    const block = `Título: Fecho\n${long}`;
    const card = composeOwnScriptCard({ imageQuery: 'office', presentationBlocks: [{ type: 'steps', items: [] }], eyebrow: 'X' }, block, { densityId: '1_3' });
    expect(card).toMatchObject({ title: 'Fecho', imageQuery: 'office', presentationBlocks: [], eyebrow: '', bodyAfterImage: '' });
    expect(auditOwnScriptFidelity(card, block).ok).toBe(true);
  });
});

describe('roteiro próprio: legenda da publicação', () => {
  it('o texto que não coube entra depois da legenda da IA', () => {
    expect(ownScriptPostCaption('Legenda.', ['Resto do card 2.', '', 'Resto do card 4.'])).toEqual({
      caption: 'Legenda.\n\nResto do card 2.\n\nResto do card 4.', droppedAiCaption: false, overLimit: false,
    });
    expect(ownScriptPostCaption('Legenda.', [])).toMatchObject({ caption: 'Legenda.', overLimit: false });
  });

  it('acima do limite, a legenda da IA sai; o texto da pessoa nunca é cortado', () => {
    const extra = 'a'.repeat(2100);
    expect(ownScriptPostCaption('b'.repeat(200), [extra])).toEqual({ caption: extra, droppedAiCaption: true, overLimit: false });
    const huge = 'c'.repeat(2300);
    expect(ownScriptPostCaption('', [huge])).toEqual({ caption: huge, droppedAiCaption: false, overLimit: true });
  });

  it('aviso do projeto cita os cards', () => {
    expect(ownScriptCarouselNotice({ movedToCaption: [1, 3], composedInCode: [2], captionOverLimit: false }))
      .toBe('Nos cards 2 e 4, parte do seu texto não cabia e foi para a Legenda da publicação. No card 3, o Moont manteve o seu texto em título e apoio.');
    expect(ownScriptCarouselNotice({ movedToCaption: [], composedInCode: [] })).toBe('');
  });
});

// Geração: Livre social e estilo fixo, IA simulada.
const BLOCKS = [
  'Título: Sua agenda em ordem\nUm app para a rotina da clínica.',
  'Título: Ocupação das salas\nSala Agosto Setembro\nCedro 60% 75%\nIpê 50% 55%',
  'Título: Detalhes\nA frase de apoio um explica a rotina. A frase de apoio dois mostra o ganho. A frase de apoio três traz o exemplo do piloto com a equipe. A frase de apoio quatro fecha com o resultado do mês.',
  'Título: Comece hoje\nComente AGENDA para receber o link.',
];
const script = ownScriptFromText({ content: BLOCKS.map((text, i) => `Card ${i + 1}\n${text}`).join('\n\n') });
const scene = subject => ({ subject, wardrobe: '', action: '', expression: '', setting: 'Clinic', light: 'Daylight', graphics: 'none', shot: 'medium' });
const table = { type: 'comparison', headers: ['Sala', 'Agosto', 'Setembro'], rows: [['Cedro', '60%', '75%'], ['Ipê', '50%', '55%']] };
const lines = text => text.split('\n');
// Redação simulada literal: título e apoio do bloco, a tabela no card 2.
const literalCard = (text, index) => {
  const [first, ...rest] = lines(text);
  const title = first.replace(/^Título: /, '');
  const base = { title, subtitle: rest.join('\n'), bodyAfterImage: '', imageQuery: '', eyebrow: '', avoid: [],
    scene: index === 1 ? null : scene('Clinic team'), design: { family: 'editorial', ground: index === 1 ? 'bg' : 'photo', photo: index === 1 ? 'none' : 'full', block: index === 1 ? 'comparison' : 'none', emphasis: [], icons: [] },
    presentationBlocks: [] };
  // Card 2: a tabela da pessoa vira quadro, com as mesmas células.
  if (index === 1) return { ...base, subtitle: '', presentationBlocks: [table] };
  return base;
};
const deckDesign = { palette: { bg: '#17364B', surface: '#24536A', ink: '#FFFFFF', muted: '#E0E9EE', accent: '#E6BC65', accent2: '#75BED0', inverse: '#F4F0E7', inverseInk: '#17364B' }, fonts: { display: 'Open Sans', text: 'Inter' }, mood: 'Calm.' };
const draft = (cards = BLOCKS.map(literalCard)) => ({ deckDesign, caption: 'Legenda da IA.', slides: cards });
const config = (overrides = {}) => ({ count: 4, presetId: 'livre', densityId: '1_2', narrativeMode: 'none', ownScript: script, explicitCardScript: script, factualSource: BLOCKS.join('\n'), ...overrides });

describe('roteiro próprio: geração do carrossel', () => {
  it('estilo fixo, sem revisão: texto literal; quadro que o estilo não mostra vira card em código; o excesso vai para a legenda', async () => {
    const ai = vi.fn().mockResolvedValueOnce(draft()).mockResolvedValueOnce(draft());
    const output = await generateReviewedCarousel({ prompt: 'PEDIDO', config: config() }, ai);
    // O card 2 perdeu o quadro (estilo fixo não o mostra): uma nova tentativa e nenhuma revisão.
    expect(ai).toHaveBeenCalledTimes(2);
    expect(ai.mock.calls[1][0]).toContain('NOVA TENTATIVA');
    const prompt = ai.mock.calls[0][0];
    expect(prompt).toContain('TEXTO LITERAL DA PESSOA — REGRA DESTE CARROSSEL');
    expect(prompt).toContain('BLOCO 4\nTítulo: Comece hoje');
    expect(prompt).not.toContain('Você pode melhorar clareza e concisão');
    expect(output.reviewStatus).toBe('literal');
    expect(output.result.slides).toHaveLength(4);
    output.result.slides.forEach((slide, i) => {
      expect(slide.speakerNotes).toBeUndefined();
      expect(auditOwnScriptFidelity({ ...slide, speakerNotes: output.ownScriptReport.movedToCaption.includes(i) ? output.result.caption : '' }, BLOCKS[i]).missing, `card ${i + 1}`).toEqual([]);
    });
    // Estilo fixo: o quadro não aparece no card; o card 2 é montado em código com o texto inteiro.
    expect(output.ownScriptReport.composedInCode).toEqual([1]);
    expect(output.result.slides[1]).toMatchObject({ title: 'Ocupação das salas', presentationBlocks: [] });
    expect(output.ownScriptReport.movedToCaption).toContain(2);
    expect(output.result.caption.startsWith('Legenda da IA.\n\n')).toBe(true);
    expect(output.result.caption).toContain('fecha com o resultado do mês.');
    expect(auditSocialTextDensity(output.result.slides, { presetId: 'livre', densityId: '1_2' })).toEqual([]);
  });

  it('Livre social: quadro, gráfico automático e quantidade de imagens continuam; nenhuma revisão', async () => {
    const ai = vi.fn().mockResolvedValueOnce(draft());
    const output = await generateReviewedCarousel({ prompt: 'PEDIDO', config: config({ carouselImageDensity: 'auto' }), socialFree: { formato: 'carrossel' } }, ai);
    expect(ai).toHaveBeenCalledTimes(1);
    expect(ai.mock.calls[0][0]).toContain('eyebrow: de 1 a 3 palavras tiradas do próprio bloco');
    expect(output.ownScriptReport.composedInCode).toEqual([]);
    expect(output.result.slides[1].presentationBlocks[0]).toMatchObject({ type: 'comparison', chart: 'bar' });
    expect(output.blockConversions).toEqual([{ slideIndex: 1, from: 'comparison', to: 'chart', chart: 'bar', items: 2 }]);
    expect(output.imageDensity).toBeTruthy();
    expect(output.socialPlan.cards).toHaveLength(4);
    output.result.slides.forEach((slide, i) => {
      const notes = output.ownScriptReport.movedToCaption.includes(i) ? output.result.caption : '';
      expect(auditOwnScriptFidelity({ ...slide, speakerNotes: notes }, BLOCKS[i]).missing, `card ${i + 1}`).toEqual([]);
    });
  });

  it('card com texto trocado: nova tentativa; o que ainda falha é montado em código', async () => {
    const changed = draft(BLOCKS.map((text, i) => (i === 3 ? { ...literalCard(text, i), subtitle: 'Clique no link da bio agora.' } : literalCard(text, i))));
    const fixed = draft();
    const retry = vi.fn().mockResolvedValueOnce(changed).mockResolvedValueOnce(fixed);
    const once = await generateReviewedCarousel({ prompt: 'PEDIDO', config: config(), socialFree: { formato: 'carrossel' } }, retry);
    expect(retry).toHaveBeenCalledTimes(2);
    expect(retry.mock.calls[1][0]).toContain('NOVA TENTATIVA');
    expect(retry.mock.calls[1][0]).toContain('"card":4');
    expect(once.result.slides[3].subtitle).toBe('Comente AGENDA para receber o link.');
    expect(once.ownScriptReport.composedInCode).toEqual([]);
    const twice = vi.fn().mockResolvedValueOnce(changed).mockResolvedValueOnce(changed);
    const output = await generateReviewedCarousel({ prompt: 'PEDIDO', config: config(), socialFree: { formato: 'carrossel' } }, twice);
    expect(output.ownScriptReport.composedInCode).toEqual([3]);
    expect(output.result.slides[3]).toMatchObject({ title: 'Comece hoje', subtitle: 'Comente AGENDA para receber o link.' });
    expect(output.writingDiagnostics.map(item => item.outcome)).toEqual(['own_script_changed', 'own_script_changed', 'own_script_composed']);
  });

  it('resposta inútil duas vezes: o carrossel sai inteiro, montado em código', async () => {
    const ai = vi.fn().mockResolvedValue({ nada: true });
    const output = await generateReviewedCarousel({ prompt: 'PEDIDO', config: config() }, ai);
    expect(ai).toHaveBeenCalledTimes(2);
    expect(output.ownScriptReport.composedInCode).toEqual([0, 1, 2, 3]);
    expect(output.result.slides.map(slide => slide.title)).toEqual(['Sua agenda em ordem', 'Ocupação das salas', 'Detalhes', 'Comece hoje']);
  });

  it('falha de rede na primeira chamada para a geração, como sempre', async () => {
    const ai = vi.fn().mockRejectedValue(new Error('fora do ar'));
    await expect(generateReviewedCarousel({ prompt: 'PEDIDO', config: config() }, ai)).rejects.toThrow('fora do ar');
    expect(ai).toHaveBeenCalledTimes(1);
  });

  it('sem o modo, a geração do carrossel é a de sempre (com revisão)', async () => {
    const ai = vi.fn().mockResolvedValueOnce(draft()).mockResolvedValueOnce({ edits: [] });
    const { ownScript, ...plain } = config();
    const output = await generateReviewedCarousel({ prompt: 'PEDIDO', config: plain }, ai);
    expect(ai.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(ai.mock.calls[0][0]).not.toContain('TEXTO LITERAL DA PESSOA');
    expect(output.reviewStatus).not.toBe('literal');
  });
});

describe('roteiro próprio: pedido do carrossel', () => {
  it('regra do pedido: campos por estilo e contexto antes do roteiro', () => {
    const fixed = buildOwnScriptCarouselRule({ ...script, preamble: 'Post da clínica.' }, { bodyCards: [2, 3] });
    expect(fixed).toContain('(title, subtitle, bodyAfterImage (só nos cards 3 e 4))');
    expect(fixed).toContain('CONTEXTO ANTES DO ROTEIRO (não é texto de card):\nPost da clínica.');
    expect(fixed).not.toContain('eyebrow');
    expect(buildOwnScriptCarouselRule(script, { socialFree: true })).toContain('presentationBlocks');
  });
});

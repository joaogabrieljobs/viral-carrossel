// Quantidade de imagens do carrossel (03/12): antes tudo ou nada; agora
// "Em todos os cards" (padrão, igual a antes), "Na maioria dos cards" e
// "Só onde ajudam", com a regra decidida no código.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  applyCarouselImageDensity, carouselImageBudget, carouselImageDensityPrompt, carouselImageRole, carouselImageSelection,
  normalizeCarouselImageDensity,
} from '../../src/utils/carousel-image-density.js';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { creationImageConsumptionLabel, creationImageShortfall } from '../../src/utils/create-project-flow.js';

const card = (title, extra = {}) => ({ title, subtitle: `${title}: apoio.`, imageQuery: `photo of ${title}`, ...extra });
// 7 cards: capa, cena, lista em linha, tabela, cena, métricas, fecho.
const fixedDeck = () => [
  card('Capa'),
  card('O começo'),
  card('Três passos', { subtitle: '1. Planejar a semana\n2. Separar os materiais\n3. Revisar no domingo' }),
  card('Números', { presentationBlocks: [{ type: 'comparison', headers: ['Sala', 'Uso'], rows: [['A', '60%'], ['B', '40%']] }] }),
  card('Um exemplo'),
  card('Resultado', { presentationBlocks: [{ type: 'metrics', items: [{ label: 'Clientes', value: '120' }, { label: 'Vendas', value: '30' }] }] }),
  card('Fecho'),
];

describe('teto de imagens', () => {
  it('todos = n; maioria = n − ⌊n/3⌋; só onde ajudam = 2 + ⌊(n − 2)/3⌋', () => {
    expect([1, 2, 3, 5, 7, 8, 10, 12].map(n => carouselImageBudget('all', n))).toEqual([1, 2, 3, 5, 7, 8, 10, 12]);
    expect([1, 2, 3, 5, 7, 8, 10, 12].map(n => carouselImageBudget('most', n))).toEqual([1, 2, 2, 4, 5, 6, 7, 8]);
    expect([1, 2, 3, 5, 7, 8, 10, 12].map(n => carouselImageBudget('auto', n))).toEqual([1, 2, 2, 3, 3, 4, 4, 5]);
  });

  it('valor desconhecido vale "todos", o comportamento de antes', () => {
    expect(normalizeCarouselImageDensity('qualquer')).toBe('all');
    expect(normalizeCarouselImageDensity(undefined)).toBe('all');
  });
});

describe('quais cards recebem imagem', () => {
  it('papéis: capa, fecho, dados, lista e cena', () => {
    const deck = fixedDeck();
    expect(deck.map((slide, index) => carouselImageRole(slide, index, deck.length)))
      .toEqual(['cover', 'scene', 'list', 'data', 'scene', 'data', 'closing']);
  });

  it('todos: nada muda (mesmo objeto)', () => {
    const draft = { slides: fixedDeck() };
    const out = applyCarouselImageDensity(draft, 'all');
    expect(out.draft).toBe(draft);
    expect(out.summary).toBeNull();
  });

  it('só onde ajudam: capa, fecho e uma cena; lista e dados sem foto', () => {
    expect(carouselImageSelection(fixedDeck(), 'auto')).toEqual([0, 4, 6]);
    const { draft, summary } = applyCarouselImageDensity({ slides: fixedDeck() }, 'auto');
    expect(draft.slides.map(slide => !!slide.imageQuery)).toEqual([true, false, false, false, true, false, true]);
    expect(summary).toMatchObject({ density: 'auto', budget: 3, kept: [0, 4, 6], removed: [1, 2, 3, 5] });
  });

  it('maioria: capa, fecho, cenas e lista; tabela e métricas nunca', () => {
    expect(carouselImageSelection(fixedDeck(), 'most')).toEqual([0, 1, 2, 4, 6]);
  });

  it('cenas espalhadas pelo carrossel quando sobram mais cenas que vagas', () => {
    const deck = Array.from({ length: 10 }, (_, i) => card(`Card ${i + 1}`));
    // Teto 4: capa, fecho e 2 das 8 cenas do miolo, longe uma da outra.
    expect(carouselImageSelection(deck, 'auto')).toEqual([0, 3, 7, 9]);
  });

  it('a capa sempre ganha imagem; o miolo sem cena não ganha cena inventada', () => {
    const deck = fixedDeck().map((slide, index) => (index === 0 || index === 4 ? { ...slide, imageQuery: '' } : slide));
    const { draft } = applyCarouselImageDensity({ slides: deck }, 'auto');
    expect(draft.slides[0].imageQuery).toMatch(/^editorial photo illustrating: Capa/);
    expect(draft.slides[4].imageQuery).toBe('');
  });

  it('fecho exigido pelo estilo (Tendência/Cultura) não ocupa duas vagas do teto', () => {
    // Revisão 03/12: o fecho entrava duas vezes e saía uma imagem a menos.
    const deck = Array.from({ length: 8 }, (_, i) => card(`Card ${i + 1}`));
    const picked = carouselImageSelection(deck, 'auto', { required: [0, 7] });
    expect(new Set(picked).size).toBe(picked.length);
    expect(picked).toHaveLength(carouselImageBudget('auto', 8));
    expect(picked).toContain(7);
  });

  it('posições que o estilo só desenha com foto ficam com imagem e contam no teto', () => {
    // Perso Hybrid: os dois primeiros cards são foto de tela cheia.
    expect(carouselImageSelection(fixedDeck(), 'auto', { required: [0, 1] })).toEqual([0, 1, 6]);
    const deck = fixedDeck().map((slide, index) => (index === 1 ? { ...slide, imageQuery: '' } : slide));
    const { draft } = applyCarouselImageDensity({ slides: deck }, 'auto', { required: [0, 1] });
    expect(draft.slides[1].imageQuery).toMatch(/^editorial photo illustrating: O começo/);
  });

  it('fecho sem cena fica sem foto, e a vaga vai para uma cena', () => {
    const deck = fixedDeck().map((slide, index) => (index === 6 ? { ...slide, imageQuery: '' } : slide));
    expect(carouselImageSelection(deck, 'auto')).toEqual([0, 1, 4]);
  });
});

describe('Livre social', () => {
  const design = (extra = {}) => ({ family: 'editorial', ground: 'bg', photo: 'half', block: 'none', emphasis: [], icons: [], ...extra });
  const scene = subject => ({ subject, wardrobe: '', action: '', expression: '', setting: 'Studio', light: 'Daylight', graphics: 'none', shot: 'medium' });
  const freeDeck = () => [
    { title: 'Capa', subtitle: '', imageQuery: '', scene: null, design: design({ ground: 'inverse', photo: 'none' }), presentationBlocks: [] },
    { title: 'Cena 1', subtitle: 'Ateliê.', imageQuery: '', scene: scene('Clay on a table'), design: design({ ground: 'photo', photo: 'full' }), presentationBlocks: [] },
    { title: 'Etapas', subtitle: '', imageQuery: '', scene: scene('Tools'), design: design({ block: 'steps', photo: 'small' }), presentationBlocks: [{ type: 'steps', items: [{ title: 'Um', body: '' }, { title: 'Dois', body: '' }] }] },
    { title: 'Arte', subtitle: 'Frase.', imageQuery: '', scene: null, design: design({ ground: 'art', photo: 'none' }), presentationBlocks: [] },
    { title: 'Cena 2', subtitle: 'Bancada.', imageQuery: '', scene: scene('Workbench'), design: design(), presentationBlocks: [] },
    { title: 'Fecho', subtitle: 'Comente.', imageQuery: '', scene: scene('Open door'), design: design(), presentationBlocks: [] },
  ];

  it('card sem imagem passa a photo none, sem cena, e o fundo de foto vira fundo liso', () => {
    const { draft, summary } = applyCarouselImageDensity({ slides: freeDeck() }, 'auto', { socialFree: true });
    // Teto 3 menos 1 da arte compartilhada: capa e fecho.
    expect(summary).toMatchObject({ budget: 3, reserve: 1, kept: [0, 5], removed: [1, 2, 4] });
    expect(draft.slides[1]).toMatchObject({ scene: null, imageQuery: '', design: { photo: 'none', ground: 'bg' } });
    expect(draft.slides[2].design.photo).toBe('none');
    // A capa que a IA deixou tipográfica ganha foto cheia com cena de rascunho.
    expect(draft.slides[0].design).toMatchObject({ photo: 'full', ground: 'photo' });
    expect(draft.slides[0].scene.subject).toMatch(/^Conceptual editorial image that expresses: Capa/);
  });

  it('sem fundo de arte pedido, o card do miolo que fica sem foto e sem quadro ganha a arte do deck: ela ocupa uma vaga', () => {
    const deck = freeDeck().map((slide, index) => (index === 3 ? { ...slide, design: design({ ground: 'surface', photo: 'none' }) } : slide));
    const { summary } = applyCarouselImageDensity({ slides: deck }, 'auto', { socialFree: true });
    expect(summary).toMatchObject({ budget: 3, reserve: 1, kept: [0, 5] });
    // Todos os cards do miolo com quadro: nenhuma arte, as 3 vagas são fotos.
    const blocks = [{ type: 'steps', items: [{ title: 'Um', body: '' }, { title: 'Dois', body: '' }] }];
    const full = freeDeck().map((slide, index) => (index > 0 && index < 5 ? { ...slide, design: design({ block: 'steps', photo: 'small' }), scene: scene('Tools'), presentationBlocks: blocks } : slide));
    expect(applyCarouselImageDensity({ slides: full }, 'most', { socialFree: true }).summary).toMatchObject({ budget: 4, reserve: 0 });
  });

  it('geração: o pedido traz a escolha, o plano sai sem foto nos cards cortados e o diagnóstico registra', async () => {
    const draft = { deckDesign: {}, visualDirection: {}, caption: '', slides: freeDeck() };
    const ai = vi.fn().mockResolvedValueOnce(draft).mockResolvedValue({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: 'Ateliê', config: { count: 6, presetId: 'livre', densityId: '1_1', narrativeMode: 'editorial', carouselImageDensity: 'auto' },
      socialFree: { formato: 'carrossel' } }, ai);
    expect(ai.mock.calls[0][0]).toContain('QUANTIDADE DE IMAGENS (escolha da pessoa): imagem só onde ajuda, até 3 de 6');
    const slides = output.result.slides;
    expect(slides.map(slide => slide.socialFreeDesign.photo !== 'none')).toEqual([true, false, false, false, false, true]);
    expect(slides.map(slide => !!slide.imageQuery)).toEqual([true, false, false, false, false, true]);
    expect(output.socialPlan.cards[1].design.photo).toBe('none');
    expect(output.imageDensity).toMatchObject({ density: 'auto', kept: [0, 5] });
  });
});

describe('estilos fixos e o padrão', () => {
  const config = { count: 7, presetId: 'livre', densityId: '1_3', narrativeMode: 'editorial' };
  it('só onde ajudam: os cards cortados chegam ao projeto sem imageQuery', async () => {
    const ai = vi.fn().mockResolvedValueOnce({ caption: '', slides: fixedDeck() }).mockResolvedValue({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: 'Tema', config: { ...config, carouselImageDensity: 'auto' } }, ai);
    expect(output.result.slides.map(slide => !!slide.imageQuery)).toEqual([true, false, false, false, true, false, true]);
    expect(output.imageDensity.kept).toEqual([0, 4, 6]);
  });

  it('Perso Hybrid (Balanceado e Detalhado): os dois primeiros cards ficam com foto de tela cheia', async () => {
    const ai = vi.fn().mockResolvedValueOnce({ caption: '', slides: fixedDeck() }).mockResolvedValue({ edits: [] });
    const output = await generateReviewedCarousel({ prompt: 'Tema', config: { ...config, densityId: '1_2', carouselImageDensity: 'auto' } }, ai);
    expect(output.imageDensity.kept).toEqual([0, 1, 6]);
  });

  it('sem escolha ou com "todos": o mesmo pedido e as mesmas imagens de antes', async () => {
    const run = async extra => {
      const ai = vi.fn().mockResolvedValueOnce({ caption: '', slides: fixedDeck() }).mockResolvedValue({ edits: [] });
      const output = await generateReviewedCarousel({ prompt: 'Tema', config: { ...config, ...extra } }, ai);
      return { output, prompt: ai.mock.calls[0][0] };
    };
    const omitted = await run({});
    const all = await run({ carouselImageDensity: 'all' });
    expect(all.prompt).toBe(omitted.prompt);
    expect(omitted.prompt).not.toContain('QUANTIDADE DE IMAGENS');
    expect(all.output.result.slides.every(slide => !!slide.imageQuery)).toBe(true);
    expect(all.output.imageDensity).toBeUndefined();
  });

  it('a apresentação ignora a escolha do carrossel', () => {
    expect(carouselImageDensityPrompt('all', 8)).toBe('');
    const source = readFileSync(new URL('../../src/utils/editorial-review.js', import.meta.url), 'utf8');
    expect(source).toContain("const carouselDensity = isPresentation ? 'all' : normalizeCarouselImageDensity(config?.carouselImageDensity);");
  });
});

describe('assistente', () => {
  it('créditos e aviso de saldo usam o teto da escolha', () => {
    const label = count => creationImageConsumptionLabel({ wantImages: true, hasImageAI: true, count, imageQuota: { remaining: 4 } });
    expect(label(carouselImageBudget('all', 7))).toBe('até 7 créditos de imagem · saldo atual: 4');
    expect(label(carouselImageBudget('auto', 7))).toBe('até 3 créditos de imagem · saldo atual: 4');
    expect(creationImageShortfall({ wantImages: true, hasImageAI: true, count: carouselImageBudget('auto', 7), imageQuota: { remaining: 4 } })).toBe('');
    expect(creationImageShortfall({ wantImages: true, hasImageAI: true, count: carouselImageBudget('all', 7), imageQuota: { remaining: 4 } })).toMatch(/pode pedir até 7/);
  });

  it('a escolha vai na geração só do carrossel com imagens e tem chave própria no aparelho', () => {
    const source = readFileSync(new URL('../../src/components/CreateProjectFlow.jsx', import.meta.url), 'utf8');
    expect(source).toContain("...(!isPresentation && hasOpenAI && wantImages ? { carouselImageDensity } : {})");
    expect(source).toContain("const CAROUSEL_IMAGE_DENSITY_KEY = 'vc_carousel_image_density';");
    expect(source).toContain('const imageCount = isPresentation ? costCount : carouselImageBudget(carouselImageDensity, costCount);');
    for (const label of ['Em todos os cards', 'Na maioria dos cards', 'Só onde ajudam']) expect(source).toContain(`label="${label}"`);
  });
});

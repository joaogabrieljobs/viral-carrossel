// Diretor criativo no carrossel (03/12): depois da redação e da revisão, antes
// das imagens, uma chamada lê o texto final dos cards que vão receber imagem e
// reescreve o pedido de imagem de cada um. O roteiro do carrossel não tem cena:
// a cena sai do card escrito (scene no Livre social, imageQuery nos estilos fixos).
import { describe, expect, it, vi } from 'vitest';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import {
  CAROUSEL_DIRECTOR_SYSTEM_PROMPT, applyCarouselDirection, auditCreativeDirection, buildCarouselDirectorPrompt, carouselDirectorCards,
  carouselFixedImageQuery, creativeDirectorLimits, parseCreativeDirectorResponse,
} from '../../src/utils/creative-director.js';
import { composeImageDirection, presentationStyleAttachments } from '../../src/utils/image-direction.js';
import { presentationSceneQuery } from '../../src/utils/presentation-plan.js';
import { ZEUS5_REFERENCE } from './fixtures/zeus5-plan.js';

const card = (title, extra = {}) => ({ title, subtitle: `${title}: apoio.`, imageQuery: `photo of ${title}`, ...extra });
const fixedDeck = () => [card('Capa'), card('O começo'), card('Números', { imageQuery: '' }), card('Um exemplo'), card('Fecho')];
const fixedConfig = (overrides = {}) => ({
  count: 5, presetId: 'livre', densityId: '1_3', narrativeMode: 'editorial', carouselCreativeDirector: true,
  planningContext: { brief: 'Carrossel sobre a padaria do bairro.' }, userInstructions: 'Tom próximo.', ...overrides,
});
const CAST = [
  { id: 'c1', role: 'baker', age: '60s', look: 'grey ponytail, round face', wardrobe: 'flour-dusted apron' },
  { id: 'c2', role: 'delivery rider', age: '20s', look: 'short dreadlocks', wardrobe: 'yellow raincoat' },
];
const direction = (indexes, overrides = {}) => ({
  centralIdea: 'A padaria acorda antes do bairro.',
  cast: CAST,
  scenes: indexes.map((index, order) => ({
    index, pageIdea: `Ideia ${index}`, visualMetaphor: `metaphor ${index}`,
    cast: order === 1 ? [] : [order === 2 ? 'c2' : 'c1'],
    subject: order === 1 ? 'a tray of warm bread rolls' : 'c1 shaping dough at dawn', wardrobe: '', action: `action ${index}`, expression: order === 1 ? '' : 'focused',
    setting: ['bakery counter', 'oven room', 'street corner', 'back door'][order % 4], keyElement: `object ${index}`, light: 'dawn light', graphics: 'none',
    shot: ['close-up', 'overhead', 'wide shot', 'low angle'][order % 4],
  })),
  ...overrides,
});

/** IA simulada por etapa: redação, revisão e diretor (pelo system prompt). */
function fakeAI({ draft, director = indexes => direction(indexes) } = {}) {
  const kinds = [];
  const prompts = [];
  const ai = vi.fn(async (prompt, options = {}) => {
    if (String(options.systemPrompt || '').includes('diretor criativo')) {
      kinds.push('director');
      prompts.push({ prompt, options });
      const indexes = JSON.parse(prompt.match(/exatamente estes index: (\[[^\]]*\])/)[1]);
      const next = typeof director === 'function' ? director(indexes, kinds.filter(kind => kind === 'director').length) : director;
      if (next instanceof Error) throw next;
      return next;
    }
    if (kinds.length === 0) { kinds.push('writing'); return JSON.parse(JSON.stringify(draft)); }
    kinds.push('review');
    return { edits: [] };
  });
  return { ai, kinds, prompts };
}

describe('cards que o diretor dirige', () => {
  it('só os que vão receber imagem; @rótulo e foto none ficam de fora; papel e ideia do roteiro', () => {
    const slides = [card('Capa'), card('Sem foto', { imageQuery: '' }), card('Produto', { imageQuery: 'the @pao on a plate' }), card('Fecho')];
    const pages = carouselDirectorCards(slides, { roles: ['cover', 'development', 'proof', 'closing'], ideas: ['Gancho', '', '', 'Convite'] });
    expect(pages.map(page => page.index)).toEqual([1, 4]);
    expect(pages[0]).toMatchObject({ stage: 'cover', visualRole: 'cover', keyMessage: 'Gancho', title: 'Capa', scene: { subject: 'photo of Capa' } });
    expect(pages[1]).toMatchObject({ stage: 'closing', visualRole: 'closing', position: 3 });
    const social = [
      { title: 'A', imageQuery: 'q', scene: { subject: 'Clay', shot: 'close-up' }, socialFreeDesign: { photo: 'full' } },
      { title: 'B', imageQuery: '', scene: null, socialFreeDesign: { photo: 'none' } },
      { title: 'C', imageQuery: 'q', scene: { subject: 'Tools' }, socialFreeDesign: { photo: 'none' } },
    ];
    expect(carouselDirectorCards(social, { socialFree: true }).map(page => [page.index, page.scene.subject])).toEqual([[1, 'Clay']]);
  });

  it('o mesmo personagem pode seguir de card para card; as outras regras são as da apresentação', () => {
    expect(creativeDirectorLimits(8, { product: 'carousel' })).toMatchObject({ castPerCharacter: 8, deskScenes: 2, sameShot: 2, sameSetting: 2, peopleless: 2 });
    expect(creativeDirectorLimits(8)).toMatchObject({ castPerCharacter: 2 });
    const pages = carouselDirectorCards(fixedDeck());
    const value = parseCreativeDirectorResponse(direction([1, 2, 4, 5], { scenes: direction([1, 2, 4, 5]).scenes.map((scene, order) => (order === 1 ? scene : { ...scene, cast: ['c1'] })) }));
    const codes = auditCreativeDirection(value, null, { pages, product: 'carousel' }).map(issue => issue.code);
    expect(codes).not.toContain('cast_overused');
  });

  it('carrossel só de objetos pode vir sem elenco; a apresentação continua exigindo', () => {
    const raw = { centralIdea: 'X', cast: [], scenes: [{ index: 1, subject: 'bread', pageIdea: 'p', visualMetaphor: 'm' }] };
    expect(parseCreativeDirectorResponse(raw, { allowEmptyCast: true }).cast).toEqual([]);
    expect(() => parseCreativeDirectorResponse(raw)).toThrow(/formato válido/);
  });
});

describe('pedido do diretor no carrossel', () => {
  it('texto final dos cards, ficha visual pelo id, referência a não repetir e as mesmas regras', () => {
    const pages = carouselDirectorCards(fixedDeck(), { roles: ['cover', 'development', 'proof', 'turn', 'closing'] });
    const { system, user } = buildCarouselDirectorPrompt({
      pages, thesis: 'Pão de verdade', brief: 'Padaria', language: 'pt-BR', referenceVisualAnalysis: ZEUS5_REFERENCE,
      subjects: [{ id: 'rosa', en: 'Baker woman in her 50s with short grey hair and a green apron', person: true }], ownScript: true,
    });
    expect(system).toBe(CAROUSEL_DIRECTOR_SYSTEM_PROMPT);
    expect(user.startsWith('TAREFA: dirigir as imagens')).toBe(true);
    expect(user).toContain('exatamente estes index: [1,2,4,5]');
    expect(user).toContain('"title":"O começo"');
    expect(user).toContain('Ideia central do roteiro: Pão de verdade');
    expect(user).toContain('SUJEITOS DO MATERIAL');
    expect(user).toContain('"id":"rosa"');
    expect(user).toContain('IDENTIDADE A NÃO REPETIR');
    expect(user).toContain('cabelo cacheado');
    expect(user).toContain('roteiro próprio');
    expect(user).not.toContain('Cada personagem aparece em no máximo');
  });
});

describe('aplicação nos cards', () => {
  it('estilo fixo: só imageQuery muda, curta (até 280), com o elenco e sem id', () => {
    const slides = fixedDeck();
    const pages = carouselDirectorCards(slides);
    const value = parseCreativeDirectorResponse(direction(pages.map(page => page.index)));
    const { slides: next } = applyCarouselDirection(slides, value, { pages });
    expect(next[0].imageQuery).toMatch(/^baker, 60s, grey ponytail, round face: the baker shaping dough at dawn/);
    expect(next[0].imageQuery.length).toBeLessThanOrEqual(280);
    expect(next[0].imageQuery).not.toMatch(/\bc1\b/);
    // Cena sem elenco diz ao gerador que não há gente.
    expect(next[1].imageQuery).toContain('Objects only, nobody in the frame');
    expect(next[2]).toBe(slides[2]);
    next.forEach((slide, index) => {
      const { imageQuery: _a, ...rest } = slide;
      const { imageQuery: _b, ...before } = slides[index];
      expect(rest).toEqual(before);
    });
    expect(carouselFixedImageQuery({ subject: 'x'.repeat(260), action: 'y'.repeat(100), setting: 'kitchen' }).length).toBeLessThanOrEqual(280);
  });

  it('sujeito da ficha visual pelo id é gente: sem a nota de cena vazia e conta como cena com pessoa', () => {
    const slides = [card('A'), card('B'), card('C'), card('D')];
    const pages = carouselDirectorCards(slides);
    const raw = {
      centralIdea: 'X', cast: [],
      scenes: pages.map((page, order) => ({ index: page.index, cast: [], pageIdea: 'p', visualMetaphor: 'm',
        subject: order === 0 ? 'rosa kneading dough' : `bread ${order}`, setting: ['bakery', 'kitchen', 'street', 'garden'][order], shot: ['close-up', 'wide', 'overhead', 'low angle'][order] })),
    };
    const value = parseCreativeDirectorResponse(raw, { allowEmptyCast: true });
    const { slides: next } = applyCarouselDirection(slides, value, { pages, knownPeople: ['rosa'] });
    expect(next[0].imageQuery).not.toContain('nobody');
    expect(next[1].imageQuery).toContain('nobody');
    expect(auditCreativeDirection(value, null, { pages, product: 'carousel', knownPeople: ['rosa'] })).toEqual([]);
  });
});

describe('na geração do carrossel', () => {
  it('estilo fixo: redação → revisão → diretor; uma chamada a mais; texto igual; só cards com imagem', async () => {
    const { ai, kinds, prompts } = fakeAI({ draft: { caption: 'Legenda.', slides: fixedDeck() } });
    const onStage = vi.fn();
    const output = await generateReviewedCarousel({ prompt: 'Padaria', config: fixedConfig(), aiOptions: { contentLanguage: 'pt-BR' }, onStage }, ai);
    expect(kinds).toEqual(['writing', 'review', 'director']);
    expect(onStage.mock.calls.map(call => call[0])).toContain('directing');
    expect(prompts[0].prompt).toContain('"title":"Um exemplo"');
    expect(prompts[0].prompt).toContain('Tom próximo.');
    expect(prompts[0].prompt).toContain('Carrossel sobre a padaria do bairro.');
    // Até 8192 de saída: conta 1 pedido de texto na cota, como na apresentação.
    expect(prompts[0].options.maxTokens).toBe(6000);
    const slides = output.result.slides;
    expect(slides.map(slide => slide.title)).toEqual(['Capa', 'O começo', 'Números', 'Um exemplo', 'Fecho']);
    expect(slides[2].imageQuery).toBe('');
    expect(slides[0].imageQuery).toMatch(/^baker, 60s/);
    expect(output.creativeDirection).toMatchObject({ status: 'applied', attempts: 1, centralIdea: 'A padaria acorda antes do bairro.', cast: CAST });
  });

  it('sem imagens (sem a marca do app) ou sem card com imagem: nenhuma chamada a mais', async () => {
    const off = fakeAI({ draft: { caption: '', slides: fixedDeck() } });
    const plain = await generateReviewedCarousel({ prompt: 'Tema', config: fixedConfig({ carouselCreativeDirector: false }) }, off.ai);
    expect(off.kinds).toEqual(['writing', 'review']);
    expect(plain.creativeDirection).toBeUndefined();
    const none = fakeAI({ draft: { caption: '', slides: fixedDeck().map(slide => ({ ...slide, imageQuery: '' })) } });
    await generateReviewedCarousel({ prompt: 'Tema', config: fixedConfig() }, none.ai);
    expect(none.kinds).toEqual(['writing', 'review']);
  });

  it('respeita a quantidade de imagens: card cortado não ganha cena', async () => {
    const deck = [card('Capa'), card('Passo 1'), card('Passo 2'), card('Passo 3'), card('Exemplo'), card('Dados'), card('Fecho')];
    const { ai, prompts } = fakeAI({ draft: { caption: '', slides: deck } });
    const output = await generateReviewedCarousel({ prompt: 'Tema', config: fixedConfig({ count: 7, carouselImageDensity: 'auto' }) }, ai);
    const kept = output.imageDensity.kept.map(index => index + 1);
    expect(prompts[0].prompt).toContain(`exatamente estes index: ${JSON.stringify(kept)}`);
    output.result.slides.forEach((slide, index) => {
      if (!output.imageDensity.kept.includes(index)) expect(slide.imageQuery).toBe('');
    });
  });

  it('falha do diretor não para a geração: pedidos de antes e motivo registrado', async () => {
    const invalid = fakeAI({ draft: { caption: '', slides: fixedDeck() }, director: { edits: [] } });
    const output = await generateReviewedCarousel({ prompt: 'Tema', config: fixedConfig() }, invalid.ai);
    expect(invalid.kinds.filter(kind => kind === 'director')).toHaveLength(2);
    expect(output.result.slides.map(slide => slide.imageQuery)).toEqual(fixedDeck().map(slide => slide.imageQuery));
    expect(output.creativeDirection).toMatchObject({ status: 'failed', attempts: 2, reason: 'invalid_response' });
    // Cota ou sessão: nenhuma segunda chamada paga.
    const quota = fakeAI({ draft: { caption: '', slides: fixedDeck() }, director: Object.assign(new Error('cota'), { code: 'text_quota_exhausted', status: 429 }) });
    const kept = await generateReviewedCarousel({ prompt: 'Tema', config: fixedConfig() }, quota.ai);
    expect(quota.kinds.filter(kind => kind === 'director')).toHaveLength(1);
    expect(kept.creativeDirection).toMatchObject({ status: 'failed', reason: 'access_interrupted' });
  });

  it('cancelamento durante o diretor propaga', async () => {
    const controller = new AbortController();
    const { ai } = fakeAI({ draft: { caption: '', slides: fixedDeck() }, director: () => { controller.abort(); return direction([1, 2, 4, 5]); } });
    await expect(generateReviewedCarousel({ prompt: 'Tema', config: fixedConfig(), aiOptions: { signal: controller.signal } }, ai)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('Livre social: cena dirigida em scene, socialPlan e imageQuery; luz e grafismos do card ficam', async () => {
    const design = (extra = {}) => ({ family: 'editorial', ground: 'photo', photo: 'full', block: 'none', emphasis: [], icons: [], ...extra });
    const scene = subject => ({ subject, wardrobe: '', action: '', expression: '', setting: 'Studio', light: 'Soft window light', graphics: 'none', shot: 'medium' });
    const deck = [
      { title: 'Capa', subtitle: 'Abertura.', imageQuery: '', scene: scene('Person with bread'), design: design(), presentationBlocks: [] },
      { title: 'Sem foto', subtitle: 'Texto.', imageQuery: '', scene: null, design: design({ ground: 'bg', photo: 'none' }), presentationBlocks: [] },
      { title: 'Forno', subtitle: 'Calor.', imageQuery: '', scene: scene('Person at oven'), design: design(), presentationBlocks: [] },
      { title: 'Fecho', subtitle: 'Comente.', imageQuery: '', scene: scene('Person waving'), design: design(), presentationBlocks: [] },
    ];
    const { ai, prompts } = fakeAI({ draft: { deckDesign: {}, visualDirection: {}, caption: '', slides: deck } });
    const output = await generateReviewedCarousel({ prompt: 'Padaria', config: fixedConfig({ count: 4 }),
      socialFree: { formato: 'carrossel', referenceVisualAnalysis: ZEUS5_REFERENCE } }, ai);
    expect(prompts[0].prompt).toContain('exatamente estes index: [1,3,4]');
    expect(prompts[0].prompt).toContain('cabelo cacheado');
    const slides = output.result.slides;
    const first = slides[0];
    expect(first.scene).toMatchObject({ director: true, cast: ['c1'], pageIdea: 'Ideia 1', light: 'Soft window light', graphics: 'none' });
    expect(first.scene.subject).not.toMatch(/\bc1\b/);
    expect(first.socialPlan.scene).toEqual(first.scene);
    expect(first.imageQuery).toBe(presentationSceneQuery(first.scene));
    expect(output.socialPlan.cards[0].scene).toEqual(first.scene);
    expect(slides[1]).toMatchObject({ scene: null, imageQuery: '' });
    expect(slides[2].scene.subject).toContain('nobody in the frame');
    expect(slides.map(slide => [slide.title, slide.subtitle])).toEqual(deck.map(slide => [slide.title, slide.subtitle]));
    expect(output.socialPlan.referenceVisualAnalysis).toBeTruthy();
  });

  it('Já tenho o roteiro: o diretor dirige as imagens e não muda uma letra do texto', async () => {
    const blocks = ['Título: Pão de verdade\nFermentação longa.', 'Título: O forno\nAs 4h da manhã.', 'Título: Venha provar\nRua das Flores, 10.'];
    const ownScript = { count: 3, format: 'labels', preamble: '', blocks: blocks.map((text, index) => ({ number: index + 1, text })) };
    const literal = blocks.map(text => {
      const [first, ...rest] = text.split('\n');
      return { title: first.replace(/^Título: /, ''), subtitle: rest.join('\n'), imageQuery: `photo for ${first}` };
    });
    const run = async flag => {
      const fake = fakeAI({ draft: { caption: 'Legenda.', slides: literal } });
      const output = await generateReviewedCarousel({ prompt: 'PEDIDO', config: fixedConfig({ count: 3, densityId: '1_2', ownScript, explicitCardScript: ownScript, carouselCreativeDirector: flag }) }, fake.ai);
      return { output, fake };
    };
    const before = await run(false);
    const after = await run(true);
    expect(after.fake.kinds.at(-1)).toBe('director');
    expect(after.fake.prompts[0].prompt).toContain('roteiro próprio');
    const text = slides => slides.map(({ imageQuery: _ignored, ...rest }) => rest);
    expect(text(after.output.result.slides)).toEqual(text(before.output.result.slides));
    expect(after.output.result.caption).toBe(before.output.result.caption);
    expect(after.output.reviewStatus).toBe('literal');
    expect(after.output.result.slides[0].imageQuery).not.toBe(before.output.result.slides[0].imageQuery);
  });
});

describe('imagem do Livre social com cena dirigida', () => {
  const directedScene = {
    subject: 'baker, 60s: shaping dough', action: 'shaping; key element: dough', setting: 'bakery', shot: 'close-up', light: 'dawn', graphics: 'none',
    director: true, cast: ['c1'], pageIdea: 'p', visualMetaphor: 'm',
  };
  const socialSlide = (overrides = {}) => ({
    id: 'k1', socialPresetId: 'social_free', socialFreeDesign: { photo: 'full', ground: 'photo' }, imageQuery: presentationSceneQuery(directedScene),
    socialPlan: { kind: 'social_free', formato: 'carrossel', scene: { ...directedScene }, design: { photo: 'full' } }, ...overrides,
  });
  const kitRefs = [{ id: 'kit1', url: 'data:image/png;base64,AAAA' }];

  it('sem a foto de estilo do kit quando a leitura está gravada; o estilo vai escrito, sem a pessoa da referência', () => {
    const slide = socialSlide();
    const refs = presentationStyleAttachments({ slide, baseRefs: kitRefs, referenceVisualAnalysis: ZEUS5_REFERENCE, fmt: 'carrossel' });
    expect(refs).toEqual([]);
    const parts = composeImageDirection({ styleKit: { refImages: kitRefs }, slide, fmt: 'carrossel', referenceVisualAnalysis: ZEUS5_REFERENCE, baseReferenceCount: 0 });
    expect(parts.directedPrompt.referenceDirection).toContain(`Palette: ${ZEUS5_REFERENCE.evidence.palette}`);
  });

  it('qualquer condição faltando: anexos e leitura como antes', () => {
    const base = { baseRefs: kitRefs, referenceVisualAnalysis: ZEUS5_REFERENCE, fmt: 'carrossel' };
    expect(presentationStyleAttachments({ ...base, slide: socialSlide({ socialPlan: { kind: 'social_free', scene: { subject: 'Clay' } } }) })).toBe(kitRefs);
    expect(presentationStyleAttachments({ ...base, slide: socialSlide({ imageQuery: 'my own rewritten scene' }) })).toBe(kitRefs);
    expect(presentationStyleAttachments({ ...base, slide: socialSlide(), referenceVisualAnalysis: null })).toBe(kitRefs);
    expect(presentationStyleAttachments({ ...base, slide: socialSlide(), formatViews: { carrossel: { slides: { k1: { socialFreeDesign: null } } } } })).toBe(kitRefs);
    // Estilo fixo (sem Livre social): nada muda.
    expect(presentationStyleAttachments({ ...base, slide: { id: 'f1', imageQuery: 'bread' } })).toBe(kitRefs);
    // Cena não dirigida com anexo: síntese como antes.
    const parts = composeImageDirection({ styleKit: { refImages: kitRefs }, slide: socialSlide({ socialPlan: { kind: 'social_free', scene: { subject: 'Clay' } } }), fmt: 'carrossel', referenceVisualAnalysis: ZEUS5_REFERENCE, baseReferenceCount: 1 });
    expect(parts.directedPrompt.referenceDirection).toBe(ZEUS5_REFERENCE.synthesis);
  });
});

describe('ligação no app', () => {
  it('só numa geração nova de carrossel que pede imagens agora; diagnóstico gravado no projeto', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync(new URL('../../ViralCarrossel.jsx', import.meta.url), 'utf8');
    expect(source).toContain('carouselCreativeDirector: !isPresentationGeneration && !!fetchImagesNow && !!hasOpenAI && !remix,');
    expect(source).toContain('...(carouselReviewed ? { carouselPlan: carouselReviewed.plan } : {}),');
    expect(source).toContain("directing: [2, 'Dirigindo as cenas das imagens'],");
    expect(source).toContain('carouselCreativeDirection: !isPresentationGeneration && carouselCreativeDirection ? carouselCreativeDirection : null,');
  });
});

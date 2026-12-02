// Revisão independente do diretor criativo (02/12) e ensaio real no modelo de
// texto (zai glm-4.7, ZEUS 5, 10 páginas com foto): campos de cena vieram em
// português, 8 de 10 cenas citavam mesa ou monitor, "Medium shot, frontal" e
// "Medium shot, levemente baixo" contavam como enquadramentos diferentes, e um
// "Homem de óculos" sem elenco contava como cena sem pessoa.
import { describe, expect, it, vi } from 'vitest';
import {
  auditCreativeDirection, buildCreativeDirectorPrompt, mergeCreativeDirection, parseCreativeDirectorResponse,
  referenceIdentityToAvoid, runCreativeDirector,
} from '../../src/utils/creative-director.js';
import { composeImageDirection } from '../../src/utils/image-direction.js';
import { PRESENTATION_SCENE_LIMITS, presentationSceneQuery } from '../../src/utils/presentation-plan.js';
import { planImagePrompt } from '../../src/utils/ai-client.js';
import { ZEUS5_REFERENCE, zeus5Plan } from './fixtures/zeus5-plan.js';

// Deck de 6 páginas com foto: limites 2 por personagem, 2 de mesa, 2 por
// enquadramento, 2 por lugar e ao menos 1 cena sem pessoa.
const plan6 = () => {
  const plan = zeus5Plan();
  plan.slides = plan.slides.slice(0, 5).concat(plan.slides[6]);
  plan.slides.forEach((slide, order) => { slide.index = order + 1; });
  return plan;
};
const CAST = [
  { id: 'c1', role: 'baker', age: '60s', look: 'bald, grey beard', wardrobe: 'white apron' },
  { id: 'c2', role: 'mechanic', age: '30s', look: 'short black hair', wardrobe: 'blue overalls' },
  { id: 'c3', role: 'florist', age: '20s', look: 'brown ponytail', wardrobe: 'green apron' },
];
const base = () => ({
  centralIdea: 'O ZEUS devolve tempo ao dono.',
  cast: CAST.map(item => ({ ...item })),
  scenes: [1, 2, 3, 4, 5, 6].map((index, order) => ({
    index, cast: order === 2 ? [] : [['c1', 'c2', 'c3', 'c1', 'c2', 'c3'][order]],
    subject: order === 2 ? 'a ring of keys on a padlock' : 'owner at work', action: `action ${index}`,
    setting: ['bakery counter', 'garage bay', 'locksmith bench', 'flower stall', 'parking lot', 'riverside path'][order],
    keyElement: `object ${index}`, shot: ['close-up', 'medium shot', 'wide shot', 'overhead view', 'low angle', 'profile view'][order],
    pageIdea: `Ideia ${index}`, visualMetaphor: `metaphor ${index}`,
  })),
});
const audit = (value, opts = {}) => auditCreativeDirection(parseCreativeDirectorResponse(value), plan6(), opts);
const codes = issues => issues.map(issue => issue.code);

describe('auditoria bilíngue (campos de cena em português)', () => {
  it('base sem problema', () => expect(audit(base())).toEqual([]));

  it('mesa, tela e home office contam como cena de mesa, com o termo achado', () => {
    const value = base();
    value.scenes[0].setting = 'Mesa de trabalho simples, parede lisa';
    value.scenes[1].keyElement = 'tela acesa com gráficos';
    value.scenes[3].subject = 'owner recostado no home office';
    expect(audit(value)).toEqual([{ code: 'desk_overused', index: 4, term: 'home office' }]);
  });

  it('enquadramento compara o tipo e ignora complementos', () => {
    const value = base();
    value.scenes[0].shot = 'Medium shot, frontal';
    value.scenes[1].shot = 'Medium shot, levemente baixo';
    value.scenes[3].shot = 'medium shot, over-the-shoulder';
    expect(codes(audit(value))).toEqual(['shot_overused']);
    const close = base();
    close.scenes[1].shot = 'Close-up nas mãos e fechadura';
    close.scenes[3].shot = 'close up on hands';
    expect(codes(audit(close))).toEqual(['shot_overused']);
  });

  it('pessoa sem elenco ("Homem de óculos", "woman") é sujeito genérico e não conta como cena sem pessoa', () => {
    const value = base();
    value.scenes[2].subject = 'Homem de óculos apontando para o monitor';
    expect(audit(value)).toEqual(expect.arrayContaining([{ code: 'generic_subject', index: 3 }, { code: 'few_peopleless' }]));
    const woman = base();
    woman.scenes[2].subject = 'a woman unlocking a padlock';
    expect(codes(audit(woman))).toEqual(expect.arrayContaining(['generic_subject', 'few_peopleless']));
  });

  it('identidade da referência: look, wardrobe do elenco e wardrobe da cena; nunca a ação', () => {
    const avoidTerms = referenceIdentityToAvoid(ZEUS5_REFERENCE).terms;
    expect(avoidTerms).toEqual(expect.arrayContaining(['watch', 'gold']));
    const verbo = base();
    verbo.scenes[0].action = 'watching the gold sunrise through the window';
    verbo.scenes[0].subject = 'owner watching the oven';
    expect(audit(verbo, { avoidTerms })).toEqual([]);
    const figurino = base();
    figurino.scenes[1].wardrobe = 'olive blazer over a white tee';
    expect(audit(figurino, { avoidTerms })).toEqual([{ code: 'reference_identity', index: 2, term: 'olive' }]);
  });
});

describe('prompt do diretor', () => {
  it('reforça cena em inglês com deck em português, ideia central curta em outras palavras e elenco coerente', () => {
    const { user } = buildCreativeDirectorPrompt({ plan: zeus5Plan(), language: 'pt-BR', referenceVisualAnalysis: ZEUS5_REFERENCE });
    expect(user).toMatch(/SEMPRE em inglês, mesmo com o deck em português/);
    expect(user).toMatch(/centralIdea[^\n]*suas palavras[^\n]*até 20 palavras[^\n]*não copie a tese/);
    expect(user).toMatch(/role, age, look e wardrobe descrevem a mesma pessoa/);
    expect(user).toMatch(/mesa, escrivaninha, notebook, computador, monitor, tela, home office/);
  });
});

describe('reparo', () => {
  it('lista os slides com mesa e o termo achado', async () => {
    const bad = base();
    bad.scenes[0].setting = 'Mesa de trabalho simples';
    bad.scenes[1].keyElement = 'notebook aberto';
    bad.scenes[3].setting = 'escrivaninha de madeira';
    const prompts = [];
    const ai = vi.fn(async prompt => { prompts.push(prompt); return prompts.length === 1 ? bad : base(); });
    const { diagnostics } = await runCreativeDirector({ plan: plan6() }, ai);
    expect(diagnostics.status).toBe('applied');
    expect(prompts[1]).toMatch(/slide 1 \(mesa\); slide 2 \(notebook\); slide 4 \(escrivaninha\)/);
  });
  // Ensaio real (02/12): só com o código shot_overused o reparo trocou mesa e
  // roupa, mas deixou 5 "medium shot" em 10. O reparo diz quantos e quais.
  it('lista os enquadramentos repetidos com os slides', async () => {
    const bad = base();
    bad.scenes[0].shot = 'Medium shot, frontal';
    bad.scenes[2].shot = 'medium shot';
    bad.scenes[4].shot = 'Medium shot, levemente baixo';
    const prompts = [];
    const ai = vi.fn(async prompt => { prompts.push(prompt); return prompts.length === 1 ? bad : base(); });
    await runCreativeDirector({ plan: plan6() }, ai);
    expect(prompts[1]).toMatch(/ENQUADRAMENTOS REPETIDOS \(máximo 2 por tipo\): medium em 4 slides \(1, 2, 3, 5\)/);
  });
  it('diz qual traço da referência apareceu no elenco', async () => {
    const bad = base();
    bad.cast[1].wardrobe = 'charcoal blazer over blue blouse';
    const prompts = [];
    const ai = vi.fn(async prompt => { prompts.push(prompt); return prompts.length === 1 ? bad : base(); });
    await runCreativeDirector({ plan: plan6(), referenceVisualAnalysis: ZEUS5_REFERENCE }, ai);
    expect(prompts[1]).toMatch(/TRAÇOS DA REFERÊNCIA NO ELENCO: c2 \(blazer\)/);
  });
});

describe('falha de acesso no diretor', () => {
  it.each([401, 402, 403, 429])('HTTP %i: uma chamada só, failed com o motivo', async status => {
    const ai = vi.fn(async () => { throw Object.assign(new Error('sem acesso'), { status }); });
    const plan = plan6();
    const output = await runCreativeDirector({ plan }, ai);
    expect(ai).toHaveBeenCalledTimes(1);
    expect(output.diagnostics).toMatchObject({ status: 'failed', attempts: 1, reason: 'access_interrupted' });
    expect(output.plan.slides.map(slide => slide.scene)).toEqual(plan.slides.map(slide => slide.scene));
  });
  it('código de cota sem status também para na primeira', async () => {
    const ai = vi.fn(async () => { throw Object.assign(new Error('cota'), { code: 'text_quota_exhausted' }); });
    await runCreativeDirector({ plan: plan6() }, ai);
    expect(ai).toHaveBeenCalledTimes(1);
  });
});

describe('cena dirigida guarda elemento-chave e metáfora', () => {
  it('ação longa não apaga keyElement nem visualMetaphor', () => {
    const plan = plan6();
    const value = base();
    value.scenes[0].action = 'kneading a long rope of dough '.repeat(10);
    value.scenes[0].keyElement = 'brass bell';
    value.scenes[0].visualMetaphor = 'the bell rings by itself';
    const scene = mergeCreativeDirection(plan, parseCreativeDirectorResponse(value), {}).slides[0].scene;
    expect(scene.action).toContain('key element: brass bell');
    expect(scene.action).toContain('visual metaphor: the bell rings by itself');
    expect(scene.action.length).toBeLessThanOrEqual(240);
  });
});

describe('orçamento do pedido dirigido com as cenas dos outros slides (rota sjinn, 4000)', () => {
  // Na geração real deckSlides sempre vai: duas linhas de variação são núcleo.
  // Com as linhas de variação, nem a cena do roteiro no teto cabia nos 4000
  // (antes desta branch); a régua é não piorar: com a mesma leitura e as
  // mesmas regras, a cena dirigida sem anexo não pede mais que a cena do
  // roteiro no teto com o anexo.
  const words = (chars, seed) => Array.from({ length: Math.ceil(chars / 7) }, (_, i) => `w${seed}x${i % 100}`).join(' ').slice(0, chars);
  const referenceWith = restrictions => ({ ...ZEUS5_REFERENCE, synthesis: words(800, 'r'),
    evidence: { ...ZEUS5_REFERENCE.evidence, palette: words(360, 'p'), finish: words(360, 'f'), graphics: words(360, 'g') },
    direction: { ...ZEUS5_REFERENCE.direction, restrictions } });
  const card = scene => ({ id: `s${Math.random()}`, presentationPresetId: 'presentation_free', presentationCompositionVersion: 3,
    presentationFreeDesign: { photo: 'half', ground: 'bg' },
    presentationPlan: { scene, avoid: words(200, 'a'), imageRules: [words(240, 'i'), words(240, 'j')] }, imageQuery: presentationSceneQuery(scene) });
  const directed = seed => {
    const plan = zeus5Plan(); plan.slides = plan.slides.slice(0, 1);
    const value = { centralIdea: 'x', cast: [{ id: 'c1', role: words(240, `${seed}r`), age: '60s', look: words(240, `${seed}l`), wardrobe: words(240, `${seed}w`) }],
      scenes: [{ index: 1, cast: ['c1'], pageIdea: 'p', ...Object.fromEntries(['subject', 'wardrobe', 'action', 'keyElement', 'visualMetaphor', 'expression', 'setting', 'light', 'graphics', 'shot']
        .map(key => [key, words(240, `${seed}${key}`)])) }] };
    return mergeCreativeDirection(plan, parseCreativeDirectorResponse(value), {}).slides[0].scene;
  };
  const roteiro = seed => Object.fromEntries(Object.entries(PRESENTATION_SCENE_LIMITS).map(([key, chars]) => [key, words(chars, `${seed}${key}`)]));
  const core = (makeScene, attachments, reference) => {
    const deck = [0, 1, 2, 3].map(seed => card(makeScene(seed)));
    const parts = composeImageDirection({ styleKit: attachments ? { refImages: [{ id: 'k', url: 'data:image/png;base64,AA' }] } : {}, slide: deck[0], fmt: 'apresentacao',
      referenceVisualAnalysis: reference, baseReferenceCount: attachments, deckSlides: deck, slideIndex: 0, presentationPanel: true });
    return planImagePrompt(deck[0].imageQuery, {}, parts, { route: 'sjinn' });
  };
  it('sem anexo, a cena dirigida não pede mais que a cena do roteiro no teto com anexo', () => {
    for (const restrictions of [[], Array.from({ length: 6 }, () => words(180, 'x')), Array.from({ length: 6 }, (_, i) => words(180, `x${i}`))]) {
      const reference = referenceWith(restrictions);
      const directedChars = core(directed, 0, reference).diagnostics.coreChars;
      const plannedChars = core(roteiro, 1, reference).diagnostics.coreChars;
      expect(directedChars).toBeLessThanOrEqual(plannedChars);
    }
  });
});

describe('campos novos sobrevivem a gravar, reabrir e à cópia local', () => {
  it('scene.director, pageIdea, visualMetaphor, cast, plan.cast e plan.creativeDirection', async () => {
    const { ensureDocShape } = await import('../../src/utils/doc-schema.js');
    const { compactLibraryForLocalCopy, expandLibraryFromLocalCopy } = await import('../../src/utils/local-library-compact.js');
    const { applyCreativeDirectionToDraft } = await import('../../src/utils/creative-director.js');
    const plan = mergeCreativeDirection(plan6(), parseCreativeDirectorResponse(base()), { status: 'applied', attempts: 1 });
    const slides = plan.slides.map(entry => ({ id: `s${entry.index}`, title: 't', imageQuery: 'q', presentationPresetId: 'presentation_free',
      presentationCompositionVersion: 3, presentationPlan: { index: entry.index, scene: { subject: 'old' } } }));
    const draft = applyCreativeDirectionToDraft({ slides }, plan);
    const doc = { fmt: 'apresentacao', productKind: 'apresentacao', presentationPlan: plan, slides: draft.slides };
    const reopened = ensureDocShape(JSON.parse(JSON.stringify(doc)));
    const library = expandLibraryFromLocalCopy(JSON.parse(JSON.stringify(compactLibraryForLocalCopy([{ id: 'p1', doc: reopened }]))));
    for (const value of [reopened, library[0].doc]) {
      expect(value.presentationPlan.cast).toEqual(plan.cast);
      expect(value.presentationPlan.creativeDirection).toMatchObject({ status: 'applied', centralIdea: 'O ZEUS devolve tempo ao dono.' });
      expect(value.slides[0].presentationPlan.scene).toMatchObject({ director: true, cast: ['c1'], pageIdea: 'Ideia 1', visualMetaphor: 'metaphor 1' });
      expect(value.slides[0].imageQuery).toBe(presentationSceneQuery(plan.slides[0].scene));
    }
  });
});

// Teste real de imagem (02/12): cortes no meio da frase e cena com três
// personagens sem a própria cena.
describe('cortes legíveis no pedido dirigido', () => {
  it('metáfora longa não termina em palavra de ligação solta', () => {
    const value = base();
    value.scenes[0].visualMetaphor = 'A phone notification arriving while the assistant keeps working in the background of the shop';
    const scene = mergeCreativeDirection(plan6(), parseCreativeDirectorResponse(value), {}).slides[0].scene;
    const metaphor = scene.action.split('visual metaphor: ')[1];
    expect(metaphor.length).toBeLessThanOrEqual(80);
    expect(metaphor).not.toMatch(/\b(in|the|a|an|of|to|while)$/i);
  });

  it('cena com três personagens: a cena fica, o elenco encolhe para papel e idade', () => {
    const value = base();
    const long = 'woman with straight shoulder-length brown hair, glasses, slim build and a calm posture';
    value.cast.forEach(item => { item.look = long; });
    value.scenes[0].cast = ['c1', 'c2', 'c3'];
    value.scenes[0].subject = 'each one buried under piles of repetitive paperwork in their own corner';
    const scene = mergeCreativeDirection(plan6(), parseCreativeDirectorResponse(value), {}).slides[0].scene;
    expect(scene.subject).toContain('each one buried under piles of repetitive paperwork in their own corner');
    expect(scene.subject).toContain('baker, 60s and mechanic, 30s and florist, 20s');
    expect(scene.subject.length).toBeLessThanOrEqual(300);
  });

  it('estilo escrito corta na última cláusula inteira', () => {
    const card = {
      id: 's1', presentationPresetId: 'presentation_free', presentationCompositionVersion: 3, presentationFreeDesign: { photo: 'half', ground: 'bg' },
      presentationPlan: { scene: { subject: 'baker: kneading', action: 'kneading', setting: 'bakery', shot: 'close-up', director: true, cast: ['c1'] } },
      imageQuery: 'baker kneading',
    };
    const reference = { ...ZEUS5_REFERENCE, evidence: { ...ZEUS5_REFERENCE.evidence,
      palette: 'Fundo azul vibrante (#1631FC) dominante; elementos gráficos e highlights em amarelo (#F4FB27); tons terrosa (#DD9B69)',
      finish: 'Acabamento digital, com contornos brancos e amarelos definindo elementos gráficos; textura lisa, sem grão' } };
    const direction = composeImageDirection({ styleKit: {}, slide: card, fmt: 'apresentacao', referenceVisualAnalysis: reference, baseReferenceCount: 0 }).directedPrompt.referenceDirection;
    expect(direction).toContain('Palette: Fundo azul vibrante (#1631FC) dominante; elementos gráficos e highlights em amarelo (#F4FB27).');
    expect(direction).toContain('Finish: Acabamento digital, com contornos brancos e amarelos definindo elementos gráficos; textura lisa.');
  });
});

describe('teste real de imagem (02/12): sem anexo, a referência não volta pelo texto', () => {
  const card = scene => ({
    id: 's1', presentationPresetId: 'presentation_free', presentationCompositionVersion: 3, presentationFreeDesign: { photo: 'half', ground: 'bg' },
    presentationPlan: { scene }, imageQuery: presentationSceneQuery(scene),
  });
  const reference = { ...ZEUS5_REFERENCE, synthesis: 'Digital collage with vibrant blue background and white outlines. Central subject (person) with expressive gesture, surrounded by floating objects (laptop, calendar, shopping bag). High contrast, flat finish.' };

  it('o estilo escrito leva só as frases de estilo da síntese', () => {
    const scene = { subject: 'baker: kneading', action: 'kneading', setting: 'bakery', shot: 'close-up', director: true, cast: ['c1'] };
    const direction = composeImageDirection({ styleKit: {}, slide: card(scene), fmt: 'apresentacao', referenceVisualAnalysis: reference, baseReferenceCount: 0 }).directedPrompt.referenceDirection;
    expect(direction).toContain('Digital collage with vibrant blue background and white outlines. High contrast, flat finish.');
    expect(direction).not.toMatch(/laptop|shopping bag|Central subject/);
  });

  it('com o anexo, a síntese inteira continua', () => {
    const scene = { subject: 'baker: kneading', action: 'kneading', setting: 'bakery', shot: 'close-up', director: true, cast: ['c1'] };
    const direction = composeImageDirection({ styleKit: {}, slide: card(scene), fmt: 'apresentacao', referenceVisualAnalysis: reference, baseReferenceCount: 1 }).directedPrompt.referenceDirection;
    expect(direction).toBe(reference.synthesis);
  });

  it('cena sem elenco e sem gente avisa que não há pessoa; com gente no sujeito, não', () => {
    const value = base();
    const merged = mergeCreativeDirection(plan6(), parseCreativeDirectorResponse(value), {});
    expect(merged.slides[2].scene.subject).toBe('a ring of keys on a padlock. Objects only, nobody in the frame');
    value.scenes[2].subject = 'a crowd of people at a padlock';
    const withPeople = mergeCreativeDirection(plan6(), parseCreativeDirectorResponse(value), {});
    expect(withPeople.slides[2].scene.subject).toBe('a crowd of people at a padlock');
  });
});

describe('estilo escrito mantém instruções de estilo do deck', () => {
  it('"vary the people, gestures..." não é descrição da pessoa da referência', () => {
    const scene = { subject: 'baker: kneading', action: 'kneading', setting: 'bakery', shot: 'close-up', director: true, cast: ['c1'] };
    const synthesis = 'Duotone editorial photography on a deep indigo field. Leave a calm text region and vary the people, gestures, setting and framing.';
    const slide = { id: 's1', presentationPresetId: 'presentation_free', presentationCompositionVersion: 3, presentationFreeDesign: { photo: 'half', ground: 'bg' },
      presentationPlan: { scene }, imageQuery: presentationSceneQuery(scene) };
    const direction = composeImageDirection({ styleKit: {}, slide, fmt: 'apresentacao', referenceVisualAnalysis: { ...ZEUS5_REFERENCE, synthesis }, baseReferenceCount: 0 }).directedPrompt.referenceDirection;
    expect(direction.startsWith(synthesis)).toBe(true);
  });
});

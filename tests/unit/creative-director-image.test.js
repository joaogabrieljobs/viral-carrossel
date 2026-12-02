// Diretor criativo, estágio de imagem (desenho de 02/12): no Livre de
// apresentação, com cena do diretor e leitura da referência gravada, a foto de
// estilo do kit não vai anexada e o estilo vai em texto (síntese, paleta,
// acabamento e grafismos). Teste real de 02/12: com a foto anexada o gerador
// copiava raio, retícula, seta e pose da referência.
import { describe, expect, it } from 'vitest';
import { composeImageDirection, presentationStyleAttachments } from '../../src/utils/image-direction.js';
import { PRESENTATION_SCENE_LIMITS, presentationSceneQuery } from '../../src/utils/presentation-plan.js';
import { mergeCreativeDirection, parseCreativeDirectorResponse } from '../../src/utils/creative-director.js';
import { zeus5Plan } from './fixtures/zeus5-plan.js';
import { planImagePrompt } from '../../src/utils/ai-client.js';
import { ZEUS5_REFERENCE } from './fixtures/zeus5-plan.js';

const directedScene = {
  subject: 'mechanic, 30s, short black hair: owner checking a phone', wardrobe: 'blue overalls', action: 'Reading a booking; key element: phone; visual metaphor: calendar filling itself',
  expression: 'calm', setting: 'garage bay', light: 'daylight', graphics: 'white outline', shot: 'medium shot',
  director: true, cast: ['c2'], pageIdea: 'A agenda se organiza sozinha.', visualMetaphor: 'calendar filling itself',
};
const slide = (overrides = {}) => ({
  id: 's1', presentationPresetId: 'presentation_free', presentationCompositionVersion: 3,
  presentationFreeDesign: { photo: 'half', ground: 'bg' },
  presentationPlan: { scene: { ...directedScene } }, imageQuery: presentationSceneQuery(directedScene), ...overrides,
});
const kitRefs = [{ id: 'kit1', url: 'data:image/png;base64,AAAA' }];
const styleKit = { refImages: kitRefs };

describe('presentationStyleAttachments', () => {
  const base = { slide: slide(), baseRefs: kitRefs, referenceVisualAnalysis: ZEUS5_REFERENCE, fmt: 'apresentacao' };
  it('Livre de apresentação + cena do diretor + leitura com síntese: sem anexo de estilo', () => {
    expect(presentationStyleAttachments(base)).toEqual([]);
  });
  it('qualquer condição faltando: anexos como hoje', () => {
    expect(presentationStyleAttachments({ ...base, fmt: 'carrossel' })).toBe(kitRefs);
    expect(presentationStyleAttachments({ ...base, slide: slide({ presentationPresetId: 'presentation_editorial' }) })).toBe(kitRefs);
    expect(presentationStyleAttachments({ ...base, slide: slide({ presentationPlan: { scene: { ...directedScene, director: false } } }) })).toBe(kitRefs);
    expect(presentationStyleAttachments({ ...base, slide: slide({ presentationPlan: { scene: { subject: 'Person at a desk' } } }) })).toBe(kitRefs);
    expect(presentationStyleAttachments({ ...base, referenceVisualAnalysis: null })).toBe(kitRefs);
    expect(presentationStyleAttachments({ ...base, referenceVisualAnalysis: { ...ZEUS5_REFERENCE, synthesis: '' } })).toBe(kitRefs);
    // Referência do próprio card (@rótulo, produto) continua anexada.
    const withCardRef = slide({ imageReferences: [{ id: 'p1', mention: 'produto', dataUrl: 'data:image/png;base64,BBBB' }] });
    expect(presentationStyleAttachments({ ...base, slide: withCardRef, baseRefs: ['card'] })).toEqual(['card']);
  });
});

describe('estilo escrito quando a foto de estilo sai', () => {
  it('sem anexo: síntese + paleta + acabamento + grafismos, sem bloco de referência', () => {
    const card = slide();
    const refs = presentationStyleAttachments({ slide: card, baseRefs: kitRefs, referenceVisualAnalysis: ZEUS5_REFERENCE, fmt: 'apresentacao' });
    const parts = composeImageDirection({ styleKit, slide: card, fmt: 'apresentacao', referenceVisualAnalysis: ZEUS5_REFERENCE, baseReferenceCount: refs.length });
    const direction = parts.directedPrompt.referenceDirection;
    expect(direction.startsWith(ZEUS5_REFERENCE.synthesis)).toBe(true);
    expect(direction).toContain(`Palette: ${ZEUS5_REFERENCE.evidence.palette}`);
    expect(direction).toContain(`Finish: ${ZEUS5_REFERENCE.evidence.finish}`);
    expect(direction).toContain(`Graphics: ${ZEUS5_REFERENCE.evidence.graphics}`);
    expect(parts.referenceCount).toBe(0);
    const plan = planImagePrompt(card.imageQuery, {}, parts, { route: 'sjinn' });
    expect(plan.status).toBe('ready');
    expect(plan.prompt).toContain('Palette: Azul #1F4FFF');
    expect(plan.prompt).not.toContain('REFERENCE ROLES');
    expect(plan.prompt).not.toContain('STYLE REFERENCE');
    expect(plan.prompt).toContain('visual metaphor: calendar filling itself');
  });

  it('com anexo: pedido igual ao de hoje (só a síntese)', () => {
    const card = slide({ presentationPlan: { scene: { ...directedScene, director: undefined } } });
    const parts = composeImageDirection({ styleKit, slide: card, fmt: 'apresentacao', referenceVisualAnalysis: ZEUS5_REFERENCE, baseReferenceCount: 1 });
    expect(parts.directedPrompt.referenceDirection).toBe(ZEUS5_REFERENCE.synthesis);
    const plan = planImagePrompt(card.imageQuery, {}, parts, { route: 'sjinn' });
    expect(plan.prompt).toContain('REFERENCE ROLES');
    expect(plan.prompt).not.toContain('Palette: Azul');
  });

  it('estilos fixos e Livre social não mudam', () => {
    const fixed = slide({ presentationPresetId: 'presentation_editorial' });
    delete fixed.presentationFreeDesign;
    expect(composeImageDirection({ styleKit, slide: fixed, fmt: 'apresentacao', referenceVisualAnalysis: ZEUS5_REFERENCE, baseReferenceCount: 0 }).directedPrompt).toBeUndefined();
  });
});

describe('orçamento do pedido dirigido no pior caso (rota sjinn, 4000)', () => {
  const words = chars => Array.from({ length: Math.ceil(chars / 7) }, (_, i) => `word${i % 100}`).join(' ').slice(0, chars);
  const reference = { ...ZEUS5_REFERENCE, synthesis: words(800),
    evidence: { ...ZEUS5_REFERENCE.evidence, palette: words(360), finish: words(360), graphics: words(360) },
    direction: { ...ZEUS5_REFERENCE.direction, restrictions: Array.from({ length: 6 }, () => words(180)) } };
  const prompt = (scene, baseReferenceCount) => {
    const card = slide({ presentationPlan: { scene, avoid: words(200), imageRules: [words(240), words(240)] }, imageQuery: presentationSceneQuery(scene) });
    const parts = composeImageDirection({ styleKit: baseReferenceCount ? styleKit : {}, slide: card, fmt: 'apresentacao', referenceVisualAnalysis: reference, baseReferenceCount });
    return planImagePrompt(card.imageQuery, {}, parts, { route: 'sjinn' });
  };
  it('cena dirigida com todos os campos no teto e estilo escrito ainda cabe', () => {
    const plan = zeus5Plan(); plan.slides = plan.slides.slice(0, 1);
    const direction = parseCreativeDirectorResponse({ centralIdea: 'x', cast: [{ id: 'c1', role: words(240), age: '60s', look: words(240), wardrobe: words(240) }],
      scenes: [{ index: 1, cast: ['c1'], pageIdea: 'p', ...Object.fromEntries(['subject', 'action', 'keyElement', 'visualMetaphor', 'expression', 'setting', 'light', 'graphics', 'shot'].map(key => [key, words(240)])) }] });
    const scene = mergeCreativeDirection(plan, direction, {}).slides[0].scene;
    expect(prompt(scene, 0).status).toBe('ready');
    expect(prompt(scene, 1).status).toBe('ready');
    // Referência: a cena do roteiro no teto com anexo, como hoje.
    expect(prompt(Object.fromEntries(Object.entries(PRESENTATION_SCENE_LIMITS).map(([key, chars]) => [key, words(chars)])), 1).status).toBe('ready');
  });
});

describe('ViralCarrossel usa a função única nas três chamadas de imagem', () => {
  it('refImages e baseReferenceCount vêm de presentationStyleAttachments', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync(new URL('../../ViralCarrossel.jsx', import.meta.url), 'utf8');
    // Os três pontos (refazer uma imagem, geração e imagens do modelo) passam
    // os anexos pela função antes de refImages e baseReferenceCount.
    expect(source.match(/const baseRefs = presentationStyleAttachments\(/g)).toHaveLength(3);
    expect(source).not.toMatch(/const baseRefs = await (runAIJob\(\(\) => )?resolveImageReferences\(styleKit, (generationSnap|newSlides)/);
  });
});

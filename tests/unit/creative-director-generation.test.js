// Diretor criativo na geração planejada (decisão do João em 02/12): roda
// depois da redação e da revisão, sobre o texto final das páginas, e as cenas
// novas chegam aos campos que a imagem usa.
import { describe, expect, it, vi } from 'vitest';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { presentationSceneQuery } from '../../src/utils/presentation-plan.js';
import { ZEUS5_REFERENCE, zeus5Plan } from './fixtures/zeus5-plan.js';

const sources = [{ id: 'brief', text: 'O ZEUS organiza a operação do pequeno negócio.' }];
const deck = () => {
  const plan = zeus5Plan();
  plan.slides = plan.slides.slice(0, 6);
  plan.slides[5].visualRole = 'closing';
  return { ...plan, referenceVisualAnalysis: ZEUS5_REFERENCE };
};
const config = overrides => ({
  count: 6, presetId: 'apresentacao', presentationPath: 'pitch', presentationPlanning: true, freeDesign: true,
  planningContext: { brief: 'Apresentar o ZEUS para donos de pequenos negócios.', sources }, factualSource: sources[0].text,
  userInstructions: 'Tom direto.', ...overrides,
});
const TITLES = ['Seu negócio no automático', 'Delegar dá medo', 'Arquivos por toda parte', 'Feito para quem atende', 'Um roteador de IA', 'Comece hoje'];
const SUBTITLES = ['Menos tarefas repetidas.', 'Dados sensíveis pedem cuidado.', 'Horas perdidas procurando.', 'Serviço e comércio.', 'Vários provedores, um pedido.', 'Teste por trinta dias.'];
const positions = prompt => JSON.parse(prompt.match(/POSIÇÕES DESTA CHAMADA: (\[[\s\S]*?\])\nTÍTULOS JÁ ESCRITOS/)[1]).map(entry => entry.index);
const written = indexes => ({
  slides: indexes.map(index => ({
    title: TITLES[index - 1], eyebrow: index === 1 ? '' : 'O ZEUS', subtitle: SUBTITLES[index - 1], bodyAfterImage: '',
    imageQuery: '', speakerNotes: '', presentationBlocks: [],
  })), caption: '',
});
const direction = (indexes = [1, 2, 3, 4, 5]) => ({
  centralIdea: 'O ZEUS devolve tempo ao dono do pequeno negócio.',
  cast: [
    { id: 'c1', role: 'bakery owner', age: '60s', look: 'bald, grey beard', wardrobe: 'white apron' },
    { id: 'c2', role: 'mechanic', age: '30s', look: 'short black hair', wardrobe: 'blue overalls' },
    { id: 'c3', role: 'florist', age: '20s', look: 'brown ponytail', wardrobe: 'green apron' },
    { id: 'c4', role: 'accountant', age: '50s', look: 'silver hair', wardrobe: 'grey cardigan' },
  ],
  scenes: indexes.map((index, order) => ({
    index, cast: order === 2 ? [] : [['c1', 'c2', 'c3', 'c4', 'c1'][order]],
    subject: order === 2 ? 'a pile of unopened envelopes' : `owner at work ${index}`, action: `action ${index}`, expression: 'calm',
    setting: ['bakery counter', 'garage bay', 'kitchen table', 'flower shop', 'small office'][order], keyElement: `object ${index}`,
    light: 'daylight', graphics: 'white outline', shot: ['close-up', 'medium shot', 'overhead', 'wide shot', 'low angle'][order],
    pageIdea: `Ideia ${index}`, visualMetaphor: `metaphor ${index}`,
  })),
});

/** IA simulada que responde por etapa e registra a ordem. */
function fakeAI({ directorResponses = [direction()], writing = indexes => written(indexes) } = {}) {
  const kinds = [];
  const directorPrompts = [];
  const queue = [...directorResponses];
  const ai = vi.fn(async (prompt, options = {}) => {
    if (String(options.systemPrompt || '').includes('diretor criativo')) {
      kinds.push('director');
      directorPrompts.push(prompt);
      const next = queue.length > 1 ? queue.shift() : queue[0];
      if (next instanceof Error) throw next;
      return next;
    }
    if (prompt.includes('ETAPA DE REDAÇÃO EM LOTES')) { kinds.push('writing'); return writing(positions(prompt)); }
    if (String(options.systemPrompt || '').includes('planejador editorial')) {
      kinds.push('planning');
      // O planejador não devolve a leitura da referência: ela vem do contexto.
      const { referenceVisualAnalysis: _reference, ...plan } = deck();
      return plan;
    }
    kinds.push('review');
    return { edits: [] };
  });
  return { ai, kinds, directorPrompts };
}

describe('diretor criativo na geração planejada', () => {
  it('roda depois da redação e da revisão, recebe o texto final e as cenas chegam à imagem', async () => {
    const { ai, kinds, directorPrompts } = fakeAI();
    const onStage = vi.fn();
    const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: deck() }), onStage }, ai);
    // A revisão pode ter reparo (mais chamadas); o diretor vem por último.
    expect(kinds.slice(0, 3)).toEqual(['writing', 'writing', 'review']);
    expect(kinds.filter(kind => kind === 'director')).toHaveLength(1);
    expect(kinds.at(-1)).toBe('director');
    const stages = onStage.mock.calls.map(call => call[0]);
    expect(stages.indexOf('directing')).toBeGreaterThan(stages.indexOf('reviewing'));
    // Texto final das páginas, tese e instruções no pedido do diretor.
    expect(directorPrompts[0]).toContain('Delegar dá medo');
    expect(directorPrompts[0]).toContain('Dados sensíveis pedem cuidado.');
    expect(directorPrompts[0]).toContain('O ZEUS devolve tempo ao dono do pequeno negócio.');
    expect(directorPrompts[0]).toContain('Tom direto.');
    expect(directorPrompts[0]).toContain('cabelo cacheado');
    expect(output.plan.creativeDirection).toMatchObject({ status: 'applied', centralIdea: 'O ZEUS devolve tempo ao dono do pequeno negócio.' });
    expect(output.plan.cast).toHaveLength(4);
    const scene = output.plan.slides[1].scene;
    expect(scene).toMatchObject({ director: true, pageIdea: 'Ideia 2', visualMetaphor: 'metaphor 2' });
    expect(scene.subject).toMatch(/^mechanic, 30s, short black hair: owner at work 2/);
    expect(scene.action).toContain('visual metaphor: metaphor 2');
    const slide = output.result.slides[1];
    expect(slide.presentationPlan.scene).toEqual(scene);
    expect(slide.imageQuery).toBe(presentationSceneQuery(scene));
    expect(output.result.slides[5].imageQuery).toBe('');
    expect(output.result.slides[5].presentationPlan.scene).toBeNull();
    expect(output.planningDiagnostics.at(-1)).toMatchObject({ stage: 'directing', outcome: 'applied' });
  });

  it('com o roteiro gerado na hora também roda depois da redação', async () => {
    const { ai, kinds } = fakeAI();
    const output = await generateReviewedCarousel({ prompt: '', config: config({ planningContext: { ...config().planningContext, referenceVisualAnalysis: ZEUS5_REFERENCE } }) }, ai);
    expect(kinds.slice(0, 4)).toEqual(['planning', 'writing', 'writing', 'review']);
    expect(kinds.at(-1)).toBe('director');
    expect(output.plan.creativeDirection.status).toBe('applied');
  });

  it('JSON inválido duas vezes: mantém as cenas do roteiro e registra failed', async () => {
    const { ai, kinds } = fakeAI({ directorResponses: [{ edits: [] }] });
    const original = deck();
    const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: deck() }) }, ai);
    expect(kinds.filter(kind => kind === 'director')).toHaveLength(2);
    expect(output.plan.creativeDirection).toMatchObject({ status: 'failed', attempts: 2, reason: 'invalid_response' });
    expect(output.plan.slides.map(entry => entry.scene)).toEqual(original.slides.map(entry => entry.scene));
    expect(output.result.slides[1].imageQuery).toBe(presentationSceneQuery(original.slides[1].scene));
    expect(output.result.slides).toHaveLength(6);
  });

  it('erro de rede no diretor não para a geração', async () => {
    const { ai } = fakeAI({ directorResponses: [Object.assign(new Error('fora do ar'), { status: 503 })] });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: deck() }) }, ai);
    expect(output.plan.creativeDirection).toMatchObject({ status: 'failed', reason: 'request_failed' });
    expect(output.result.slides).toHaveLength(6);
  });

  it('cota ou assinatura no diretor: uma chamada só, a geração segue com as cenas do roteiro', async () => {
    const { ai, kinds } = fakeAI({ directorResponses: [Object.assign(new Error('sem cota'), { status: 402, code: 'payment_required' })] });
    const original = deck();
    const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: deck() }) }, ai);
    expect(kinds.filter(kind => kind === 'director')).toHaveLength(1);
    expect(output.plan.creativeDirection).toMatchObject({ status: 'failed', attempts: 1, reason: 'access_interrupted' });
    expect(output.plan.slides.map(entry => entry.scene)).toEqual(original.slides.map(entry => entry.scene));
    expect(output.result.slides).toHaveLength(6);
  });

  it('cancelamento durante o diretor propaga', async () => {
    const controller = new AbortController();
    const abort = Object.assign(new Error('cancelado'), { name: 'AbortError' });
    const { ai } = fakeAI({ directorResponses: [abort] });
    ai.mockImplementationOnce(async () => written([1, 2, 3])).mockImplementationOnce(async () => written([4, 5, 6]))
      .mockImplementationOnce(async () => ({ edits: [] }))
      .mockImplementationOnce(async () => { controller.abort(); throw abort; });
    await expect(generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: deck() }), aiOptions: { signal: controller.signal } }, ai))
      .rejects.toMatchObject({ name: 'AbortError' });
  });

  it('reparo: a segunda resposta corrige e é a usada', async () => {
    const bad = direction(); bad.centralIdea = '';
    const { ai, kinds, directorPrompts } = fakeAI({ directorResponses: [bad, direction()] });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: deck() }) }, ai);
    expect(kinds.filter(kind => kind === 'director')).toHaveLength(2);
    expect(directorPrompts[1]).toContain('central_idea_missing');
    expect(output.plan.creativeDirection).toMatchObject({ status: 'applied', attempts: 2, issuesAfter: 0 });
  });

  it('rascunho incompleto: dirige só as páginas escritas', async () => {
    const { ai, directorPrompts } = fakeAI({
      directorResponses: [direction([1, 2, 3])],
      writing: indexes => (indexes[0] === 1 ? written(indexes) : { slides: [] }),
    });
    const output = await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: deck() }) }, ai);
    expect(output.incomplete).toBe(true);
    expect(directorPrompts[0]).toContain('[1,2,3]');
    expect(output.result.slides).toHaveLength(3);
    expect(output.result.slides[2].presentationPlan.scene.director).toBe(true);
    expect(output.plan.slides[3].scene.director).toBeUndefined();
  });

  it('planOnly e estilos fixos não chamam o diretor', async () => {
    const planOnly = fakeAI();
    await generateReviewedCarousel({ prompt: '', config: config({ planOnly: true }) }, planOnly.ai);
    expect(planOnly.kinds).toEqual(['planning']);
    const fixed = fakeAI();
    await generateReviewedCarousel({ prompt: '', config: config({ approvedPlan: deck(), freeDesign: false }) }, fixed.ai);
    expect(fixed.kinds).not.toContain('director');
  });
});

// Reteste 21d1877 (04/12), M4: apresentação com imagens, slide 10 "Venha tomar
// um café com a gente / Marina Souza, fundadora": a foto saiu com um homem.
// Causa: a regra de 03/12 (pessoa nomeada sem descrição física entra no elenco
// com age "" e look "") levava junto o gênero, que vive no look; o sujeito da
// cena ficava "café founder: ..." e o gerador escolhia sozinho.
// Regra geral (sem inferir por nome): papel com gênero gramatical explícito no
// material (fundadora/fundador, sócia/sócio, aluna/aluno, dona/dono, "a CEO")
// leva "woman"/"man" ao gerador; sem gênero explícito, a cena não mostra a
// pessoa (mãos, lugar, produto).
import { describe, expect, it, vi } from 'vitest';
import { generateReviewedCarousel } from '../../src/utils/editorial-review.js';
import { composeImageDirection } from '../../src/utils/image-direction.js';
import { planImagePrompt } from '../../src/utils/ai-client.js';
import { materialNamedPeople, withoutNamedPersonAppearance } from '../../src/utils/named-person-appearance.js';
import { ZEUS5_REFERENCE, zeus5Plan } from './fixtures/zeus5-plan.js';

const MATERIAL = 'Café Ladeira, cafeteria no Rio Vermelho. Vamos abrir a segunda loja.';
const sources = [{ id: 'roteiro', text: MATERIAL }];
const deck = () => {
  const plan = zeus5Plan();
  plan.slides = plan.slides.slice(0, 6);
  plan.slides[5].visualRole = 'closing';
  return { ...plan, referenceVisualAnalysis: ZEUS5_REFERENCE };
};
const TITLES = ['Café Ladeira', 'A primeira loja', 'O que funciona', 'O plano', 'Venha tomar um café com a gente', 'Obrigado'];
const SUBTITLES = ['Cafeteria no Rio Vermelho.', 'Desde 2019.', 'Café e pão.', 'Segunda loja.', 'Marina Souza, fundadora\ncontato@cafeladeira.com.br', 'Até breve.'];
const positions = prompt => JSON.parse(prompt.match(/POSIÇÕES DESTA CHAMADA: (\[[\s\S]*?\])\nTÍTULOS JÁ ESCRITOS/)[1]).map(entry => entry.index);
const written = indexes => ({
  slides: indexes.map(index => ({
    title: TITLES[index - 1], eyebrow: '', subtitle: SUBTITLES[index - 1], bodyAfterImage: '',
    imageQuery: '', speakerNotes: '', presentationBlocks: [],
  })), caption: '',
});
// O diretor segue a regra de 03/12: a fundadora nomeada entra sem idade e sem
// look (onde costuma ir o gênero).
const direction = () => ({
  centralIdea: 'Um café de bairro que cresce sem perder o jeito da casa.',
  cast: [
    { id: 'c1', role: 'barista', age: '30s', look: 'short curly hair', wardrobe: 'black apron' },
    { id: 'c2', role: 'customer', age: '50s', look: 'grey hair', wardrobe: 'linen shirt' },
    { id: 'c3', role: 'café founder', age: '', look: '', wardrobe: 'green apron' },
  ],
  scenes: [1, 2, 3, 4, 5].map((index, order) => ({
    index, cast: order === 2 ? [] : [['c1', 'c2', 'c1', 'c2', 'c3'][order]],
    subject: order === 2 ? 'a tray of fresh bread rolls' : order === 4 ? 'founder welcoming guests at the open café door' : `person at work ${index}`,
    action: `action ${index}`, expression: 'warm smile',
    setting: ['espresso bar', 'corner table', 'bakery shelf', 'sidewalk', 'café entrance'][order], keyElement: `object ${index}`,
    light: 'daylight', graphics: 'white outline', shot: ['close-up', 'medium shot', 'overhead', 'wide shot', 'low angle'][order],
    pageIdea: `Ideia ${index}`, visualMetaphor: `metaphor ${index}`,
  })),
});
function fakeAI() {
  return vi.fn(async (prompt, options = {}) => {
    if (String(options.systemPrompt || '').includes('diretor criativo')) return direction();
    if (prompt.includes('ETAPA DE REDAÇÃO EM LOTES')) return written(positions(prompt));
    return { edits: [] };
  });
}
const config = () => ({
  count: 6, presetId: 'apresentacao', presentationPath: 'pitch', presentationPlanning: true, freeDesign: true, withImages: true,
  planningContext: { brief: 'Apresentar o Café Ladeira.', sources }, factualSource: MATERIAL, approvedPlan: deck(),
});
const imagePromptOf = (slide) => {
  const card = { ...slide, id: 's5', presentationPresetId: 'presentation_free', presentationFreeDesign: slide.presentationFreeDesign || { photo: 'half', ground: 'bg' } };
  const parts = composeImageDirection({ slide: card, fmt: 'apresentacao', referenceVisualAnalysis: ZEUS5_REFERENCE, baseReferenceCount: 0 });
  return planImagePrompt(card.imageQuery, {}, parts, { route: 'sjinn' }).prompt;
};

describe('M4: pessoa nomeada leva o gênero do papel ao gerador, ou não aparece', () => {
  it('"Marina Souza, fundadora" no slide: o pedido de imagem leva uma mulher, e nenhum homem', async () => {
    const output = await generateReviewedCarousel({ prompt: '', config: config() }, fakeAI());
    const slide = output.result.slides[4];
    expect(slide.subtitle).toContain('Marina Souza, fundadora');
    const prompt = imagePromptOf(slide);
    expect(prompt).toMatch(/\bwoman\b/i);
    expect(prompt).not.toMatch(/\b(?:man|men|male|gentleman)\b/i);
    // As outras cenas não ganham gênero.
    expect(output.result.slides[0].presentationPlan.scene.subject).not.toMatch(/\bwoman\b/i);
  });

  it('gênero só do papel em português ou do artigo; nunca do nome', () => {
    const gender = text => materialNamedPeople(text).map(person => [person.name, person.gender]);
    expect(gender('Marina Souza, fundadora')).toEqual([['Marina Souza', 'woman']]);
    expect(gender('João Pereira, fundador da casa')).toEqual([['João Pereira', 'man']]);
    expect(gender('Ana Lima, aluna de março, fez seis canecas.')).toEqual([['Ana Lima', 'woman']]);
    expect(gender('A sócia Bia Ramos cuida do salão.')).toEqual([['Bia Ramos', 'woman']]);
    expect(gender('a CEO Carla Dias abriu a reunião.')).toEqual([['Carla Dias', 'woman']]);
    expect(gender('Rafael Costa é o gerente.')).toEqual([['Rafael Costa', 'man']]);
    // Papel sem gênero gramatical e sem artigo: o nome não decide.
    expect(gender('Marina Souza, CEO')).toEqual([['Marina Souza', '']]);
    expect(gender('Alex Lima, nutricionista')).toEqual([['Alex Lima', '']]);
  });

  it('cena da pessoa: gênero entra, gênero oposto é trocado; sem gênero, só mãos, lugar e produto', () => {
    const plan = subject => ({ slides: [{ index: 1, scene: { subject, action: 'greeting guests', shot: 'medium' } }] });
    expect(withoutNamedPersonAppearance(plan('café founder: welcoming guests at the door'), 'Marina Souza, fundadora.').slides[0].scene.subject)
      .toBe('A woman, café founder: welcoming guests at the door');
    expect(withoutNamedPersonAppearance(plan('A smiling man, the founder, at the door'), 'Marina Souza, fundadora.').slides[0].scene.subject)
      .toBe('A smiling woman, the founder, at the door');
    expect(withoutNamedPersonAppearance(plan('founder at the door'), 'João Pereira, fundador.').slides[0].scene.subject)
      .toBe('A man, founder at the door');
    const neutral = withoutNamedPersonAppearance(plan('CEO: welcoming guests at the door'), 'Alex Lima, CEO.');
    expect(neutral.slides[0].scene.subject).toMatch(/^CEO: welcoming guests at the door\. /);
    expect(neutral.slides[0].scene.subject).toContain('no face');
    // Cena de outra pessoa não muda.
    const other = plan('A customer with a cup');
    expect(withoutNamedPersonAppearance(other, 'Marina Souza, fundadora.')).toBe(other);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as review from '../../src/utils/editorial-review.js';
import { cleanSpeakerNotes } from '../../src/utils/factual-grounding.js';
import { PRESENTATION_FIELD_GROUNDING_RULES, presentationPlanningForRoute } from '../../src/utils/presentation-content.js';
import { PRESENTATION_PLAN_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';
import { buildCarouselDirectorPrompt, buildCreativeDirectorPrompt } from '../../src/utils/creative-director.js';
import { materialNamedPeople, withoutAppearance, withoutNamedPersonAppearance } from '../../src/utils/named-person-appearance.js';

// Reteste real 03/12 (GLM-4.7, "Vender uma solução — Proposta", 12 slides,
// padaria fictícia): (1) "WhatsApp com 1 dia de antecedência" em 5 slides e o
// reparo de repetição com resposta inválida; (2) notas do apresentador com
// bastidor da geração; (3) pedido de imagem com idade e tom de pele inventados
// para a fundadora citada no material.

const MATERIAL = 'Padaria Grão de Ouro, padaria fictícia de bairro. Pão de fermentação natural no bairro. Pedidos pelo WhatsApp com 1 dia de antecedência. O pedido fica separado no seu nome. Brioche amanteigado, baguete crocante e o clássico de fermentação longa. O pão de campanha custa R$ 18.';
const bakerySlides = () => [
  { title: 'Padaria Grão de Ouro', subtitle: 'Pão de fermentação natural no bairro.', bodyAfterImage: '', imageQuery: '',
    speakerNotes: 'Esta capa apresenta a padaria e seu posicionamento. A Grão de Ouro é uma padaria fictícia de bairro que faz pão de fermentação natural.' },
  { title: 'Como fazer o pedido', subtitle: 'Pedidos pelo WhatsApp com 1 dia de antecedência. O pedido fica separado no seu nome.', bodyAfterImage: '', imageQuery: '', speakerNotes: '' },
  { title: 'Três pães da casa', subtitle: 'Brioche amanteigado, baguete crocante e o clássico de fermentação longa. Pedidos pelo WhatsApp com 1 dia de antecedência.', bodyAfterImage: '', imageQuery: '', speakerNotes: '' },
  { title: 'Preços claros', subtitle: 'O pão de campanha custa R$ 18. Pedidos pelo WhatsApp com 1 dia de antecedência.', bodyAfterImage: '', imageQuery: '',
    speakerNotes: 'Os três pães e seus preços são fatos documentados na fonte base. O bloco de comparação apresenta os preços de forma editável; o subtitle contextualiza sem repetir cada célula. O pão de campanha custa R$ 18.' },
  { title: 'Faça seu pedido', subtitle: 'Pedidos pelo WhatsApp com 1 dia de antecedência.', bodyAfterImage: '', imageQuery: '', speakerNotes: '' },
];
const bakeryPlan = () => ({
  schemaVersion: 1, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION,
  objective: 'Vender a encomenda de pães', audience: 'Vizinhos do bairro', thesis: 'Pão natural sob encomenda, perto de casa.',
  evidence: [
    { id: 'e1', status: 'fact', sourceId: 'material', quote: 'Pedidos pelo WhatsApp com 1 dia de antecedência.', claim: 'Pedido com um dia de antecedência.' },
    { id: 'e2', status: 'fact', sourceId: 'material', quote: 'O pão de campanha custa R$ 18.', claim: 'Pão de campanha a R$ 18.' },
  ],
  gaps: [],
  slides: [
    { index: 1, visualRole: 'cover', purpose: 'introduction', question: 'Quem somos?', keyMessage: 'Padaria de bairro.', evidenceIds: [], imageBrief: '' },
    { index: 2, visualRole: 'content', purpose: 'process', question: 'Como pedir?', keyMessage: 'Pedido pelo WhatsApp.', evidenceIds: ['e1'], imageBrief: '' },
    { index: 3, visualRole: 'content', purpose: 'offer', question: 'Quais pães?', keyMessage: 'Três pães.', evidenceIds: [], imageBrief: '' },
    { index: 4, visualRole: 'data', purpose: 'pricing', question: 'Quanto custa?', keyMessage: 'Preço do pão de campanha.', evidenceIds: ['e2'], imageBrief: '' },
    { index: 5, visualRole: 'closing', purpose: 'decision', question: 'Próximo passo?', keyMessage: 'Fazer o pedido.', evidenceIds: ['e1'], imageBrief: '' },
  ],
});
function bakeryAI({ repetition = () => ({ texto: 'fora do formato' }) } = {}) {
  return vi.fn(async (prompt) => {
    if (prompt.includes('PLANEJAMENTO ESTRUTURADO')) return bakeryPlan();
    const batch = prompt.match(/apenas as posições ([\d, ]+) do plano/);
    if (batch) {
      const deck = bakerySlides();
      return { caption: '', slides: batch[1].split(',').map(position => deck[Number(position) - 1]) };
    }
    if (prompt.includes('REPARO DE REPETIÇÃO')) return repetition(prompt);
    return { edits: [] };
  });
}
const generateBakery = ai => review.generateReviewedCarousel({ prompt: 'Material.', config: {
  count: 5, presetId: 'apresentacao', presentationPath: 'proposta_comercial', presentationPlanning: true,
  planningContext: { brief: 'Vender uma solução: proposta da padaria.', sources: [{ id: 'material', title: 'Padaria', text: MATERIAL }] },
} }, ai);
const visible = slide => [slide.title, slide.subtitle, slide.bodyAfterImage].join(' ');
const whatsappSlides = slides => slides.flatMap((slide, index) => (/1 dia de anteced/.test(visible(slide)) ? [index] : []));

describe('item 1: fato operacional repetido', () => {
  it('o pedido de planejamento, redação e revisão diz: um slide no corpo e, no máximo, o fecho', () => {
    expect(PRESENTATION_FIELD_GROUNDING_RULES).toContain('aparece no texto visível de um slide só, aquele em que ele é o assunto, e no máximo mais uma vez no fecho');
    expect(presentationPlanningForRoute({ id: 'proposta_comercial' })).toContain('condição de pedido, canal de contato, prazo ou antecedência');
  });

  it('dedupe sem IA: a frase repetida sai dos slides em que não é o assunto; fica no slide do pedido e no fecho', () => {
    const { slides, removed } = review.withoutRepeatedFactSentences(bakerySlides());
    expect(whatsappSlides(slides)).toEqual([1, 4]);
    expect(slides[2].subtitle).toBe('Brioche amanteigado, baguete crocante e o clássico de fermentação longa.');
    expect(slides[3].subtitle).toBe('O pão de campanha custa R$ 18.');
    expect(slides[1].subtitle).toBe(bakerySlides()[1].subtitle);
    expect(slides[4].subtitle).toBe(bakerySlides()[4].subtitle);
    expect(removed.map(item => item.slideIndex).sort()).toEqual([2, 3]);
  });

  it('dedupe sem IA é conservador: frase com informação a mais, campo que ficaria vazio e frase que desenvolve o título ficam', () => {
    const slides = bakerySlides();
    slides[2].subtitle = 'Pedidos pelo WhatsApp com 1 dia de antecedência e pagamento no Pix.';
    slides[3].subtitle = 'Pedidos pelo WhatsApp com 1 dia de antecedência.';
    slides[3].bodyAfterImage = '';
    const out = review.withoutRepeatedFactSentences(slides);
    expect(out.slides[2].subtitle).toBe(slides[2].subtitle);
    expect(out.slides[3].subtitle).toBe(slides[3].subtitle);
    const subject = bakerySlides();
    subject[2] = { ...subject[2], title: 'Pedido pelo WhatsApp, sem fila' };
    expect(review.withoutRepeatedFactSentences(subject).slides[2].subtitle).toBe(subject[2].subtitle);
  });

  it('geração: reparo com resposta inválida duas vezes; o código tira as frases repetidas e registra', async () => {
    const ai = bakeryAI();
    const output = await generateBakery(ai);
    expect(ai.mock.calls.filter(call => call[0].includes('REPARO DE REPETIÇÃO'))).toHaveLength(2);
    expect(whatsappSlides(output.result.slides)).toEqual([1, 4]);
    const entry = output.reviewDiagnostics.find(item => item.stage === 'repetition');
    expect(entry).toMatchObject({ outcome: 'repetition_invalid_response', attempts: 2 });
    expect(entry.deterministic.map(item => item.slideIndex).sort()).toEqual([2, 3]);
    expect(entry.sizeAfterDeterministic).toBeLessThan(entry.sizeBefore);
    expect(output.reviewStatus).not.toBe('needs_attention');
  });
});

describe('item 2: notas do apresentador sem bastidor da geração', () => {
  it('as frases reais de 03/12 saem; o resto da nota fica', () => {
    expect(cleanSpeakerNotes('Os três pães e seus preços são fatos documentados na fonte base. O bloco de comparação apresenta os preços de forma editável; o subtitle contextualiza sem repetir cada célula. O pão de campanha custa R$ 18.').text)
      .toBe('O pão de campanha custa R$ 18.');
    expect(cleanSpeakerNotes('Esta capa apresenta a padaria e seu posicionamento. Bem-vindos.').text).toBe('Bem-vindos.');
    expect(cleanSpeakerNotes('A fundação em 2019 e o forno a lenha são os dois fatos centrais deste resumo de valor. Pergunte se querem provar.').text).toBe('Pergunte se querem provar.');
    expect(cleanSpeakerNotes('A Grão de Ouro é uma padaria fictícia de bairro.').text).toBe('A Grão de Ouro é uma padaria de bairro.');
    expect(cleanSpeakerNotes('This slide presents the offer. Ask about the deadline.').text).toBe('Ask about the deadline.');
  });

  it('fala normal fica intacta, inclusive natureza do exemplo e palavras comuns', () => {
    for (const note of [
      'Use este caso fictício para treinar a pergunta de diagnóstico.',
      'Os números são de um exemplo fictício, não de clientes reais.',
      'Neste mês, o pão de campanha foi o mais pedido.',
      'The title of the talk is about trust. Subtitles help people with hearing loss.',
      'Cada pão leva 36 horas de fermentação.',
    ]) expect(cleanSpeakerNotes(note)).toEqual({ text: note, removed: [] });
  });

  it('geração: as notas saem limpas, com o conteúdo de fala mantido', async () => {
    const output = await generateBakery(bakeryAI({ repetition: () => ({ edits: [] }) }));
    expect(output.result.slides[0].speakerNotes).toBe('A Grão de Ouro é uma padaria de bairro que faz pão de fermentação natural.');
    expect(output.result.slides[3].speakerNotes).toBe('O pão de campanha custa R$ 18.');
    expect(JSON.stringify(output.result.slides.map(slide => slide.speakerNotes))).not.toMatch(/subtitle|fonte base|esta capa|fictícia|célula/i);
  });

  it('o pedido diz que a nota é lida em voz alta, sem nomes de campo nem comentário sobre o slide', () => {
    expect(PRESENTATION_FIELD_GROUNDING_RULES).toContain('speakerNotes é lido em voz alta para o público');
    expect(PRESENTATION_FIELD_GROUNDING_RULES).toContain('"este slide apresenta"');
  });
});

describe('item 3: pessoa nomeada do material sem aparência inventada', () => {
  const material = 'Padaria Grão de Ouro. Marta Sales, fundadora, abriu a padaria em 2019. Pedidos pelo WhatsApp.';

  it('acha a fundadora nomeada e sabe quando o material a descreve', () => {
    expect(materialNamedPeople(material)).toEqual([expect.objectContaining({ name: 'Marta Sales', firstName: 'Marta', described: false })]);
    expect(materialNamedPeople('A fundadora Marta Sales tem cabelos cacheados e 45 anos.')).toEqual([expect.objectContaining({ name: 'Marta Sales', described: true })]);
    expect(materialNamedPeople('Pão de campanha, brioche e baguete.')).toEqual([]);
  });

  it('tira idade, etnia, pele, cabelo e corpo; papel, ação e roupa ficam', () => {
    expect(withoutAppearance('A woman in her 40s with warm brown skin, the founder, shaping dough at a wooden bench')).toBe('A woman, the founder, shaping dough at a wooden bench');
    expect(withoutAppearance('Marta Sales, a young Black woman with curly hair tied back, wearing a flour-dusted apron')).toBe('Marta Sales, a woman, wearing a flour-dusted apron');
    expect(withoutAppearance('founder, 40s, warm brown skin: kneading dough')).toBe('founder: kneading dough');
    expect(withoutAppearance('An elderly baker in a black chef jacket with a hair net')).toBe('A baker in a black chef jacket with a hair net');
  });

  it('cena e elenco que se referem à fundadora perdem a aparência; os outros ficam como vieram', () => {
    const plan = {
      slides: [
        { index: 1, scene: { subject: 'Marta Sales, a woman in her 40s with warm brown skin, opening the bakery door', action: 'opening the door', shot: 'medium' } },
        { index: 2, scene: { subject: 'A young customer with curly hair picking up bread', action: 'picking up bread', shot: 'close-up' } },
        { index: 3, scene: { subject: 'founder, 40s, warm brown skin: kneading dough', cast: ['c1'], shot: 'wide' } },
      ],
      cast: [{ id: 'c1', role: 'bakery founder', age: '40s', look: 'warm brown skin, curly hair', wardrobe: 'linen apron' }],
    };
    const out = withoutNamedPersonAppearance(plan, material);
    expect(out.slides[0].scene.subject).toBe('Marta Sales, a woman, opening the bakery door');
    expect(out.slides[1]).toBe(plan.slides[1]);
    // Reteste 21d1877 (M4): sem aparência, mas com o gênero que o papel diz ("fundadora").
    expect(out.slides[2].scene.subject).toBe('A woman, founder: kneading dough');
    expect(out.cast[0]).toEqual({ id: 'c1', role: 'bakery founder', age: '', look: '', wardrobe: 'linen apron' });
    expect(withoutNamedPersonAppearance(plan, 'A fundadora Marta Sales tem pele morena e 45 anos.')).toBe(plan);
  });

  it('o roteiro e o diretor criativo recebem a regra', () => {
    const director = buildCreativeDirectorPrompt({ plan: { slides: [] } }).user;
    expect(director).toContain('Pessoa nomeada no material (fundador, dono, cliente ou equipe citados pelo nome) que o material não descreve fisicamente entra com role (o papel), age "" e look ""');
    expect(buildCarouselDirectorPrompt({ pages: [] }).user).toContain('age "" e look ""');
  });
});

describe('item 3 na geração (modo livre)', () => {
  const fixture = JSON.parse(readFileSync(new URL('../fixtures/apoteose-teste4.json', import.meta.url), 'utf8'));
  const known = new Set(fixture.presentationPlan.evidence.map(item => item.id));
  const extra = 'Marta Sales, fundadora da Apoteose, recebe os convidados na porta.';
  const plan = () => ({
    ...structuredClone(fixture.presentationPlan),
    evidence: fixture.presentationPlan.evidence.map(item => ({ ...item, sourceId: 'material' })),
    deckDesign: null,
    slides: fixture.slides.map(({ presentationPlan: entry }) => ({
      index: entry.index, visualRole: entry.visualRole, purpose: entry.purpose, question: entry.question, keyMessage: entry.keyMessage,
      evidenceIds: entry.evidenceIds.filter(id => known.has(id)),
      scene: entry.index === 2 ? { subject: 'Marta Sales, a woman in her 40s with warm brown skin, greeting guests at the door', wardrobe: '', action: 'greeting guests', expression: '', setting: 'rooftop entrance at dusk', light: '', graphics: '', shot: 'medium' } : null,
      avoid: '', design: entry.design,
    })),
  });
  it('o roteiro sai sem idade nem tom de pele para a fundadora e o pedido de imagem também', async () => {
    const ai = vi.fn(async (prompt) => {
      if (prompt.includes('PLANEJAMENTO ESTRUTURADO')) return plan();
      const batch = prompt.match(/apenas as posições ([\d, ]+) do plano/);
      if (batch) {
        const deck = fixture.slides.map(({ presentationPlan, ...slide }) => ({ ...structuredClone(slide), imageQuery: '', speakerNotes: '' }));
        return { caption: '', slides: batch[1].split(',').map(position => deck[Number(position) - 1]) };
      }
      return { edits: [] };
    });
    const source = { id: 'material', title: 'Apoteose', text: [fixture.materialTrecho, ...fixture.presentationPlan.evidence.map(item => item.quote), extra].join('\n') };
    const output = await review.generateReviewedCarousel({ prompt: 'Material.', config: {
      count: 10, presetId: 'apresentacao', presentationPath: 'auto', presentationPlanning: true, freeDesign: true,
      planningContext: { brief: 'Apresentar a Apoteose.', sources: [source] },
    } }, ai);
    expect(output.plan.slides[1].scene.subject).toBe('Marta Sales, a woman, greeting guests at the door');
    expect(JSON.stringify(output.result.slides[1])).not.toMatch(/40s|skin/);
  });
});

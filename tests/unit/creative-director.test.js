import { describe, expect, it } from 'vitest';
import {
  auditCreativeDirection, auditPlanScenes, buildCreativeDirectorPrompt, creativeDirectorSlides,
  mergeCreativeDirection, parseCreativeDirectorResponse, referenceIdentityToAvoid, applyCreativeDirectionToDraft,
} from '../../src/utils/creative-director.js';
import { presentationSceneQuery } from '../../src/utils/presentation-plan.js';
import { ZEUS5_REFERENCE, zeus5Plan } from './fixtures/zeus5-plan.js';

const PHOTO_INDEXES = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 15];

const CAST = [
  { id: 'c1', role: 'bakery owner', age: '60s', look: 'bald, thick grey beard, round tortoiseshell glasses', wardrobe: 'flour-dusted white apron over navy t-shirt' },
  { id: 'c2', role: 'auto mechanic', age: '30s', look: 'short black hair, stubble', wardrobe: 'grease-stained blue overalls' },
  { id: 'c3', role: 'florist', age: '20s', look: 'long straight brown hair in a ponytail', wardrobe: 'green canvas apron over striped shirt' },
  { id: 'c4', role: 'accountant', age: '50s', look: 'short silver hair, wire-rimmed spectacles', wardrobe: 'grey cardigan over a collared shirt' },
  { id: 'c5', role: 'food truck cook', age: '40s', look: 'shaved head, broad smile', wardrobe: 'red bandana and black chef jacket' },
];
const SETTINGS = ['bakery counter at dawn', 'auto repair garage bay', 'flower shop workbench', 'quiet accounting office', 'food truck window at night',
  'empty bakery shelves', 'rainy parking lot', 'greenhouse aisle', 'train platform', 'farmers market stall', 'warehouse loading dock', 'rooftop terrace', 'riverside bench'];
const SHOTS = ['close-up', 'medium shot', 'wide shot', 'overhead flat lay'];
// index → elenco da cena: 4 cenas sem pessoa, nenhum personagem em mais de 3.
const CASTING = { 1: ['c1'], 2: ['c2'], 3: [], 4: ['c3'], 5: ['c4'], 7: [], 8: ['c5'], 9: ['c1'], 10: [], 11: ['c2'], 12: ['c3', 'c4'], 13: [], 15: ['c5'] };

function goodDirection() {
  return {
    centralIdea: 'O ZEUS devolve horas ao dono do pequeno negócio.',
    cast: CAST.map(item => ({ ...item })),
    scenes: PHOTO_INDEXES.map((index, order) => ({
      index, cast: [...CASTING[index]],
      subject: CASTING[index].length ? `owner handling the day ${order}` : `a stack of paper invoices ${order}`,
      wardrobe: '', action: `doing task ${order}`, expression: CASTING[index].length ? 'calm' : '',
      setting: SETTINGS[order], keyElement: `key object ${order}`, light: 'clear daylight', graphics: 'thin white outline',
      shot: SHOTS[order % SHOTS.length], pageIdea: `Ideia da página ${index}`, visualMetaphor: `metaphor ${order}`,
    })),
  };
}
const codes = issues => issues.map(issue => issue.code);

describe('creativeDirectorSlides', () => {
  it('lista só as posições com foto e cena', () => {
    expect(creativeDirectorSlides(zeus5Plan()).map(item => item.index)).toEqual(PHOTO_INDEXES);
  });
  it('com os slides escritos, inclui o texto da página e pula o que não tem imagem ou não foi escrito', () => {
    const plan = zeus5Plan();
    const slides = plan.slides.slice(0, 5).map((entry, position) => ({
      title: `Título ${position + 1}`, subtitle: `**Apoio** ${position + 1}`, bodyAfterImage: 'Corpo',
      presentationBlocks: position === 1 ? [{ type: 'metrics', items: [{ label: 'Horas', value: '12 h', detail: 'por semana' }] }] : [],
      imageQuery: position === 2 ? '' : presentationSceneQuery(entry.scene),
    }));
    const pages = creativeDirectorSlides(plan, slides);
    expect(pages.map(item => item.index)).toEqual([1, 2, 4, 5]);
    expect(pages[1]).toMatchObject({ title: 'Título 2', subtitle: 'Apoio 2', body: 'Corpo', stage: 'problem', keyMessage: plan.slides[1].keyMessage });
    expect(pages[1].blocks).toContain('12 h');
  });
  it('roteiro v1 não tem cena: lista vazia', () => {
    expect(creativeDirectorSlides({ schemaVersion: 1, promptVersion: 'presentation-plan-v1', slides: [{ index: 1, imageBrief: 'x' }] })).toEqual([]);
  });
});

describe('referenceIdentityToAvoid', () => {
  it('pega o texto de evidence.subjects e os traços marcantes em português e inglês', () => {
    const { text, terms } = referenceIdentityToAvoid(ZEUS5_REFERENCE);
    expect(text).toContain('cabelo cacheado');
    expect(terms).toEqual(expect.arrayContaining(['cacheado', 'curly', 'blazer', 'olive', 'jeans', 'watch', 'earrings', 'gold']));
    expect(terms).not.toContain('apron');
  });
  it('sem leitura: texto vazio e nenhum termo', () => {
    expect(referenceIdentityToAvoid(null)).toEqual({ text: '', terms: [] });
  });
});

describe('buildCreativeDirectorPrompt', () => {
  it('pede ideia central, ideia da página, metáfora, regras com números e a identidade a não repetir', () => {
    const plan = zeus5Plan();
    const { system, user } = buildCreativeDirectorPrompt({ plan, brief: 'Apresentar o ZEUS para donos de negócio.', userInstructions: 'Tom direto.', language: 'pt-BR', referenceVisualAnalysis: ZEUS5_REFERENCE });
    expect(system).toMatch(/diretor criativo/i);
    expect(user).toContain('centralIdea');
    expect(user).toContain('pageIdea');
    expect(user).toContain('visualMetaphor');
    expect(user).toContain('O ZEUS devolve tempo ao dono do pequeno negócio.');
    expect(user).toContain('Tom direto.');
    expect(user).toContain('cabelo cacheado');
    expect(user).toMatch(/no máximo 3 slides/);
    expect(user).toMatch(/no máximo 2 cenas de mesa/);
    expect(user).toMatch(/pelo menos 3 cenas sem pessoa/);
    expect(user).toMatch(/no máximo 4 slides com o mesmo enquadramento/);
    expect(user).toContain('Tom direto.');
    expect(user).toContain(JSON.stringify(PHOTO_INDEXES));
  });
});

describe('parseCreativeDirectorResponse', () => {
  it('aceita objeto, corta campos e numera o elenco', () => {
    const raw = goodDirection();
    raw.cast[0].id = 'rosa';
    raw.scenes[0].cast = ['rosa'];
    raw.scenes[0].subject = 'x'.repeat(400);
    const parsed = parseCreativeDirectorResponse(raw);
    expect(parsed.cast[0].id).toBe('c1');
    expect(parsed.scenes[0].cast).toEqual(['c1']);
    expect(parsed.scenes[0].subject.length).toBeLessThanOrEqual(240);
    expect(parsed.centralIdea).toBe(raw.centralIdea);
  });
  it('aceita string com cerca e JSON com fecho de objeto faltando', () => {
    const text = JSON.stringify(goodDirection());
    expect(parseCreativeDirectorResponse(`\`\`\`json\n${text}\n\`\`\``).scenes).toHaveLength(13);
    // Deslize medido no roteiro (ZEUS 5): a cena fica sem o fecho antes da próxima.
    const broken = text.replace('"metaphor 0"}', '"metaphor 0"');
    expect(parseCreativeDirectorResponse(broken).scenes).toHaveLength(13);
  });
  it('recusa resposta sem elenco ou sem cenas', () => {
    expect(() => parseCreativeDirectorResponse({ edits: [] })).toThrow(expect.objectContaining({ code: 'creative_director_invalid' }));
    expect(() => parseCreativeDirectorResponse('não é json')).toThrow(expect.objectContaining({ code: 'creative_director_invalid' }));
    expect(() => parseCreativeDirectorResponse({ cast: [], scenes: [] })).toThrow(expect.objectContaining({ code: 'creative_director_invalid' }));
  });
});

describe('auditCreativeDirection', () => {
  const audit = (direction, opts = {}) => auditCreativeDirection(parseCreativeDirectorResponse(direction), zeus5Plan(), opts);

  it('direção boa não tem problema', () => {
    expect(audit(goodDirection(), { avoidTerms: referenceIdentityToAvoid(ZEUS5_REFERENCE).terms })).toEqual([]);
  });
  it('central_idea_missing', () => {
    const value = goodDirection(); value.centralIdea = '';
    expect(codes(audit(value))).toEqual(['central_idea_missing']);
  });
  it('page_idea_missing: sem pageIdea ou sem visualMetaphor', () => {
    const value = goodDirection(); value.scenes[2].pageIdea = ''; value.scenes[4].visualMetaphor = '';
    expect(audit(value)).toEqual([{ code: 'page_idea_missing', index: 3 }, { code: 'page_idea_missing', index: 5 }]);
  });
  it('cast_overused: mais de 3 slides (2 em decks curtos)', () => {
    const value = goodDirection(); value.scenes[2].cast = ['c1']; value.scenes[3].cast = ['c1'];
    expect(audit(value)).toEqual([{ code: 'cast_overused', castId: 'c1' }]);
    const curto = goodDirection(); curto.scenes[2].cast = ['c1']; curto.scenes[3].cast = ['c1'];
    curto.scenes = curto.scenes.slice(0, 4);
    const plan = zeus5Plan(); plan.slides = plan.slides.slice(0, 4);
    expect(codes(auditCreativeDirection(parseCreativeDirectorResponse(curto), plan))).toContain('cast_overused');
  });
  it('desk_overused: mais de 2 cenas de mesa, notebook ou computador', () => {
    const value = goodDirection();
    value.scenes[0].setting = 'wooden desk'; value.scenes[1].keyElement = 'open laptop'; value.scenes[2].subject = 'a computer monitor';
    expect(audit(value)).toEqual([{ code: 'desk_overused', index: 3, term: 'computer' }]);
    const ok = goodDirection(); ok.scenes[0].setting = 'wooden desk'; ok.scenes[1].keyElement = 'notebook';
    expect(audit(ok)).toEqual([]);
  });
  it('shot_overused: mais de 1/3 dos slides com foto', () => {
    const value = goodDirection();
    // 5 de 13 em plano médio (limite 4); o resto se divide em quatro outros.
    value.scenes.forEach((scene, order) => { scene.shot = order < 5 ? 'Medium shot' : ['close-up', 'wide shot', 'overhead flat lay', 'low angle'][order % 4]; });
    expect(audit(value)).toEqual([{ code: 'shot_overused', index: 5, shot: 'medium' }]);
  });
  it('setting_overused: mesmo lugar em mais de 2 slides', () => {
    const value = goodDirection();
    value.scenes[0].setting = 'Bakery counter at dawn'; value.scenes[1].setting = 'bakery counter'; value.scenes[2].setting = 'the bakery counter at dawn';
    expect(audit(value)).toEqual([{ code: 'setting_overused', index: 3 }]);
  });
  it('few_peopleless: menos de 1 cena sem pessoa a cada 4', () => {
    const value = goodDirection();
    value.scenes[2].cast = ['c5']; value.scenes[5].cast = ['c3'];
    expect(audit(value)).toEqual([{ code: 'few_peopleless' }]);
  });
  it('generic_subject: "person" sem personagem do elenco', () => {
    const value = goodDirection(); value.scenes[2].subject = 'A person holding invoices';
    expect(audit(value)).toEqual([{ code: 'generic_subject', index: 3 }]);
    const comElenco = goodDirection(); comElenco.scenes[0].subject = 'person kneading dough';
    expect(audit(comElenco)).toEqual([]);
  });
  it('reference_identity: traço da pessoa da referência no elenco', () => {
    const value = goodDirection(); value.cast[2].look = 'curly hair, gold earrings';
    const avoidTerms = referenceIdentityToAvoid(ZEUS5_REFERENCE).terms;
    expect(audit(value, { avoidTerms })).toEqual([{ code: 'reference_identity', castId: 'c3', term: 'curly' }]);
    expect(audit(value)).toEqual([]);
  });
  it('scene_missing, scene_extra e cast_unknown', () => {
    const value = goodDirection();
    value.scenes = value.scenes.filter(scene => scene.index !== 7);
    value.scenes.push({ ...value.scenes[0], index: 6 });
    value.scenes[1].cast = ['c9'];
    expect(audit(value)).toEqual(expect.arrayContaining([{ code: 'scene_missing', index: 7 }, { code: 'scene_extra', index: 6 }, { code: 'cast_unknown', index: 2 }]));
  });
});

describe('auditPlanScenes (cenas do roteiro, sem elenco)', () => {
  it('ZEUS 5: sujeitos genéricos e cenas de mesa demais', () => {
    const issues = codes(auditPlanScenes(zeus5Plan()));
    expect(issues).toContain('generic_subject');
    expect(issues).toContain('desk_overused');
    expect(issues).toContain('shot_overused');
    expect(issues).not.toContain('page_idea_missing');
    expect(issues).not.toContain('central_idea_missing');
  });
});

describe('mergeCreativeDirection', () => {
  it('troca só a cena dos slides com foto e grava elenco e diagnóstico', () => {
    const plan = zeus5Plan();
    const before = JSON.parse(JSON.stringify(plan));
    const direction = parseCreativeDirectorResponse(goodDirection());
    const merged = mergeCreativeDirection(plan, direction, { status: 'applied', attempts: 1, issuesBefore: 9, issuesAfter: 0 });
    expect(plan).toEqual(before); // imutável
    expect(merged.slides[5]).toEqual(before.slides[5]); // sem foto
    expect(merged.slides[13]).toEqual(before.slides[13]);
    const first = merged.slides[0].scene;
    expect(first.director).toBe(true);
    expect(first.subject).toMatch(/^bakery owner, 60s, bald, thick grey beard/);
    expect(first.subject).toContain('owner handling the day 0');
    expect(first.wardrobe).toBe('flour-dusted white apron over navy t-shirt');
    expect(first.action).toBe('doing task 0; key element: key object 0; visual metaphor: metaphor 0');
    expect(first.pageIdea).toBe('Ideia da página 1');
    expect(first.visualMetaphor).toBe('metaphor 0');
    // Cena sem elenco e sem gente no sujeito: o gerador é avisado (teste real de imagem, 02/12).
    expect(merged.slides[2].scene.subject).toBe('a stack of paper invoices 2. Objects only, nobody in the frame');
    // Nada além da cena muda no slide.
    const { scene: _a, ...restMerged } = merged.slides[1];
    const { scene: _b, ...restBefore } = before.slides[1];
    expect(restMerged).toEqual(restBefore);
    expect(merged.cast).toHaveLength(5);
    expect(merged.creativeDirection).toMatchObject({ status: 'applied', centralIdea: 'O ZEUS devolve horas ao dono do pequeno negócio.' });
  });
  // Ensaio real glm-4.7 (02/12): o modelo escreve o id do elenco no texto da
  // cena ("c1 standing beside..."); o id não pode chegar ao gerador de imagem.
  it('troca o id do elenco escrito na cena pelo papel do personagem', () => {
    const plan = zeus5Plan();
    const direction = parseCreativeDirectorResponse(goodDirection());
    const first = direction.scenes[0];
    const id = first.cast[0];
    const role = direction.cast.find(item => item.id === id).role;
    first.subject = `${id} standing beside the oven, ${id.toUpperCase()} smiling`;
    first.action = `${id} hands a loaf to c99`;
    first.visualMetaphor = `${id} freed from the counter`;
    const merged = mergeCreativeDirection(plan, direction, { status: 'applied' });
    const scene = merged.slides[0].scene;
    for (const text of [scene.subject, scene.action, scene.visualMetaphor]) expect(text).not.toMatch(/\bc\d+\b/i);
    expect(scene.subject).toContain(`the ${role} standing beside the oven`);
    expect(scene.action).toContain(`the ${role} hands a loaf to`);
  });
  it('a cena nova chega aos campos que a imagem usa (presentationPlan.scene e imageQuery)', () => {
    const plan = zeus5Plan();
    const merged = mergeCreativeDirection(plan, parseCreativeDirectorResponse(goodDirection()), { status: 'applied' });
    const draft = { caption: '', presentationPlan: plan, slides: plan.slides.slice(0, 7).map(entry => ({
      title: 't', presentationPlan: { index: entry.index, scene: entry.scene ? { ...entry.scene } : null, design: entry.design },
      imageQuery: entry.scene ? presentationSceneQuery(entry.scene) : '',
    })) };
    const out = applyCreativeDirectionToDraft(draft, merged);
    expect(out.presentationPlan).toBe(merged);
    expect(out.slides[0].presentationPlan.scene).toEqual(merged.slides[0].scene);
    expect(out.slides[0].imageQuery).toBe(presentationSceneQuery(merged.slides[0].scene));
    expect(out.slides[5]).toBe(draft.slides[5]); // sem foto, intacto
    expect(draft.slides[0].presentationPlan.scene.director).toBeUndefined();
  });
});

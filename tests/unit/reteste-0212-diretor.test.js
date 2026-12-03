// Reteste 37ef9da (N3): o diretor criativo descartava a resposta paga inteira
// quando uma cena tinha problema, e repetia a cascata de modelos do cliente de
// IA depois de ela terminar em sobrecarga.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  auditCreativeDirection, auditPlanScenes, mergeCreativeDirection, parseCreativeDirectorResponse, runCreativeDirector, usableScenes,
} from '../../src/utils/creative-director.js';
import { callAI, setAIRuntimeSettings } from '../../src/utils/ai-client.js';
import { zeus5Plan } from './fixtures/zeus5-plan.js';

afterEach(() => { vi.unstubAllGlobals(); setAIRuntimeSettings({}); });

const PHOTO_INDEXES = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 15];
const CAST = [
  { id: 'c1', role: 'bakery owner', age: '60s', look: 'bald, grey beard', wardrobe: 'white apron' },
  { id: 'c2', role: 'auto mechanic', age: '30s', look: 'short black hair', wardrobe: 'blue overalls' },
  { id: 'c3', role: 'florist', age: '20s', look: 'brown ponytail', wardrobe: 'green apron' },
  { id: 'c4', role: 'accountant', age: '50s', look: 'silver hair', wardrobe: 'grey cardigan' },
  { id: 'c5', role: 'food truck cook', age: '40s', look: 'shaved head', wardrobe: 'red bandana' },
];
const SETTINGS = ['bakery counter at dawn', 'auto repair garage bay', 'flower shop workbench', 'quiet accounting office', 'food truck window at night',
  'empty bakery shelves', 'rainy parking lot', 'greenhouse aisle', 'train platform', 'farmers market stall', 'warehouse loading dock', 'rooftop terrace', 'riverside bench'];
const SHOTS = ['close-up', 'medium shot', 'wide shot', 'overhead flat lay'];
const CASTING = { 1: ['c1'], 2: ['c2'], 3: [], 4: ['c3'], 5: ['c4'], 7: [], 8: ['c5'], 9: ['c1'], 10: [], 11: ['c2'], 12: ['c3', 'c4'], 13: [], 15: ['c5'] };
const good = (tag = '') => ({
  centralIdea: 'O ZEUS devolve horas ao dono do pequeno negócio.',
  cast: CAST.map(item => ({ ...item })),
  scenes: PHOTO_INDEXES.map((index, order) => ({
    index, cast: [...CASTING[index]],
    subject: CASTING[index].length ? `owner handling the day ${order}${tag}` : `a stack of paper invoices ${order}${tag}`,
    wardrobe: '', action: `doing task ${order}`, expression: CASTING[index].length ? 'calm' : '',
    setting: SETTINGS[order], keyElement: `key object ${order}`, light: 'clear daylight', graphics: 'thin white outline',
    shot: SHOTS[order % SHOTS.length], pageIdea: `Ideia da página ${index}`, visualMetaphor: `metaphor ${order}`,
  })),
});
// Roteiro cujas cenas já passam na régua: a resposta com 1 problema não o melhora.
const cleanPlan = () => mergeCreativeDirection(zeus5Plan(), parseCreativeDirectorResponse(good()), {});
const withOneBadScene = () => { const value = good(' NEW'); value.scenes[2].pageIdea = ''; return value; };

describe('N3: cenas válidas da resposta paga entram', () => {
  it('usableScenes tira só a cena com problema', () => {
    const direction = parseCreativeDirectorResponse(withOneBadScene());
    const issues = auditCreativeDirection(direction, zeus5Plan());
    expect(issues).toEqual([{ code: 'page_idea_missing', index: 3 }]);
    const usable = usableScenes(direction, issues);
    expect(usable.direction.scenes.map(scene => scene.index)).toEqual(PHOTO_INDEXES.filter(index => index !== 3));
    expect(usable.dropped).toEqual([3]);
  });

  it('personagem com problema leva junto as cenas dele', () => {
    const direction = parseCreativeDirectorResponse(good());
    const usable = usableScenes(direction, [{ code: 'cast_overused', castId: 'c1' }]);
    expect(usable.direction.scenes.some(scene => scene.cast.includes('c1'))).toBe(false);
    expect(usable.direction.cast.map(item => item.id)).not.toContain('c1');
    expect(usable.dropped).toEqual([1, 9]);
  });

  it('problema do conjunto (sem cena apontada) não aplica nenhuma cena', async () => {
    const direction = parseCreativeDirectorResponse(good());
    expect(usableScenes(direction, [{ code: 'few_peopleless' }]).direction.scenes).toEqual([]);
    const plan = cleanPlan();
    const semIdeia = good(' NEW'); semIdeia.centralIdea = '';
    const ai = vi.fn().mockResolvedValue(semIdeia);
    const { plan: directed, diagnostics } = await runCreativeDirector({ plan }, ai);
    expect(diagnostics).toMatchObject({ status: 'kept_plan', reason: 'no_improvement' });
    expect(directed.slides.map(entry => entry.scene)).toEqual(plan.slides.map(entry => entry.scene));
  });

  it('resposta com 1 cena com problema mantém as outras', async () => {
    const plan = cleanPlan();
    expect(auditPlanScenes(plan)).toEqual([]);
    const ai = vi.fn().mockResolvedValue(withOneBadScene());
    const { plan: directed, diagnostics } = await runCreativeDirector({ plan }, ai);
    expect(ai).toHaveBeenCalledTimes(2);
    expect(diagnostics).toMatchObject({ status: 'partial', appliedScenes: 12, keptScenes: [3] });
    const byIndex = new Map(directed.slides.map(entry => [entry.index, entry]));
    expect(byIndex.get(3).scene).toEqual(plan.slides.find(entry => entry.index === 3).scene);
    expect(byIndex.get(1).scene.subject).toContain('NEW');
    expect(byIndex.get(15).scene.subject).toContain('NEW');
  });
});

describe('N3: sobrecarga em todos os modelos encerra o diretor', () => {
  const overloaded = () => new Response(JSON.stringify({ error: { message: 'temporarily overloaded', code: '1305' } }), { status: 503, headers: { 'Content-Type': 'application/json' } });

  it('o cliente de IA tenta os 3 modelos (escolhido + 2 de reserva) e devolve erro final marcado', async () => {
    setAIRuntimeSettings({ textProvider: 'zai', keys: {}, textModels: { zai: 'glm-5' } });
    const fetchMock = vi.fn().mockImplementation(async () => overloaded());
    vi.stubGlobal('fetch', fetchMock);
    const error = await callAI('teste', { json: true }).catch(e => e);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(error).toMatchObject({ code: 'ai_overloaded', cascadeExhausted: true });
  });

  it('sobrecarga no 1º modelo e outro erro no 2º: o erro sai como cascata já feita', async () => {
    setAIRuntimeSettings({ textProvider: 'zai', keys: {}, textModels: { zai: 'glm-5' } });
    const fetchMock = vi.fn().mockImplementationOnce(async () => overloaded())
      .mockImplementation(async () => new Response(JSON.stringify({ error: { message: 'bad request' } }), { status: 400, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const { diagnostics } = await runCreativeDirector({ plan: zeus5Plan() }, callAI);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(diagnostics).toMatchObject({ status: 'failed', attempts: 1, reason: 'service_unavailable' });
  });

  it('com os 3 modelos em sobrecarga, no máximo 3 pedidos na cota', async () => {
    setAIRuntimeSettings({ textProvider: 'zai', keys: {}, textModels: { zai: 'glm-5' } });
    const fetchMock = vi.fn().mockImplementation(async () => overloaded());
    vi.stubGlobal('fetch', fetchMock);
    const { plan, diagnostics } = await runCreativeDirector({ plan: zeus5Plan() }, callAI);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(diagnostics).toMatchObject({ status: 'failed', attempts: 1, reason: 'service_unavailable' });
    expect(plan.slides.map(entry => entry.scene)).toEqual(zeus5Plan().slides.map(entry => entry.scene));
  });
});

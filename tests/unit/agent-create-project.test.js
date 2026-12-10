// create_project do MCP (relato de 03/12): cria o projeto com as escolhas do
// assistente; a geração continua no app, que abre o assistente na Revisão.
import { describe, expect, it, vi } from 'vitest';
import { buildAgentProject, normalizePendingCreation, pendingCreationToResume, CREATE_PROJECT_INPUT_PROPERTIES } from '../../shared/agent-create-project.js';
import { agentProjectId, createAgentProject, CREATE_PROJECT_NEXT_STEP } from '../../api/_lib/agent-create-project.js';
import { creationStateFromPendingCreation } from '../../src/utils/create-project-flow.js';
import { ensureDocShape } from '../../src/utils/doc-schema.js';
import { projectHasCarouselContent } from '../../src/utils/context-status.js';

const SCRIPT = 'Slide 1\nTítulo: Abertura\nCorpo: Por que mudar agora.\n\nSlide 2\nTítulo: Dados\nCorpo: Crescemos 20%.\n\nSlide 3\nTítulo: Fecho\nCorpo: Próximos passos.';
const brands = [{ id: 'b1', name: 'Clínica Sol', primaryColor: '#123456', styleKit: { contextMd: 'Tom acolhedor.' } }];
const build = (input, extra = {}) => buildAgentProject(input, { id: 'mcpabc123', now: Date.UTC(2026, 11, 3), brands, ...extra });
const refused = (input, code, extra) => expect(() => build(input, extra)).toThrow(expect.objectContaining({ code }));

describe('buildAgentProject', () => {
  it('carrossel com as escolhas do assistente vira projeto vazio esperando o Gerar', () => {
    const { entry, pendingCreation, script } = build({
      kind: 'carrossel', name: '  Dicas de sono  ', topic: 'Como dormir melhor', material: { content: 'Estudo X', sources: 'https://a.b', context: 'Sem jargão' },
      narrative: 'how_to', count: 8, format: 'quadrado', density: '1_4', brandId: 'b1', withImages: false,
    });
    expect(script).toBeNull();
    expect(entry).toMatchObject({ id: 'mcpabc123', name: 'Dicas de sono', status: 'draft' });
    expect(entry.doc).toMatchObject({
      productKind: 'carrossel', fmt: 'quadrado', creativePreset: 'livre', mode: 'how_to', slideTextDensity: '1_4',
      quickCardCount: 8, quickPromptDraft: 'Como dormir melhor', slides: [],
      material: { content: 'Estudo X', sources: 'https://a.b', context: 'Sem jargão', refProfileId: null },
      brand: { id: 'b1', name: 'Clínica Sol' }, styleKit: { contextMd: 'Tom acolhedor.' },
    });
    expect(pendingCreation).toMatchObject({ productKind: 'carrossel', formatId: 'quadrado', narrative: 'how_to', count: 8, density: '1_4', brandId: 'b1', withImages: false });
  });

  it('"Já tenho o roteiro" na apresentação: a quantidade é a de blocos reconhecidos', () => {
    const { entry, pendingCreation, script } = build({ kind: 'apresentacao', name: 'Deck', narrative: 'own_script', material: { content: SCRIPT }, count: 10 });
    expect(script).toEqual({ count: 3, format: 'labels' });
    expect(pendingCreation).toMatchObject({ narrative: 'own_script', count: 3, formatId: 'apresentacao', withImages: true, brandId: null });
    expect(entry.doc).toMatchObject({ creativePreset: 'apresentacao', presentationPath: 'auto', fmt: 'apresentacao' });
    expect(entry.doc.brand).toBeUndefined();
  });

  it('padrões do app: apresentação usa a quantidade do caminho; carrossel, 6', () => {
    expect(build({ kind: 'apresentacao', name: 'P', topic: 'Pitch', narrative: 'pitch' }).pendingCreation.count).toBe(13);
    expect(build({ kind: 'carrossel', name: 'C', topic: 'T' }).pendingCreation).toMatchObject({ count: 6, narrative: 'editorial', density: '1_2', formatId: 'carrossel' });
  });

  it('recusa com explicação o que o assistente também não aceitaria', () => {
    refused({ kind: 'video', name: 'X', topic: 'T' }, 'create_field_invalid');
    refused({ kind: 'carrossel', name: '  ', topic: 'T' }, 'create_field_invalid');
    refused({ kind: 'carrossel', name: 'X' }, 'create_source_missing');
    refused({ kind: 'carrossel', name: 'X', topic: 'T', narrative: 'pitch' }, 'create_field_invalid');
    refused({ kind: 'apresentacao', name: 'X', topic: 'T', count: 3 }, 'create_field_invalid');
    refused({ kind: 'carrossel', name: 'X', topic: 'T', format: 'apresentacao' }, 'create_field_invalid');
    refused({ kind: 'carrossel', name: 'X', topic: 'T', density: '2_1' }, 'create_field_invalid');
    refused({ kind: 'carrossel', name: 'X', topic: 'T', extra: 1 }, 'create_field_invalid');
    refused({ kind: 'carrossel', name: 'X', topic: 'x'.repeat(1501) }, 'create_field_invalid');
    refused({ kind: 'carrossel', name: 'X', material: { content: 'x'.repeat(8001) } }, 'creation_material_over_limit');
    refused({ kind: 'carrossel', name: 'X', narrative: 'own_script', material: { content: 'só um texto corrido' } }, 'create_own_script_missing');
    refused({ kind: 'carrossel', name: 'X', narrative: 'own_script', material: { content: 'Ideia 1\nabc\n\nIdeia 2\ndef' } }, 'create_own_script_ambiguous');
  });

  it('marca desconhecida devolve a lista de marcas da conta', () => {
    expect(() => build({ kind: 'carrossel', name: 'X', topic: 'T', brandId: 'nope' }))
      .toThrow(expect.objectContaining({ code: 'create_brand_missing', brands: [{ id: 'b1', name: 'Clínica Sol' }] }));
  });

  it('o esquema da tool lista narrativas dos dois tipos e o own_script', () => {
    expect(CREATE_PROJECT_INPUT_PROPERTIES.narrative.enum).toEqual(expect.arrayContaining(['how_to', 'pitch', 'own_script']));
  });
});

describe('registro lido pelo app', () => {
  it('normaliza o registro e só retoma em projeto sem conteúdo', () => {
    const { entry } = build({ kind: 'carrossel', name: 'C', topic: 'T', narrative: 'viral' });
    const doc = ensureDocShape(entry.doc);
    expect(doc.pendingCreation).toMatchObject({ narrative: 'viral' });
    expect(projectHasCarouselContent(doc.slides)).toBe(false);
    expect(pendingCreationToResume(doc, { hasContent: false })).toMatchObject({ productKind: 'carrossel', narrative: 'viral', count: 6 });
    expect(pendingCreationToResume(doc, { hasContent: true })).toBeNull();
    expect(normalizePendingCreation({ ...doc.pendingCreation, narrative: 'pitch' })).toBeNull();
    expect(normalizePendingCreation({ ...doc.pendingCreation, version: 2 })).toBeNull();
    expect(normalizePendingCreation(null)).toBeNull();
  });

  it('o assistente abre na Revisão com as escolhas, o roteiro próprio ligado e os padrões do app', () => {
    const own = build({ kind: 'apresentacao', name: 'Deck', narrative: 'own_script', material: { content: SCRIPT } });
    const resume = creationStateFromPendingCreation({ name: 'Deck', doc: own.entry.doc, record: normalizePendingCreation(own.pendingCreation), brandRoster: [], defaultBrand: { id: 'default' } });
    expect(resume).toMatchObject({ productKind: 'apresentacao', formatId: 'apresentacao', identityPath: 'moont', brandId: '__local__', ownScriptMode: true, path: 'auto', count: '3', freshDefaults: true, wantImages: true, visualPreset: 'auto' });
    expect(resume.material.content).toBe(SCRIPT);

    const branded = build({ kind: 'carrossel', name: 'C', topic: 'T', narrative: 'pain', brandId: 'b1', format: 'stories' });
    const withBrand = creationStateFromPendingCreation({ name: 'C', doc: branded.entry.doc, record: normalizePendingCreation(branded.pendingCreation), brandRoster: brands });
    expect(withBrand).toMatchObject({ identityPath: 'saved', brandId: 'b1', narrative: 'pain', formatId: 'stories', ownScriptMode: false, topic: 'T' });
    expect(withBrand.styleKit.contextMd).toBe('Tom acolhedor.');
  });
});

describe('createAgentProject', () => {
  const deps = () => {
    const stored = new Map();
    return {
      stored,
      getAccountLibraryMeta: vi.fn(async () => ({ metadata: { brands } })),
      getAccountProject: vi.fn(async (_owner, id) => stored.get(id) || null),
      putAccountProject: vi.fn(async (_owner, entry, { baseVersion }) => {
        if (stored.has(entry.id) || baseVersion !== 0) throw Object.assign(new Error('conflito'), { code: 'project_conflict' });
        const project = { id: entry.id, version: 1, entry, deleted: false };
        stored.set(entry.id, project);
        return project;
      }),
      now: () => Date.UTC(2026, 11, 3),
    };
  };

  it('grava o projeto novo, diz o que acontece depois e não gasta crédito', async () => {
    const d = deps();
    const out = await createAgentProject('cus_1', { kind: 'carrossel', name: 'C', topic: 'T', brandId: 'b1', requestId: 'create-0001' }, d);
    expect(out).toMatchObject({ projectId: agentProjectId('cus_1', 'create-0001'), version: 1, status: 'awaiting_generation', existing: false, generated: false, creditsUsed: 0, brandId: 'b1', nextStep: CREATE_PROJECT_NEXT_STEP });
    expect(out.nextStep).toMatch(/Gerar/);
    expect(d.putAccountProject).toHaveBeenCalledWith('cus_1', expect.objectContaining({ id: out.projectId }), { baseVersion: 0 });
    expect(d.stored.get(out.projectId).entry.doc.pendingCreation.requestId).toBe('create-0001');
  });

  it('repetir o requestId devolve o mesmo projeto; outro pedido com ele é recusado', async () => {
    const d = deps();
    const input = { kind: 'carrossel', name: 'C', topic: 'T', requestId: 'create-0002' };
    const first = await createAgentProject('cus_1', input, d);
    const again = await createAgentProject('cus_1', input, d);
    expect(again).toMatchObject({ projectId: first.projectId, existing: true });
    expect(d.getAccountLibraryMeta).not.toHaveBeenCalled();
    d.stored.get(first.projectId).entry.doc.pendingCreation = null;
    await expect(createAgentProject('cus_1', input, d)).rejects.toMatchObject({ code: 'create_request_reused', projectId: first.projectId });
  });

  it('exige requestId válido e repassa o limite de projetos da conta', async () => {
    const d = deps();
    await expect(createAgentProject('cus_1', { kind: 'carrossel', name: 'C', topic: 'T' }, d)).rejects.toMatchObject({ code: 'visual_request_id_invalid' });
    d.putAccountProject.mockRejectedValueOnce(Object.assign(new Error('Limite.'), { code: 'project_account_limit', limit: 250 }));
    await expect(createAgentProject('cus_1', { kind: 'carrossel', name: 'C', topic: 'T', requestId: 'create-0003' }, d))
      .rejects.toMatchObject({ code: 'project_account_limit', status: 409, limit: 250 });
  });
});

// Teste real 03/12, itens 3 e 5.
// Item 5: criação que falhou deixava na biblioteca um projeto com o card
// inicial vazio. A regra que decide "vazio" é esta; o fluxo (sair da criação
// depois de uma falha) está no e2e project-creation-flow.
// Item 3: falha de imagem não pode levar o pedido de imagem nem a zona da foto
// para sempre. Nos estilos fixos a zona fica; no Livre de apresentação vale o
// contrato aprovado no Teste 7 (docs/product/modo-livre-apresentacao.md): a
// página é recomposta sem foto, com o desenho original guardado e restaurado
// na nova tentativa.
import { describe, expect, it } from 'vitest';
import { isEmptyCreationProject } from '../../src/utils/creation-empty-project.js';
import { buildSeededLibraryDoc } from '../../src/hooks/useLibrary.js';
import { presentationDocPatch } from '../../src/utils/presentation.js';
import { reconcileFreeImageFallback, freeImageGenerationSlide } from '../../src/utils/free-image-fallback.js';
import { getPresentationCompositionOverrides } from '../../src/styles/presentation-presets.jsx';

describe('Teste real 03/12 (item 5): projeto vazio da criação que falhou', () => {
  it('o projeto recém-aberto pela criação (carrossel e apresentação) é vazio', () => {
    expect(isEmptyCreationProject(buildSeededLibraryDoc({ productKind: 'carrossel', fmt: 'carrossel' }))).toBe(true);
    expect(isEmptyCreationProject(buildSeededLibraryDoc({ ...presentationDocPatch(), productKind: 'apresentacao' }))).toBe(true);
  });

  it('logo aplicada ao card não conta como conteúdo', () => {
    expect(isEmptyCreationProject({ slides: [{ id: 's', title: 'Seu título aqui', logoImageId: 'logo' }] })).toBe(true);
  });

  it('texto, foto, vídeo, bloco ou roteiro esperando revisão mantêm o projeto', () => {
    expect(isEmptyCreationProject({ slides: [{ id: 's', title: 'Texto gerado' }] })).toBe(false);
    expect(isEmptyCreationProject({ slides: [{ id: 's', bgImageId: 'img_1' }] })).toBe(false);
    expect(isEmptyCreationProject({ slides: [{ id: 's', videoId: 'v1' }] })).toBe(false);
    expect(isEmptyCreationProject({ slides: [{ id: 's', presentationBlocks: [{ type: 'steps', items: [] }] }] })).toBe(false);
    expect(isEmptyCreationProject({ slides: [{ id: 's' }], presentationPlanReview: { status: 'awaiting' } })).toBe(false);
  });

  it('sem documento não decide por apagar', () => {
    expect(isEmptyCreationProject(null)).toBe(false);
    expect(isEmptyCreationProject(undefined)).toBe(false);
  });
});

describe('Teste real 03/12 (item 3): falha de imagem e a zona da foto', () => {
  const failOnce = (slide) => reconcileFreeImageFallback([slide], [{ ...slide, bgImageFailed: true, bgImageError: 'generation_failed' }])[0];

  it('estilo fixo: falha mantém a zona da foto e o pedido de imagem', () => {
    const slide = {
      id: 'fixo', title: 'Capa', imageQuery: 'café da manhã na varanda',
      canvas: { zones: { photo: { x: 0, y: 0, w: 100, h: 46 }, title: { x: 7, y: 48, w: 86, h: 21 } } },
    };
    const failed = failOnce(slide);
    expect(failed.canvas.zones.photo).toEqual({ x: 0, y: 0, w: 100, h: 46 });
    expect(failed.imageQuery).toBe(slide.imageQuery);
    expect(failed.bgImageFailed).toBe(true);
  });

  it('Livre de apresentação: o pedido fica e a nova tentativa volta à zona original (contrato do Teste 7)', () => {
    const content = {
      id: 'livre', title: 'Brasil na pista', subtitle: 'A música reúne encontros.', imageQuery: 'DJ em um clube',
      presentationPlan: { visualRole: 'content', purpose: 'context', design: { family: 'editorial', ground: 'bg', photo: 'half', block: 'none', emphasis: [], icons: [] } },
    };
    const source = { ...content, ...getPresentationCompositionOverrides('presentation_free', {
      slide: content, index: 1, count: 4,
      deckDesign: { palette: { bg: '#2B2158', surface: '#0E0E0F', ink: '#FFFFFF', accent: '#F8701E', accent2: '#28B2D4' } },
    }) };
    const failed = failOnce(source);
    expect(failed.imageQuery).toBe(source.imageQuery);
    expect(failed.presentationImageFallback.originalDesign).toEqual(source.presentationFreeDesign);
    expect(freeImageGenerationSlide(failed).canvas.zones.photo).toEqual(source.canvas.zones.photo);
  });
});

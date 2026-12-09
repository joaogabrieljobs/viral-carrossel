// Relatório 09/12, item 14 (defeitos 11 e 13): nos estilos prontos do
// Apresenta, página com quadro (etapas, métricas, tabela) não tinha lugar de
// foto. A foto do roteiro sumia, a importada vinha por cima do quadro e a de
// outra origem ficava numa zona de 1 × 1 no canto. Cada família ganha o desenho
// "dados com foto": quadro numa coluna de ~55% e foto numa coluna própria.
import { describe, expect, it } from 'vitest';
import { PRESENTATION_VISUAL_PRESETS, getPresentationCompositionOverrides } from '../../src/styles/presentation-presets.jsx';
import { restorePresentationPhotoComposition } from '../../src/utils/presentation-composition.js';
import { FAMILY_KEYS, familyFromPresetId, familyLayout } from '../../src/utils/presentation-families.js';
import { auditPresentationLayout } from '../../src/utils/presentation-quality.js';

const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const quatroEtapas = [{ type: 'steps', items: [
  { title: 'Cadastrar', body: 'O rosto e a marca entram uma vez.' },
  { title: 'Roteirizar', body: 'A cena nasce do roteiro aprovado.' },
  { title: 'Gerar', body: 'Imagem e vídeo com o mesmo DNA.' },
  { title: 'Publicar', body: 'O material sai pronto para a rede.' },
] }];
const PRESETS = PRESENTATION_VISUAL_PRESETS.filter(p => !p.isFree).map(p => p.id);
const presetDe = family => PRESETS.find(id => familyFromPresetId(id) === family);

const cruza = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01
  && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01;
const dentro = r => r.x >= 0 && r.y >= 0 && r.x + r.w <= 100.01 && r.y + r.h <= 100.01;

function conferir(zonas, rotulo) {
  const falhas = [];
  const { evidence, photo, title, subtitle } = zonas;
  if (!evidence || !photo) return [`${rotulo}: sem quadro ou sem foto`];
  if (cruza(evidence, photo)) falhas.push(`${rotulo}: quadro e foto se cruzam`);
  for (const [nome, zona] of [['título', title], ['apoio', subtitle]]) if (zona && cruza(zona, photo)) falhas.push(`${rotulo}: ${nome} sobre a foto`);
  if (evidence.w < 45 || evidence.w > 62 || evidence.h < 30) falhas.push(`${rotulo}: quadro ${evidence.w}×${evidence.h}`);
  if (photo.w < 25 || photo.h < 40) falhas.push(`${rotulo}: foto ${photo.w}×${photo.h}`);
  if (!dentro(evidence) || !dentro(photo)) falhas.push(`${rotulo}: fora do slide`);
  return falhas;
}

function pagina(preset, extra = {}) {
  const slide = { id: 's3', title: 'Consistência é o produto central', subtitle: 'O usuário cadastra uma vez o que não pode mudar.',
    presentationBlocks: quatroEtapas, presentationPlan: { visualRole: 'content' }, presentationQualityVersion: 1, ...extra };
  return { ...slide, ...getPresentationCompositionOverrides(preset, { slide, stage: {}, index: 2, count: 10 }) };
}

describe('dados com foto: geometria de cada família', () => {
  it('em toda família, quadro e foto têm colunas próprias e tamanho legível', () => {
    const falhas = [];
    for (const family of FAMILY_KEYS) {
      for (const reading of [0, 120]) {
        const layout = familyLayout(family, 'data', { photo: true, structured: true, boardPhoto: true, reading, title: 'Consistência é o produto central' });
        falhas.push(...conferir(layout, `${family} (apoio ${reading})`));
      }
    }
    expect(falhas).toEqual([]);
  });

  it('sem o pedido explícito (Livre, outras proporções), a família continua sem foto na página de quadro', () => {
    for (const family of FAMILY_KEYS) {
      expect(familyLayout(family, 'data', { photo: true, structured: true, reading: 120 }).photo).toBeNull();
      expect(familyLayout(family, 'data', { photo: true, structured: true, boardPhoto: true, format: '4:5', reading: 120 }).photo).toBeNull();
    }
  });
});

describe('dados com foto: composição dos estilos prontos', () => {
  it('slide com 4 etapas e foto do roteiro mostra as duas coisas inteiras, em todo estilo pronto', () => {
    const falhas = [];
    for (const family of FAMILY_KEYS) {
      const preset = presetDe(family);
      const slide = pagina(preset, { imageQuery: 'equipe revisando o roteiro em estúdio' });
      if (slide.presentationSuppressPhoto) { falhas.push(`${family}: foto suprimida`); continue; }
      falhas.push(...conferir(slide.canvas.zones, family));
      const audit = auditPresentationLayout(slide, { index: 2 });
      if (audit.issues.length) falhas.push(`${family}: ${audit.issues.map(i => i.message).join('; ')}`);
      expect(slide.presentationBlocks).toEqual(quatroEtapas);
    }
    expect(falhas).toEqual([]);
  });

  it('página de quadro sem foto continua como era', () => {
    for (const family of FAMILY_KEYS) {
      const slide = pagina(presetDe(family));
      expect(slide.presentationSuppressPhoto).toBe(true);
      expect(slide.canvas.zones.photo).toEqual({ x: 96, y: 94, w: 1, h: 1 });
    }
  });
});

describe('dados com foto: projeto salvo ao abrir', () => {
  const comFoto = (slide, source) => ({ ...slide, bgImage: FOTO, bgImageId: 'img_1', bgImageSource: source });

  it('foto importada ou editada pela pessoa ganha a coluna, sem cobrir o quadro', () => {
    const falhas = [];
    for (const family of FAMILY_KEYS) for (const source of ['imported', 'edited']) {
      const salvo = pagina(presetDe(family));
      const vista = restorePresentationPhotoComposition(comFoto(salvo, source));
      if (vista.presentationSuppressPhoto) { falhas.push(`${family}/${source}: suprimida`); continue; }
      if (vista.presentationPhotoOnTop) falhas.push(`${family}/${source}: por cima do quadro`);
      falhas.push(...conferir(vista.canvas.zones, `${family}/${source}`));
    }
    expect(falhas).toEqual([]);
  });

  it('foto ativa numa zona de 1 × 1 no canto ganha a coluna', () => {
    const salvo = pagina(presetDe('photo'));
    const vista = restorePresentationPhotoComposition({ ...comFoto(salvo, 'ai'), presentationSuppressPhoto: false });
    expect(conferir(vista.canvas.zones, 'zona 1×1')).toEqual([]);
  });

  it('foto da IA (ou sem origem marcada) que o estilo antigo escondia continua escondida até recompor', () => {
    const salvo = pagina(presetDe('swiss'));
    for (const source of ['ai', undefined]) {
      const vista = restorePresentationPhotoComposition(comFoto(salvo, source));
      expect(vista.presentationSuppressPhoto).toBe(true);
      expect(vista.canvas.zones).toEqual(salvo.canvas.zones);
    }
  });

  it('zona de foto que a pessoa já moveu é mantida', () => {
    const salvo = pagina(presetDe('photo'));
    const movida = { x: 10, y: 20, w: 30, h: 40 };
    const vista = restorePresentationPhotoComposition({ ...comFoto(salvo, 'imported'),
      canvas: { ...salvo.canvas, zones: { ...salvo.canvas.zones, photo: movida } } });
    expect(vista.canvas.zones.photo).toEqual(movida);
  });
});

// Relatório 09/12, item 17 (defeito 8): no Tipográfico e no Suíço a foto é
// preto e branco por estilo. O filtro "Neutro" ("Sem filtro") só limpava o
// ajuste manual, e o render devolvia o filtro do estilo: a foto continuava P&B,
// sem saída visível. Agora "Neutro" grava a cor original e "Do estilo" volta ao
// tratamento do estilo.
import { describe, expect, it } from 'vitest';
import { getPresentationCompositionOverrides } from '../../src/styles/presentation-presets.jsx';
import { slideStoredPresentationCssFilter } from '../../src/components/card/SlideCardInner.jsx';
import { activePhotoFilterPreset, photoFilterPresetPatch, slideStyleTreatment } from '../../src/utils/photo-treatment.js';
import { slideForFormatDisplay } from '../../src/utils/format-view.js';

const FOTO = 'data:image/png;base64,iVBORw0KGgo=';
const BW = { exposure: 0, brightness: 0, contrast: 18, color: -50, blacks: 8, tonalidade: 0 };

function slideDo(preset) {
  const slide = { id: 's2', title: 'O que muda', subtitle: 'Três frentes mudam a rotina.', imageQuery: 'equipe', presentationPlan: { visualRole: 'content' } };
  return { ...slide, ...getPresentationCompositionOverrides(preset, { slide, stage: {}, index: 2, count: 8 }), bgImage: FOTO };
}

describe('filtro Neutro mostra a foto em cor', () => {
  for (const preset of ['presentation_typographic_bold', 'presentation_swiss_grid']) {
    it(`${preset}: projeto existente continua P&B; Neutro tira o P&B; Do estilo devolve`, () => {
      const salvo = slideDo(preset);
      expect(slideStoredPresentationCssFilter(salvo)).toMatch(/grayscale\(1\)/);
      expect(activePhotoFilterPreset(salvo)).toBe('estilo');

      const neutro = { ...salvo, ...photoFilterPresetPatch(salvo, 'neutro') };
      expect(neutro.presentationPhotoTreatment).toBe('none');
      expect(slideStoredPresentationCssFilter(neutro)).toBeUndefined();
      expect(activePhotoFilterPreset(neutro)).toBe('neutro');

      const estilo = { ...neutro, ...photoFilterPresetPatch(neutro, 'estilo') };
      expect(estilo.presentationPhotoTreatment).toBe(salvo.presentationPhotoTreatment);
      expect(slideStoredPresentationCssFilter(estilo)).toBe(salvo.presentationPhotoTreatment);
    });
  }

  it('Neutro também tira um ajuste manual (P&B do painel) e fica em cor', () => {
    const salvo = { ...slideDo('presentation_swiss_grid'), presentationImgAdjust: { ...BW } };
    const neutro = { ...salvo, ...photoFilterPresetPatch(salvo, 'neutro') };
    expect(neutro.presentationImgAdjust).toBeUndefined();
    expect(slideStoredPresentationCssFilter(neutro)).toBeUndefined();
  });

  it('a escolha vale nas outras proporções da apresentação', () => {
    const salvo = slideDo('presentation_typographic_bold');
    const neutro = { ...salvo, ...photoFilterPresetPatch(salvo, 'neutro') };
    const feed = slideForFormatDisplay(neutro, 'carrossel', {}, 'apresentacao');
    expect(feed.presentationPhotoTreatment).toBe('none');
    expect(slideStoredPresentationCssFilter(feed)).toBeUndefined();
  });

  it('estilo em cor (Executivo) não tem "Do estilo" separado', () => {
    const salvo = slideDo('presentation_executive_light');
    expect(slideStyleTreatment(salvo)).toBe(salvo.presentationPhotoTreatment || '');
    if (!slideStyleTreatment(salvo)) expect(activePhotoFilterPreset(salvo)).toBe('neutro');
  });
});

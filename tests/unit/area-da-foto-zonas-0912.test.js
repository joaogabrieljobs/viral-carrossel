// Relatório 09/12, item 15 (defeito 12): "Área da foto: FAIXA BASE" não fazia
// nada nos slides de apresentação. O renderer só lê `photoRegion` em slide sem
// zonas, e o painel escondia os botões por `canvas.enabled`, não por
// `canvas.applied`. Agora TOPO, MEIO, BASE e FINA movem a zona da foto.
import { describe, expect, it } from 'vitest';
import { PRESENTATION_VISUAL_PRESETS, getPresentationCompositionOverrides } from '../../src/styles/presentation-presets.jsx';
import { activeZonePhotoRegion, photoRegionZonePatch, slideUsesPhotoZones } from '../../src/utils/photo-region-zones.js';

const cruza = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01
  && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01;
const FOTO = 'data:image/png;base64,iVBORw0KGgo=';

function slideDeConteudo(preset = 'presentation_executive_light') {
  const slide = { id: 's2', title: 'O que muda na operação', subtitle: 'Três frentes mudam a rotina da equipe já no primeiro mês.',
    imageQuery: 'equipe em reunião', presentationPlan: { visualRole: 'content' } };
  return { ...slide, ...getPresentationCompositionOverrides(preset, { slide, stage: {}, index: 2, count: 8 }), bgImage: FOTO };
}

describe('área da foto em slide com zonas', () => {
  it('slide de apresentação usa zonas (canvas.applied), mesmo sem o modo canvas ligado', () => {
    const slide = slideDeConteudo();
    expect(slide.canvas.enabled).toBe(false);
    expect(slideUsesPhotoZones(slide)).toBe(true);
    expect(slideUsesPhotoZones({ title: 'Carrossel clássico' })).toBe(false);
  });

  it('FAIXA BASE move a foto para baixo, na largura da página, sem cobrir o texto', () => {
    for (const preset of PRESENTATION_VISUAL_PRESETS.filter(p => !p.isFree).map(p => p.id)) {
      const slide = slideDeConteudo(preset);
      const patch = photoRegionZonePatch(slide, 'inset_h_bottom');
      const zones = patch.canvas.zones;
      expect(zones.photo.y, preset).toBeGreaterThan(50);
      expect(zones.photo.y + zones.photo.h, preset).toBeLessThanOrEqual(100);
      expect(zones.photo.w, preset).toBeGreaterThan(60);
      for (const key of ['title', 'subtitle']) expect(cruza(zones[key], zones.photo), `${preset} ${key}`).toBe(false);
      expect(patch.photoRegion).toBe('inset_h_bottom');
      expect(activeZonePhotoRegion({ ...slide, ...patch })).toBe('inset_h_bottom');
    }
  });

  it('FAIXA TOPO põe a foto em cima e o texto embaixo; MEIO põe a foto entre título e apoio', () => {
    const slide = slideDeConteudo();
    const topo = photoRegionZonePatch(slide, 'inset_h_top').canvas.zones;
    expect(topo.photo.y).toBeLessThan(topo.title.y);
    expect(cruza(topo.photo, topo.title) || cruza(topo.photo, topo.subtitle)).toBe(false);
    const meio = photoRegionZonePatch(slide, 'inset_h_middle').canvas.zones;
    expect(meio.title.y + meio.title.h).toBeLessThanOrEqual(meio.photo.y);
    expect(meio.subtitle.y).toBeGreaterThanOrEqual(meio.photo.y + meio.photo.h);
    const fina = photoRegionZonePatch(slide, 'inset_h_narrow_mid').canvas.zones;
    expect(fina.photo.h).toBeLessThan(meio.photo.h);
  });

  it('o título mantém a altura (não corta as letras) em TOPO, MEIO e BASE', () => {
    const slide = slideDeConteudo();
    for (const region of ['inset_h_top', 'inset_h_middle', 'inset_h_bottom']) {
      const zones = photoRegionZonePatch(slide, region).canvas.zones;
      expect(zones.title.h, region).toBeCloseTo(slide.canvas.zones.title.h, 1);
      expect(cruza(zones.title, zones.photo), region).toBe(false);
    }
  });

  it('com quadro, o quadro fica no texto e não sob a foto', () => {
    const base = slideDeConteudo();
    const slide = { ...base, canvas: { ...base.canvas, zones: { ...base.canvas.zones, evidence: { x: 6, y: 50, w: 50, h: 38 } } } };
    const zones = photoRegionZonePatch(slide, 'inset_h_bottom').canvas.zones;
    expect(cruza(zones.evidence, zones.photo)).toBe(false);
    expect(cruza(zones.evidence, zones.title)).toBe(false);
  });

  it('"Do estilo" volta ao desenho que o estilo tinha antes da faixa', () => {
    const slide = slideDeConteudo();
    const base = { ...slide, ...photoRegionZonePatch(slide, 'inset_h_bottom') };
    const meio = { ...base, ...photoRegionZonePatch(base, 'inset_h_middle') };
    const volta = photoRegionZonePatch(meio, 'full');
    expect(volta.canvas.zones).toEqual(slide.canvas.zones);
    expect(volta.canvas.zonesBeforePhotoRegion).toBeUndefined();
    expect(activeZonePhotoRegion({ ...meio, ...volta })).toBe('full');
  });

  it('enfeite do estilo (numeral do Suíço) não fica sob a faixa nem sobre o texto; "Do estilo" devolve', () => {
    const slide = slideDeConteudo('presentation_swiss_grid');
    const numeral = slide.presentationChrome.chrome.find(d => d.t === 'text' && d.role === 'display');
    expect(numeral).toBeTruthy();
    for (const region of ['inset_h_top', 'inset_h_middle', 'inset_h_bottom']) {
      const patch = photoRegionZonePatch(slide, region);
      const box = { x: numeral.x, y: numeral.y, w: numeral.w, h: numeral.size * 1.1 / 1080 * 100 };
      const ficou = patch.presentationChrome.chrome.includes(numeral);
      const zones = patch.canvas.zones;
      if (ficou) for (const key of ['photo', 'title', 'subtitle']) expect(cruza(box, zones[key]), `${region} ${key}`).toBe(false);
      const volta = photoRegionZonePatch({ ...slide, ...patch }, 'full');
      expect(volta.presentationChrome.chrome).toEqual(slide.presentationChrome.chrome);
    }
  });

  it('não age em layout de canvas que não é o clássico', () => {
    const slide = slideDeConteudo();
    expect(photoRegionZonePatch({ ...slide, canvas: { ...slide.canvas, variant: 'sandwich' } }, 'inset_h_bottom')).toBeNull();
  });
});

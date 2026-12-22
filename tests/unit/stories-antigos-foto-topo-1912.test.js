// 19/12: projeto nascido em Stories guarda a composição da geração. A correção
// do MO-14 (foto do topo, de ponta a ponta) só valia para geração nova.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ensureDocShape } from '../../src/utils/doc-schema.js';
import { slideForFormatDisplay } from '../../src/utils/format-view.js';

const load = () => JSON.parse(readFileSync(new URL('../fixtures/stories-foto-antiga-1912.json', import.meta.url), 'utf8'));
const open = (slides, extra = {}) => ensureDocShape({ fmt: 'stories', slides, ...extra });
const photo = slide => slide.canvas.zones.photo;

describe('Stories antigos: a foto sobe ao abrir o projeto', () => {
  it('cards gerados antes da correção: foto do topo, de ponta a ponta, até o mesmo fim', () => {
    const before = load();
    const doc = open(load());
    doc.slides.forEach((slide, i) => {
      const old = photo(before[i]);
      expect(photo(slide), slide.id).toMatchObject({ x: 0, y: 0, w: 100 });
      expect(photo(slide).h, slide.id).toBeCloseTo(old.y + old.h, 1);
      expect(photo(slideForFormatDisplay(slide, 'stories', doc.formatViews, doc.creativePreset))).toEqual(photo(slide));
    });
  });
  it('texto, tamanho e cor editados não mudam', () => {
    const edited = load().map(s => ({ ...s, title: 'Editado à mão', titleSize: 77, titleColor: '#FF0000' }));
    open(edited).slides.forEach((slide, i) => {
      expect(slide).toMatchObject({ title: 'Editado à mão', titleSize: 77, titleColor: '#FF0000' });
      expect(slide.canvas.zones.title).toEqual(edited[i].canvas.zones.title);
      expect(slide.canvas.zones.subtitle).toEqual(edited[i].canvas.zones.subtitle);
    });
  });
  it('reabrir não muda mais nada', () => {
    const once = open(load());
    expect(ensureDocShape(once).slides).toEqual(once.slides);
  });
  const manual = {
    'zona editada': s => ({ ...s, canvas: { ...s.canvas, userEdited: true } }),
    'elemento arrastado': s => ({ ...s, elementOffsets: { title: { x: 3, y: 0 } } }),
    'área de foto escolhida': s => ({ ...s, photoRegion: 'inset_h_top' }),
    'elemento inserido': s => ({ ...s, overlays: [{ id: 'o1', type: 'text', text: 'Novo', x: 10, y: 5 }] }),
    'nascido no Feed': s => ({ ...s, socialArt: { ...s.socialArt, formato: 'carrossel' } }),
    'foto com moldura da família': s => ({ ...s, socialArt: { ...s.socialArt, chrome: [{ t: 'frame', x: 5, y: 18, w: 90, h: 30 }] } }),
    'texto sobre a foto': s => ({ ...s, socialArt: { ...s.socialArt, textOnPhoto: true } }),
  };
  for (const [name, change] of Object.entries(manual)) {
    it(`não toca: ${name}`, () => {
      const slides = load().map(change);
      open(slides).slides.forEach((slide, i) => expect(photo(slide), slide.id).toEqual(photo(slides[i])));
    });
  }
  for (const [name, entry] of Object.entries({
    'canvas na vista Stories': s => ({ canvas: { ...s.canvas, userEdited: true } }),
    'arrasto na vista Stories': () => ({ elementOffsets: { title: { x: 0, y: -6 } } }),
    'área de foto na vista Stories': () => ({ photoRegion: 'inset_h_bottom' }),
  })) {
    it(`não toca: ${name}`, () => {
      const slides = load();
      const views = { stories: { slides: Object.fromEntries(slides.map(s => [s.id, entry(s)])) } };
      open(load(), { formatViews: views }).slides.forEach((slide, i) => expect(photo(slide)).toEqual(photo(slides[i])));
    });
  }
  it('cabeçalho da marca: a foto começa logo abaixo dele', () => {
    const header = { x: 5, y: 14, w: 90, h: 4 };
    const slides = load().slice(2, 3).map(s => ({ ...s, socialArt: { ...s.socialArt, header: { stories: header } } }));
    const [slide] = open(slides).slides;
    expect(photo(slide).y).toBe(18);
    expect(photo(slide).y + photo(slide).h).toBeCloseTo(photo(slides[0]).y + photo(slides[0]).h, 1);
  });
});

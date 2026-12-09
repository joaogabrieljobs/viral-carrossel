// Relatório de defeitos de 09/12 (itens 2, 3 e 4 do "Texto pro agente"):
// o estilo passava por cima da marca. Com marca salva, destaque, fontes e
// logo são da marca; o estilo traz geometria e tratamento.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { applyVisualPreset, BRAND_IDENTITY_KEYS, withoutBrandIdentity } from '../../src/styles/visual-presets.jsx';
import { PRESENTATION_VISUAL_PRESET_CATALOG } from '../../src/styles/presentation-presets.jsx';
import { resolveCreationVisualSelection } from '../../src/utils/generation-visual-choice.js';
import { applyPresentationVisualPresetToDoc } from '../../src/utils/presentation-state.js';
import { applyVisualPresetToCard, projectBrandAfterStyle } from '../../src/utils/visual-scope.js';
import { brandPaletteOverrides } from '../../src/utils/presentation-families.js';
import { slideForFormatDisplay, brandForFormatDisplay } from '../../src/utils/format-view.js';
import { SlideCardInner } from '../../src/components/card/SlideCardInner.jsx';
import { DEFAULT_BRAND } from '../../src/utils/doc-schema.js';

const CATALOG = PRESENTATION_VISUAL_PRESET_CATALOG;
const TYPO = 'presentation_typographic_bold';
const MARCA = Object.freeze({
  ...DEFAULT_BRAND,
  id: 'marca-roxa', name: 'Marca roxa',
  accent: '#7C3AED',
  titleFont: '"Outfit", sans-serif',
  bodyFont: '"Inter", sans-serif',
  logo: 'data:image/png;base64,AAAA',
  logoPosition: 'bl', logoSize: 180, logoOpacity: 70,
});
const slides = (n = 6) => Array.from({ length: n }, (_, i) => ({
  id: `s${i + 1}`,
  title: i === 0 ? 'Abertura do deck' : `Tópico ${i + 1}`,
  subtitle: 'Um parágrafo curto de apoio para o slide.',
}));
const deck = (presetId, extra = {}) => applyPresentationVisualPresetToDoc({
  presentationPath: 'auto', brand: { ...MARCA }, slides: slides(), ...extra,
}, presetId, CATALOG, { initialize: true });

describe('item 2 — estilo com marca salva', () => {
  it('a marca mantém destaque, fontes e logo; o estilo traz fundo e tratamento', () => {
    const styled = applyVisualPreset({ ...MARCA }, TYPO, CATALOG, { keepBrandIdentity: true });
    expect(styled).toMatchObject({
      accent: '#7C3AED', titleFont: '"Outfit", sans-serif', bodyFont: '"Inter", sans-serif',
      logoPosition: 'bl', logoSize: 180, logoOpacity: 70,
    });
    // Sem fonte de apoio própria, o apoio segue a fonte do texto da marca.
    expect(styled.subtitleFont).toBeUndefined();
    // Geometria e tratamento continuam os do Tipográfico.
    expect(styled.bg).toBe('#ECE9E0');
    expect(styled.textTitleCase).toBe('upper');
  });

  it('"Cores do estilo" (e projetos antigos) seguem como antes', () => {
    const styled = applyVisualPreset({ ...MARCA }, TYPO, CATALOG);
    expect(styled.accent).toBe('#E44318');
    expect(styled.titleFont).toBe('"Anton", sans-serif');
  });

  it('a escolha da criação: com marca, o padrão é "Cores da marca"; sem marca, não há escolha', () => {
    const presets = CATALOG;
    const withBrand = resolveCreationVisualSelection({ selection: TYPO, productKind: 'apresentacao', presets, preserveIdentity: true });
    expect(withBrand).toMatchObject({ keepBrandIdentity: true, brandColorSource: 'brand', preserveBrandIdentity: false });
    const styleColors = resolveCreationVisualSelection({ selection: TYPO, productKind: 'apresentacao', presets, preserveIdentity: true, colorSource: 'style' });
    expect(styleColors).toMatchObject({ keepBrandIdentity: false, brandColorSource: 'style', preserveBrandIdentity: false });
    const noBrand = resolveCreationVisualSelection({ selection: TYPO, productKind: 'apresentacao', presets, preserveIdentity: false });
    expect(noBrand).toMatchObject({ keepBrandIdentity: false, brandColorSource: null });
    // Estilo salvo pela própria pessoa é a identidade dela: entra inteiro (e2e "preset visual salvo").
    const custom = { id: 'custom_x', isCustom: true, productKind: 'apresentacao', brand: { accent: '#e8ac81' } };
    const own = resolveCreationVisualSelection({ selection: 'custom_x', productKind: 'apresentacao', presets: [...presets, custom], preserveIdentity: true });
    expect(own.keepBrandIdentity).toBe(false);
    // Recomendado + marca continua preservando a identidade inteira (como antes).
    const auto = resolveCreationVisualSelection({ selection: 'auto', productKind: 'apresentacao', presets, preserveIdentity: true });
    expect(auto.preserveBrandIdentity).toBe(true);
    const autoStyle = resolveCreationVisualSelection({ selection: 'auto', productKind: 'apresentacao', presets, preserveIdentity: true, colorSource: 'style' });
    expect(autoStyle.preserveBrandIdentity).toBe(false);
  });

  it('tokens do estilo sem a identidade (para os ajustes da criação)', () => {
    const tokens = withoutBrandIdentity(CATALOG.find(p => p.id === TYPO).brand);
    for (const key of BRAND_IDENTITY_KEYS) expect(tokens).not.toHaveProperty(key);
    expect(tokens.bg).toBe('#ECE9E0');
  });

  it('aceite: marca #7C3AED + Tipográfico gera o deck com #7C3AED', () => {
    const doc = { ...deck(TYPO), brandColorSource: 'brand' };
    const brand = projectBrandAfterStyle(doc, { ...MARCA }, CATALOG.find(p => p.id === TYPO));
    expect(brand.accent).toBe('#7C3AED');
    expect(brandPaletteOverrides('typographic', brand).accent).toBe('#7C3AED');
    // Projeto sem a escolha gravada: comportamento antigo.
    const legacy = projectBrandAfterStyle(deck(TYPO), { ...MARCA }, CATALOG.find(p => p.id === TYPO));
    expect(legacy.accent).toBe('#E44318');
  });
});

describe('item 3 — estilo aplicado num slide', () => {
  const swiss = CATALOG.find(p => p.id === 'presentation_swiss_grid');
  const base = () => {
    const doc = { ...deck('presentation_executive_minimal'), brand: { ...MARCA }, brandColorSource: 'brand' };
    doc.slides = doc.slides.map((s, i) => (i === 2 ? { ...s, logoSize: 120, logoOpacity: 55, elementOffsets: { logo: { x: -2, y: 1 } } } : s));
    return doc;
  };

  it('não muda o destaque nem a logo do slide 3', () => {
    const before = base();
    const after = applyVisualPresetToCard(before, 2, swiss, CATALOG);
    const shown = slideForFormatDisplay(after.slides[2], after.fmt, after.formatViews, after.creativePreset);
    const effective = { ...brandForFormatDisplay(after.brand, after.fmt, after.formatViews, after.creativePreset), ...shown.visualBrand };
    expect(effective.accent).toBe('#7C3AED');
    expect(effective.titleFont).toBe('"Outfit", sans-serif');
    expect(shown.visualPresetId).toBe(swiss.id);
    expect(shown.logoPosition).toBe(before.slides[2].logoPosition);
    expect(shown.logoSize).toBe(120);
    expect(shown.logoOpacity).toBe(55);
    expect(shown.elementOffsets?.logo).toEqual({ x: -2, y: 1 });
    // O resto do deck e a marca do projeto ficam intactos.
    expect(after.brand.accent).toBe('#7C3AED');
  });

  it('mesmo em projeto antigo (sem a escolha gravada), a logo do slide não muda', () => {
    const before = { ...base(), brandColorSource: undefined };
    const after = applyVisualPresetToCard(before, 2, swiss, CATALOG);
    const shown = slideForFormatDisplay(after.slides[2], after.fmt, after.formatViews, after.creativePreset);
    expect(shown.logoSize).toBe(120);
    expect(shown.elementOffsets?.logo).toEqual({ x: -2, y: 1 });
  });
});

describe('item 4 — fonte do projeto chega ao título e ao apoio', () => {
  const render = (brand, slide) => renderToStaticMarkup(React.createElement(SlideCardInner, {
    slide, brand, fmt: 'apresentacao', num: 2, total: 6, forExport: true,
  }));
  const fontsOf = (html, marker) => {
    const at = html.indexOf(marker);
    return at < 0 ? '' : html.slice(Math.max(0, at - 600), at + 200);
  };

  it('trocar a fonte do projeto muda título e apoio em todos os slides', () => {
    const doc = deck(TYPO);
    const projectBrand = { ...doc.brand, titleFont: '"Outfit", sans-serif', bodyFont: '"Inter", sans-serif', subtitleFont: undefined };
    for (const slide of doc.slides.slice(1, 4)) {
      const html = render(projectBrand, slide);
      const title = fontsOf(html, slide.title);
      const support = fontsOf(html, slide.subtitle);
      expect(title).toContain('Outfit');
      expect(title).not.toContain('Anton');
      expect(support).toContain('Inter');
      expect(support).not.toContain('Space Grotesk');
    }
  });
});

describe('item 2 — escolha no editor', () => {
  it('"Cores da marca" devolve destaque e fontes da marca salva; "Cores do estilo" volta às do estilo', async () => {
    const { applyBrandColorSourceToDoc } = await import('../../src/utils/visual-scope.js');
    const typo = CATALOG.find(p => p.id === TYPO);
    const legacy = deck(TYPO);
    expect(legacy.brand.accent).toBe('#E44318');
    const brandColors = applyBrandColorSourceToDoc(legacy, 'brand', { identity: MARCA, preset: typo });
    expect(brandColors).toMatchObject({ brandColorSource: 'brand' });
    expect(brandColors.brand).toMatchObject({ accent: '#7C3AED', titleFont: '"Outfit", sans-serif', bodyFont: '"Inter", sans-serif', bg: '#ECE9E0' });
    const styleColors = applyBrandColorSourceToDoc(brandColors, 'style', { identity: MARCA, preset: typo });
    expect(styleColors).toMatchObject({ brandColorSource: 'style' });
    expect(styleColors.brand).toMatchObject({ accent: '#E44318', titleFont: '"Anton", sans-serif', bg: '#ECE9E0' });
  });
});

describe('destaque da marca legível sobre o fundo do estilo', () => {
  it('mantém o matiz e escurece até 4,5:1 quando o fundo do estilo pede (e2e Livre → Revista)', async () => {
    const { keepBrandIdentity } = await import('../../src/styles/visual-presets.jsx');
    const { wcagContrast } = await import('../../src/utils/wcag.js');
    const out = keepBrandIdentity({ bg: '#F2EDE4', accent: '#111111' }, { accent: '#E07A3F' });
    expect(wcagContrast(out.accent, '#F2EDE4')).toBeGreaterThanOrEqual(4.5);
    expect(out.accent).not.toBe('#111111');
    // Destaque que já lê fica exatamente como a marca gravou.
    expect(keepBrandIdentity({ bg: '#FFFFFF' }, { accent: '#7C3AED' }).accent).toBe('#7C3AED');
  });
});

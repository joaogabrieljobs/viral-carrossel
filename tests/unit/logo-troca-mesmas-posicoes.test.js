import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { replaceLogoFileOnCards } from '../../src/utils/format-view.js';
import { brandLogoFileSwapPatch, projectLogoFileSwap } from '../../src/utils/slide-logo.js';

const doc = () => ({
  fmt: 'carrossel',
  slides: [
    { id: 'a', logoImageId: 'old', logoImage: 'blob:old', logoImageAssetId: 'asset-old', logoPosition: 'bl', logoSize: 260, logoOpacity: 70, elementOffsets: { logo: { x: 12, y: -4 } } },
    { id: 'b', logoImageId: 'old', logoImage: 'blob:old', logoHidden: true, logoPosition: 'tr' },
    { id: 'c', title: 'segue a marca' },
  ],
  formatViews: { quadrado: { slides: { a: { logoPosition: 'tl', elementOffsets: { logo: { x: 3, y: 3 } } } } } },
});

describe('trocar logo nas mesmas posições (03/12)', () => {
  it('troca só o arquivo em todo card com logo própria e mantém ajuste, arrasto e oculto', () => {
    const next = replaceLogoFileOnCards(doc(), { logoImageId: 'new', logoImage: 'blob:new' });
    const [a, b, c] = next.slides;
    expect(a).toMatchObject({ logoImageId: 'new', logoImage: 'blob:new', logoPosition: 'bl', logoSize: 260, logoOpacity: 70, elementOffsets: { logo: { x: 12, y: -4 } } });
    // Asset da nuvem do arquivo antigo é solto para subir o novo.
    expect(a.logoImageAssetId).toBeNull();
    expect(b).toMatchObject({ logoImageId: 'new', logoHidden: true, logoPosition: 'tr' });
    // Card que segue a marca não ganha cópia: muda junto com a marca.
    expect(c).toEqual({ id: 'c', title: 'segue a marca' });
    // Ajuste de cada proporção fica intacto.
    expect(next.formatViews).toEqual(doc().formatViews);
  });

  it('card com logo só na nuvem (ainda sem bytes no aparelho) também troca', () => {
    const d = { slides: [{ id: 'n', logoImageAssetId: 'cloud-old', logoPosition: 'br' }] };
    const [n] = replaceLogoFileOnCards(d, { logoImageId: 'new', logoImage: 'blob:new' }).slides;
    expect(n).toMatchObject({ logoImageId: 'new', logoImage: 'blob:new', logoPosition: 'br', logoImageAssetId: null });
  });

  it('marca sem logo não ganha a logo nova (cards sem logo continuam sem)', () => {
    const src = readFileSync(new URL('../../src/components/panels/SlideLogoPanel.jsx', import.meta.url), 'utf8');
    expect(src).toContain('if (setBrand && (brand?.logo || brand?.logoImageId)) {');
  });

  it('sem logo nova ou sem cards com logo própria, nada muda', () => {
    const d = doc();
    expect(replaceLogoFileOnCards(d, {})).toBe(d);
    const plain = { slides: [{ id: 'x' }] };
    expect(replaceLogoFileOnCards(plain, { logoImageId: 'n' })).toBe(plain);
  });

  it('marca e projeto trocam só o arquivo, sem voltar ao tamanho de importação', () => {
    const patch = brandLogoFileSwapPatch({ logoImageId: 'new', logoImage: 'blob:new' });
    expect(patch).toEqual({ logo: 'blob:new', logoImageId: 'new', logoAssetId: null, logoForeign: false });
    expect(patch).not.toHaveProperty('logoSize');
    expect(patch).not.toHaveProperty('logoPosition');
    expect(projectLogoFileSwap({ name: 'ZEUS', imageId: 'old', assetId: 'a1' }, { logoImageId: 'new' })).toEqual({ name: 'ZEUS', imageId: 'new' });
    expect(projectLogoFileSwap({ name: 'ZEUS', imageId: 'old' }, { logoImageId: null, logoImage: 'data:image/png;base64,AAA' })).toEqual({ name: 'ZEUS', dataUrl: 'data:image/png;base64,AAA' });
  });

  it('o painel oferece o botão ao lado de Aplicar em todos', () => {
    const src = readFileSync(new URL('../../src/components/panels/SlideLogoPanel.jsx', import.meta.url), 'utf8');
    expect(src).toContain('Trocar logo nas mesmas posições');
    expect(src).toMatch(/editDoc\(\(d\) => replaceLogoFileOnCards\(d, asset\)\)/);
  });
});

import { describe, expect, it } from 'vitest';
import { withBaseCarouselHeader } from '../../src/styles/visual-presets.jsx';

describe('geração sem estilo escolhido: cabeçalho do preset base', () => {
  const marca = { name: 'Padaria Sol', titleFont: 'Manrope, sans-serif', accent: '#123456', textTitleWeight: 700 };

  it('põe o cabeçalho do preset sem trocar mais nada da identidade', () => {
    const r = withBaseCarouselHeader(marca);
    expect(r).toMatchObject({ ...marca, cultureHeaderLeft: '{marca}', cultureHeaderYear: '{ano}' });
  });

  it('não mexe no cabeçalho que a pessoa já tem', () => {
    const minha = { ...marca, cultureHeaderYear: 'Edição 3' };
    expect(withBaseCarouselHeader(minha)).toBe(minha);
  });
});

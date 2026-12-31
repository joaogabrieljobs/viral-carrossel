// Revisão de tela de 30/12/2026: no Caso de marca a última palavra do apoio
// sobrava sozinha e o título começava depois do texto de baixo.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SlideCardInner } from '../../src/components/card/SlideCardInner.jsx';
import { applySocialVisualComposition } from '../../src/utils/social-visual-composition.js';
import { VISUAL_PRESETS, applyVisualPreset, getSlideOverridesForPreset } from '../../src/styles/visual-presets.jsx';
import { mkSlide } from '../../src/utils/doc-schema.js';
import { TEMPLATES } from '../../src/utils/design-data.js';
import { composeImportedSlides } from '../../src/utils/social-floor.js';

const FOTO = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

function estilos(presetId) {
  const brand = applyVisualPreset({ name: 'Marca Exemplo' }, presetId, VISUAL_PRESETS);
  const slides = applySocialVisualComposition([0, 1, 2, 3, 4].map((i) => ({
    ...mkSlide(i + 1, brand), ...getSlideOverridesForPreset(presetId), id: `c${i}`,
    title: 'Copiar o vizinho não chama ninguém', subtitle: 'Nenhuma delas fica na memória.',
    bodyAfterImage: 'Escolha uma peça que só você tem.', bgImage: i % 2 ? null : FOTO,
  })), { preset: VISUAL_PRESETS.find((p) => p.id === presetId), brand, formato: 'carrossel' });
  const html = renderToStaticMarkup(React.createElement(SlideCardInner, { slide: slides[2], brand, fmt: 'carrossel', num: 3, total: 5 }));
  const estilo = (re) => html.match(re)?.[0].match(/style="([^"]*)"/)?.[1] || '';
  return { titulo: estilo(/<h1\b[^>]*>/), apoio: estilo(/<p\b[^>]*data-vc-support-text="true"[^>]*>/) };
}

describe('alinhamento do Caso de marca', () => {
  it('equilibra o apoio e encosta o título na margem do texto', () => {
    const { titulo, apoio } = estilos('caso_de_marca');
    expect(apoio).toContain('text-wrap:balance');
    expect(titulo).toContain('margin-left:-0.06em');
  });

  it('não muda os outros estilos', () => {
    const { titulo, apoio } = estilos('sports_editorial');
    expect(apoio).not.toBe('');
    expect(apoio).not.toContain('text-wrap');
    expect(titulo).not.toContain('margin-left:-0.06em');
  });
});

// Pedido da Ingrid em 30/12/2026: o tracinho na cor da marca, como no Sports Editorial.
describe('tracinho do Caso de marca', () => {
  const preset = VISUAL_PRESETS.find((p) => p.id === 'caso_de_marca');
  const brand = applyVisualPreset({ name: 'Marca Exemplo' }, 'caso_de_marca', VISUAL_PRESETS);
  it.each(['carrossel', 'quadrado', 'stories'])('%s: entra no miolo de fundo liso, entre o título e o texto, e nunca sobre a foto', (formato) => {
    const slides = applySocialVisualComposition([0, 1, 2, 3, 4].map((i) => ({
      ...mkSlide(i + 1, brand), ...getSlideOverridesForPreset('caso_de_marca'), id: `c${i}`,
      title: 'Copiar o vizinho não chama ninguém', subtitle: 'Quando todas as lojas da rua usam a mesma ideia, nenhuma delas fica na memória.',
      bodyAfterImage: 'Escolha uma peça que só você tem e coloque na frente.', bgImage: i % 2 ? null : FOTO,
    })), { preset, brand, formato });
    const fio = (s) => s.socialArt.chrome.find((c) => c.w === 16 && c.color === 'accent');
    for (const s of slides.slice(1, 4)) {
      const { photo, subtitle } = s.canvas.zones;
      expect(s.socialArt.archetype).not.toBe('vStatement');
      if (photo && photo.w > 90 && photo.h > 90) { expect(fio(s)).toBeUndefined(); continue; }
      expect(fio(s), s.socialArt.archetype).toBeTruthy();
      expect(fio(s).y + fio(s).h).toBeLessThan(subtitle.y);
    }
    expect(fio(slides[0])).toBeUndefined();
    expect(fio(slides[4])).toBeUndefined();
  });

  it.each(['inset_h_top', 'inset_h_bottom'])('%s: com a posição da foto escolhida, o tracinho não encosta no texto', (photoRegion) => {
    const slides = applySocialVisualComposition([0, 1, 2, 3, 4].map((i) => ({
      ...mkSlide(i + 1, brand), ...getSlideOverridesForPreset('caso_de_marca'), id: `c${i}`,
      title: 'A equipe quer reservar antes', subtitle: 'Reservar com antecedência libera horários parados.', bgImage: FOTO,
    })), { preset, brand, formato: 'carrossel', photoRegion });
    const comFio = slides.filter((s) => s.socialArt.chrome.some((c) => c.w === 16));
    expect(comFio.length).toBeGreaterThan(0);
    for (const s of comFio) {
      const fio = s.socialArt.chrome.find((c) => c.w === 16);
      expect(s.canvas.zones.subtitle.y - (fio.y + fio.h)).toBeGreaterThanOrEqual(2);
    }
  });

  it.each(['carrossel', 'quadrado', 'stories'])('%s: selo e rodapé ligados depois sobem o texto, e o tracinho sobe junto', (fmt) => {
    const base = { ...brand, footerPillText: '', footerBarLeft: '', footerBarCenter: '', footerBarRight: '' };
    // O modelo pronto em que o defeito apareceu na tela.
    const slides = composeImportedSlides(TEMPLATES.find((t) => t.id === 'erro_comum').slides.map((t, i) => ({
      ...mkSlide(i + 1, base), title: t.title, subtitle: t.subtitle, bodyAfterImage: t.body || '', imageQuery: t.q || '', bgImage: null,
    })), { preset, brand: base, formato: fmt, overrides: getSlideOverridesForPreset('caso_de_marca') });
    const comSelo = { ...base, footerPillText: '#SELOTESTE', footerBarLeft: 'Tema|Growth' };
    const topo = (html, re) => Number(html.match(re)?.[1]);
    const altura = { carrossel: 1350, quadrado: 1080, stories: 1920 }[fmt];
    let subiu = 0;
    slides.forEach((slide, i) => {
      const n = slide.socialArt.chrome.findIndex((c) => c.w === 16 && c.anchor === 'text');
      if (n < 0) return;
      const medir = (b) => {
        const html = renderToStaticMarkup(React.createElement(SlideCardInner, { slide, brand: b, fmt, num: i + 1, total: slides.length }));
        return { fio: topo(html, new RegExp(`data-vc-art-device="block-${n}"[^>]*?top:([\\d.]+)%`)), apoio: (topo(html, /data-vc-zone="subtitle"[^>]*?top:([\d.]+)px/) / altura) * 100 };
      };
      const antes = medir(base); const depois = medir(comSelo);
      expect(Number.isFinite(antes.fio) && Number.isFinite(antes.apoio)).toBe(true);
      if (depois.apoio < antes.apoio) subiu += 1;
      expect(depois.apoio - depois.fio).toBeGreaterThanOrEqual(antes.apoio - antes.fio - 0.05);
    });
    if (fmt === 'carrossel') expect(subiu).toBeGreaterThan(0);
  });
});

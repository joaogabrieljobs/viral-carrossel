import { describe, expect, it } from 'vitest';
import { auditCarouselSnapshots, contrastRatio, parseColor, CAROUSEL_TEXT_FLOOR_RATIO, CAROUSEL_EXPORT_GATE } from '../../src/utils/carousel-export-quality.js';
import { readFileSync } from 'node:fs';

// MO-16 (MODOS 1312): o card de carrossel exportado não tinha conferência.
// Medidas abaixo vêm dos PNG de 13/12 (card 1080 × 1350, escala 1).
const box = (left, top, right, bottom) => ({ left, top, right, bottom });
const white = parseColor('rgb(255, 255, 255)');
const dark = parseColor('rgb(28, 28, 32)');
const gray = parseColor('rgb(110, 110, 118)');
const text = (zone, b, fontPx, extra = {}) => ({ zone, box: b, fontPx, color: white, background: dark, shielded: false, ...extra });
const card = (index, extra = {}) => ({
  index, count: 6, cover: index === 0, closing: index === 5, width: 1080, height: 1350,
  texts: [text('title', box(80, 140, 900, 300), 72), text('subtitle', box(80, 340, 900, 420), 34)],
  photos: [box(80, 460, 1000, 1240)], blocks: [], numbers: [], missingImage: false, ...extra,
});
const codes = snaps => auditCarouselSnapshots(snaps).issues.map(issue => `${issue.slideIndex}:${issue.code}`);

describe('MO-16: conferência do card de carrossel', () => {
  it('card bem diagramado passa', () => {
    expect(auditCarouselSnapshots([card(1), card(2)])).toEqual({ ok: true, issues: [] });
  });
  it('MO-08: piso de 28 px em 1080 e cinza sem contraste', () => {
    expect(Math.round(1080 * CAROUSEL_TEXT_FLOOR_RATIO)).toBe(28);
    const pequeno = card(1, { texts: [text('title', box(80, 140, 900, 300), 72), text('subtitle', box(80, 340, 900, 420), 22)] });
    expect(codes([pequeno])).toContain('1:carousel-text-below-floor');
    expect(contrastRatio(gray, dark)).toBeLessThan(4.5);
    const cinza = card(1, { texts: [text('title', box(80, 140, 900, 300), 72), text('support', box(80, 340, 900, 420), 30, { color: gray })] });
    expect(codes([cinza])).toContain('1:carousel-text-contrast');
  });
  it('MO-09: títulos do miolo em escalas diferentes', () => {
    const t = size => [text('title', box(80, 140, 900, 300), size), text('subtitle', box(80, 340, 900, 420), 34)];
    const out = codes([card(0, { texts: t(110) }), card(1, { texts: t(72) }), card(2, { texts: t(72) }), card(3, { texts: t(56) }), card(5, { texts: t(90) })]);
    expect(out).toContain('3:carousel-title-scale');
    expect(out).not.toContain('0:carousel-title-scale');
    expect(out).not.toContain('5:carousel-title-scale');
    expect(out).not.toContain('1:carousel-title-scale');
  });
  it('aceite 16/12: MO-09 compara só cards do mesmo papel', () => {
    const t = size => [text('title', box(80, 140, 900, 300), size), text('subtitle', box(80, 340, 900, 420), 34)];
    // Modo 8: abertura a 102 px, desenvolvimento a 120 px. Papéis diferentes, passa.
    const modo8 = [card(1, { role: 'opener', texts: t(102) }), card(2, { role: 'development', texts: t(120) }), card(3, { role: 'development', texts: t(120) }), card(4, { role: 'development', texts: t(120) })];
    expect(codes(modo8)).not.toContain('1:carousel-title-scale');
    // Modo 6: quatro cards do mesmo papel, um encolhido a 48 px. Barra.
    const modo6 = [card(1, { role: 'photo', texts: t(76) }), card(2, { role: 'photo', texts: t(76) }), card(3, { role: 'photo', texts: t(48) }), card(4, { role: 'photo', texts: t(76) })];
    expect(codes(modo6)).toContain('3:carousel-title-scale');
  });
  it('MO-10: texto sobre foto sem faixa (modo 5 card 2) barra; com faixa passa', () => {
    const sobre = card(1, { photos: [box(18, 280, 1000, 760)], texts: [text('title', box(80, 140, 900, 260), 72), text('subtitle', box(80, 300, 900, 420), 34, { background: null })] });
    expect(codes([sobre])).toContain('1:carousel-text-over-photo');
    const comFaixa = { ...sobre, texts: sobre.texts.map(t => ({ ...t, shielded: true })) };
    expect(codes([comFaixa])).not.toContain('1:carousel-text-over-photo');
  });
  it('MO-11: selo "01" e "01 Junte o material" no mesmo item', () => {
    expect(codes([card(4, { numbers: [{ value: '01', siblingTexts: ['01 Junte o material', 'Cole a pauta.'] }] })])).toContain('4:carousel-duplicate-number');
    expect(codes([card(4, { numbers: [{ value: '01', siblingTexts: ['Junte o material'] }] })])).toEqual([]);
  });
  it('MO-13: card sem imagem e metade de baixo vazia (modo 5 card 4)', () => {
    expect(codes([card(3, { missingImage: true })])).toContain('3:carousel-missing-image');
    const vazio = card(3, { photos: [box(80, 430, 760, 830)] });
    expect(codes([vazio])).toContain('3:carousel-empty-area');
  });
  it('aceite 15/12: carrossel só com texto e zona de foto reservada não é área vazia', () => {
    const capa = card(0, { photos: [], texts: [text('title', box(80, 120, 900, 300), 72)], reservedPhotoZones: [box(0, 320, 1080, 1350)] });
    expect(codes([capa])).not.toContain('0:carousel-empty-area');
    // Sem a zona reservada, o mesmo vazio continua barrado.
    expect(codes([{ ...capa, reservedPhotoZones: [] }])).toContain('0:carousel-empty-area');
  });
  it('19/12: arte de fundo do carrossel ocupa o card; texto embaixo não é área vazia', () => {
    const arte = card(1, { photos: [], texts: [text('title', box(80, 740, 900, 990), 120)], deckArt: true });
    expect(codes([arte])).not.toContain('1:carousel-empty-area');
    expect(codes([{ ...arte, deckArt: false }])).toContain('1:carousel-empty-area');
  });
  it('aceite 16/12: card só de texto com o bloco no meio não é área vazia', () => {
    // Zona de foto vazia em cima (0–620) e texto centralizado: sobra faixa embaixo.
    const capa = card(0, { photos: [], texts: [text('title', box(80, 560, 1000, 790), 72)], reservedPhotoZones: [box(0, 0, 1080, 620)] });
    expect(codes([capa])).not.toContain('0:carousel-empty-area');
    // Texto encostado em cima, sem foto: o vazio embaixo continua barrado.
    const alto = card(0, { photos: [], texts: [text('title', box(80, 80, 1000, 300), 72)], reservedPhotoZones: [] });
    expect(codes([alto])).toContain('0:carousel-empty-area');
  });
  it('MO-14: Stories com o conteúdo na metade de cima', () => {
    const stories = card(2, { height: 1920, photos: [box(80, 460, 1000, 1000)] });
    expect(codes([stories])).toContain('2:carousel-empty-area');
  });
  it('a trava está ligada e só vale para o Livre social', () => {
    expect(CAROUSEL_EXPORT_GATE).toBe(true);
    const hook = readFileSync(new URL('../../src/hooks/useExport.js', import.meta.url), 'utf8');
    expect(hook).toMatch(/filter\(\(\{ slide \}\) => isSocialFreeSlide\(slide\)\)/);
    expect(hook).toMatch(/if \(!isPresentation && CAROUSEL_EXPORT_GATE\) assertCarouselExportQuality/);
  });
});

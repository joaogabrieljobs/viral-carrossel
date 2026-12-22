// Aceite 16/12 (modo 9, Stories): MO-14 "Stories com layout do feed
// esticado". Card só de texto crescia até os limites do Feed (título 120 px,
// apoio 44 px) num card 42% mais alto, e sobrava faixa vazia em cima e embaixo.
import { describe, expect, it } from 'vitest';
import { applyFreeSocialDesign } from '../../src/utils/social-free-design.js';
import { photoHasDecoration } from '../../src/utils/social-free-state.js';
import { SOCIAL_COMPOSERS } from '../../src/utils/social-families.js';
import { FAMILY_KEYS } from '../../src/utils/presentation-families.js';

const DECK = { palette: { bg: '#222226', surface: '#2E2E34', ink: '#FFFFFF', muted: '#A6A3AE', accent: '#FF8A00', accent2: '#55BFC4', inverse: '#F2EFED', inverseInk: '#222226' },
  fonts: { display: 'Inter Tight', text: 'Inter' }, mood: 'Direto.' };
const TITLES = ['A mesma ideia vira dois formatos', 'Junte o material, escolha o formato', 'Estruturas próprias para cada formato', 'Revise a sequência inteira', 'Escolher plano e começar'];

function compose(formato, family) {
  const slides = TITLES.map((title, i) => ({ id: `s${i}`, title, subtitle: 'Cole a pauta, o link, o briefing ou a referência. A Moont organiza a narrativa.' }));
  const plan = { deckDesign: DECK, cards: slides.map((s, index) => ({ index, design: { family, ground: 'bg', photo: 'none', block: 'none' } })) };
  return applyFreeSocialDesign(slides, { preset: 'social_free', formato, deckDesign: DECK, plan });
}

describe('MO-14: Stories só de texto usa escala própria', () => {
  for (const family of ['editorial', 'swiss', 'poster']) {
    it(`${family}: título e apoio maiores que o limite do Feed`, () => {
      const feed = compose('carrossel', family);
      const stories = compose('stories', family);
      stories.slice(1, -1).forEach((slide, i) => {
        expect(slide.socialArt.titlePx, `${family} card ${i + 2}`).toBeGreaterThan(feed[i + 1].socialArt.titlePx);
        expect(slide.canvas.zones.title.y + slide.canvas.zones.subtitle.h).toBeLessThan(100);
      });
    });
  }
  it('Feed não muda', () => {
    expect(compose('carrossel', 'editorial').map(s => s.socialArt.titlePx)).toEqual([144, 120, 120, 120, 144]);
  });
});

// Aceite com imagens 19/12 (6 créditos): foto na faixa do Feed, 26% da altura,
// e um terço do card vazio. A foto acima do texto ocupa a sobra.
describe('MO-14: Stories com foto acima do texto', () => {
  const PHOTO = 'data:image/webp;base64,UklGRg==';
  function withPhoto(formato, family) {
    const slides = TITLES.map((title, i) => ({ id: `s${i}`, title, subtitle: 'Cole a pauta, o link, o briefing ou a referência. A Moont organiza a narrativa.', bgImage: PHOTO, bgImageId: `f${i}` }));
    const plan = { deckDesign: DECK, cards: slides.map((s, index) => ({ index, design: { family, ground: 'bg', photo: 'half', block: 'none' } })) };
    return applyFreeSocialDesign(slides, { preset: 'social_free', formato, deckDesign: DECK, plan });
  }
  // Capa e fecho do swiss têm bloco de cor preso à foto: ficam no recuo.
  for (const [family, ids] of [['editorial', 's0 s1 s2 s3 s4'], ['documental', 's0 s1 s2 s3 s4'], ['swiss', 's1 s2 s3']]) {
    it(`${family}: foto vai do topo até perto do texto`, () => {
      const above = withPhoto('stories', family).filter(s => ids.includes(s.id) && !s.socialArt.textOnPhoto && s.canvas.zones.photo
        && s.canvas.zones.photo.y + s.canvas.zones.photo.h <= s.canvas.zones.title.y + 0.5);
      expect(above.length).toBeGreaterThan(0);
      for (const s of above) {
        const { photo, title } = s.canvas.zones;
        expect(photo.y, s.id).toBe(0);
        expect(photo.h, s.id).toBeGreaterThanOrEqual(35);
        expect(title.y - (photo.y + photo.h), s.id).toBeLessThan(6);
      }
    });
  }
  it('nenhuma família deixa moldura, fita ou bloco solto na foto de ponta a ponta', () => {
    for (const family of new Set([...Object.keys(SOCIAL_COMPOSERS), ...FAMILY_KEYS])) {
      for (const s of withPhoto('stories', family)) {
        const { photo } = s.canvas.zones;
        if (s.socialArt.textOnPhoto || photo.w < 100) continue;
        // Revista (cards do meio) e Technical (fecho) já nascem com foto cheia e
        // um fio fino sobre ela: é desenho da família, anterior ao MO-14.
        const chrome = s.socialArt.chrome.filter(d => !(['revista', 'technical'].includes(family) && d.t === 'rule' && d.h <= 0.1));
        expect(photoHasDecoration(chrome, photo), `${family} ${s.id}`).toBe(false);
      }
    }
  });
  it('foto com moldura cresce dentro do recuo, e a moldura acompanha', () => {
    for (const s of withPhoto('stories', 'produto')) {
      const { photo, title } = s.canvas.zones;
      const frame = s.socialArt.chrome.find(d => d.t === 'frame');
      expect(frame.x, s.id).toBeGreaterThan(0);
      expect(frame.y + frame.h, s.id).toBeGreaterThan(photo.y + photo.h);
      expect(title.y - photo.y - photo.h, s.id).toBeLessThan(6);
    }
  });
  it('Feed com foto não muda', () => {
    const feed = withPhoto('carrossel', 'editorial').map(s => s.canvas.zones.photo);
    expect(feed.some(p => p && p.y === 0 && p.x === 0 && p.w === 100 && p.h > 60)).toBe(false);
  });
});

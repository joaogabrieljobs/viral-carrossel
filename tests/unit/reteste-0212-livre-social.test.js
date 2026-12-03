// Reteste 01/12 (mantido em 37ef9da): Livre social com rótulo inventado acima
// do título e o mesmo negrito em mais de um campo do card.
import { describe, expect, it } from 'vitest';
import { normalizeSocialFreePlan } from '../../src/utils/social-free-plan.js';
import { buildExplicitCardScriptPrompt } from '../../src/utils/structured-card-script.js';
import { buildSocialFreePrompt } from '../../src/utils/social-free-prompt.js';

const card = (title, subtitle, extra = {}) => ({ title, subtitle, bodyAfterImage: '', imageQuery: '', scene: null, eyebrow: '',
  design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: [], icons: [] }, presentationBlocks: [], ...extra });

describe('rótulo do card', () => {
  const slides = [card('Pão de fermentação lenta', 'Feito na Padaria Fermento Lento.'), card('Encomendas até sexta', 'Retire no sábado de manhã.'), card('Peça já', 'Pelo WhatsApp da padaria.')];

  it('o código não cria rótulo genérico que o texto não traz', () => {
    const { result } = normalizeSocialFreePlan({ slides }, { source: 'Padaria Fermento Lento. Encomendas até sexta.' });
    for (const slide of result.slides.slice(1)) {
      expect(['O CONTEXTO', 'EM FOCO', 'A SÍNTESE', 'O PROCESSO']).not.toContain(slide.eyebrow);
    }
  });

  it('roteiro por card: rótulo da IA sem palavra do bloco sai; com palavra do bloco fica', () => {
    const withLabels = [slides[0], { ...slides[1], eyebrow: 'NOVIDADE' }, { ...slides[2], eyebrow: 'WHATSAPP' }];
    const { result } = normalizeSocialFreePlan({ slides: withLabels }, { explicitScript: true, source: 'Novidade na padaria.' });
    expect(result.slides[1].eyebrow).toBe('');
    expect(result.slides[2].eyebrow).toBe('WHATSAPP');
  });

  it('sem roteiro por card, o rótulo proposto pela IA fica', () => {
    const { result } = normalizeSocialFreePlan({ slides: [slides[0], { ...slides[1], eyebrow: 'ENCOMENDAS' }, slides[2]] }, {});
    expect(result.slides[1].eyebrow).toBe('ENCOMENDAS');
  });

  it('os pedidos não exigem rótulo e proíbem acrescentar um ao bloco', () => {
    expect(buildSocialFreePrompt({ formato: 'carrossel' })).not.toContain('obrigatório após a capa');
    const script = { count: 2, blocks: [{ number: 1, text: 'Abertura' }, { number: 2, text: 'Fecho' }] };
    expect(buildExplicitCardScriptPrompt(script)).toContain('Não acrescente rótulo, eyebrow, selo ou chamada que não esteja no próprio bloco.');
  });
});

describe('negrito do card', () => {
  it('o trecho entra uma vez, no primeiro campo que o contém', () => {
    const slide = card('Fermentação lenta de verdade', 'A fermentação lenta leva 48 horas.', {
      design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: ['fermentação lenta'], icons: [] } });
    const { result } = normalizeSocialFreePlan({ slides: [card('Capa', 'Apoio.'), slide, card('Fim', 'Peça.')] }, {});
    expect(result.slides[1].title).toBe('**Fermentação lenta** de verdade');
    expect(result.slides[1].subtitle).toBe('A fermentação lenta leva 48 horas.');
  });

  it('texto que já tem o negrito não ganha asteriscos a mais', () => {
    const slide = card('A **fermentação lenta**', 'Apoio.', {
      design: { family: 'editorial', ground: 'bg', photo: 'none', block: 'none', emphasis: ['fermentação lenta'], icons: [] } });
    const { result } = normalizeSocialFreePlan({ slides: [card('Capa', 'Apoio.'), slide, card('Fim', 'Peça.')] }, {});
    expect(result.slides[1].title).toBe('A **fermentação lenta**');
  });
});

// Reteste real 04/12 (M4, moont.ai 89bb642): no slide 10 do Café Ladeira
// ("Marina Souza, fundadora"), a direção manual "mostre a pessoa citada no
// slide, em pé na porta do café" foi ao gerador sem nome, papel nem gênero.
// A cena planejada era só de objetos, então a regra do M4 (no plano) não
// agia. Com direção manual, o prompt leva quem é a pessoa nomeada no slide.
import { describe, expect, it } from 'vitest';
import { composeImageDirection } from '../../src/utils/image-direction.js';
import { buildImagePrompt } from '../../shared/image-prompt.js';

const slide = (extra = {}) => ({
  id: 's10', title: '**Venha tomar um café** com a gente', subtitle: 'Marina Souza, fundadora',
  bodyAfterImage: 'contato@cafeladeira.com.br', presentationPresetId: 'presentation_free',
  imageQuery: 'Espresso cup beside sliced sourdough', presentationPlan: { scene: { subject: 'Espresso cup beside sliced sourdough on the counter. Objects only, nobody in the frame.' } },
  ...extra,
});
const prompt = s => buildImagePrompt({ scene: s.imageQuery, ...composeImageDirection({ slide: s, fmt: 'apresentacao', presentationPanel: true }) }, { route: 'sjinn' }).prompt;

describe('M4: pessoa nomeada no slide chega ao gerador com a direção manual', () => {
  it('direção manual pedindo a pessoa leva nome, papel e gênero do papel', () => {
    const text = prompt(slide({ imgExtraPrompt: 'mostre a pessoa citada no slide, em pé na porta do café, sorrindo' }));
    expect(text).toContain('Marina Souza');
    expect(text).toMatch(/\bwoman\b/);
    expect(text).toMatch(/founder/i);
  });
  it('papel sem gênero não inventa gênero', () => {
    const text = prompt(slide({ subtitle: 'Alex Lima, CEO', imgExtraPrompt: 'mostre a pessoa citada no slide' }));
    expect(text).not.toMatch(/\b(?:woman|man)\b/);
  });
  it('sem direção manual, o prompt do plano fica como era', () => {
    expect(prompt(slide())).not.toContain('PEOPLE NAMED');
  });
});

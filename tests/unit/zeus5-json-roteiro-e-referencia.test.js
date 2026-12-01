// ZEUS 5 (01/12/2026), medido na aba de produção:
// - o roteiro de 15 slides veio completo (stop, 5.549 tokens), mas sem o `}`
//   que fecha a cena do slide 2; o JSON inteiro era descartado;
// - a leitura da referência (glm-4.6v) veio com a síntese um nível abaixo.
import { describe, expect, it } from 'vitest';
import { hoistSlideFieldsOutOfScene, parseJsonWithMissingClosers } from '../../src/utils/json-missing-closer.js';
import { parsePresentationPlanResponse, wasJsonRepaired } from '../../src/utils/presentation-planning.js';
import { normalizeReferenceVisualAnalysis } from '../../src/utils/reference-visual-analysis.js';

const slide = (index, extra = '') => `{"index":${index},"visualRole":"content","purpose":"problem","question":"Q${index}?","keyMessage":"M${index}","evidenceIds":[],"scene":{"subject":"pessoa {com chaves} e \\"aspas\\"","shot":"Medium"${extra},"avoid":"rosto da referência","design":{"family":"editorial","ground":"bg","photo":"half","block":"none","emphasis":["conversa muito"],"icons":[]}}`;
const deck = (second) => `{"schemaVersion":3,"slides":[${slide(1, '}')},${second},${slide(3, '}')}]}`;

describe('roteiro com fecho de objeto faltando', () => {
  it('fecha a cena, devolve avoid e design ao slide e marca o reparo', () => {
    const broken = deck(slide(2));
    expect(() => JSON.parse(broken)).toThrow();
    const parsed = parsePresentationPlanResponse(broken);
    expect(wasJsonRepaired(parsed)).toBe(true);
    expect(parsed.slides).toHaveLength(3);
    expect(parsed.slides[1]).toMatchObject({ index: 2, avoid: 'rosto da referência', design: { family: 'editorial', emphasis: ['conversa muito'] } });
    expect(parsed.slides[1].scene).toEqual({ subject: 'pessoa {com chaves} e "aspas"', shot: 'Medium' });
    expect(parsed.slides[2]).toMatchObject({ index: 3, avoid: 'rosto da referência' });
  });

  it('repara o deslize repetido em todos os slides, inclusive o último antes do `]`', () => {
    const broken = `{"schemaVersion":3,"slides":[${slide(1)},${slide(2)},${slide(3)}]}`;
    const parsed = parsePresentationPlanResponse(broken);
    expect(wasJsonRepaired(parsed)).toBe(true);
    expect(parsed.slides.map(item => item.index)).toEqual([1, 2, 3]);
    expect(parsed.slides.every(item => item.avoid === 'rosto da referência' && item.design?.family === 'editorial')).toBe(true);
    expect(parsed.slides.every(item => Object.keys(item.scene).join() === 'subject,shot')).toBe(true);
  });

  it('JSON válido não passa pelo reparo nem muda de forma', () => {
    const parsed = parsePresentationPlanResponse(deck(slide(2, '}')));
    expect(wasJsonRepaired(parsed)).toBe(false);
    expect(parsed.slides[1].avoid).toBe('rosto da referência');
  });

  it('resposta cortada ou com outro deslize continua recusada', () => {
    const cut = deck(slide(2, '}')).slice(0, 200);
    expect(() => parsePresentationPlanResponse(cut)).toThrow(expect.objectContaining({ code: 'ai_invalid_json' }));
    expect(() => parsePresentationPlanResponse('{"slides":[{"a":1,,"b":2}]}')).toThrow(expect.objectContaining({ code: 'ai_invalid_json' }));
    expect(parseJsonWithMissingClosers('{"a":"x, {y}"}')).toBeNull();
  });

  it('não sobrescreve um campo que o slide já tem', () => {
    const plan = { slides: [{ avoid: 'do slide', scene: { subject: 'x', avoid: 'da cena' } }] };
    expect(hoistSlideFieldsOutOfScene(plan).slides[0]).toEqual({ avoid: 'do slide', scene: { subject: 'x', avoid: 'da cena' } });
  });
});

describe('leitura da referência com a síntese fora do lugar', () => {
  const base = () => ({
    schemaVersion: 1,
    evidence: { medium: 'ilustração digital', light: 'chapada', finish: 'liso', graphics: 'contornos brancos' },
    direction: { invariants: ['fundo azul sólido'], variables: [], restrictions: [], composition: '' },
  });

  it('aceita a síntese dentro de direction', () => {
    const raw = base(); raw.direction.synthesis = 'Flat digital illustration on solid blue.';
    expect(normalizeReferenceVisualAnalysis(JSON.stringify(raw))?.synthesis).toBe('Flat digital illustration on solid blue.');
  });

  it('continua recusando sem síntese ou sem evidência obrigatória', () => {
    expect(normalizeReferenceVisualAnalysis(JSON.stringify(base()))).toBeNull();
    const raw = base(); raw.synthesis = 'ok'; raw.evidence.finish = '';
    expect(normalizeReferenceVisualAnalysis(JSON.stringify(raw))).toBeNull();
  });
});

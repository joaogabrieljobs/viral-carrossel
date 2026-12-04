import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  buildFreeArtDirectionBlock, buildPresentationPlanPrompt, buildVisualDirectionBlock,
} from '../../src/utils/presentation-plan.js';

const referenceColors = [
  { hex: '#213744', weight: 0.6 }, { hex: '#F0A040', weight: 0.3 }, { hex: '#658E99', weight: 0.1 },
];
const freeOptions = { freeDesign: true, count: 10, kitReferenceWithoutText: true, referenceColors };
const digest = value => createHash('sha256').update(value).digest('hex');

describe('Teste 8 — intenção visual no planejamento Livre', () => {
  it('a paleta extraída não faz o texto afirmar que examinou o meio, a textura ou os sujeitos da referência', () => {
    const prompt = buildVisualDirectionBlock(freeOptions);
    expect(prompt).toMatch(/referência que você não vê/i);
    expect(prompt).toMatch(/paleta[^\n]*não revela[^\n]*(meio|fotografia)[^\n]*acabamento/i);
    expect(prompt).toMatch(/instruções escritas explícitas[^\n]*prevalecem/i);
    expect(prompt).toMatch(/acabamento[^\n]*não descrito[^\n]*referência/i);
  });

  it.each([
    { kitReferenceWithoutText: true },
    { referenceColors, kitColors: ['#213744'] },
  ])('avisa que a referência não foi vista com e sem descrição de cor: %j', options => {
    expect(buildVisualDirectionBlock({ freeDesign: true, ...options })).toMatch(/referência que você não vê/i);
  });

  it('cenas de experiência representam pessoas e comportamento sem transformar toda apresentação em retratos', () => {
    const prompt = buildPresentationPlanPrompt({ ...freeOptions, brief: 'Encontro de música, moda e prazer de estar entre amigos.' });
    expect(prompt).toMatch(/briefing[^\n]*experiência[^\n]*pessoas[^\n]*comportamento[^\n]*(gestos|interações)/i);
    expect(prompt).toMatch(/dados, arquitetura ou produto[^\n]*não acrescente pessoas/i);
    expect(prompt).toMatch(/"no people"[^\n]*só[^\n]*(explícit|necessidad)/i);
  });

  it('a capa parte de um sujeito concreto, e abstração permanece escolha explícita de intenção', () => {
    const prompt = buildPresentationPlanPrompt(freeOptions);
    expect(prompt).toMatch(/capa[^\n]*sujeito concreto[^\n]*(briefing|conceito)/i);
    expect(prompt).toMatch(/abstração[^\n]*(solicitada|intenção explícita)/i);
    expect(prompt).not.toContain('Fotografia só quando esclarecer a ideia.');
  });

  it('preserva escala e cobertura das cenas importantes antes de procurar variedade', () => {
    const prompt = buildFreeArtDirectionBlock();
    expect(prompt).toMatch(/cobertura[^\n]*intenção/i);
    expect(prompt).toMatch(/não[^\n]*(retire|elimine)[^\n]*reduza[^\n]*variedade/i);
    expect(prompt).toMatch(/protagonista[^\n]*half[^\n]*full[^\n]*small[^\n]*apoio/i);
    expect(prompt).toMatch(/sem quota[^\n]*sem foto/i);
    expect(prompt).not.toContain('Use pelo menos 3 fundos e 3 tamanhos de foto no deck.');
  });

  it('não inventa ausência de pessoas ou de textura como restrição e mantém tipografia editável', () => {
    const prompt = buildPresentationPlanPrompt(freeOptions);
    expect(prompt).toMatch(/não invente[^\n]*"no grain"[^\n]*"no people"/i);
    expect(prompt).toMatch(/grafismos[^\n]*secundários[^\n]*sujeito/i);
    expect(prompt).toMatch(/intervenções tipográficas[^\n]*camadas editáveis/i);
  });

  it('preserva ordens explícitas opostas para um projeto arquitetônico sem impor estética de evento', () => {
    const userInstructions = 'Arquitetura vazia, sem pessoas. Acabamento liso, sem grão. Grafismos: none.';
    const prompt = buildPresentationPlanPrompt({ ...freeOptions, brief: 'Apresentar os espaços de um museu.', userInstructions });
    expect(prompt).toContain(userInstructions);
    expect(prompt).toMatch(/instruções escritas explícitas[^\n]*prevalecem/i);
    expect(prompt).not.toMatch(/Afro-Brazilian|#171344|palmeiras|máscaras|Apoteose/);
  });

  it('mantém contrato e orçamento compactos sem repetir a definição dos campos de cena', () => {
    const prompt = buildPresentationPlanPrompt(freeOptions);
    // Baseline 7cc1106: 24.561 caracteres nas mesmas opções. O ajuste de
    // intenção substitui instruções; não duplica o contrato inteiro.
    // 02/12: +284 caracteres da regra do gráfico no roteiro (antes, teto de 25.361).
    // 03/12: +82 da regra de restrição com limite (antes, teto de 25.661).
    // 03/12 (reteste real, branch f-apres): +771 de três regras de propósito,
    // fato operacional uma vez no corpo e no fecho, nota do apresentador sem
    // bastidor e pessoa nomeada sem aparência inventada (antes, teto de 25.761).
    expect(prompt.length).toBeLessThanOrEqual(26_532);
    expect(prompt.match(/^- subject:/gm)).toHaveLength(1);
    expect(prompt.match(/DIREÇÃO VISUAL DO DECK \(/g)).toHaveLength(1);
    expect(prompt).toContain('8192 tokens');
    expect(prompt).toContain('"schemaVersion":3');
  });
});

// 03/12: hashes refeitos com a regra de restrição com limite em FIDELIDADE EM
// TODOS OS CAMPOS (reteste real GLM-4.7 × 5.2); antes e8e2ecee…, dd40519c…, 5757b977….
// 03/12 (reteste real, branch f-apres): refeitos de propósito com duas regras
// novas em FIDELIDADE EM TODOS OS CAMPOS (fato operacional uma vez no corpo e
// no fecho; speakerNotes lido em voz alta, sem bastidor) e a regra da pessoa
// nomeada sem aparência inventada na cena; antes 5b175656…, 3b66aeca…, 8823787d….
describe('Teste 8 — prompts fixos preservados byte a byte no HEAD 7cc1106', () => {
  it.each([
    [{}, '9565f02dfeaa7482242bd826b6b6997859f858aae3c63322249ecf667d414a48'],
    [{ freeDesign: false }, '9565f02dfeaa7482242bd826b6b6997859f858aae3c63322249ecf667d414a48'],
    [{ brief: 'Relatório de produto', count: 10, presentationPath: 'relatorio_executivo', sources: [{ id: 'material', text: 'A receita permanece uma hipótese.' }], userInstructions: 'Preserve as condições.', kitColors: ['#213744'], kitReferenceWithoutText: true, referenceColors }, '5211108755885b4a121cc3133a9e9425a0590c03adcc433e62113e4cffefe516'],
    [{ compactRepair: true, kitReferenceWithoutText: true }, '7ffd17f04cc61e3a8e2d495ab4ee44db81343b5af1d73f01d45bda0e42101842'],
  ])('preserva o roteiro sem opt-in: %j', (input, expected) => {
    expect(digest(buildPresentationPlanPrompt(input))).toBe(expected);
  });
});

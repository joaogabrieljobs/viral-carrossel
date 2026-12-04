// Revisão independente do pacote do reteste 21d1877 (04/12). Cada bloco é um
// achado reproduzido; a regra corrigida vale para todo projeto.
import { describe, expect, it } from 'vitest';
import { ownScriptFromText, ownScriptBlockStructure } from '../../src/utils/own-script.js';
import { settleBackgroundChange, backgroundAreaReply, backgroundHiddenReason } from '../../src/utils/chat-background.js';
import { materialNamedPeople } from '../../src/utils/named-person-appearance.js';

describe('P1: título de capa que cita o formato continua sendo card', () => {
  it('"Por que seu post não engaja?" é a capa, não contexto', () => {
    const script = ownScriptFromText({ content: 'Por que seu post não engaja?\n---\nVocê posta sem gancho.\n---\nO primeiro card decide.\n---\nTeste três ganchos.' });
    expect(script.count).toBe(4);
    expect(script.preamble || '').toBe('');
  });
  it('"5 erros nos seus stories" é a capa', () => {
    const script = ownScriptFromText({ content: '5 erros nos seus stories\nE como corrigir cada um.\n---\nErro 1.\n---\nErro 2.' });
    expect(script.count).toBe(3);
  });
  it('linha de instrução continua virando contexto (M16)', () => {
    const script = ownScriptFromText({ content: 'Oficina de cerâmica da Lu, pra mandar pros alunos novos\n---\nBem-vinda!\n---\nO que você vai precisar' });
    expect(script.count).toBe(2);
    expect(script.preamble).toMatch(/pra mandar/);
    expect(ownScriptFromText({ content: 'Carrossel para os alunos novos.\n---\nCard um.\n---\nCard dois.' }).count).toBe(2);
  });
});

describe('P2: ano no começo da frase não vira número do quadro', () => {
  it('"2025 foi o melhor ano da loja." fica fora das métricas', () => {
    const structure = ownScriptBlockStructure('Faturamento: R$ 2 mi\nClientes: 340\n2025 foi o melhor ano da loja.');
    const metrics = (structure?.blocks || structure?.block ? [structure.block || structure.blocks?.[0]] : []).find(block => block?.type === 'metrics');
    const values = (metrics?.items || []).map(item => item.value);
    expect(values).not.toContain('2025');
  });
});

describe('P2: fundo pedido em página com fundo da família', () => {
  const familySlide = {
    customBg: '#2B2420', titleColor: '#F5F0EB', subtitleColor: '#F5F0EB',
    presentationArtDirectionVersion: 2, presentationChrome: { family: 'executivo', ground: 'inverse' },
  };
  it('a tinta do texto não muda (o fundo visível é o da família)', () => {
    const after = settleBackgroundChange(familySlide, { ...familySlide, customBg: '#FFFFFF' }, { requested: { customBg: '#FFFFFF' } });
    expect(after.titleColor).toBe('#F5F0EB');
    expect(after.subtitleColor).toBe('#F5F0EB');
  });
  it('a conversa sabe que a cor nova não aparece', () => {
    expect(backgroundHiddenReason({ ...familySlide, customBg: '#FFFFFF' })).toBe('family');
  });
});

describe('P3: caixa atrás do texto ligada', () => {
  it('texto sobre a caixa não troca de tinta', () => {
    const slide = { customBg: '#111111', titleColor: '#FFFFFF', subtitleColor: '#FFFFFF', textBg: true };
    const after = settleBackgroundChange(slide, { ...slide, customBg: '#FFFFFF' }, { requested: { customBg: '#FFFFFF' } });
    expect(after.titleColor).toBe('#FFFFFF');
  });
});

describe('P2: "fundo branco" não é pedido de área branca', () => {
  it('pedir fundo branco num card escuro não responde "não tem área branca"', () => {
    expect(backgroundAreaReply({ instruction: 'deixa o fundo branco', changes: [{ index: 0, before: '#1B2A4A', after: '#FFFFFF' }] })).toBeNull();
    expect(backgroundAreaReply({ instruction: 'quero um fundo claro', changes: [{ index: 0, before: '#1B2A4A', after: '#F5F0EB' }] })).toBeNull();
  });
  it('área branca num card escuro continua corrigida (M3)', () => {
    expect(backgroundAreaReply({ instruction: 'pinta a área branca de vinho', changes: [{ index: 3, before: '#C25B3F', after: '#6B1F2A' }] })).toMatch(/não tem área branca/);
  });
});

describe('P2: artigo em inglês não decide gênero', () => {
  it('"John Smith, a founder" não vira mulher', () => {
    const people = materialNamedPeople('John Smith, a founder of the bakery, welcomes everyone.');
    for (const person of people) expect(person.gender || '').not.toBe('woman');
  });
  it('"Marina Souza, fundadora" continua mulher (M4)', () => {
    const [person] = materialNamedPeople('Marina Souza, fundadora');
    expect(person.gender).toBe('woman');
  });
});

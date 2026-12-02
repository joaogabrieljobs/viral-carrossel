// Editar por conversa, Task 2: pedido, leitura, validação, fatos e resumo.
import { describe, expect, it } from 'vitest';
import { SLIDE_CHAT_BATCH, SLIDE_CHAT_SHORTCUTS, SLIDE_CHAT_TURNS, applySlideChatEdits, buildSlideChatPrompt, parseSlideChatResponse, summarizeSlideChatChanges } from '../../src/utils/slide-chat.js';

const slides = () => [
  { id: 's1', title: 'Abertura', subtitle: 'Bem-vindos.', bodyAfterImage: '', presentationBlocks: [], caption: '' },
  { id: 's2', title: 'Tração', subtitle: 'Em 2025 foram 120 clientes. Em 2026, 310 clientes. A meta de 2027 é 500.', bodyAfterImage: '', presentationBlocks: [], caption: '' },
];

describe('conversa de edição: pedido e resposta', () => {
  it('constantes', () => {
    expect(SLIDE_CHAT_BATCH).toBe(6);
    expect(SLIDE_CHAT_TURNS).toBe(3);
  });

  it('o pedido leva o slide alvo inteiro e só os títulos dos outros', () => {
    const prompt = buildSlideChatPrompt({ slides: slides(), targetIds: ['s2'], instruction: 'Transforme em tabela', turns: [{ instruction: 'Mais curto', reply: 'Encurtei.' }], materialBlock: 'MATERIAL', limitsBlock: 'LIMITES', free: false, charts: false });
    expect(prompt).toContain('"slideId":"s2"');
    expect(prompt).toContain('Em 2025 foram 120 clientes.');
    expect(prompt).toContain('Abertura');
    expect(prompt).not.toContain('Bem-vindos.');
    expect(prompt).toContain('Mais curto');
    expect(prompt).toContain('outOfScope');
    expect(prompt).toContain('MATERIAL');
    expect(prompt).toContain('LIMITES');
  });

  it('lê a resposta e recusa slide ou campo fora do pedido', () => {
    expect(parseSlideChatResponse({ reply: 'Pronto.', edits: [{ slideId: 's2', subtitle: 'x' }], outOfScope: '' }, { targetIds: ['s2'] })).toMatchObject({ reply: 'Pronto.', edits: [{ slideId: 's2', subtitle: 'x' }] });
    expect(parseSlideChatResponse(JSON.stringify({ reply: 'Ok', edits: [] }), { targetIds: ['s2'] }).edits).toEqual([]);
    const bad = code => expect.objectContaining({ code });
    expect(() => parseSlideChatResponse({ reply: '', edits: [{ slideId: 's1', subtitle: 'x' }] }, { targetIds: ['s2'] })).toThrow(bad('slide_chat_invalid'));
    expect(() => parseSlideChatResponse({ reply: '', edits: [{ slideId: 's2', bgImage: 'x' }] }, { targetIds: ['s2'] })).toThrow(bad('slide_chat_invalid'));
    expect(() => parseSlideChatResponse('não é json', { targetIds: ['s2'] })).toThrow(bad('slide_chat_invalid'));
    expect(parseSlideChatResponse({ reply: 'Fotos ficam em outra aba.', edits: [], outOfScope: 'photo' }, { targetIds: ['s2'] }).outOfScope).toBe('photo');
    expect(parseSlideChatResponse({ reply: 'x'.repeat(300), edits: [] }, { targetIds: ['s2'] }).reply).toHaveLength(240);
  });

  it('os atalhos saem na ordem e com os rótulos definidos', () => {
    expect(SLIDE_CHAT_SHORTCUTS.map(s => s.label)).toEqual(['Mais curto', 'Mais direto', 'Em tabela', 'Em passos', 'Em gráfico', 'Voltar para texto']);
  });
});

const tableEdit = { slideId: 's2', subtitle: '', presentationBlocks: [{ type: 'comparison', headers: ['Ano', 'Clientes'], rows: [['2025', '120'], ['2026', '310']] }] };

describe('conversa de edição: aplicar', () => {
  it('texto que virou tabela não some: o que ficou fora vai para as notas', () => {
    const before = slides();
    const out = applySlideChatEdits({ slides: before, edits: [tableEdit], factualSource: '', instruction: 'Em tabela' });
    expect(out.slides[1].presentationBlocks[0].rows).toHaveLength(2);
    expect(out.slides[1].caption).toContain('A meta de 2027 é 500.');
    expect(out.slides[1].caption).not.toContain('Em 2025 foram 120 clientes.');
    expect(out.movedToNotes).toEqual(['s2']);
    expect(out.slides[0]).toEqual(before[0]);
    expect(before[1].presentationBlocks).toEqual([]);
    expect(summarizeSlideChatChanges(before, out.slides)).toEqual([expect.stringMatching(/^Slide 2: .*apoio \d+ → 0 caracteres.*quadro: texto → tabela\.$/)]);
  });

  it('speakerNotes do pedido vai para as notas do slide (caption)', () => {
    const out = applySlideChatEdits({ slides: slides(), edits: [{ slideId: 's2', subtitle: 'Em 2026, 310 clientes.', speakerNotes: 'Em 2025 foram 120 clientes.' }], factualSource: '', instruction: 'Mais curto' });
    expect(out.slides[1].caption).toBe('Em 2025 foram 120 clientes.');
  });

  it('número novo só passa se estava no slide, no material ou no pedido', () => {
    const invented = { slideId: 's2', subtitle: 'Em 2026 foram 900 clientes.' };
    expect(() => applySlideChatEdits({ slides: slides(), edits: [invented], factualSource: '', instruction: 'Mais curto' })).toThrow(expect.objectContaining({ code: 'slide_chat_ungrounded', claim: expect.stringContaining('900') }));
    expect(applySlideChatEdits({ slides: slides(), edits: [{ slideId: 's2', subtitle: 'Em 2026 foram 310 clientes.' }], factualSource: '', instruction: 'Mais curto' }).slides[1].subtitle).toBe('Em 2026 foram 310 clientes.');
    expect(applySlideChatEdits({ slides: slides(), edits: [invented], factualSource: 'Relatório: 900 clientes em 2026.', instruction: 'Mais curto' }).slides[1].subtitle).toContain('900');
    expect(applySlideChatEdits({ slides: slides(), edits: [invented], factualSource: '', instruction: 'Troque 310 por 900 clientes' }).slides[1].subtitle).toContain('900');
  });

  it('número inventado dentro do quadro também é recusado', () => {
    const blockInvented = { slideId: 's2', presentationBlocks: [{ type: 'metrics', items: [{ label: 'Clientes', value: '990', detail: '' }] }] };
    expect(() => applySlideChatEdits({ slides: slides(), edits: [blockInvented], factualSource: '', instruction: 'Em métricas' })).toThrow(expect.objectContaining({ code: 'slide_chat_ungrounded' }));
  });

  it('quadro fora do contrato é recusado como resposta inválida', () => {
    const bad = { slideId: 's2', presentationBlocks: [{ type: 'steps', items: [{ title: 'Só um' }] }] };
    expect(() => applySlideChatEdits({ slides: slides(), edits: [bad], factualSource: '', instruction: 'Em passos' })).toThrow(expect.objectContaining({ code: 'slide_chat_invalid' }));
  });

  it('quadro que sai: os textos dele que não voltaram para o slide vão para as notas', () => {
    const withTable = slides().map(item => (item.id === 's2' ? { ...item, subtitle: 'Clientes por ano.', presentationBlocks: tableEdit.presentationBlocks } : item));
    const out = applySlideChatEdits({ slides: withTable, edits: [{ slideId: 's2', presentationBlocks: [], subtitle: 'Clientes por ano: 120 em 2025.' }], factualSource: '', instruction: 'Voltar para texto' });
    expect(out.slides[1].presentationBlocks).toEqual([]);
    expect(out.slides[1].caption).toContain('310');
    expect(out.movedToNotes).toEqual(['s2']);
  });

  it('quadro que sai reescrito no corpo não se repete nas notas; o que sumiu vai como item (teste real 02/12)', () => {
    const steps = [{ type: 'steps', items: [
      { title: 'Ofertar arranjo de seis lugares na Araucária', body: 'Disponibilizar segunda configuração dentro da sala por duas semanas, sem obra.' },
      { title: 'Registrar tamanho dos grupos e pedidos não atendidos', body: 'Anotar tamanho real dos grupos e procura recusada ao longo do teste.' },
    ] }];
    const base = [{ id: 'p', title: 'Testar rearranjo', subtitle: 'Proposta de teste.', bodyAfterImage: '', presentationBlocks: steps, caption: '' }];
    const out = applySlideChatEdits({ slides: base, edits: [{ slideId: 'p', presentationBlocks: [],
      bodyAfterImage: 'Ofertar um segundo arranjo de seis lugares na Araucária por duas semanas, sem obra, disponibilizando a configuração dentro da sala.' }], instruction: 'Voltar para texto' });
    expect(out.slides[0].caption).toBe('• Registrar tamanho dos grupos e pedidos não atendidos — Anotar tamanho real dos grupos e procura recusada ao longo do teste.');
    expect(out.slides[0].caption).not.toContain('.;');
  });

  it('a resposta não mostra nome de campo interno', () => {
    const parsed = parseSlideChatResponse({ reply: 'Encurtei o subtitle e o bodyAfterImage; speakerNotes e presentationBlocks ficaram.', edits: [], outOfScope: '' }, { targetIds: [] });
    expect(parsed.reply).toBe('Encurtei o apoio e o texto abaixo; notas e quadro ficaram.');
  });

  it('resumo marca gráfico e troca de rótulo', () => {
    const before = [{ id: 'a', title: 'T', eyebrow: '', subtitle: '', presentationBlocks: [{ type: 'comparison', headers: ['A', 'B'], rows: [['x', '1'], ['y', '2']] }] }];
    const after = [{ ...before[0], eyebrow: 'DADOS', presentationBlocks: [{ ...before[0].presentationBlocks[0], chart: 'bar' }] }];
    expect(summarizeSlideChatChanges(before, after)).toEqual(['Slide 1: rótulo 0 → 5 caracteres; quadro: tabela → gráfico.']);
  });
});

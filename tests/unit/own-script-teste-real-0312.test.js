// "Já tenho o roteiro", teste real de 03/12 em produção (apresentação, roteiro
// de 7 slides do Café Ladeira): excesso indo para as notas, item cortado no
// meio ("4." sozinho), citação partida entre título e subtítulo, lista e
// "Rótulo: valor" sem quadro, "Tela N" lido como rótulo e o botão que devolve
// ao slide o texto das notas.
import { describe, expect, it, vi } from 'vitest';
import { CAFE_BLOCKS, CAFE_SCRIPT_TEXT } from './fixtures/cafe-ladeira-roteiro.js';
import {
  auditOwnScriptFidelity, composeOwnScriptSlide, ownScriptBlockStructure, ownScriptHiddenText, ownScriptKeepsUnits,
  presentationOwnScript, withOwnScriptNotes,
} from '../../src/utils/own-script.js';
import { parseExplicitCardScript } from '../../src/utils/structured-card-script.js';
import { cutPoints, fitUnits, popLastUnit, textUnits } from '../../src/utils/text-units.js';
import { copyFitsZoneAtFloor, ownScriptCapacityLimits, zoneCapacityAtFloor } from '../../src/utils/own-script-capacity.js';
import { generateReviewedCarousel, moveOverflowToSpeakerNotes } from '../../src/utils/editorial-review.js';
import { notesBackToSlidePatch, overflowFallbackPatches } from '../../src/utils/presentation-render-review.js';
import { cutToFit } from '../../src/utils/own-script-carousel.js';
import { PRESENTATION_PLAN_PROMPT_VERSION } from '../../src/utils/presentation-plan.js';
import { freePresentationCompositionOverrides } from '../../src/utils/free-design.js';

const STEPS = CAFE_BLOCKS[2];
const QUOTE = CAFE_BLOCKS[3];
const METRICS = CAFE_BLOCKS[4];
const ASK = CAFE_BLOCKS[5];

describe('item 5: o marcador de divisão é o que o roteiro usa de forma consistente', () => {
  it('"Tela 1", "Tela 2" dentro de um roteiro por "Slide N" ficam no texto do bloco', () => {
    const script = presentationOwnScript({ content: CAFE_SCRIPT_TEXT });
    expect(script.count).toBe(7);
    expect(script.blocks.map(block => block.text)).toEqual(CAFE_BLOCKS);
    expect(script.preamble).toBe('Roteiro do Café Ladeira para investidores.');
    expect(script.blocks[1].text).toContain('Tela 1: o cardápio do dia aparece no app.\nTela 2: o pedido chega pronto no balcão.');
  });

  it('"Tela 3" no começo da linha também não vira bloco a mais', () => {
    const parsed = parseExplicitCardScript('Slide 1\nCapa\n\nSlide 2\nO app\nTela 3: pagamento\n\nSlide 3\nFecho');
    expect(parsed.count).toBe(3);
    expect(parsed.blocks[1].text).toBe('O app\nTela 3: pagamento');
  });

  it('rótulos misturados um a um continuam valendo (Página 01, Slide 02, Page 03)', () => {
    expect(parseExplicitCardScript('### Página 01 — Abertura\n=== Slide 02 ===\nMeio\nPage 03: Fim')?.count).toBe(3);
    expect(parseExplicitCardScript('Tela 1\nLogin\n\nTela 2\nCardápio')?.count).toBe(2);
  });
});

describe('item 2: corte só em item inteiro ou frase inteira', () => {
  it('o "." do número do item não termina frase', () => {
    expect(textUnits('Intro.\n1. Escolha.\n2. Pague.').map(unit => unit.text)).toEqual(['Intro.', '1. Escolha.', '2. Pague.']);
    expect(textUnits('1. Fechar oferta (escopo). 2. Ativar grupo. 3. Demonstrar.').map(unit => unit.text))
      .toEqual(['1. Fechar oferta (escopo).', '2. Ativar grupo.', '3. Demonstrar.']);
    expect(textUnits('Vendemos 40. Depois crescemos.').map(unit => unit.text)).toEqual(['Vendemos 40.', 'Depois crescemos.']);
    // Nenhum ponto de corte logo depois de "4." (o item ficaria sem texto).
    const list = '1. A b.\n2. C d.\n3. E f.\n4. G h.';
    expect(cutPoints(list).map(point => list.slice(0, point)).some(kept => /\d\.$/u.test(kept))).toBe(false);
  });

  it('etapas que não cabem saem inteiras, com o número junto do texto', () => {
    const [kept, rest] = fitUnits(STEPS, { maxChars: 120 });
    expect(kept.endsWith('2. Diga como prefere a moagem.')).toBe(true);
    expect(rest.startsWith('3. Pague no caixa')).toBe(true);
    expect(kept).not.toMatch(/\n\d\.\s*$/u);
  });

  it('parágrafo longo: fica inteiro quando cabe; senão sai em frases inteiras', () => {
    const paragraph = ASK.split('\n')[1];
    expect(fitUnits(`Abertura.\n${paragraph}`, { maxChars: 200 })).toEqual(['Abertura.', paragraph]);
    const [kept, rest] = fitUnits(paragraph, { maxChars: 80 });
    expect(kept).toBe('Queremos abrir a segunda loja no centro até março.');
    expect(rest.startsWith('Precisamos de R$ 180 mil')).toBe(true);
    // Frase maior que o limite não é partida: fica inteira.
    expect(fitUnits('Uma frase só, bem longa, sem ponto no meio', { maxChars: 10 })).toEqual(['Uma frase só, bem longa, sem ponto no meio', '']);
  });

  it('passo final do render: tira a última linha inteira, nunca deixa "4." sozinho', () => {
    const slide = { id: 's3', title: 'Como funciona o pedido', subtitle: STEPS.split('\n').slice(1).join('\n'), bodyAfterImage: '', caption: '' };
    const issues = [{ code: 'render-overflow', slideId: 's3' }];
    const [first] = overflowFallbackPatches([slide], issues, 1);
    expect(first.patch.subtitle.endsWith('4. Espere o seu nome no painel.')).toBe(true);
    expect(first.patch.caption).toBe('5. Retire o café no balcão.');
    expect(popLastUnit('Uma frase só.')).toBeNull();
  });

  it('geração comum: o item vai inteiro para as notas', () => {
    const { slides: [out] } = moveOverflowToSpeakerNotes([{ title: 'Plano', subtitle: '1. Fechar a oferta. 2. Ativar o grupo. 3. Medir.', speakerNotes: '' }], [{ subtitle: { maxChars: 45 } }]);
    expect(out.subtitle).toBe('1. Fechar a oferta. 2. Ativar o grupo.');
    expect(out.speakerNotes).toBe('3. Medir.');
  });

  it('carrossel: o corte também respeita o número do item', () => {
    const [kept, rest] = cutToFit('1. Escolha o grão.\n2. Diga a moagem.\n3. Pague.', { maxChars: 30 });
    expect(kept).toBe('1. Escolha o grão.');
    expect(rest).toBe('2. Diga a moagem.\n3. Pague.');
  });
});

describe('itens 3 e 4: quadros pela forma do bloco, com as palavras do roteiro', () => {
  it('lista numerada de 1 a 5 vira etapas', () => {
    const slide = composeOwnScriptSlide(STEPS, {}, { blocks: true });
    expect(slide.title).toBe('Como funciona o pedido');
    expect(slide.presentationBlocks).toEqual([{ type: 'steps', items: [
      { title: 'Escolha o grão no balcão ou no app.', body: '' },
      { title: 'Diga como prefere a moagem.', body: '' },
      { title: 'Pague no caixa ou pelo celular.', body: '' },
      { title: 'Espere o seu nome no painel.', body: '' },
      { title: 'Retire o café no balcão.', body: '' },
    ] }]);
    expect(auditOwnScriptFidelity(slide, STEPS).ok).toBe(true);
  });

  it('citação com atribuição vira quote, com o autor em linha própria; sem quebra no meio da frase', () => {
    const slide = composeOwnScriptSlide(QUOTE, { title: { maxChars: 40 } }, { blocks: true });
    expect(slide.presentationBlocks).toEqual([{ type: 'quote',
      text: 'Foi o melhor café que tomei na vida, e voltei todos os dias do primeiro mês.', author: 'Ana Souza, cliente desde 2021' }]);
    expect(slide.title).toBe('');
    expect(slide.subtitle).toBe('');
    expect(auditOwnScriptFidelity(slide, QUOTE).ok).toBe(true);
    // Também "Nome, cargo" depois de aspas, e citação com autor na mesma linha.
    expect(ownScriptBlockStructure('"Café honesto."\nJoão Lima, barista').block).toEqual({ type: 'quote', text: 'Café honesto.', author: 'João Lima, barista' });
    expect(ownScriptBlockStructure('“Café honesto.” — João Lima').block.author).toBe('João Lima');
    // Frase comum seguida de outra linha não é citação.
    expect(ownScriptBlockStructure('Somos uma torrefação.\nAtendemos o bairro')).toBeNull();
  });

  it('linhas "Rótulo: valor" viram quadro de números', () => {
    const slide = composeOwnScriptSlide(METRICS, {}, { blocks: true });
    expect(slide.title).toBe('Números da casa');
    expect(slide.presentationBlocks[0]).toEqual({ type: 'metrics', items: [
      { label: 'Cafés por dia', value: '320', detail: '' },
      { label: 'Ticket médio', value: 'R$ 18', detail: '' },
      { label: 'Clientes fiéis', value: '1.200', detail: '' },
    ] });
    expect(auditOwnScriptFidelity(slide, METRICS).ok).toBe(true);
    // "Tela 1: …" sem número não é quadro de números.
    expect(ownScriptBlockStructure(CAFE_BLOCKS[1])).toBeNull();
  });

  it('sem quadros (carrossel e padrão personalizado), a montagem continua só com texto', () => {
    const slide = composeOwnScriptSlide(STEPS);
    expect(slide.presentationBlocks).toEqual([]);
    expect(slide.subtitle.startsWith('1. Escolha o grão')).toBe(true);
  });

  it('título longo sem "Título:" não é partido no meio da frase', () => {
    const line = 'Foi o melhor café que tomei na vida, e voltei todos os dias do primeiro mês sem faltar nenhum';
    const slide = composeOwnScriptSlide(`${line}\nApoio.`, { title: { maxChars: 90 } });
    expect([slide.title, slide.subtitle.split('\n')[0]]).toContain(line);
    expect(ownScriptKeepsUnits(slide, `${line}\nApoio.`)).toBe(true);
  });

  it('a conferência de unidades pega o título partido e o item sem texto', () => {
    expect(ownScriptKeepsUnits({ title: 'Foi o melhor café que tomei na vida, e voltei todos os dias do primeiro', subtitle: 'mês.” — Ana Souza, cliente desde 2021' }, QUOTE)).toBe(false);
    expect(ownScriptKeepsUnits({ title: 'Como funciona o pedido', subtitle: STEPS.split('\n').slice(1, 4).join('\n') + '\n4.' }, STEPS)).toBe(false);
    expect(ownScriptKeepsUnits({ title: 'Como funciona o pedido', subtitle: STEPS.split('\n').slice(1, 4).join('\n') }, STEPS)).toBe(true);
    expect(ownScriptKeepsUnits({ title: 'Como funciona o pedido', subtitle: 'Escolha o grão no balcão ou no app.' }, STEPS)).toBe(true);
  });

  it('as notas são exatamente o texto do bloco fora do slide, na ordem, com registro', () => {
    const slide = { title: 'Como funciona o pedido', subtitle: STEPS.split('\n').slice(1, 4).join('\n'), presentationBlocks: [] };
    const noted = withOwnScriptNotes(slide, STEPS);
    expect(noted.speakerNotes).toBe('4. Espere o seu nome no painel.\n5. Retire o café no balcão.');
    expect(noted.notesFromSlide).toEqual([{ field: 'subtitle', text: noted.speakerNotes, joiner: '\n' }]);
    expect(ownScriptHiddenText(composeOwnScriptSlide(METRICS, {}, { blocks: true }), METRICS)).toBe('');
  });
});

describe('item 1: antes das notas, letra no piso e caixa inteira', () => {
  it('a capacidade da caixa no piso de leitura é maior que o contrato e só a aumenta', () => {
    const zone = { x: 6, y: 30, w: 50, h: 55 };
    const capacity = zoneCapacityAtFloor(zone, { leading: 1.5 });
    expect(capacity.maxChars).toBeGreaterThan(320);
    const relaxed = ownScriptCapacityLimits({ title: { maxChars: 90 }, subtitle: { maxChars: 320, maxLines: 9 } }, { canvas: { zones: { subtitle: zone } }, subLeading: 150 });
    expect(relaxed.title).toEqual({ maxChars: 90 });
    expect(relaxed.subtitle.maxChars).toBe(capacity.maxChars);
    const tiny = ownScriptCapacityLimits({ subtitle: { maxChars: 320, maxLines: 9 } }, { canvas: { zones: { subtitle: { x: 0, y: 0, w: 10, h: 5 } } } });
    expect(tiny.subtitle).toEqual({ maxChars: 320, maxLines: 9 });
    expect(copyFitsZoneAtFloor(ASK, zone)).toBe(true);
    expect(copyFitsZoneAtFloor(ASK.repeat(6), { x: 60, y: 30, w: 30, h: 20 })).toBe(false);
  });

  it('no Livre, a página tira a foto quando só assim o texto da pessoa cabe no piso; texto que cabe não muda nada', () => {
    const slideWith = (count, photo) => ({
      title: 'O pedido', imageQuery: 'coffee shop counter',
      subtitle: Array.from({ length: count }, (_, i) => `A frase ${i + 1} explica a loja nova e o que muda no bairro.`).join(' '),
      presentationPlan: { visualRole: 'content', purpose: 'solution', scene: { subject: 'barista' },
        design: { family: 'cinematic', ground: photo === 'full' ? 'photo' : 'bg', photo, block: 'none', emphasis: [], icons: [], items: 0 } },
    });
    const fits = (composed, slide) => copyFitsZoneAtFloor(slide.subtitle, composed.canvas.zones.subtitle, { leading: composed.subLeading / 100 });
    const long = slideWith(25, 'half');
    const plain = freePresentationCompositionOverrides({}, { slide: long, index: 2, count: 7 });
    const own = freePresentationCompositionOverrides({}, { slide: { ...long, ownScriptLayout: true }, index: 2, count: 7 });
    expect(plain.presentationFreeDesign.photo).toBe('small');
    expect(fits(plain, long)).toBe(false);
    expect(own.presentationFreeDesign.photo).toBe('none');
    expect(fits(own, long)).toBe(true);
    const short = slideWith(4, 'full');
    expect(freePresentationCompositionOverrides({}, { slide: { ...short, ownScriptLayout: true }, index: 2, count: 7 }).presentationFreeDesign)
      .toEqual(freePresentationCompositionOverrides({}, { slide: short, index: 2, count: 7 }).presentationFreeDesign);
  });
});

// Geração completa simulada (sem IA real): a redação repete os defeitos do teste real.
const script = presentationOwnScript({ content: CAFE_SCRIPT_TEXT });
const plan7 = () => ({
  schemaVersion: 1, promptVersion: PRESENTATION_PLAN_PROMPT_VERSION,
  objective: 'Captar investimento', audience: 'Investidores', thesis: 'Uma segunda loja do Café Ladeira.',
  evidence: [{ id: 'e1', status: 'fact', sourceId: 'brief', quote: 'Café especial torrado no alto da ladeira, desde 2019.', claim: 'Torrefação desde 2019.' }],
  gaps: [],
  slides: script.blocks.map((block, index) => ({
    index: index + 1, visualRole: index === 0 ? 'cover' : index === 6 ? 'closing' : 'content',
    purpose: index === 0 ? 'introduction' : index === 6 ? 'decision' : 'solution',
    question: `Qual é a contribuição ${index + 1}?`, keyMessage: `Bloco ${index + 1} da pessoa.`, evidenceIds: index === 0 ? ['e1'] : [], imageBrief: '',
  })),
});
const stepsLines = STEPS.split('\n');
// O que a redação devolveu no teste real, slide a slide.
const AI_SLIDES = [
  { title: 'Café Ladeira', subtitle: 'Café especial torrado no alto da ladeira, desde 2019.' },
  { title: 'Quem somos', subtitle: CAFE_BLOCKS[1].split('\n').slice(1).join('\n') },
  // Lista em texto, cortada deixando "4." sozinho; o resto nas notas.
  { title: stepsLines[0], subtitle: `${stepsLines.slice(1, 4).join('\n')}\n4.`, speakerNotes: 'Espere o seu nome no painel.\n5. Retire o café no balcão.' },
  // Citação partida no meio da frase.
  { title: 'Foi o melhor café que tomei na vida, e voltei todos os dias do primeiro', subtitle: 'mês.\n— Ana Souza, cliente desde 2021' },
  { title: 'Números da casa', subtitle: METRICS.split('\n').slice(1).join('\n') },
  // Parágrafo do pedido com a última metade nas notas, embora coubesse.
  { title: 'O pedido', subtitle: 'Queremos abrir a segunda loja no centro até março. Precisamos de R$ 180 mil para reforma, máquina e estoque inicial.',
    speakerNotes: 'Em troca, oferecemos participação de 8% e café de graça para a equipe do investidor durante um ano. O retorno estimado vem em 30 meses, com a mesma margem da primeira loja.' },
  { title: 'Vamos conversar?', subtitle: 'Escreva para contato@cafeladeira.com.br.' },
].map(slide => ({ bodyAfterImage: '', eyebrow: '', imageQuery: '', presentationBlocks: [], speakerNotes: '', ...slide }));
const batch = offset => ({ slides: AI_SLIDES.slice(offset, offset + 3), caption: '' });
const LIMITS = Array.from({ length: 7 }, () => ({ title: { maxChars: 90 }, subtitle: { maxChars: 480, maxLines: 9 }, bodyAfterImage: { maxChars: 0 } }));
const config = overrides => ({
  count: 7, presetId: 'apresentacao', presentationPath: 'auto', presentationPlanning: true, presentationTextLimits: LIMITS,
  planningContext: { brief: 'Apresentação para investidores.', sources: [{ id: 'brief', text: CAFE_BLOCKS.join('\n\n') }] },
  ownScript: script, ...overrides,
});

describe('geração do roteiro de 7 slides (redação simulada com os defeitos do teste real)', () => {
  it('lista vira etapas, citação vira quote, números viram métricas e nada de um roteiro comum vai para as notas', async () => {
    const ai = vi.fn().mockResolvedValueOnce(plan7()).mockResolvedValueOnce(batch(0)).mockResolvedValueOnce(batch(3)).mockResolvedValueOnce(batch(6));
    const output = await generateReviewedCarousel({ prompt: '', config: config() }, ai);
    expect(ai).toHaveBeenCalledTimes(4);
    const { slides } = output.result;
    expect(slides).toHaveLength(7);
    expect(ai.mock.calls[1][0]).toContain('Lista numerada de 2 a 5 itens vira presentationBlocks steps');
    expect(ai.mock.calls[1][0]).toContain('Nunca quebre uma frase ou um item no meio');
    expect(slides[2].presentationBlocks[0].type).toBe('steps');
    expect(slides[2].presentationBlocks[0].items).toHaveLength(5);
    expect(slides[3].presentationBlocks[0]).toMatchObject({ type: 'quote', author: 'Ana Souza, cliente desde 2021' });
    expect(slides[3].title).toBe('');
    expect(slides[4].presentationBlocks[0].type).toBe('metrics');
    expect(slides[5].subtitle).toBe(ASK.split('\n')[1]);
    slides.forEach((slide, i) => {
      expect(auditOwnScriptFidelity(slide, CAFE_BLOCKS[i]).ok, `slide ${i + 1}`).toBe(true);
      expect(ownScriptKeepsUnits(slide, CAFE_BLOCKS[i]), `slide ${i + 1}`).toBe(true);
      expect(slide.speakerNotes, `slide ${i + 1}`).toBe('');
    });
    expect(output.ownScriptReport).toEqual({ movedToNotes: [], composedInCode: [], arrangedInCode: [2, 3, 4, 5] });
  });

  it('com caixa curta, o excesso vai para as notas em frases inteiras e pode voltar para o slide', async () => {
    const tight = LIMITS.map(limit => ({ ...limit, subtitle: { maxChars: 120, maxLines: 4 } }));
    const ai = vi.fn().mockResolvedValueOnce(plan7()).mockResolvedValueOnce(batch(0)).mockResolvedValueOnce(batch(3)).mockResolvedValueOnce(batch(6));
    const output = await generateReviewedCarousel({ prompt: '', config: config({ presentationTextLimits: tight }) }, ai);
    const ask = output.result.slides[5];
    expect(ask.subtitle).toBe('Queremos abrir a segunda loja no centro até março. Precisamos de R$ 180 mil para reforma, máquina e estoque inicial.');
    expect(ask.speakerNotes.startsWith('Em troca, oferecemos')).toBe(true);
    expect(output.ownScriptReport.movedToNotes).toContain(5);
    // Botão "Trazer de volta para o slide": o texto volta inteiro e na ordem; as notas esvaziam.
    const saved = { ...ask, caption: ask.speakerNotes };
    const patch = notesBackToSlidePatch(saved);
    expect(patch.subtitle).toBe(ASK.split('\n')[1]);
    expect(patch.caption).toBe('');
    expect(patch.notesFromSlide).toEqual([]);
    expect(auditOwnScriptFidelity({ ...saved, ...patch }, ASK).ok).toBe(true);
  });
});

describe('item 6: Trazer de volta para o slide', () => {
  it('devolve na ordem de leitura o que a geração e o passo final do render tiraram', () => {
    // Geração: "D" e "E" foram para as notas. Render: depois "C" também saiu.
    const generated = { id: 'x', subtitle: 'A.\nB.\nC.', caption: 'D.\nE.', notesFromSlide: [{ field: 'subtitle', text: 'D.\nE.', joiner: '\n' }] };
    const [render] = overflowFallbackPatches([generated], [{ code: 'render-overflow', slideId: 'x' }], 1);
    const after = { ...generated, ...render.patch };
    expect(after.caption).toBe('C.\n\nD.\nE.');
    const patch = notesBackToSlidePatch(after);
    expect(patch).toEqual({ subtitle: 'A.\nB.\nC.\nD.\nE.', caption: '', notesFromSlide: [] });
  });

  it('o que a pessoa escreveu nas notas fica; sem registro ou texto editado, não há botão', () => {
    const slide = { subtitle: 'A.', caption: 'Minha nota.\n\nB.', notesFromSlide: [{ field: 'subtitle', text: 'B.', joiner: ' ' }] };
    expect(notesBackToSlidePatch(slide)).toEqual({ subtitle: 'A. B.', caption: 'Minha nota.', notesFromSlide: [] });
    expect(notesBackToSlidePatch({ subtitle: 'A.', caption: 'B.' })).toBeNull();
    expect(notesBackToSlidePatch({ subtitle: 'A.', caption: 'B editado.', notesFromSlide: [{ field: 'subtitle', text: 'B.', joiner: ' ' }] })).toBeNull();
  });
});

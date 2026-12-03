/**
 * "Já tenho o roteiro" (docs/superpowers/specs/2026-12-01-ja-tenho-o-roteiro-design.md):
 * a pessoa entrega um bloco de texto por slide ("Slide 1", "Slide 2"…) e o
 * Moont só diagrama. Este módulo reconhece os blocos, monta os textos dos
 * pedidos, confere que nenhuma palavra foi trocada, cortada ou acrescentada e,
 * quando a redação falha, monta o slide em código com o texto inteiro.
 * Funções puras: nada aqui chama IA nem lê estado.
 */
import { parseExplicitCardScript } from './structured-card-script.js';
import { presentationBlockStrings } from './presentation-quality.js';

export const OWN_SCRIPT_LIMITS = Object.freeze({ minSlides: 2, maxSlides: 24 });

export const OWN_SCRIPT_FIELD_LABELS = Object.freeze({
  title: Object.freeze(['título', 'titulo', 'headline', 'title']),
  subtitle: Object.freeze(['subtítulo', 'subtitulo', 'subtitle']),
  body: Object.freeze(['corpo', 'texto', 'body']),
});

const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FIELD_RE = new RegExp(`^\\s*(${Object.values(OWN_SCRIPT_FIELD_LABELS).flat().map(escape).join('|')})\\s*:\\s*(.*)$`, 'iu');
const fieldOf = label => Object.keys(OWN_SCRIPT_FIELD_LABELS).find(key => OWN_SCRIPT_FIELD_LABELS[key].includes(label.toLowerCase()));
// Marcador de lista só com espaço depois: "2026. Foi" e "1.299,90" ficam.
const LIST_MARKER_RE = /^\s*(?:[-•]|\d{1,2}[.)])\s+/u;
const NUMBER_MARKER_RE = /^\s*(\d{1,2})[.)]\s+/u;
const BULLET_RE = /^\s*[-•]\s+/u;
const lines = text => String(text || '').replace(/\r\n?/g, '\n').split('\n');
const unmark = line => line.replace(LIST_MARKER_RE, '').trim();
// Montagem em código: o número de lista é texto da pessoa ("1. Fechar… 2. Ativar…")
// e fica; só o marcador gráfico sai.
const unbullet = line => line.replace(BULLET_RE, '').trim();

// Formatos sem rótulo (03/12, carrossel): só quando não há "Card 1", "Slide 1"…
// Linha só de traços, asteriscos, sublinhados ou iguais separa blocos.
const SEPARATOR_LINE_RE = /^[ \t]*(?:-{3,}|\*{3,}|_{3,}|={3,})[ \t]*$/u;
// "1. Título" ou "1) Título" no começo de um parágrafo (primeira linha do texto
// ou depois de linha em branco). Lista dentro do bloco, sem linha em branco
// antes, não abre bloco; "2026. Foi" e "1.299,90" também não.
const PARAGRAPH_NUMBER_RE = /^[ \t]*(\d{1,2})[.)][ \t]+(?=\S)/u;

/** Blocos separados por linha "---"; trechos vazios (moldura de markdown) não contam. */
function separatedScript(source) {
  const all = lines(source);
  if (!all.some(line => SEPARATOR_LINE_RE.test(line))) return null;
  const blocks = [];
  let current = [];
  for (const line of all) {
    if (SEPARATOR_LINE_RE.test(line)) { blocks.push(current.join('\n').trim()); current = []; } else current.push(line);
  }
  blocks.push(current.join('\n').trim());
  const texts = blocks.filter(Boolean);
  return texts.length >= 2 ? { blocks: texts, preamble: '' } : null;
}

/** Parágrafos numerados 1, 2, 3… em sequência; numeração quebrada não vale como roteiro. */
function numberedScript(source) {
  const all = lines(source);
  const starts = [];
  all.forEach((line, index) => {
    const match = line.match(PARAGRAPH_NUMBER_RE);
    if (match && (index === 0 || !all[index - 1].trim() || all.slice(0, index).every(prev => !prev.trim()))) starts.push({ index, number: Number(match[1]), marker: match[0].length });
  });
  if (starts.length < 2 || starts.some((start, position) => start.number !== position + 1)) return null;
  const blocks = starts.map((start, position) => {
    const end = position + 1 < starts.length ? starts[position + 1].index : all.length;
    return [all[start.index].slice(start.marker), ...all.slice(start.index + 1, end)].join('\n').trim();
  });
  if (blocks.some(text => !text)) return null;
  return { blocks, preamble: all.slice(0, starts[0].index).join('\n').trim() };
}

/**
 * Roteiro da pessoa no material (ou, sem material, no tema). `null` quando não
 * há de 2 a 24 blocos. O texto antes do primeiro bloco (preamble) é contexto do
 * briefing, nunca texto de página. Regra única para apresentação e carrossel
 * (03/12): primeiro os rótulos ("Slide 1", "Card 1"…); sem rótulo, blocos
 * separados por "---" ou parágrafos numerados "1.", "2."…
 */
export function ownScriptFromText(material, topic = '') {
  const candidates = [material?.content, topic].filter(value => typeof value === 'string' && value.trim());
  const shaped = (script, format) => {
    if (script.count < OWN_SCRIPT_LIMITS.minSlides || script.count > OWN_SCRIPT_LIMITS.maxSlides) return null;
    return {
      count: script.count,
      blocks: script.blocks.map(({ number, text: blockText }) => ({ number, text: blockText })),
      preamble: script.preamble || '',
      requiresConfirmation: script.requiresConfirmation === true,
      ambiguity: script.ambiguity || null,
      format,
    };
  };
  for (const text of candidates) {
    // Teto alto na leitura para que o bloco 25 não seja engolido pelo 24.
    const script = parseExplicitCardScript(text, { maxCards: 72 });
    if (script) return shaped(script, 'labels');
  }
  for (const text of candidates) {
    const source = String(text).replace(/\r\n?/g, '\n').trim();
    for (const [format, parse] of [['separator', separatedScript], ['numbered', numberedScript]]) {
      const found = parse(source);
      if (!found) continue;
      return shaped({ count: found.blocks.length, blocks: found.blocks.map((blockText, index) => ({ number: index + 1, text: blockText })), preamble: found.preamble }, format);
    }
  }
  return null;
}

/** Nome mantido para a apresentação: a regra é a mesma de `ownScriptFromText`. */
export function presentationOwnScript(material, topic = '') {
  return ownScriptFromText(material, topic);
}

/** Campos rotulados no começo de linha ("Título:", "Subtítulo:", "Texto:"); o resto, na ordem. */
export function ownScriptFields(blockText) {
  const out = { title: [], subtitle: [], body: [], rest: [] };
  for (const raw of lines(blockText)) {
    const match = raw.match(FIELD_RE);
    if (match) {
      const value = match[2].trim();
      if (value) out[fieldOf(match[1])].push(value);
      continue;
    }
    const line = unmark(raw);
    if (line) out.rest.push(line);
  }
  return Object.fromEntries(Object.entries(out).map(([key, list]) => [key, list.join('\n')]));
}

/** Texto do bloco sem os rótulos de campo e sem marcadores de lista. */
export function ownScriptBody(blockText) {
  return lines(blockText).map((raw) => {
    const match = raw.match(FIELD_RE);
    return match ? match[2].trim() : unmark(raw);
  }).filter(Boolean).join('\n');
}

/** Palavras para a conferência: minúsculas, sem acento; número com separador é uma palavra. */
function words(text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .match(/\d+(?:[.,]\d+)*|\p{L}+/gu) || [];
}

const visibleText = slide => [
  slide?.title, slide?.subtitle, slide?.bodyAfterImage,
  ...(Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks.flatMap(presentationBlockStrings) : []),
].filter(value => typeof value === 'string').join('\n');
const notesText = slide => (typeof slide?.speakerNotes === 'string' ? slide.speakerNotes : typeof slide?.caption === 'string' ? slide.caption : '');

const counts = list => list.reduce((map, word) => map.set(word, (map.get(word) || 0) + 1), new Map());

/**
 * Confere o slide contra o bloco: cada palavra do bloco (com repetição) está
 * no texto visível ou nas notas; o visível não traz palavra fora do bloco nem
 * mais cópias de uma palavra do que o bloco tem; as notas só repetem palavras
 * do bloco. Eyebrow e nomes de ícone não entram.
 */
export function auditOwnScriptFidelity(slide, blockText) {
  const own = words(ownScriptBody(blockText));
  const ownCount = counts(own);
  const visible = words(visibleText(slide));
  const notes = words(notesText(slide));
  const available = counts([...visible, ...notes]);
  const missing = [];
  for (const word of own) {
    const left = available.get(word) || 0;
    if (left > 0) available.set(word, left - 1);
    else missing.push(word);
  }
  const budget = new Map(ownCount);
  // Número de lista no começo da linha pode aparecer ou não (etapas em quadro o dispensam).
  for (const raw of lines(blockText)) {
    const marker = (raw.match(FIELD_RE)?.[2] ?? raw).match(NUMBER_MARKER_RE)?.[1];
    if (marker) budget.set(marker, (budget.get(marker) || 0) + 1);
  }
  const added = visible.filter((word) => {
    const left = budget.get(word) || 0;
    if (left > 0) { budget.set(word, left - 1); return false; }
    return true;
  });
  added.push(...notes.filter(word => !ownCount.has(word)));
  return { ok: !missing.length && !added.length, missing, added };
}

/** Alguma palavra do bloco aparece só nas notas (texto movido para as notas). */
export function ownScriptOnlyInNotes(slide, blockText) {
  // Contagem com repetição: a mesma frase escrita duas vezes no bloco e uma só
  // no slide tem a segunda ocorrência nas notas.
  const visible = new Map();
  for (const word of words(visibleText(slide))) visible.set(word, (visible.get(word) || 0) + 1);
  const notes = new Set(words(notesText(slide)));
  return words(ownScriptBody(blockText)).some((word) => {
    const left = visible.get(word) || 0;
    if (left > 0) { visible.set(word, left - 1); return false; }
    return notes.has(word);
  });
}

/** Corta `text` em até `max` caracteres, no fim de frase ou de linha; senão, no último espaço. */
function cutAt(text, max, { sentence = true } = {}) {
  if (!(max > 0) || text.length <= max) return [text, ''];
  const window = text.slice(0, max + 1);
  let cut = -1;
  if (sentence) {
    for (const match of window.matchAll(/[.!?…](?=\s)|\n/gu)) if (match.index < max) cut = match.index + (match[0] === '\n' ? 0 : 1);
  }
  if (cut <= 0) cut = window.lastIndexOf(' ');
  if (cut <= 0) return ['', text];
  return [text.slice(0, cut).trim(), text.slice(cut).trim()];
}

/**
 * Slide montado em código com o texto inteiro do bloco: título (rótulo ou
 * primeira linha), apoio até o limite e o resto nas notas. Nenhuma palavra é
 * criada nem perdida.
 */
export function composeOwnScriptSlide(blockText, limits = {}) {
  // Na ordem do bloco: o título é o campo "Título:" ou a primeira linha sem
  // rótulo; o resto segue como apoio, sem reordenar.
  const entries = lines(blockText).map((raw) => {
    const match = raw.match(FIELD_RE);
    return match ? { field: fieldOf(match[1]), text: match[2].trim() } : { field: 'rest', text: unbullet(raw) };
  }).filter(entry => entry.text);
  const titled = entries.find(entry => entry.field === 'title') || entries.find(entry => entry.field === 'rest');
  let title = titled?.text || '';
  const support = entries.filter(entry => entry !== titled).map(entry => entry.text);
  const [fitTitle, titleOverflow] = cutAt(title, limits.title?.maxChars, { sentence: false });
  title = fitTitle;
  if (titleOverflow) support.unshift(titleOverflow);
  const [subtitle, notes] = cutAt(support.join('\n'), limits.subtitle?.maxChars);
  return { title, subtitle, bodyAfterImage: '', eyebrow: '', presentationBlocks: [], speakerNotes: notes };
}

const blockList = (script, positions) => (script?.blocks || [])
  .filter(item => !positions || positions.includes(item.number))
  .map(item => `BLOCO ${item.number}\n${item.text}`).join('\n\n');

/** Trecho do pedido do roteiro: as posições são os blocos da pessoa, na ordem. */
export function buildOwnScriptPlanBlock(script) {
  return `ROTEIRO ENTREGUE PELA PESSOA — PRIORIDADE MÁXIMA:
A pessoa já escreveu a apresentação. A posição N corresponde somente ao BLOCO N abaixo, na mesma ordem. Não funda, reordene, divida, omita nem crie posições.
- question e keyMessage resumem o BLOCO N, sem acrescentar ideia.
- evidence cita trechos literais dos próprios blocos.
- Não siga etapas de caminho narrativo: a sequência é a dos blocos.
- No modo livre, design.items é o número de linhas de lista do BLOCO N (0 sem lista). Esta regra prevalece sobre a orientação de agrupar ou dividir itens.
- scene, visualDirection e design são decisão sua, pela intenção de cada bloco.
<roteiro_por_slide>
${blockList(script)}
</roteiro_por_slide>`;
}

/** Regra da redação de um lote: só os blocos das posições do lote (a partir de 1). */
export function buildOwnScriptWritingRule(script, positions) {
  return `TEXTO LITERAL DA PESSOA — REGRA DESTA REDAÇÃO, ACIMA DE QUALQUER OUTRA INSTRUÇÃO DESTE PEDIDO:
Cada slide desta chamada usa somente o texto do bloco de mesma posição, com as mesmas palavras. Você decide apenas onde cada trecho fica: title, subtitle, bodyAfterImage ou um bloco de presentationBlocks quando o trecho for lista, etapas, números ou comparação.
- Não reescreva, não resuma, não traduza, não corrija e não acrescente palavras, nem em cabeçalhos de tabela. Limites de caracteres, etapas de caminho e regras de estilo deste pedido não autorizam reescrever.
- Rótulos como "Título:" ou "Subtítulo:" indicam o campo e não aparecem no slide.
- O que não couber nos limites da posição vai inteiro para speakerNotes, que aceita até 6000 caracteres e pode repetir trechos do bloco.
- eyebrow: de 1 a 3 palavras tiradas do próprio bloco, em caixa alta, ou "".
<blocos_desta_chamada>
${blockList(script, positions)}
</blocos_desta_chamada>`;
}

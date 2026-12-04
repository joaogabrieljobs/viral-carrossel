/**
 * Unidades de texto para cortar sem quebrar (teste real 03/12, "Já tenho o
 * roteiro"): linha (parágrafo ou item de lista) e, dentro de uma linha comum,
 * frase. Quando um texto precisa sair do slide para as notas, o corte é sempre
 * entre unidades inteiras, e o número de um item ("4.") nunca fica separado do
 * texto dele. Funções puras, sem dependências.
 */

// Item de lista no começo da linha: "1.", "2)", "-", "•", sempre com espaço depois.
export const LIST_ITEM_RE = /^\s*(?:[-•]|\d{1,2}[.)])\s+\S/u;
// Fim de frase: pontuação final (com aspas ou parênteses de fecho) seguida de espaço.
const SENTENCE_END_RE = /[.!?…]+["”»')\]]*(?=\s)/gu;
// Marcador de item dentro da linha ("… preço). 2. Ativar…").
const INLINE_MARKER_RE = /^\d{1,2}[.)]$/u;

const chars = text => Array.from(String(text || '')).length;

/**
 * Posições (logo depois da pontuação) em que uma frase termina dentro da
 * linha. A pontuação de um marcador de item ("4." no começo da linha ou
 * depois de outra frase) não termina frase: é o número do item seguinte.
 */
function sentenceEnds(line) {
  const ends = [];
  for (const match of line.matchAll(SENTENCE_END_RE)) {
    const before = line.slice(0, match.index);
    const token = before.match(/(\S*)$/u)[1];
    const prefix = before.slice(0, before.length - token.length);
    if (/^\d{1,2}$/u.test(token) && match[0].startsWith('.') && (/^\s*$/u.test(prefix) || /[.!?…:;)]\s+$/u.test(prefix))) continue;
    ends.push(match.index + match[0].length);
  }
  return ends;
}

/** Frases de uma linha, na ordem; o texto entre elas é só espaço. */
export function splitSentences(line) {
  const source = String(line || '').trim();
  if (!source) return [];
  const pieces = [];
  let start = 0;
  for (const end of sentenceEnds(source)) {
    const piece = source.slice(start, end).trim();
    if (piece) pieces.push(piece);
    start = end;
  }
  const tail = source.slice(start).trim();
  if (tail) pieces.push(tail);
  return pieces;
}

/** Itens de uma linha de lista escrita em sequência ("1. A. 2. B. 3. C."). */
function splitInlineItems(line) {
  const sentences = splitSentences(line);
  const items = [];
  for (const sentence of sentences) {
    const first = sentence.split(/\s+/u)[0];
    if (!items.length || INLINE_MARKER_RE.test(first)) items.push(sentence);
    else items[items.length - 1] = `${items[items.length - 1]} ${sentence}`;
  }
  return items;
}

/**
 * Unidades do texto, na ordem, com o separador que vinha antes de cada uma
 * (`''` na primeira, `'\n'` entre linhas, `'\n\n'` depois de linha em branco
 * e `' '` entre frases da mesma linha). Item de lista é uma unidade só; com
 * `sentences: false`, cada linha é uma unidade.
 */
export function textUnits(text, { sentences = true } = {}) {
  const units = [];
  let gap = '';
  for (const raw of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) { if (units.length) gap = '\n\n'; continue; }
    const item = LIST_ITEM_RE.test(line);
    const pieces = !sentences ? [line] : item ? splitInlineItems(line) : splitSentences(line);
    pieces.forEach((piece, index) => {
      units.push({ text: piece, sep: !units.length ? '' : index ? ' ' : (gap || '\n'), item });
    });
    gap = '';
  }
  return units;
}

/** Junta unidades com os separadores originais (a primeira sem separador). */
export function joinUnits(units) {
  return units.map((unit, index) => `${index ? unit.sep : ''}${unit.text}`).join('');
}

/**
 * Corta `text` para caber em `maxChars` e `maxLines` (linhas escritas), sempre
 * entre unidades inteiras. Primeiro tenta parágrafos e itens inteiros; só
 * quando o primeiro parágrafo sozinho não cabe, frases inteiras dele. Se nem a
 * primeira frase cabe, ela fica inteira (o slide reduz a letra; cortar a
 * frase, nunca). Devolve `[mantido, resto]`; nenhuma palavra muda.
 */
export function fitUnits(text, { maxChars = Infinity, maxLines = Infinity } = {}) {
  const source = String(text || '').trim();
  if (!source) return ['', ''];
  const max = Number.isFinite(maxChars) && maxChars > 0 ? maxChars : Infinity;
  const lines = Number.isFinite(maxLines) && maxLines > 0 ? maxLines : Infinity;
  const fits = value => chars(value) <= max && value.split('\n').length <= lines;
  if (fits(source)) return [source, ''];
  const split = (units) => {
    let count = 0;
    while (count < units.length && fits(joinUnits(units.slice(0, count + 1)))) count += 1;
    return count;
  };
  const paragraphs = textUnits(source, { sentences: false });
  let units = paragraphs;
  let count = split(paragraphs);
  if (!count) {
    units = textUnits(source);
    count = Math.max(1, split(units));
  }
  return [joinUnits(units.slice(0, count)).trim(), joinUnits(units.slice(count)).trim()];
}

/**
 * Tira do fim do texto a última unidade inteira (a última linha, ou a última
 * frase quando há uma linha só). `null` quando o texto tem uma unidade só.
 */
export function popLastUnit(text) {
  const source = String(text || '').trim();
  const paragraphs = textUnits(source, { sentences: false });
  const units = paragraphs.length > 1 ? paragraphs : textUnits(source);
  if (units.length < 2) return null;
  const last = units[units.length - 1];
  return { kept: joinUnits(units.slice(0, -1)).trim(), moved: last.text, joiner: last.sep.includes('\n') ? '\n' : ' ' };
}

/**
 * Pontos em que o texto pode ser cortado sem quebrar frase nem item: fim de
 * linha e fim de frase (o "." de um marcador de item não conta). Cada ponto é
 * o índice em que o trecho mantido termina.
 */
export function cutPoints(text) {
  const source = String(text || '');
  const points = [];
  let offset = 0;
  for (const line of source.split('\n')) {
    const lead = line.length - line.trimStart().length;
    for (const end of sentenceEnds(line.trim())) points.push(offset + lead + end);
    offset += line.length;
    if (offset < source.length) points.push(offset);
    offset += 1;
  }
  return points;
}

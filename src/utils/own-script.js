/**
 * "Já tenho o roteiro" (docs/superpowers/specs/2026-12-01-ja-tenho-o-roteiro-design.md):
 * a pessoa entrega um bloco de texto por slide ("Slide 1", "Slide 2"…) e o
 * Moont só diagrama. Este módulo reconhece os blocos, monta os textos dos
 * pedidos, confere que nenhuma palavra foi trocada, cortada ou acrescentada e,
 * quando a redação falha, monta o slide em código com o texto inteiro.
 * Funções puras: nada aqui chama IA nem lê estado.
 */
import { parseExplicitCardScript } from './structured-card-script.js';
import { COMPARISON_MAX_COLUMNS, COMPARISON_MIN_COLUMNS, PRESENTATION_BLOCK_CAPACITY, normalizePresentationBlocks, presentationBlockStrings } from './presentation-quality.js';
import { fitUnits, splitSentences, textUnits } from './text-units.js';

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

// Linha de instrução ou contexto sobre a própria peça (reteste 04/12, M16):
// cita o formato ("carrossel", "post", "slides"…) ou para que ela serve
// ("pra mandar pros alunos", "para postar"). Sem acento e em minúsculas.
// Revisão do pacote 04/12 (P1): citar o formato no meio da frase não basta,
// porque título de capa fala de post e stories ("Por que seu post não
// engaja?"). A linha é contexto quando começa pelo formato seguido de
// para/pra/sobre/de… ("Carrossel para os alunos novos.") ou diz para que a
// peça serve ("…, pra mandar pros alunos"). Pergunta nunca é contexto.
const CONTEXT_LINE_RE = /^(?:(?:um|uma|o|a|meu|minha|este|esta|esse|essa|nosso|nossa)\s+)?(?:carross?el|carousel|apresentacao|deck|roteiro|post|postagem|publicacao|stories|story|slides?)\b(?:\s+(?:pra|para|sobre|de|do|da|dos|das|com)\b|[.:]?$)|\b(?:pra|para)\s+(?:mandar|enviar|postar|publicar|compartilhar|divulgar)\b/u;
const plain = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Texto antes do primeiro "---" (M16): é bloco, salvo quando a primeira linha
 * é uma frase só de instrução ou contexto sobre a peça ("Carrossel pra mandar
 * pros alunos novos."). Essa linha vira contexto do roteiro (preamble), como
 * o texto antes do "Slide 1"; o resto do trecho, se houver, é o bloco 1.
 * Precisa sobrar ao menos dois blocos; senão nada muda.
 */
function splitContextLine(blocks) {
  const [first, ...rest] = blocks;
  const [line, ...after] = lines(first);
  const head = line.trim();
  if (!head || /:$/u.test(head) || FIELD_RE.test(head) || LIST_MARKER_RE.test(head)) return null;
  if (/\?\s*$/u.test(head) || splitSentences(head).length !== 1 || !CONTEXT_LINE_RE.test(plain(head))) return null;
  const remainder = after.join('\n').trim();
  const next = remainder ? [remainder, ...rest] : rest;
  return next.length >= 2 ? { blocks: next, preamble: head } : null;
}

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
  if (texts.length < 2) return null;
  return splitContextLine(texts) || { blocks: texts, preamble: '' };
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

// Marcação de markdown nas pontas (defeitos 09/12, item 6): "## Mercado" e
// "**Frase inteira**" viram texto; "#marketing" (sem espaço) e o negrito no
// meio da linha ficam (o negrito é desenhado no card).
const HEADING_RE = /^(\s*)#{1,6}[ \t]+/u;
const WRAPPED_BOLD_RE = /^(\s*)\*\*(\S(?:.*?\S)?)\*\*\s*$/u;
// "**Título:** valor" e "**Título**: valor": o rótulo em negrito.
const BOLD_LABEL_RE = /^(\s*)\*\*([^*:\n]{1,40}?)(?::\*\*|\*\*:)\s*/u;
function cleanMarkdownLine(raw) {
  let line = raw;
  // O leitor dos rótulos já tira o "**" encostado no "Slide N" e deixa o par
  // sem fecho ("**Frase." no fim do bloco, "Título:** X" no começo).
  if ((line.match(/\*\*/g) || []).length % 2 === 1) {
    if (/^\s*\*\*/u.test(line)) line = line.replace(/^(\s*)\*\*/u, '$1');
    else if (/\*\*\s*$/u.test(line)) line = line.replace(/\*\*\s*$/u, '');
    else line = line.replace(/^(\s*[^:*\n]{1,40}:)\*\*[ \t]*/u, '$1 ');
  }
  line = line.replace(BOLD_LABEL_RE, '$1$2: ').replace(HEADING_RE, '$1');
  const wrapped = line.match(WRAPPED_BOLD_RE);
  if (wrapped && !wrapped[2].includes('**')) line = `${wrapped[1]}${wrapped[2]}`;
  // Valor de campo com "##" ("Título: ## Mercado").
  const field = line.match(/^(\s*[^:\n]{1,40}:\s*)(#{1,6}[ \t]+)(\S.*)$/u);
  if (field && FIELD_RE.test(line)) line = `${field[1]}${field[3]}`;
  return line.replace(/[ \t]+$/u, '');
}

// Campo de notas (defeitos 09/12, item 9): "Notas:", "Nota:" ou "Notas do
// apresentador:" abre as notas do slide, até o fim do bloco ou o próximo campo.
const NOTES_RE = /^\s*(?:notas?\s+do\s+apresentador|notas?)\s*:\s*(.*)$/iu;

/**
 * Texto do bloco limpo de marcação de markdown e separado das notas da
 * pessoa. As notas nunca entram no texto visível nem na conferência literal.
 */
export function splitOwnScriptBlock(blockText) {
  const visible = [];
  const notes = [];
  let inNotes = false;
  for (const raw of lines(blockText)) {
    const line = cleanMarkdownLine(raw);
    const opened = line.match(NOTES_RE);
    if (opened) { inNotes = true; if (opened[1].trim()) notes.push(opened[1].trim()); continue; }
    if (inNotes && FIELD_RE.test(line)) inNotes = false;
    (inNotes ? notes : visible).push(line);
  }
  return { text: visible.join('\n').trim(), notes: notes.join('\n').trim() };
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
      blocks: script.blocks.map(({ number, text: blockText }) => {
        const { text: clean, notes } = splitOwnScriptBlock(blockText);
        // Bloco só de notas continua com o texto (o slide não fica vazio).
        if (!clean) return { number, text: String(blockText || '').trim() };
        return { number, text: clean, ...(notes ? { notes } : {}) };
      }),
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

/**
 * O Texto de apoio parece um roteiro sem marcação (reteste 04/12, M15): de 3
 * a 24 parágrafos curtos (até 300 caracteres) separados por linha em branco,
 * sem "Card N", "Slide N", "---" nem parágrafos numerados reconhecidos. O
 * passo Conteúdo usa isso para avisar na hora como marcar os blocos.
 */
export function ownScriptLooksUnmarked(material) {
  const text = typeof material?.content === 'string' ? material.content.replace(/\r\n?/g, '\n').trim() : '';
  if (!text || ownScriptFromText({ content: text })) return false;
  const paragraphs = text.split(/\n[ \t]*\n/u).map(part => part.trim()).filter(Boolean);
  return paragraphs.length >= 3 && paragraphs.length <= OWN_SCRIPT_LIMITS.maxSlides
    && paragraphs.every(part => Array.from(part).length <= 300);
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
  const markers = new Set();
  for (const raw of lines(blockText)) {
    const marker = (raw.match(FIELD_RE)?.[2] ?? raw).match(NUMBER_MARKER_RE)?.[1];
    if (marker) { budget.set(marker, (budget.get(marker) || 0) + 1); markers.add(marker); }
  }
  const added = visible.filter((word) => {
    const left = budget.get(word) || 0;
    if (left > 0) { budget.set(word, left - 1); return false; }
    return true;
  });
  // Nas notas, o item vai com o número dele (teste real 03/12: "4." não fica sem texto).
  added.push(...notes.filter(word => !ownCount.has(word) && !markers.has(word)));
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

// Teste real 03/12 (Café Ladeira): o título era cortado no último espaço antes
// do limite ("… primeiro" / "mês.") e o apoio, no "." de "4." (o item ficava
// sem texto). O corte agora é sempre entre unidades inteiras (text-units.js).

const QUOTE_MAX = 240;
const AUTHOR_MAX = 80;
// Aspas que abrem e fecham uma citação escrita pela pessoa.
const QUOTED_RE = /^["“«].*["”»]$/su;
// "— Ana, cliente" em linha própria (travessão ou meia-risca; o hífen só depois de aspas).
const DASH_AUTHOR_RE = /^[—–]\s*(\S.*)$/u;
const HYPHEN_AUTHOR_RE = /^-\s+(\S.*)$/u;
// Citação e autor na mesma linha: “…” — Ana.
const INLINE_QUOTE_RE = /^(["“«].+["”»])\s*[—–-]\s*(\S.*)$/u;
// "Rótulo: valor" (quadro de números): rótulo curto, sem fim de frase.
const PAIR_RE = /^([^:.!?…]{1,40}):\s+(\S.*)$/u;

const wordCount = text => String(text || '').trim().split(/\s+/u).filter(Boolean).length;
const charCount = text => Array.from(String(text || '')).length;

/** Linhas do bloco com o papel de cada uma: campo rotulado, item numerado, marcador ou linha comum. */
function blockEntries(blockText) {
  return lines(blockText).map((raw, line) => {
    const match = raw.match(FIELD_RE);
    if (match) return { line, field: fieldOf(match[1]), text: match[2].trim() };
    const text = raw.trim();
    const number = text.match(NUMBER_MARKER_RE);
    return { line, field: 'rest', text, number: number ? Number(number[1]) : null, bullet: BULLET_RE.test(text) };
  });
}

/** Item numerado como etapa: "Rótulo: explicação", frase curta ou primeira frase + resto. */
// Defeitos 09/12, item 8: a decisão é por frase, não por tamanho. Antes, item
// de até 100 caracteres virava título inteiro em negrito e o mais longo
// ganhava explicação; quatro itens "Frase. Outra frase." saíam com pesos
// diferentes. Com 2 frases ou mais, a primeira é o título e o resto explica.
function sentenceItem(text) {
  const [first, ...rest] = splitSentences(text);
  const body = rest.join(' ');
  if (first && body && charCount(first) <= 100 && charCount(body) <= 260) return { title: first, body };
  return charCount(text) <= 100 ? { title: text, body: '' } : null;
}

function stepItem(text) {
  const pair = text.match(PAIR_RE);
  if (pair && charCount(pair[1]) <= 60 && charCount(pair[2]) <= 260) return { title: pair[1].trim(), body: pair[2].trim() };
  return sentenceItem(text);
}

/**
 * Etapas que a redação montou com pesos diferentes (item 8): o item sem
 * explicação cujo título tem 2 frases ou mais é dividido pela mesma regra.
 * As palavras e a ordem não mudam.
 */
export function evenOwnScriptSteps(slide) {
  const blocks = Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : [];
  const block = blocks[0];
  if (block?.type !== 'steps' || !Array.isArray(block.items)) return slide;
  let changed = false;
  const items = block.items.map((item) => {
    if (!item || String(item.body || '').trim() || typeof item.title !== 'string') return item;
    const split = sentenceItem(item.title.trim());
    if (!split?.body) return item;
    changed = true;
    return { ...item, title: split.title, body: split.body };
  });
  return changed ? { ...slide, presentationBlocks: [{ ...block, items }, ...blocks.slice(1)] } : slide;
}

function stepsAt(entries) {
  for (let start = 0; start < entries.length; start += 1) {
    if (entries[start].field !== 'rest' || entries[start].number !== 1) continue;
    const run = [];
    for (let i = start; i < entries.length; i += 1) {
      const entry = entries[i];
      if (!entry.text) continue;
      if (entry.field !== 'rest' || entry.number !== run.length + 1) break;
      run.push(entry);
    }
    const { min, max } = PRESENTATION_BLOCK_CAPACITY.steps;
    if (run.length < min || run.length > max) continue;
    const items = run.map(entry => stepItem(entry.text.replace(NUMBER_MARKER_RE, '').trim()));
    if (items.some(item => !item)) continue;
    return { lines: run.map(entry => entry.line), block: { type: 'steps', items } };
  }
  return null;
}

// Indicador sem dois-pontos que começa pelo número (M8): "1º lugar no bairro…",
// "64% voltam toda semana". O número vai para value e o resto, na ordem, para label.
const HIGHLIGHT_RE = /^((?:R\$\s?)?\d[\d.,]*(?:º|ª|°|%|x)?)\s+([^:]+)$/u;

function metricsAt(entries) {
  const pairOf = (entry) => {
    if (entry.field !== 'rest' || entry.number) return null;
    const match = entry.text.replace(BULLET_RE, '').match(PAIR_RE);
    if (!match || wordCount(match[1]) > 6) return null;
    const value = match[2].trim();
    return /\d/u.test(value) && charCount(value) <= 48 ? { label: match[1].trim(), value, detail: '' } : null;
  };
  const highlightOf = (entry) => {
    if (entry.field !== 'rest' || entry.number) return null;
    const match = entry.text.replace(BULLET_RE, '').match(HIGHLIGHT_RE);
    if (!match || wordCount(match[2]) > 12 || charCount(match[2]) > 100) return null;
    // Revisão 04/12 (P2): "2025 foi o melhor ano" começa por um ano, não por um indicador.
    if (/^(?:1[89]|20)\d{2}$/u.test(match[1])) return null;
    return { label: match[2].trim(), value: match[1], detail: '' };
  };
  const { max } = PRESENTATION_BLOCK_CAPACITY.metrics;
  for (let start = 0; start < entries.length; start += 1) {
    const run = [];
    for (let i = start; i < entries.length; i += 1) {
      const pair = entries[i].text ? pairOf(entries[i]) : null;
      const item = pair || (entries[i].text ? highlightOf(entries[i]) : null);
      if (!item) break;
      run.push({ line: entries[i].line, item, pair: !!pair });
    }
    // O quadro nasce dos pares "Rótulo: valor" (2 ou mais); a linha que só
    // começa pelo número entra junto deles, no mesmo quadro (até 5 itens).
    if (run.filter(entry => entry.pair).length >= 2 && run.length <= max) return { lines: run.map(entry => entry.line), block: { type: 'metrics', items: run.map(entry => entry.item) } };
    if (run.length > max) start += run.length - 1;
  }
  return null;
}

// Lados de uma comparação (M6): rótulos com a mesma primeira ou última palavra
// ("Loja atual" / "Loja nova", "Plano A" / "Plano B") ou pares de tempo.
const CONTRAST_PAIRS = [['antes', 'depois'], ['hoje', 'amanha'], ['hoje', 'depois'], ['sem', 'com'], ['com', 'sem']];
const labelWords = label => plain(label).split(/\s+/u).filter(Boolean);
function parallelLabels(labels) {
  const parts = labels.map(labelWords);
  if (parts.some(list => !list.length)) return false;
  const same = pick => new Set(parts.map(pick)).size === 1 && new Set(labels.map(plain)).size === labels.length;
  if (same(list => list[0]) || same(list => list.at(-1))) return true;
  return labels.length === 2 && CONTRAST_PAIRS.some(([a, b]) => parts[0][0] === a && parts[1][0] === b);
}

/**
 * Comparação "Rótulo: valor" (reteste 04/12, M6): 2 a 4 linhas seguidas com
 * rótulos paralelos ("Loja atual: …" / "Loja nova: …") que não cabem no
 * quadro de números (valor sem número ou acima de 48 caracteres) viram
 * tabela de colunas: o rótulo de cada linha é o cabeçalho e o valor, a célula
 * abaixo dele. As palavras são as do roteiro; só os dois-pontos saem.
 * Rótulo que termina em número ("Tela 1:", "Tela 2:") é item de lista.
 */
function comparisonAt(entries) {
  const pairOf = (entry) => {
    if (entry.field !== 'rest' || entry.number || !entry.text) return null;
    const match = entry.text.replace(BULLET_RE, '').match(PAIR_RE);
    if (!match) return null;
    const [label, value] = [match[1].trim(), match[2].trim()];
    if (wordCount(label) > 6 || /\d$/u.test(label) || charCount(value) > 240) return null;
    return { line: entry.line, label, value };
  };
  // A tabela tem de 2 a 4 colunas (cabeçalhos).
  for (let start = 0; start < entries.length; start += 1) {
    const run = [];
    for (let i = start; i < entries.length && pairOf(entries[i]); i += 1) run.push(pairOf(entries[i]));
    if (run.length >= 2 && run.length <= 4 && parallelLabels(run.map(item => item.label))) {
      return { lines: run.map(item => item.line), block: { type: 'comparison', headers: run.map(item => item.label), rows: [run.map(item => item.value)] } };
    }
    if (run.length > 1) start += run.length - 1;
  }
  return null;
}

// Tabela em markdown (defeitos 09/12, item 5): "| A | B |", a linha
// "|---|---|" e as linhas de dados. Os "|" das pontas são opcionais.
const tableCells = (text) => {
  const line = String(text || '').trim();
  if (!line.includes('|')) return null;
  const cells = line.replace(/^\|/u, '').replace(/\|$/u, '').split('|').map(cell => cell.trim());
  return cells.length >= 2 ? cells : null;
};
const isTableSeparator = cells => !!cells && cells.every(cell => /^:?-{1,}:?$/u.test(cell));

/** Tabelas em markdown do bloco: linhas, cabeçalho e linhas de dados (sem conferir o tamanho). */
function markdownTables(entries) {
  const tables = [];
  for (let i = 0; i + 1 < entries.length; i += 1) {
    const head = entries[i];
    const headers = head.field === 'rest' ? tableCells(head.text) : null;
    const separator = entries[i + 1].field === 'rest' ? tableCells(entries[i + 1].text) : null;
    if (!headers || isTableSeparator(headers) || !isTableSeparator(separator) || separator.length !== headers.length) continue;
    const rows = [];
    const used = [head.line, entries[i + 1].line];
    let j = i + 2;
    for (; j < entries.length; j += 1) {
      const cells = entries[j].field === 'rest' ? tableCells(entries[j].text) : null;
      if (!cells || isTableSeparator(cells)) break;
      rows.push(cells);
      used.push(entries[j].line);
    }
    tables.push({ lines: used, separator: entries[i + 1].line, headers, rows });
    i = j - 1;
  }
  return tables;
}

/** A tabela cabe no quadro: 2 a 6 colunas, 1 a 5 linhas, linhas com o mesmo número de células. */
const tableFits = table => table.headers.length >= COMPARISON_MIN_COLUMNS && table.headers.length <= COMPARISON_MAX_COLUMNS
  && table.rows.length >= PRESENTATION_BLOCK_CAPACITY.comparison.min && table.rows.length <= PRESENTATION_BLOCK_CAPACITY.comparison.max
  && table.rows.every(row => row.length === table.headers.length && row.every(Boolean)) && table.headers.every(Boolean);

function tableAt(entries) {
  const table = markdownTables(entries).find(tableFits);
  return table ? { lines: table.lines, block: { type: 'comparison', headers: table.headers, rows: table.rows } } : null;
}

/** O bloco tem tabela em markdown (que vira quadro ou não). */
export function ownScriptHasMarkdownTable(blockText) {
  return markdownTables(blockEntries(blockText)).length > 0;
}

function quoteAt(entries) {
  const filled = entries.filter(entry => entry.field === 'rest' && entry.text);
  for (const entry of filled) {
    const inline = entry.text.match(INLINE_QUOTE_RE);
    if (inline && charCount(inline[2]) <= AUTHOR_MAX && charCount(inline[1]) <= QUOTE_MAX + 2) {
      return { lines: [entry.line], block: { type: 'quote', text: inline[1].trim(), author: inline[2].trim() } };
    }
  }
  // Autor na última linha preenchida; a citação é a linha (ou as linhas entre aspas) antes dele.
  const last = filled.at(-1);
  const index = filled.length - 1;
  if (!last || index < 1 || last.number) return null;
  const before = filled[index - 1];
  if (before.number || before.bullet) return null;
  // A citação entre aspas pode ocupar várias linhas: da que abre até a que fecha.
  let from = index - 1;
  if (/["”»]$/u.test(before.text) && !/^["“«]/u.test(before.text)) {
    while (from > 0 && !/^["“«]/u.test(filled[from].text)) from -= 1;
  }
  const quoteLines = filled.slice(from, index);
  const text = quoteLines.map(entry => entry.text).join(' ');
  const quoted = QUOTED_RE.test(text);
  const author = (last.text.match(DASH_AUTHOR_RE) || (quoted ? last.text.match(HYPHEN_AUTHOR_RE) : null))?.[1]
    // Sem travessão: "Ana Souza, cliente" logo depois de uma frase entre aspas.
    || (quoted && !/[.!?…]$/u.test(last.text) && wordCount(last.text) <= 10 && !last.bullet ? last.text : null);
  if (!author || charCount(author) > AUTHOR_MAX || charCount(text) > QUOTE_MAX + 2) return null;
  if (!quoted && quoteLines.length > 1) return null;
  return { lines: [...quoteLines.map(entry => entry.line), last.line], block: { type: 'quote', text, author: author.trim() } };
}

/**
 * Estrutura do bloco que vira quadro (teste real 03/12): lista numerada de 2
 * a 5 itens vira etapas (steps); 2 a 4 linhas "Rótulo: valor" com número viram
 * quadro de números (metrics); frase com autoria ("— Ana", "Ana, cliente"
 * depois de aspas) vira citação (quote). As palavras são as do roteiro; só o
 * número do item, os dois-pontos e o travessão saem. O primeiro que aparece no
 * bloco vale (o slide tem um quadro só). `null` sem estrutura.
 */
export function ownScriptBlockStructure(blockText) {
  const entries = blockEntries(blockText);
  // Na mesma linha, o quadro de números vale antes da comparação (ordem estável).
  const found = [tableAt(entries), stepsAt(entries), metricsAt(entries), quoteAt(entries), comparisonAt(entries)].filter(Boolean);
  if (!found.length) return null;
  found.sort((a, b) => a.lines[0] - b.lines[0]);
  const [chosen] = found;
  const normalized = normalizePresentationBlocks([chosen.block]);
  return normalized.length ? { lines: chosen.lines, block: normalized[0] } : null;
}

// Itens paralelos (reteste 04/12, M11): "Encontro 1 …", "Encontro 2 …" — a
// mesma palavra seguida de números em sequência — ou linhas de lista ("1.",
// "-", "•") seguidas. "Tela 1: …" também é série; ela só não abre quadro.
const SERIES_RE = /^(\p{L}+)\s+(\d{1,2})(?=[\s:.)–—-])/u;
const seriesKey = text => {
  const match = String(text || '').match(SERIES_RE);
  return match ? { word: match[1].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), number: Number(match[2]) } : null;
};

/**
 * Sequências de itens paralelos do texto, em índices de linha (só linhas
 * preenchidas, sem rótulo de campo). Duas a oito linhas seguidas: lista com
 * marcador, numeração 1, 2, 3… ou "Palavra 1", "Palavra 2"… com a mesma
 * palavra e números em sequência.
 */
export function ownScriptParallelRuns(text) {
  const entries = blockEntries(text).filter(entry => entry.text);
  const runs = [];
  let run = [];
  const close = () => { if (run.length >= 2 && run.length <= 8) runs.push(run.map(entry => entry.line)); run = []; };
  const continues = (prev, entry) => {
    if (entry.line !== prev.line + 1 || entry.field !== 'rest' || prev.field !== 'rest') return false;
    if (prev.bullet && entry.bullet) return true;
    if (prev.number && entry.number) return entry.number === prev.number + 1;
    const [a, b] = [seriesKey(prev.text), seriesKey(entry.text)];
    return !!a && !!b && a.word === b.word && b.number === a.number + 1;
  };
  for (const entry of entries) {
    if (run.length && continues(run.at(-1), entry)) { run.push(entry); continue; }
    close();
    run = [entry];
  }
  close();
  return runs;
}

/**
 * Itens paralelos no mesmo nível (M11): o título não leva só uma parte dos
 * itens de uma sequência ("Encontro 1" no título e "Encontro 2 a 4" no
 * apoio). Título com todos os itens, ou com nenhum, vale.
 */
export function ownScriptKeepsLevels(slide, blockText) {
  const title = words(slide?.title);
  if (!title.length) return true;
  const all = lines(blockText);
  const inTitle = (line) => {
    const target = words(unmark(all[line].match(FIELD_RE)?.[2] ?? all[line]));
    if (!target.length) return false;
    for (let start = 0; start + target.length <= title.length; start += 1) {
      if (target.every((word, k) => title[start + k] === word)) return true;
    }
    return false;
  };
  return ownScriptParallelRuns(blockText).every((run) => {
    const count = run.filter(inTitle).length;
    return count === 0 || count === run.length;
  });
}

/**
 * O quadro que a redação montou deixa de fora itens que o bloco tem (M8): o
 * código acha um quadro do mesmo tipo com mais itens (ex.: 4 números no quadro
 * e "1º lugar no bairro…" solto no apoio), ou a redação não montou quadro.
 */
export function ownScriptBlockMissesItems(slide, blockText) {
  const found = ownScriptBlockStructure(blockText);
  if (!found) return false;
  const made = (Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : [])[0];
  if (!made) return true;
  const count = block => (Array.isArray(block?.items) ? block.items.length : Array.isArray(block?.rows) ? block.rows.length : 0);
  return made.type === found.block.type && count(made) < count(found.block);
}

/**
 * Título dentro do limite sem quebrar frase: a linha inteira; senão a
 * primeira frase (o resto da linha abre o apoio); frase até 1,5× o limite fica
 * inteira no título (a letra do título reduz); mais longa, a linha vai para o
 * apoio e o título fica vazio.
 */
function fitTitleLine(text, max) {
  if (!(max > 0) || charCount(text) <= max) return { title: text, rest: '' };
  const [first, ...more] = splitSentences(text);
  if (first && charCount(first) <= max * 1.5) return { title: first, rest: more.join(' ') };
  return { title: '', rest: text };
}

/**
 * Slide montado em código com o texto inteiro do bloco: título (rótulo ou
 * primeira linha), apoio até o limite e o resto nas notas. Com
 * `{ blocks: true }` (apresentação com quadros), lista numerada, "Rótulo:
 * valor" e citação com autoria viram quadro. O corte é sempre em linha, item
 * ou frase inteira. Nenhuma palavra é criada nem perdida.
 */
export function composeOwnScriptSlide(blockText, limits = {}, { blocks = false } = {}) {
  const structure = blocks ? ownScriptBlockStructure(blockText) : null;
  const skip = new Set(structure?.lines || []);
  // Na ordem do bloco: o título é o campo "Título:" ou a primeira linha sem
  // rótulo; o resto segue como apoio, sem reordenar.
  // Tabela em markdown fora do quadro (grande demais, ou sem quadros): sem
  // "|" na página e sem a linha "|---|"; as células seguem na ordem.
  const wide = new Map();
  for (const table of markdownTables(blockEntries(blockText))) {
    if (table.lines.some(line => skip.has(line))) continue;
    skip.add(table.separator);
    const rows = [table.headers, ...table.rows];
    table.lines.filter(line => line !== table.separator).forEach((line, k) => wide.set(line, rows[k].filter(Boolean).join(' · ')));
  }
  const entries = blockEntries(blockText)
    .filter(entry => !skip.has(entry.line) && entry.text)
    .map(entry => (wide.has(entry.line) ? { ...entry, text: wide.get(entry.line) } : entry))
    .map(entry => (entry.field === 'rest' ? { ...entry, text: unbullet(entry.text) } : entry));
  // Linha que abre uma sequência de itens paralelos não vira título sozinha
  // (M11): sem "Título:" nem linha antes da lista, o título fica vazio e os
  // itens seguem juntos no apoio.
  const inRun = new Set(ownScriptParallelRuns(blockText).flat());
  const firstRest = entries.find(entry => entry.field === 'rest');
  const titled = entries.find(entry => entry.field === 'title') || (firstRest && !inRun.has(firstRest.line) ? firstRest : null);
  const { title, rest: titleRest } = titled ? fitTitleLine(titled.text, limits.title?.maxChars) : { title: '', rest: '' };
  const support = entries.filter(entry => entry !== titled).map(entry => entry.text);
  if (titleRest) support.unshift(titleRest);
  // Com quadro, a página é a de dados: o apoio tem a caixa curta do contrato (180 caracteres, 3 linhas).
  const subtitleLimits = structure
    ? { maxChars: Math.min(limits.subtitle?.maxChars || 180, 180), maxLines: Math.min(limits.subtitle?.maxLines || 3, 3) }
    : { maxChars: limits.subtitle?.maxChars, maxLines: limits.subtitle?.maxLines };
  const [subtitle, notes] = fitUnits(support.join('\n'), subtitleLimits);
  return { title, subtitle, bodyAfterImage: '', eyebrow: '', presentationBlocks: structure ? [structure.block] : [], speakerNotes: notes };
}

/** Unidades do bloco (linha, item ou frase), sem rótulos de campo e sem o número do item. */
function blockUnits(blockText) {
  const units = [];
  for (const entry of blockEntries(blockText)) {
    if (!entry.text) continue;
    if (entry.field === 'title') { units.push({ words: words(entry.text) }); continue; }
    if (entry.field === 'rest' && (entry.number || entry.bullet)) {
      for (const item of textUnits(entry.text).map(unit => unit.text)) {
        const marker = item.match(NUMBER_MARKER_RE)?.[1];
        units.push({ words: words(item.replace(LIST_MARKER_RE, '')), marker: marker ? String(Number(marker)) : null });
      }
      continue;
    }
    for (const sentence of splitSentences(entry.text)) units.push({ words: words(sentence) });
  }
  return units.filter(unit => unit.words.length);
}

/** O texto do campo é uma sequência de unidades inteiras do bloco (número do item opcional). */
function wholeUnits(fieldText, units) {
  const seq = words(fieldText);
  let at = 0;
  while (at < seq.length) {
    let step = 0;
    for (const unit of units) {
      for (const offset of unit.marker ? [1, 0] : [0]) {
        if (offset && seq[at] !== unit.marker) continue;
        if (unit.words.every((word, k) => seq[at + offset + k] === word)) step = Math.max(step, offset + unit.words.length);
      }
    }
    if (!step) return false;
    at += step;
  }
  return true;
}

/**
 * Título, apoio e corpo trazem só linhas, itens e frases inteiras do bloco:
 * nenhum campo começa ou termina no meio de uma frase e nenhum número de item
 * fica sem o texto dele (teste real 03/12). Quadros e notas ficam de fora.
 */
export function ownScriptKeepsUnits(slide, blockText) {
  const units = blockUnits(blockText);
  return ['title', 'subtitle', 'bodyAfterImage'].every(field => wholeUnits(slide?.[field], units));
}

/** Corta apoio e corpo em unidades inteiras; o que não cabe vai para as notas. */
export function fitOwnScriptSlide(slide, limits = {}) {
  const out = { ...slide };
  const moved = [];
  for (const field of ['subtitle', 'bodyAfterImage']) {
    const own = limits?.[field] || (field === 'bodyAfterImage' ? limits?.body : null);
    const text = String(out[field] || '').trim();
    if (!text || !own) continue;
    const [kept, rest] = fitUnits(text, { maxChars: own.maxChars, maxLines: own.maxLines });
    if (!rest) continue;
    out[field] = kept;
    moved.push(rest);
  }
  if (moved.length) out.speakerNotes = [...moved, String(out.speakerNotes || '').trim()].filter(Boolean).join('\n');
  return out;
}

/**
 * Sequência de leitura do texto visível; métricas na ordem do roteiro: rótulo
 * e valor ("Margem: 18%") ou, quando a linha começa pelo número ("1º lugar no
 * bairro", M8), valor e rótulo.
 */
function visibleSequence(slide, blockText = '') {
  const own = lines(blockText).map(line => words(line));
  const startsWith = target => own.some(line => target.length && target.every((word, k) => line[k] === word));
  const metricWords = (item) => {
    const valueFirst = startsWith([...words(item?.value), ...words(item?.label)]);
    return valueFirst ? [item?.value, item?.label, item?.detail] : [item?.label, item?.value, item?.detail];
  };
  // Comparação de uma linha só (M6): cada cabeçalho seguido da célula dele,
  // como "Loja atual: 40 lugares…" no roteiro.
  const columns = block => block.headers.flatMap((header, col) => [header, ...block.rows.map(row => row[col])]);
  // Tabela em markdown (item 5): a leitura é por linha, como no roteiro.
  const rowWise = ownScriptHasMarkdownTable(blockText);
  const blockWords = (Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : []).flatMap(block => (block?.type === 'metrics'
    ? (block.items || []).flatMap(metricWords)
    : block?.type === 'comparison' && !rowWise && Array.isArray(block.headers) && Array.isArray(block.rows) && block.rows.length === 1 ? columns(block)
      : presentationBlockStrings(block)));
  return [slide?.title, slide?.subtitle, slide?.bodyAfterImage, ...blockWords]
    .filter(value => typeof value === 'string').flatMap(value => words(value));
}

/**
 * Notas do roteiro próprio: as unidades do bloco que não aparecem inteiras no
 * slide, na ordem do bloco, com os separadores originais. Uma unidade conta
 * como visível só quando suas palavras aparecem em sequência no slide; na
 * dúvida ela vai para as notas (pode repetir; nunca some).
 */
export function ownScriptHiddenText(slide, blockText) {
  return hiddenUnits(slide, blockText).text;
}

function hiddenUnits(slide, blockText) {
  const visible = visibleSequence(slide, blockText);
  const used = new Array(visible.length).fill(false);
  const visibleAt = (target) => {
    for (let start = 0; start + target.length <= visible.length; start += 1) {
      if (target.every((word, k) => !used[start + k] && visible[start + k] === word)) {
        target.forEach((_, k) => { used[start + k] = true; });
        return true;
      }
    }
    return false;
  };
  const hidden = [];
  let lastLine = -1;
  let lastVisibleLine = -1;
  let joiner = '\n';
  for (const entry of blockEntries(blockText)) {
    if (!entry.text) continue;
    const pieces = entry.field === 'title' ? [entry.text] : textUnits(entry.text).map(unit => unit.text);
    for (const piece of pieces) {
      const target = words(piece.replace(LIST_MARKER_RE, ''));
      if (!target.length) continue;
      if (visibleAt(target)) { lastVisibleLine = entry.line; continue; }
      // Frase que continua a linha do slide volta com espaço; linha nova, com quebra.
      if (!hidden.length) joiner = entry.line === lastVisibleLine ? ' ' : '\n';
      const text = entry.field === 'rest' ? unbullet(piece) : piece;
      hidden.push(`${hidden.length ? (entry.line === lastLine ? ' ' : '\n') : ''}${text}`);
      lastLine = entry.line;
    }
  }
  return { text: hidden.join(''), joiner };
}

/**
 * Fecho do slide do roteiro próprio: as notas passam a ser exatamente o texto
 * do bloco que não está no slide, e o registro `notesFromSlide` guarda esse
 * texto para o botão "Trazer de volta para o slide".
 */
export function withOwnScriptNotes(slide, blockText, ownNotes = '') {
  const { text: notes, joiner } = hiddenUnits(slide, blockText);
  // Notas escritas pela pessoa ("Notas:", item 9) vêm depois e não voltam
  // para o slide pelo botão "Trazer de volta".
  const written = String(ownNotes || '').trim();
  return { ...slide, speakerNotes: [notes, written].filter(Boolean).join('\n\n'), notesFromSlide: notes ? [{ field: 'subtitle', text: notes, joiner }] : [] };
}

/**
 * Roteiro colado em "Sobre o que vamos criar?" (defeitos 09/12, item 7): o
 * campo corta em `topicLimit` caracteres e o roteiro era reconhecido pela
 * metade. Texto acima do limite com 2 blocos ou mais vai inteiro para o
 * Texto de apoio (depois do que já estava lá); o tema fica vazio.
 */
export function ownScriptTopicPaste(raw, content = '', { topicLimit, contentLimit = Infinity } = {}) {
  const text = String(raw || '');
  if (!(text.length > topicLimit) || !ownScriptFromText({ content: text })) return { moved: false };
  const joined = [String(content || '').trim(), text].filter(part => part.trim()).join('\n\n');
  return { moved: true, topic: '', content: joined.slice(0, contentLimit), truncated: joined.length > contentLimit };
}

const blockList = (script, positions) => (script?.blocks || [])
  .filter(item => !positions || positions.includes(item.number))
  .map(item => `BLOCO ${item.number}\n${item.text}`).join('\n\n');

/** Trecho do pedido do roteiro: as posições são os blocos da pessoa, na ordem. */
export function buildOwnScriptPlanBlock(script) {
  return `ROTEIRO ENTREGUE PELA PESSOA — PRIORIDADE MÁXIMA:
A pessoa já escreveu a apresentação. A posição N corresponde somente ao BLOCO N abaixo, na mesma ordem. Não funda, reordene, divida, omita nem crie posições.
- question e keyMessage resumem o BLOCO N, sem acrescentar ideia.
- evidence: devolva [] e, em cada posição, evidenceIds []; o Moont monta a evidência a partir dos próprios blocos.
- Não siga etapas de caminho narrativo: a sequência é a dos blocos.
- No modo livre, design.items é o número de linhas de lista do BLOCO N (0 sem lista). Esta regra prevalece sobre a orientação de agrupar ou dividir itens.
- No modo livre, design.block segue a forma do BLOCO N: lista numerada de 2 a 5 itens é steps; 2 a 5 linhas "Rótulo: valor" com números são metrics (a linha que começa pelo número, como "1º lugar no bairro", entra no mesmo quadro; ano sozinho, como "2025 foi…", não); 2 a 4 linhas "Rótulo: valor" que comparam lados paralelos ("Loja atual" e "Loja nova") e não são números são comparison; tabela em markdown (linha de cabeçalho, linha |---| e linhas de dados) é comparison; frase com autoria ("— Nome" ou "Nome, cargo" em linha própria) é quote.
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
- Lista numerada de 2 a 5 itens vira presentationBlocks steps, um item por linha, sem o número. Linhas "Rótulo: valor" com números (2 a 5) viram metrics, com label e value tirados da linha; a linha que começa pelo número e não tem dois-pontos ("1º lugar no bairro") entra no mesmo quadro, com o número em value e o resto em label. Nenhuma linha dessas fica fora do quadro. Duas a quatro linhas "Rótulo: valor" que comparam lados paralelos ("Loja atual: …" e "Loja nova: …") e não cabem como números viram comparison: headers são os rótulos e uma linha (rows) com os valores, com as mesmas palavras. Tabela em markdown (linha de cabeçalho com "|", linha |---| e linhas de dados) vira comparison: headers são as células do cabeçalho e cada linha de dados é uma linha de rows, sem "|" e sem a linha |---|; nada da tabela fica no título, no apoio ou em speakerNotes. Frase com autoria ("— Nome" ou "Nome, cargo" em linha própria) vira quote, com text e author tirados do bloco.
- Título e apoio se dividem só em linha ou frase inteira. Nunca quebre uma frase ou um item no meio, e o número de um item nunca fica separado do texto dele.
- Os limites da posição já contam com a letra no menor tamanho legível. Use todo o espaço do slide antes de mandar texto para speakerNotes.
- O que ainda não couber vai inteiro (linhas, itens ou frases completas) para speakerNotes, que aceita até 6000 caracteres e pode repetir trechos do bloco.
- eyebrow: de 1 a 3 palavras tiradas do próprio bloco, em caixa alta, ou "".
<blocos_desta_chamada>
${blockList(script, positions)}
</blocos_desta_chamada>`;
}

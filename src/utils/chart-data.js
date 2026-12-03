/**
 * Gráficos nativos (docs/superpowers/specs/2026-12-01-graficos-nativos-design.md):
 * o gráfico é uma forma de desenhar a tabela (bloco comparison com `chart`).
 * Este módulo lê as células e decide se há gráfico. Na dúvida, tabela: célula
 * que não converte, unidade misturada, valor negativo ou separador ambíguo
 * devolvem `ok: false` e o quadro inteiro desenha a tabela. Funções puras.
 */
import { PRESENTATION_BLOCK_CAPACITY, PRESENTATION_CHART_KINDS } from './presentation-quality.js';

export const CHART_KINDS = PRESENTATION_CHART_KINDS;
export const CHART_LIMITS = Object.freeze({ minRows: 2, maxRows: PRESENTATION_BLOCK_CAPACITY.comparison.max, maxSeries: 3, lineMinRows: 3 });

const CURRENCY_RE = /^(R\$|US\$|\$|€|£)\s*/u;
const PREPOSITIONS = new Set(['de', 'do', 'da', 'por', 'em', 'a', 'ao', 'per', 'of', 'a', 'al', 'del', 'por']);
const englishLang = lang => /^en\b/i.test(String(lang || ''));
const romanceLang = lang => /^(pt|es)\b/i.test(String(lang || 'pt'));

/** Multiplicadores, o mais longo primeiro. `ci`: sem diferença de maiúsculas. */
function multipliers(lang) {
  const list = [
    { word: 'milhões', value: 1e6, ci: true }, { word: 'milhoes', value: 1e6, ci: true },
    { word: 'bilhões', value: 1e9, ci: true }, { word: 'bilhoes', value: 1e9, ci: true },
    { word: 'milhão', value: 1e6, ci: true }, { word: 'milhao', value: 1e6, ci: true },
    { word: 'bilhão', value: 1e9, ci: true }, { word: 'bilhao', value: 1e9, ci: true },
    { word: 'mil', value: 1e3, ci: true }, { word: 'bi', value: 1e9, ci: true },
    ...(romanceLang(lang) ? [{ word: 'mi', value: 1e6, ci: true }] : []),
    { word: 'MM', value: 1e6 }, { word: 'k', value: 1e3 }, { word: 'K', value: 1e3 },
    // "M" sozinho em português pode ser mil ou milhão: só vale em inglês.
    ...(englishLang(lang) ? [{ word: 'M', value: 1e6 }, { word: 'B', value: 1e9 }] : []),
  ];
  return list;
}

/** Número com separadores pela regra do plano; `null` quando ambíguo ou fora do padrão. */
function parseDigits(raw, decimal) {
  if (!/^\d[\d.,]*$/.test(raw) || /[.,]$/.test(raw)) return null;
  const hasComma = raw.includes(','), hasDot = raw.includes('.');
  const grouped = (text, sep) => {
    const parts = text.split(sep);
    // Milhar exige o primeiro grupo de 1 a 3 dígitos sem zero à esquerda: "0.875" nunca é 875.
    return /^[1-9]\d{0,2}$/.test(parts[0]) && parts.slice(1).every(part => /^\d{3}$/.test(part)) ? parts.join('') : null;
  };
  if (hasComma && hasDot) {
    const dec = raw.lastIndexOf(',') > raw.lastIndexOf('.') ? ',' : '.';
    const other = dec === ',' ? '.' : ',';
    const [intPart, fraction, extra] = raw.split(dec);
    if (extra !== undefined || !/^\d+$/.test(fraction)) return null;
    const digits = grouped(intPart, other);
    return digits === null ? null : Number(`${digits}.${fraction}`);
  }
  const sep = hasComma ? ',' : hasDot ? '.' : '';
  if (!sep) return Number(raw);
  const count = raw.split(sep).length - 1;
  if (count > 1) { const digits = grouped(raw, sep); return digits === null ? null : Number(digits); }
  const [intPart, fraction] = raw.split(sep);
  if (/^\d{1,2}$/.test(fraction)) return Number(`${intPart}.${fraction}`);
  // "0.875" só pode ser decimal: vale quando o separador é o decimal da coluna.
  if (/^\d{3}$/.test(fraction) && /^0+$/.test(intPart)) return sep === decimal ? Number(`0.${fraction}`) : null;
  if (/^\d{3}$/.test(fraction) && sep !== decimal && /^[1-9]\d{0,2}$/.test(intPart)) return Number(`${intPart}${fraction}`);
  return null;
}

/**
 * Lê uma célula inteira: moeda opcional, sinal, número, multiplicador e
 * sufixo (`%`, `x`, `pp` ou até 2 palavras; 3 com preposição no meio).
 * Qualquer sobra devolve `null`.
 */
export function parseChartNumber(text, { decimal = ',', lang = 'pt-BR' } = {}) {
  let s = String(text ?? '').replace(/[  ]/g, ' ').trim();
  if (!s) return null;
  let negative = false;
  const wrapped = s.match(/^\((.+)\)$/u);
  if (wrapped) { negative = true; s = wrapped[1].trim(); }
  const currency = s.match(CURRENCY_RE);
  if (currency) s = s.slice(currency[0].length);
  if (/^[-−]/u.test(s)) { if (negative) return null; negative = true; s = s.slice(1).trimStart(); }
  const number = s.match(/^\d[\d.,]*/u);
  if (!number) return null;
  const base = parseDigits(number[0], decimal);
  if (base === null || !Number.isFinite(base)) return null;
  let rest = s.slice(number[0].length).trim();
  let factor = 1;
  for (const { word, value, ci } of multipliers(lang)) {
    const head = rest.slice(0, word.length);
    const matches = ci ? head.toLowerCase() === word : head === word;
    const after = rest.slice(word.length);
    if (matches && (!after || /^\s/u.test(after))) { factor = value; rest = after.trim(); break; }
  }
  let suffix = '';
  if (rest) {
    if (rest === '%' || /^[xX]$/.test(rest) || rest === 'pp') suffix = rest.toLowerCase();
    else {
      const parts = rest.split(/\s+/u);
      const word = part => /^\p{L}{2,}$/u.test(part);
      const ok = (parts.length <= 2 && parts.every(word))
        || (parts.length === 3 && word(parts[0]) && PREPOSITIONS.has(parts[1].toLowerCase()) && word(parts[2]));
      if (!ok) return null;
      suffix = parts.join(' ').toLowerCase();
    }
  }
  const value = base * factor * (negative ? -1 : 1);
  return { value: Object.is(value, -0) ? 0 : value, unit: currency ? currency[1] : suffix };
}

/** Separador decimal da coluna pelos votos das células; `null` quando os votos brigam. */
export function chartDecimalMark(cells, lang = 'pt-BR') {
  const votes = new Set();
  for (const cell of cells || []) {
    const token = String(cell ?? '').match(/\d[\d.,]*\d|\d/u)?.[0] || '';
    const hasComma = token.includes(','), hasDot = token.includes('.');
    if (hasComma && hasDot) { votes.add(token.lastIndexOf(',') > token.lastIndexOf('.') ? ',' : '.'); continue; }
    const sep = hasComma ? ',' : hasDot ? '.' : '';
    if (!sep) continue;
    const parts = token.split(sep);
    if (parts.length > 2) { if (parts.slice(1).every(part => /^\d{3}$/.test(part))) votes.add(sep === ',' ? '.' : ','); continue; }
    if (/^\d{1,2}$/.test(parts[1]) || /^0+$/.test(parts[0])) votes.add(sep);
  }
  if (votes.size > 1) return null;
  if (votes.size === 1) return [...votes][0];
  return englishLang(lang) ? '.' : ',';
}

const isComparison = block => block?.type === 'comparison' && Array.isArray(block.headers) && Array.isArray(block.rows);

/** Modelo do gráfico a partir da tabela, ou `{ ok: false, reason }` para desenhar a tabela. */
export function chartModel(block, { lang = 'pt-BR' } = {}) {
  const fail = reason => ({ ok: false, reason });
  if (!isComparison(block)) return fail('not_table');
  if (block.variant === 'pairs') return fail('pairs');
  if (!CHART_KINDS.includes(block.chart)) return fail('no_chart');
  const { rows, headers } = block;
  if (rows.length < CHART_LIMITS.minRows || rows.length > CHART_LIMITS.maxRows) return fail('rows');
  const seriesCount = headers.length - 1;
  if (seriesCount < 1 || seriesCount > CHART_LIMITS.maxSeries) return fail('series');
  const columns = Array.from({ length: seriesCount }, (_, s) => rows.map(row => String(row?.[s + 1] ?? '')));
  const readable = cell => parseChartNumber(cell, { decimal: ',', lang }) || parseChartNumber(cell, { decimal: '.', lang });
  if (columns.some(cells => cells.some(cell => !readable(cell)))) return fail('not_numeric');
  const decimal = chartDecimalMark(columns.flat(), lang);
  if (!decimal) return fail('ambiguous');
  const parsed = columns.map(cells => cells.map(cell => parseChartNumber(cell, { decimal, lang })));
  if (parsed.some(cells => cells.some(cell => !cell))) return fail('ambiguous');
  if (parsed.some(cells => new Set(cells.map(cell => cell.unit)).size > 1)) return fail('mixed_unit');
  if (parsed.some(cells => cells.some(cell => cell.value < 0))) return fail('negative');
  if (parsed.every(cells => cells.every(cell => cell.value === 0))) return fail('zero_total');
  const series = parsed.map((cells, s) => ({ name: String(headers[s + 1] ?? ''), unit: cells[0].unit, values: cells.map(cell => cell.value), labels: columns[s] }));
  let kind = block.chart;
  if (kind === 'line' && rows.length < CHART_LIMITS.lineMinRows) kind = 'bar';
  if (kind === 'donut' && series.length > 1) kind = 'bar';
  if (kind === 'donut' && series[0].unit === '%') {
    const sum = series[0].values.reduce((total, value) => total + value, 0);
    if (sum < 99 || sum > 101) kind = 'bar';
  }
  const units = [...new Set(series.map(item => item.unit))];
  const groups = units.map(unit => series.flatMap((item, index) => (item.unit === unit ? [index] : [])));
  return { ok: true, kind, categories: rows.map(row => String(row?.[0] ?? '')), series, groups };
}

const REASONS = Object.freeze({
  not_table: 'Este quadro não vira gráfico.',
  pairs: 'Este quadro não vira gráfico.',
  no_chart: 'Este quadro não vira gráfico.',
  rows: 'O gráfico precisa de 2 a 5 linhas.',
  series: 'O gráfico aceita até 3 colunas de valores.',
  not_numeric: 'Todas as células de valor precisam ser números.',
  ambiguous: 'Todas as células de valor precisam ser números.',
  mixed_unit: 'Cada coluna precisa ter uma unidade só.',
  negative: 'Valores negativos ficam melhor na tabela.',
  zero_total: 'O gráfico precisa de algum valor acima de zero.',
});

/** Estado de cada opção do controle de alternar (tabela, barras, linha, rosca). */
export function chartOptionState(block, kind, { lang = 'pt-BR' } = {}) {
  if (kind === 'table') return { enabled: true, reason: '' };
  const model = chartModel({ ...block, chart: kind }, { lang });
  if (!model.ok) return { enabled: false, reason: REASONS[model.reason] || REASONS.not_table };
  if (model.kind === kind) return { enabled: true, reason: '' };
  const reason = kind === 'line' ? 'A linha precisa de 3 pontos ou mais.'
    : model.series.length > 1 ? 'A rosca mostra uma coluna de valores só.' : 'As partes não somam 100%.';
  return { enabled: false, reason };
}

/** O mesmo quadro com outro formato; as células nunca mudam. */
export function blockWithChart(block, kind) {
  if (kind === 'table') {
    const { chart: _chart, ...rest } = block || {};
    return rest;
  }
  return { ...block, chart: kind };
}

// Categoria que é um período: ano, mês (com ou sem ano), trimestre, semestre,
// "Semana 3", data curta. Só esses formatos fazem linha; o resto é barra.
const MONTHS = '(?:jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)[\\p{L}]*\\.?';
const PERIOD_RE = new RegExp([
  '(?:19|20)\\d{2}',
  `${MONTHS}(?:\\s*(?:de\\s+)?\\/?\\s*(?:19|20)?\\d{2})?`,
  '[1-4]\\s*[ºo°]?\\s*(?:tri|trimestre|sem|semestre)(?:\\s*(?:de\\s+)?\\/?\\s*(?:19|20)?\\d{2})?',
  '[QT][1-4](?:\\s*\\/?\\s*(?:19|20)?\\d{2})?',
  '(?:semana|mês|mes|ano|dia|week|month|year)\\s*\\d{1,4}',
  '\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?',
].map(part => `(?:${part})`).join('|').replace(/^/, '^(?:').replace(/$/, ')$'), 'iu');

const isPeriod = text => PERIOD_RE.test(String(text ?? '').trim());

const NUMBER_TOKEN = /\d+(?:[.,]\d+)*/g;
const digitsOnly = value => value.replace(/[.,]/g, '');

/** Cada número das colunas de valor aparece no material (com ou sem separador de milhar). */
export function tableNumbersInSource(block, source) {
  const text = String(source || '');
  if (!text.trim() || !isComparison(block)) return false;
  const tokens = new Set(text.match(NUMBER_TOKEN) || []);
  // Milhar separado por espaço ("1 500") só quando cada grupo depois do
  // primeiro tem 3 dígitos e o primeiro tem até 3: "2024 100" não vira um número.
  const spaced = (text.match(/(?<![\d.,])\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?![\d.,])/g) || []).map(value => value.replace(/\D/g, ''));
  const bare = new Set([...[...tokens].map(digitsOnly), ...spaced]);
  const swap = value => value.replace(/[.,]/g, char => (char === '.' ? ',' : '.'));
  return block.rows.every(row => (Array.isArray(row) ? row.slice(1) : []).every(cell => (String(cell ?? '').match(NUMBER_TOKEN) || [])
    .every(token => tokens.has(token) || tokens.has(swap(token)) || (token.length >= 4 && bare.has(digitsOnly(token))))));
}

/**
 * Gráfico na geração (02/12, pedido do João: "o gráfico sair sozinho"):
 * tabela gerada sem `chart` cujas colunas de valor são todas números legíveis
 * ganha barras, ou linha quando as categorias são 3 ou mais períodos. Só para
 * o que a IA acabou de escrever; projeto salvo e escolha da pessoa não passam
 * aqui. Coluna de anos sem unidade (1900–2100) é dado, não medida: fica tabela.
 */
export function generatedTableChart(block, { lang = 'pt-BR', source } = {}) {
  if (!isComparison(block) || block.variant === 'pairs' || CHART_KINDS.includes(block.chart)) return null;
  // Reteste 37ef9da (N5): o gráfico dá peso visual ao número. Só vira gráfico
  // a tabela cujos números estão escritos no material; número calculado ou
  // inventado pela IA fica na tabela, onde a conferência de fatos o vê.
  if (source !== undefined && !tableNumbersInSource(block, source)) return null;
  const model = chartModel({ ...block, chart: 'bar' }, { lang });
  if (!model.ok) return null;
  const yearLike = item => !item.unit && item.values.every(value => Number.isInteger(value) && value >= 1900 && value <= 2100);
  if (model.series.some(yearLike)) return null;
  return model.categories.length >= CHART_LIMITS.lineMinRows && model.categories.every(isPeriod) ? 'line' : 'bar';
}

/**
 * Gráfico na geração do carrossel (03/12): a mesma regra da apresentação
 * (`generatedTableChart`) aplicada aos cards que a IA acabou de escrever.
 * Só o card com um quadro único de tabela ganha `chart`; o resto volta como
 * veio (mesmo objeto). `conversions` registra cada troca, como o diagnóstico
 * `blockConversions` da redação da apresentação.
 */
export function withGeneratedTableCharts(slides, { lang = 'pt-BR', source } = {}) {
  const list = Array.isArray(slides) ? slides : [];
  const conversions = [];
  const next = list.map((slide, slideIndex) => {
    const blocks = Array.isArray(slide?.presentationBlocks) ? slide.presentationBlocks : [];
    const chart = blocks.length === 1 ? generatedTableChart(blocks[0], { lang, source }) : null;
    if (!chart) return slide;
    conversions.push({ slideIndex, from: 'comparison', to: 'chart', chart, items: blocks[0].rows.length });
    return { ...slide, presentationBlocks: [{ ...blocks[0], chart }] };
  });
  return { slides: conversions.length ? next : list, conversions };
}

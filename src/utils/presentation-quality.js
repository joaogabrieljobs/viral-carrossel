/** Native evidence is data, never HTML or an image of a table. Invalid input is
 * rejected as a whole instead of losing rows, digits or words silently. */
import { PRESENTATION_ICON_NAMES, isPresentationIcon } from './presentation-icons.js';

const stringValue = (value, max, optional = false) => {
  if (optional && (value == null || value === '')) return '';
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  return clean && clean.length <= max ? clean : null;
};

/** Linhas da personalidade em pares no modo livre (o alvo do ChatGPT tem 7). */
export const COMPARISON_PAIRS_MAX_ROWS = 7;

/**
 * Colunas da tabela (defeitos 09/12, itens 5 e 10): a tabela da pessoa com 5
 * ou 6 colunas (benchmark de empresas) vira quadro; o render usa letra e
 * respiro menores acima de 4 colunas. Os pedidos de geração continuam
 * orientando 2 a 4 colunas.
 */
export const COMPARISON_MIN_COLUMNS = 2;
export const COMPARISON_MAX_COLUMNS = 6;

/**
 * Quadro pela quantidade de itens (01/12): a única tabela de quantos itens
 * (ou linhas, na tabela comum) cada quadro comporta. O normalizador, o
 * diagnóstico, os pedidos de redação e de revisão e o roteiro do Livre leem
 * daqui. O teto dos pares fica em COMPARISON_PAIRS_MAX_ROWS.
 */
export const PRESENTATION_BLOCK_CAPACITY = Object.freeze({
  // Reteste 04/12 (M8): 5 indicadores no mesmo quadro (grade 3 + 2 em paisagem).
  metrics: Object.freeze({ min: 1, max: 5 }),
  steps: Object.freeze({ min: 2, max: 5 }),
  icons: Object.freeze({ min: 2, max: 4 }),
  comparison: Object.freeze({ min: 1, max: 5 }),
});
const CAPACITY = PRESENTATION_BLOCK_CAPACITY;

/**
 * Gráficos nativos (01/12): formatos em que uma tabela numérica pode ser
 * desenhada. O campo `chart` do bloco comparison guarda o pedido; as células
 * não mudam. `chart-data.js` reexporta como CHART_KINDS.
 */
export const PRESENTATION_CHART_KINDS = Object.freeze(['bar', 'line', 'donut']);
/** Maior contagem que o roteiro pode declarar (a dos pares). */
export const PLAN_ITEMS_MAX = COMPARISON_PAIRS_MAX_ROWS;
const range = type => `${CAPACITY[type].min}–${CAPACITY[type].max}`;
const outside = (type, count) => count < CAPACITY[type].min || count > CAPACITY[type].max;

/** Contagem de itens declarada no roteiro: inteiro de 1 a 7, senão 0 (sem lista ou desconhecida). */
export function normalizePlanItems(value) {
  return Number.isInteger(value) && value >= 1 && value <= PLAN_ITEMS_MAX ? value : 0;
}

/** O quadro comporta a contagem? Contagem 0 e quadros sem lista sempre comportam. */
export function blockFitsItems(block, items) {
  if (!items) return true;
  if (block === 'comparison') return items >= CAPACITY.comparison.min && items <= COMPARISON_PAIRS_MAX_ROWS;
  return CAPACITY[block] ? !outside(block, items) : true;
}

const FIT_QUEUE = Object.freeze({ icons: ['steps', 'comparison'], steps: ['comparison'], metrics: ['comparison'] });

/**
 * Troca o quadro que não comporta a contagem. Abaixo do mínimo (um item só não
 * é lista): sem quadro. Acima do máximo: o primeiro da fila que comporta com a
 * capacidade comum (tabela até 5 linhas); só quem já era tabela aceita 6 ou 7,
 * porque pode ser a variante de pares, conhecida só depois da redação.
 */
export function fitBlockToItems(block, items) {
  if (blockFitsItems(block, items)) return { block, changed: false };
  if (items < (CAPACITY[block]?.min ?? 0)) return { block: 'none', changed: true };
  const next = (FIT_QUEUE[block] || []).find(candidate => !outside(candidate, items));
  return { block: next || 'none', changed: true };
}

export function normalizePresentationBlocks(raw) {
  if (!Array.isArray(raw) || raw.length !== 1) return [];
  const block = raw[0];
  if (!block || typeof block !== 'object') return [];
  if (block.type === 'comparison') {
    // Teste 6 (26/11): a personalidade em pares do modo livre ("traço / sem
    // ser…", variant 'pairs', montada pelo código em free-draft.js) aceita
    // até 7 linhas. Qualquer outro quadro continua com o teto de 5.
    const pairs = block.variant === 'pairs';
    const maxRows = pairs ? COMPARISON_PAIRS_MAX_ROWS : CAPACITY.comparison.max;
    if (!Array.isArray(block.headers) || block.headers.length < COMPARISON_MIN_COLUMNS || block.headers.length > COMPARISON_MAX_COLUMNS
      || !Array.isArray(block.rows) || block.rows.length < CAPACITY.comparison.min || block.rows.length > maxRows) return [];
    const headers = block.headers.map((value) => stringValue(value, 80));
    const rows = block.rows.map((row) => Array.isArray(row) && row.length === headers.length
      ? row.map((value) => stringValue(value, 240)) : null);
    if (headers.includes(null) || rows.some((row) => !row || row.includes(null))) return [];
    if (pairs && (headers.length !== 2 || rows.some(row => !/^sem\s/i.test(row[1])))) return [];
    // O gráfico é um pedido de desenho: valor fora da lista cai e o quadro segue como tabela.
    const chart = !pairs && PRESENTATION_CHART_KINDS.includes(block.chart) ? block.chart : null;
    return [{ type: 'comparison', headers, rows, ...(pairs ? { variant: 'pairs' } : {}), ...(chart ? { chart } : {}) }];
  }
  if (block.type === 'metrics') {
    if (!Array.isArray(block.items) || outside('metrics', block.items.length)) return [];
    const items = block.items.map((item) => ({
      label: stringValue(item?.label, 100), value: stringValue(item?.value, 48),
      detail: stringValue(item?.detail, 180, true),
    }));
    return items.some((item) => Object.values(item).includes(null)) ? [] : [{ type: 'metrics', items }];
  }
  if (block.type === 'steps') {
    if (!Array.isArray(block.items) || outside('steps', block.items.length)) return [];
    const items = block.items.map((item) => ({ title: stringValue(item?.title, 100), body: stringValue(item?.body, 260, true) }));
    return items.some((item) => Object.values(item).includes(null)) ? [] : [{ type: 'steps', items }];
  }
  // Modo livre, fase 3: citação, número grande e ícones.
  if (block.type === 'quote') {
    // Só as aspas de fora saem: a citação é desenhada com o próprio sinal.
    const text = stringValue(typeof block.text === 'string' ? block.text.trim().replace(/^["“”«»']+|["“”«»']+$/gu, '') : block.text, QUOTE_MAX);
    const author = stringValue(block.author, 80, true);
    return text === null || author === null ? [] : [{ type: 'quote', text, author }];
  }
  if (block.type === 'bignumber') {
    const value = stringValue(block.value, 16);
    const item = { type: 'bignumber', value: value && /\d/.test(value) ? value : null, label: stringValue(block.label, 90), detail: stringValue(block.detail, 160, true) };
    return Object.values(item).includes(null) ? [] : [item];
  }
  if (block.type === 'icons') {
    if (!Array.isArray(block.items) || outside('icons', block.items.length)) return [];
    const items = block.items.map((item) => ({
      icon: isPresentationIcon(item?.icon) ? item.icon : null, title: stringValue(item?.title, 60), body: stringValue(item?.body, 140, true),
    }));
    return items.some((item) => Object.values(item).includes(null)) ? [] : [{ type: 'icons', items }];
  }
  return [];
}

const QUOTE_MAX = 240;

/**
 * Tamanho da tabela fora do quadro (defeitos 09/12, item 10): "Em tabela" com
 * colunas ou linhas demais era recusado sem motivo. Devolve o que passou
 * ({ kind: 'columns' | 'rows', count, max }) ou null.
 */
export function comparisonSizeProblem(block) {
  if (block?.type !== 'comparison') return null;
  const columns = Array.isArray(block.headers) ? block.headers.length : 0;
  if (columns > COMPARISON_MAX_COLUMNS) return { kind: 'columns', count: columns, max: COMPARISON_MAX_COLUMNS };
  const rows = Array.isArray(block.rows) ? block.rows.length : 0;
  const maxRows = block.variant === 'pairs' ? COMPARISON_PAIRS_MAX_ROWS : CAPACITY.comparison.max;
  if (rows > maxRows) return { kind: 'rows', count: rows, max: maxRows };
  return null;
}

/** Frase curta do problema de tamanho: "a tabela tem 7 colunas, o quadro aceita até 6". */
export function comparisonSizeMessage(problem) {
  if (!problem) return '';
  const unit = problem.kind === 'columns' ? 'colunas' : 'linhas';
  return `a tabela tem ${problem.count} ${unit}, o quadro aceita até ${problem.max}`;
}

const BLOCK_ITEM_LIMITS = Object.freeze({
  metrics: { ...CAPACITY.metrics, text: { label: 100, value: 48, detail: 180 }, optional: ['detail'] },
  steps: { ...CAPACITY.steps, text: { title: 100, body: 260 }, optional: ['body'] },
  icons: { ...CAPACITY.icons, text: { title: 60, body: 140 }, optional: ['body'] },
});

/**
 * ZEUS 1.0 (01/12): o bloco de ícones do slide 4 voltou inválido quatro vezes
 * e a nova tentativa só ouvia "presentation_blocks_invalid". Este diagnóstico
 * diz QUAL regra do contrato caiu (quantidade, ícone fora da lista, texto
 * longo), sem repetir nada do texto gerado. Devolve '' quando o bloco é válido.
 */
export function describePresentationBlockProblem(raw) {
  if (raw == null) return '';
  if (!Array.isArray(raw)) return 'presentationBlocks deve ser um array';
  if (!raw.length || normalizePresentationBlocks(raw).length) return '';
  if (raw.length > 1) return `no máximo 1 bloco por slide (vieram ${raw.length})`;
  const block = raw[0];
  if (!block || typeof block !== 'object') return 'o bloco deve ser um objeto';
  const type = block.type;
  const limits = BLOCK_ITEM_LIMITS[type];
  if (limits) {
    const items = Array.isArray(block.items) ? block.items : null;
    if (!items) return `${type}: items deve ser um array`;
    if (items.length < limits.min || items.length > limits.max) {
      return `${type}: ${limits.min} a ${limits.max} itens (vieram ${items.length}); junte ou corte itens, ou mova o excedente para speakerNotes`;
    }
    for (const [position, item] of items.entries()) {
      if (!item || typeof item !== 'object') return `${type}: items[${position}] deve ser um objeto`;
      if (type === 'icons' && !isPresentationIcon(item.icon)) return `icons: items[${position}].icon fora da lista permitida`;
      for (const [key, max] of Object.entries(limits.text)) {
        const value = item[key];
        const optional = limits.optional.includes(key);
        if (optional && (value == null || value === '')) continue;
        if (typeof value !== 'string' || !value.trim()) return `${type}: items[${position}].${key} deve ser texto não vazio`;
        if (value.trim().length > max) return `${type}: items[${position}].${key} passou de ${max} caracteres (veio com ${value.trim().length})`;
      }
    }
    return `${type}: campos fora do contrato`;
  }
  if (type === 'comparison') return `comparison: ${COMPARISON_MIN_COLUMNS} a ${COMPARISON_MAX_COLUMNS} colunas, ${CAPACITY.comparison.min} a ${CAPACITY.comparison.max} linhas, cada linha com o mesmo número de células do cabeçalho (cabeçalho até 80, célula até 240 caracteres)`;
  if (type === 'quote') return `quote: text até ${QUOTE_MAX} caracteres e author até 80`;
  if (type === 'bignumber') return 'bignumber: value até 16 caracteres com algarismo, label até 90, detail até 160';
  return 'tipo de bloco desconhecido';
}

/**
 * Texto visível de um bloco que não passou no contrato, para não perder o que
 * a redação escreveu quando o slide segue sem o quadro. Só textos; nomes de
 * ícone, tipo e variante ficam de fora.
 */
export function presentationBlockTextForNotes(raw, max = 1200) {
  const lines = [];
  const walk = (value, key = '') => {
    if (lines.join('\n').length >= max) return;
    if (typeof value === 'string') {
      const clean = value.trim();
      if (clean && !['type', 'icon', 'variant', 'chart'].includes(key)) lines.push(clean);
      return;
    }
    if (Array.isArray(value)) { value.forEach(item => walk(item, key)); return; }
    if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => walk(v, k));
  };
  walk(raw);
  const text = lines.map(line => `• ${line}`).join('\n');
  return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '').trim() : text;
}

/**
 * Direção de arte, parte 5: a personalidade em duas colunas ("traço / sem
 * ser…", página 10 do deck da Apoteose) é um comparison de 2 colunas em que a
 * segunda coluna nega o excesso de cada traço. O render a desenha como pares
 * (traço em destaque, sem zebra nem fios); o resto é a tabela de sempre.
 */
const PAIR_NEGATION = /^(sem|nem|nunca|mas\s+sem|não|without|never|not|sin|nunca)\b/iu;
export function comparisonVariant(block) {
  if (block?.type !== 'comparison' || !Array.isArray(block.headers) || block.headers.length !== 2 || !Array.isArray(block.rows) || !block.rows.length) return 'table';
  return block.rows.every(row => Array.isArray(row) && PAIR_NEGATION.test(String(row[1] || '').trim())) ? 'pairs' : 'table';
}

/** Textos visíveis de um bloco (sem tipo nem nome de ícone), na ordem de leitura. */
export function presentationBlockStrings(block) {
  if (!block || typeof block !== 'object') return [];
  if (block.type === 'comparison') return [...(block.headers || []), ...(block.rows || []).flat()];
  if (block.type === 'quote') return [block.text, block.author].filter(value => typeof value === 'string' && value);
  if (block.type === 'bignumber') return [block.value, block.label, block.detail].filter(value => typeof value === 'string' && value);
  return (Array.isArray(block.items) ? block.items : []).flatMap(item => (block.type === 'metrics' ? [item?.value, item?.label, item?.detail]
    : [item?.title, item?.body]).filter(value => typeof value === 'string' && value));
}

/** O mesmo bloco com `fn` aplicada a cada texto visível; tipo e ícone ficam. */
export function mapPresentationBlockStrings(block, fn) {
  const map = value => (typeof value === 'string' ? fn(value) : value);
  if (!block || typeof block !== 'object') return block;
  if (block.type === 'comparison') return { ...block, headers: block.headers.map(map), rows: block.rows.map(row => row.map(map)) };
  if (block.type === 'quote') return { ...block, text: map(block.text), author: map(block.author) };
  if (block.type === 'bignumber') return { ...block, value: map(block.value), label: map(block.label), detail: map(block.detail) };
  if (!Array.isArray(block.items)) return block;
  return { ...block, items: block.items.map(item => Object.fromEntries(Object.entries(item).map(([key, value]) => [key, key === 'icon' ? value : map(value)]))) };
}

export function buildPresentationBlocksPrompt({ free = false } = {}) {
  const base = `BLOCOS NATIVOS EDITÁVEIS — em cada slide inclua presentationBlocks: []. Use no máximo um bloco apenas quando os dados fornecidos sustentarem sua função no roteiro. Formatos permitidos:
- comparação: [{"type":"comparison","headers":["Critério","Opção A","Opção B"],"rows":[["Critério real","Condição real A","Condição real B"]]}]. 2–4 colunas, ${range('comparison')} linhas; cada célula até 240 caracteres e cabeçalho até 80. Quando a primeira coluna são categorias e as outras trazem só números da mesma natureza, em 2 a 5 linhas, acrescente "chart": "bar" (comparação entre itens), "line" (evolução no tempo, 3 ou mais pontos) ou "donut" (partes de um todo, uma coluna de valores). Os números ficam nas células como estão no material. Sem "chart", é tabela. O mesmo indicador em 2 ou mais categorias ou períodos vai em comparison, não em métricas: cada célula de valor traz só o número com a unidade (ex.: "75%"), e período ou condição ficam no cabeçalho.
- métricas (indicadores diferentes entre si): [{"type":"metrics","items":[{"label":"Indicador real","value":"Valor com unidade","detail":"Período, condição ou ressalva"}]}]. ${range('metrics')} itens; label até 100, value até 48, detail até 180 caracteres.
- sequência: [{"type":"steps","items":[{"title":"Etapa real","body":"Explicação concreta"},{"title":"Próxima etapa","body":"Responsável ou critério informado"}]}]. ${range('steps')} itens; título até 100, corpo até 260 caracteres.
Os limites são máximos de segurança, não uma meta de preenchimento: prefira 2–3 colunas, até 4 linhas, células de até 80 caracteres, detalhes de métricas até 90 e corpos de etapas até 110. Divida argumentos extensos entre slides ou notas; nunca corte palavras para caber.
Não transforme informação ausente em zero ou comparação inventada. Números devem manter unidade, período e condição. Texto simples; sem HTML nem CSS. O bloco contém a evidência e o subtitle explica sua implicação, sem repetir cada célula. Use [] quando não houver dados suficientes. Não peça à imagem que desenhe tabela, gráfico, números, rótulos ou qualquer prova. Essas informações serão renderizadas de forma nativa.`;
  if (!free) return base;
  // Modo livre (fase 3): blocos de citação, número grande e ícones. Só o
  // preset presentation_free pede; os outros continuam com o pedido de antes.
  return `${base}
BLOCOS DO MODO LIVRE — além dos três acima, quando design.block da posição for quote, bignumber ou icons, presentationBlocks traz esse bloco, e só quando o material o sustentar:
- personalidade em pares: comparison com variant: "pairs", headers com 2 colunas (traço e ressalva) e rows com 3 a 7 pares presentes no material. Essa variante admite os sete pares completos, sem aplicar o limite comum de 5 linhas.
- citação: [{"type":"quote","text":"frase copiada literalmente do material","author":"autoria exatamente como está no material"}]. text até ${QUOTE_MAX} caracteres (prefira até 140), sem aspas; author opcional até 80, "" quando o material não diz quem falou. Nunca parafraseie nem atribua a frase a alguém que o material não nomeia: citação ou autoria sem fonte literal faz o bloco cair.
- número grande: [{"type":"bignumber","value":"40 mil","label":"pessoas por edição","detail":"período ou condição"}]. value até 16 caracteres, com o número como está no material; label até 90; detail opcional até 160. Número que não está no material faz o bloco cair.
- ícones: [{"type":"icons","items":[{"icon":"users","title":"Título curto","body":"Uma linha concreta"}]}]. ${range('icons')} itens; icon só desta lista: ${PRESENTATION_ICON_NAMES.join(', ')}; title até 60 (prefira até 28); body opcional até 140 (prefira uma linha, até 60).
Quando design.items da posição for maior que zero, o bloco traz esse número de itens ou linhas, sem passar do limite do tipo de bloco; o que passar vai para speakerNotes.
Sem material para o bloco pedido, use [] e escreva a ideia no texto.`;
}

const isPresentation = (slide, fmt) => fmt === 'apresentacao' || !!slide?.presentationCompositionId || !!slide?.presentationPresetId;
const rectValid = (rect) => rect && ['x', 'y', 'w', 'h'].every((key) => typeof rect[key] === 'number' && Number.isFinite(rect[key])) && rect.w > 0 && rect.h > 0;
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.2
  && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.2;

/** Only deliberate, saved presentation geometry is audited. Legacy free-form
 * documents do not acquire new export requirements from missing metadata. */
export function auditPresentationLayout(slide, { index = 0, fmt = 'apresentacao' } = {}) {
  const issues = [];
  const add = (code, message, zone, severity = 'error') => issues.push({ code, message, severity, zone, slideIndex: index, slideId: slide?.id });
  if (!isPresentation(slide, fmt)) return { ok: true, issues };
  const blocks = normalizePresentationBlocks(slide?.presentationBlocks);
  if (slide?.presentationBlocks?.length && !blocks.length) add('invalid-block', 'O bloco de dados precisa ser revisado; há campos inválidos ou conteúdo além do limite.');
  const zones = slide?.canvas?.zones;
  if (!zones || !(slide.canvas.applied || slide.canvas.enabled)) return { ok: !issues.length, issues };
  const active = [
    ...(String(slide.title || '').trim() ? ['title'] : []),
    ...(String(slide.subtitle || '').trim() || String(slide.bodyAfterImage || '').trim() ? ['subtitle'] : []),
    ...(blocks.length ? ['evidence'] : []),
  ];
  for (const key of active) {
    const rect = zones[key];
    if (!rectValid(rect)) { add('invalid-zone', `A área de ${key === 'title' ? 'título' : key === 'subtitle' ? 'texto' : 'dados'} não tem dimensões válidas.`, key); continue; }
    if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > 100.05 || rect.y + rect.h > 100.05) add('outside-canvas', 'Uma área de conteúdo ultrapassa o slide.', key);
    if (key === 'evidence' && (rect.w < 50 || rect.h < 25)) add('small-evidence-zone', 'O quadro de dados precisa de mais espaço para manter a leitura.', key);
  }
  for (let i = 0; i < active.length; i += 1) for (let j = i + 1; j < active.length; j += 1) {
    const a = active[i]; const b = active[j];
    if (rectValid(zones[a]) && rectValid(zones[b]) && overlaps(zones[a], zones[b])) add('overlapping-content', 'Duas áreas de conteúdo se sobrepõem. Reorganize a composição antes de baixar.', `${a}/${b}`);
  }
  return { ok: !issues.some((issue) => issue.severity === 'error'), issues };
}

/** Bounded repairs preserve every word, value, asset and font. They only move
 * a generated box by up to 2 percentage points back inside the canvas. */
export function repairPresentationLayouts(input, options = {}) {
  const repairs = [];
  const slides = (Array.isArray(input) ? input : []).map((slide, index) => {
    if (!isPresentation(slide, options.fmt ?? 'apresentacao') || slide?.canvas?.source !== 'presentation-preset') return slide;
    const zones = { ...slide.canvas.zones }; let changed = false;
    for (const [key, rect] of Object.entries(zones)) {
      if (!rectValid(rect) || rect.w > 100 || rect.h > 100) continue;
      const x = Math.max(0, Math.min(100 - rect.w, rect.x));
      const y = Math.max(0, Math.min(100 - rect.h, rect.y));
      if ((x !== rect.x || y !== rect.y) && Math.abs(x - rect.x) <= 2 && Math.abs(y - rect.y) <= 2) {
        zones[key] = { ...rect, x, y }; changed = true;
        repairs.push({ slideIndex: index, code: 'bounded-box', message: 'Área reposicionada dentro do slide.', zone: key });
      }
    }
    return changed ? { ...slide, canvas: { ...slide.canvas, zones } } : slide;
  });
  const issues = slides.flatMap((slide, index) => auditPresentationLayout(slide, { ...options, index }).issues);
  return { slides, repairs, issues, ok: !issues.some((issue) => issue.severity === 'error') };
}

function rgb(color) {
  const match = String(color || '').match(/^rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/);
  if (!match || (match[4] != null && Number(match[4]) < 0.99)) return null;
  return match.slice(1, 4).map(Number);
}
function luminance(channels) {
  const values = channels.map((n) => n / 255).map((n) => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}

/** Piso de leitura no deck: 1,25% da largura — 24 px num slide de 1920.
 * Ponto de partida calibrável; entra só como aviso. */
export const PRESENTATION_TEXT_FLOOR_RATIO = 0.0125;

/** Measurements run on the actual offscreen export tree after fonts/assets.
 * Photo semantics cannot be inferred here; contrast is checked only where a
 * native evidence panel declares an opaque surface. */
/** Linhas de texto desenhadas na zona; sem Range (ou quadro com fundo e células), a caixa da zona. */
function textInkBoxes(node, zoneBox) {
  // Tabela, métricas, passos e ícones contam pela caixa (fundo, fios, células);
  // citação e número grande são só tipografia e contam pelas letras.
  if (node?.getAttribute?.('data-vc-quality-zone') === 'evidence'
    && !['quote', 'bignumber'].includes(node.getAttribute?.('data-vc-presentation-block'))) return [zoneBox];
  const doc = node?.ownerDocument;
  if (typeof doc?.createRange !== 'function') return [zoneBox];
  try {
    // Só nós de texto: um Range sobre o elemento inteiro devolveria também as
    // caixas dos wrappers, do tamanho da zona.
    const rects = [];
    const walk = current => {
      for (const child of Array.from(current?.childNodes || [])) {
        if (child.nodeType === 3) {
          if (!child.textContent?.trim()) continue;
          const range = doc.createRange();
          range.selectNodeContents(child);
          rects.push(...Array.from(range.getClientRects?.() || []).filter(rect => rect.width > 0.5 && rect.height > 0.5));
          range.detach?.();
        } else if (child.nodeType === 1) walk(child);
      }
    };
    walk(node);
    return rects.length ? rects : [zoneBox];
  } catch {
    return [zoneBox];
  }
}

export function auditRenderedPresentationLayout(roots, { getStyle = globalThis.getComputedStyle } = {}) {
  const issues = [];
  for (const [index, root] of (Array.isArray(roots) ? roots : []).entries()) {
    if (!root) continue;
    const surface = root.matches?.('[data-vc-presentation="true"]') ? root
      : root.closest?.('[data-vc-presentation="true"]') || root.querySelector?.('[data-vc-presentation="true"]');
    if (!surface) continue;
    const add = (code, message, severity = 'error') => issues.push({ code, message, severity, slideIndex: index, slideId: surface.getAttribute?.('data-vc-card-surface') });
    const frame = surface.getBoundingClientRect?.();
    const zones = Array.from(surface.querySelectorAll?.('[data-vc-quality-zone]') || []).filter((node) => node.textContent?.trim());
    const measured = [];
    for (const node of zones) {
      const box = node.getBoundingClientRect?.();
      if (!box?.width || !box?.height) continue;
      if (frame?.width && (box.left < frame.left - 2 || box.top < frame.top - 2 || box.right > frame.right + 2 || box.bottom > frame.bottom + 2)) add('render-outside', 'Há conteúdo fora da área do slide.');
      if ((node.scrollHeight > node.clientHeight + 3 && node.clientHeight > 0) || (node.scrollWidth > node.clientWidth + 3 && node.clientWidth > 0)) add('render-overflow', 'O texto ou quadro de dados excede a área disponível. Amplie a área ou revise o conteúdo.');
      measured.push({ node, box });
    }
    // Aviso, nunca bloqueio: texto de título, subtítulo ou apoio abaixo do piso
    // de leitura em projeção. Blocos de dados têm escala própria e ficam fora.
    if (typeof getStyle === 'function') {
      const largura = surface.clientWidth || frame?.width || 0;
      const piso = largura * PRESENTATION_TEXT_FLOOR_RATIO;
      const pequeno = piso > 0 && measured.some(({ node }) => {
        if (node.getAttribute?.('data-vc-quality-zone') === 'evidence') return false;
        const folhas = [node, ...Array.from(node.querySelectorAll?.('*') || [])]
          .filter((el) => Array.from(el.childNodes || []).some((filho) => filho.nodeType === 3 && filho.textContent?.trim()));
        return folhas.some((el) => {
          const px = Number.parseFloat(getStyle(el)?.fontSize);
          return px > 0 && px < piso - 0.5;
        });
      });
      if (pequeno) add('text-below-floor', 'Há texto pequeno demais para leitura em apresentação. Aumente o tamanho ou reduza o texto do slide.', 'warning');
    }
    for (let i = 0; i < measured.length; i += 1) for (let j = i + 1; j < measured.length; j += 1) {
      const a = measured[i]; const b = measured[j];
      if (a.node.contains?.(b.node) || b.node.contains?.(a.node)) continue;
      if (Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 2
        && Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 2) add('render-overlap', 'Título, texto ou quadro de dados se sobrepõem.');
    }
    for (const logo of Array.from(surface.querySelectorAll?.('[data-vc-logo-visible-rect]') || [])) {
      const bounds = logo.getBoundingClientRect?.();
      const ink = String(logo.getAttribute?.('data-vc-logo-visible-rect') || '').split(',').map(Number);
      if (!bounds?.width || ink.length !== 4 || ink.some((value) => !Number.isFinite(value))) continue;
      const sx = bounds.width / (logo.clientWidth || bounds.width);
      const sy = bounds.height / (logo.clientHeight || bounds.height);
      const box = { left: bounds.left + ink[0] * sx, top: bounds.top + ink[1] * sy,
        right: bounds.left + (ink[0] + ink[2]) * sx, bottom: bounds.top + (ink[1] + ink[3]) * sy };
      // ZEUS 5 (01/12): a caixa da zona de texto é a área reservada, bem maior
      // que as linhas escritas; a logo ao lado de um apoio curto era marcada
      // sem tocar nenhuma letra. Título e apoio contam pelas linhas desenhadas;
      // o quadro de dados conta pela caixa inteira (fundo e células).
      if (measured.some(({ node, box: zoneBox }) => textInkBoxes(node, zoneBox).some(textBox => Math.min(box.right, textBox.right) - Math.max(box.left, textBox.left) > 2
        && Math.min(box.bottom, textBox.bottom) - Math.max(box.top, textBox.top) > 2))) add('logo-overlap', 'A logo cobre uma área de texto ou dados. Mova a logo ou reorganize a composição.');
    }
    for (const panel of Array.from(surface.querySelectorAll?.('[data-vc-evidence-surface]') || [])) {
      if (typeof getStyle !== 'function') continue;
      const back = rgb(getStyle(panel)?.backgroundColor); if (!back) continue;
      for (const node of Array.from(panel.querySelectorAll?.('[data-vc-evidence-cell]') || [])) {
        const ink = rgb(getStyle(node)?.color); if (!ink || !node.textContent?.trim()) continue;
        const [light, dark] = [luminance(back), luminance(ink)].sort((a, b) => b - a);
        if ((light + 0.05) / (dark + 0.05) < 3) { add('evidence-contrast', 'O quadro de dados precisa de mais contraste para ser legível.'); break; }
      }
    }
  }
  return { ok: !issues.some((issue) => issue.severity === 'error'), issues };
}

/**
 * Redação do Livre (01/12): ícones com mais itens do que o quadro comporta,
 * mas dentro da sequência (hoje, 5), viram passos sem perder texto. Só
 * converte quando cada ícone é da lista e cada texto respeita os limites dos
 * ícones; em qualquer outro caso devolve null e o caminho de sempre decide.
 */
/**
 * Tabela com 6 ou 7 linhas que não é de pares (teste real 02/12, ZEUS slide
 * 15): o contrato comum aceita 5, e a redação insistiu nas 6 até o quadro cair.
 * As 5 primeiras ficam no quadro; as demais vão inteiras para as notas, sem
 * nova chamada. Gráfico com categoria a menos enganaria: vira tabela.
 */
export function fitComparisonRows(raw) {
  if (!Array.isArray(raw) || raw.length !== 1 || raw[0]?.type !== 'comparison' || raw[0].variant === 'pairs') return null;
  const { headers, rows } = raw[0];
  if (!Array.isArray(headers) || !Array.isArray(rows)) return null;
  const max = CAPACITY.comparison.max;
  if (rows.length <= max || rows.length > COMPARISON_PAIRS_MAX_ROWS) return null;
  const { chart: _chart, ...table } = raw[0];
  const blocks = [{ ...table, rows: rows.slice(0, max) }];
  if (!normalizePresentationBlocks(blocks).length) return null;
  const moved = rows.slice(max).map((row) => {
    const cells = row.map(cell => String(cell ?? '').trim());
    const rest = cells.slice(1).map((cell, index) => {
      const header = String(headers[index + 1] ?? '').trim();
      return header ? `${header}: ${cell}` : cell;
    }).filter(Boolean);
    return `• ${[cells[0], rest.join('; ')].filter(Boolean).join(' — ')}`;
  });
  return { blocks, moved };
}

/**
 * Grade equilibrada das etapas (03/12, prints do ZEUS): 5 etapas em 4 colunas
 * deixavam o "05" sozinho na segunda linha. Acima do teto, as linhas ficam com
 * a mesma quantidade (5 = 3 + 2) e a última fica centralizada. Cada item ocupa
 * 2 trilhas, o que permite deslocar a última linha em meia coluna.
 */
export function balancedStepGrid(count, maxColumns = 4) {
  const n = Math.max(1, Number(count) || 1);
  if (n <= maxColumns) return { columns: n, tracks: n, span: 1, lastRowFirst: n, lastRowStart: null };
  const rows = Math.ceil(n / maxColumns);
  const perRow = Math.ceil(n / rows);
  const lastRowFirst = perRow * (rows - 1);
  const lastCount = n - lastRowFirst;
  return { columns: perRow, tracks: perRow * 2, span: 2, lastRowFirst, lastRowStart: lastCount < perRow ? perRow - lastCount + 1 : null };
}

export function iconsToSteps(raw) {
  if (!Array.isArray(raw) || raw.length !== 1 || raw[0]?.type !== 'icons' || !Array.isArray(raw[0].items)) return null;
  const items = raw[0].items;
  if (items.length <= CAPACITY.icons.max || outside('steps', items.length)) return null;
  const { text } = BLOCK_ITEM_LIMITS.icons;
  const fits = items.every(item => item && typeof item === 'object' && isPresentationIcon(item.icon)
    && stringValue(item.title, text.title) !== null && stringValue(item.body, text.body, true) !== null);
  return fits ? [{ type: 'steps', items: items.map(item => ({ title: item.title, body: item.body ?? '' })) }] : null;
}

/**
 * Quando a IA devolve a mesma tabela sem o campo `chart` (revisão ou reparo
 * de render), o gráfico que existia volta. Um `chart` novo vale como veio.
 */
export function keepChart(before, after) {
  const table = block => block?.type === 'comparison' && block.variant !== 'pairs';
  if (!table(before) || !table(after) || !before.chart || after.chart) return after;
  // Só a mesma tabela herda o gráfico: mesmas colunas e as mesmas categorias, na ordem.
  const categories = block => (block.rows || []).map(row => String(row?.[0] ?? '').trim().toLowerCase());
  if (before.headers?.length !== after.headers?.length || JSON.stringify(categories(before)) !== JSON.stringify(categories(after))) return after;
  return { ...after, chart: before.chart };
}

/**
 * Colunas do quadro de números: retrato 2; paisagem até 4 numa linha e, com
 * 5 itens (M8), 3 + 2, para cada número ter a coluna larga.
 */
export function metricsGridColumns(count, portrait = false) {
  const n = Math.max(1, Number(count) || 1);
  if (portrait) return Math.min(n, 2);
  return n > 4 ? 3 : n;
}

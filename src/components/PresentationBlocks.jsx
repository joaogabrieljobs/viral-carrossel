import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowRight, BarChart, BookOpen, Briefcase, Calendar, Camera, Check, Clock, DollarSign, Globe, Heart, Leaf,
  Lightbulb, MapPin, MessageCircle, Music, Rocket, Shield, Sparkles, Star, Target, TrendingDown, TrendingUp, User, Users, Zap,
} from 'lucide-react';
import LegacyPresentationBlocks from './LegacyPresentationBlocks.jsx';
import PresentationChart from './PresentationChart.jsx';
import { blockWithChart, chartModel, chartOptionState } from '../utils/chart-data.js';
import { balancedStepGrid, comparisonVariant, metricsGridColumns, normalizePresentationBlocks } from '../utils/presentation-quality.js';
import { evidenceDetailInk, familyEvidenceStyle, familyFont, normalizeFamilyKey } from '../utils/presentation-families.js';
import { readTypedText } from '../utils/inline-edit-text.js';
import { accentInkOnSurface } from '../utils/brand-visuals.js';
import { wcagContrast } from '../utils/wcag.js';
import { PRESENTATION_ICON_NAMES } from '../utils/presentation-icons.js';
import { COMPARISON_PAIRS_TYPE } from '../utils/comparison-pairs-layout.js';
import { useTouchTapToEdit } from './useTouchTapToEdit.js';

/** Bloco de ícones (fase 3): a lista fechada de 26 nomes, desenhados como SVG inline. */
const ICON_COMPONENTS = Object.freeze({
  check: Check, 'arrow-right': ArrowRight, 'trending-up': TrendingUp, 'trending-down': TrendingDown, users: Users, user: User,
  calendar: Calendar, clock: Clock, 'map-pin': MapPin, star: Star, heart: Heart, lightbulb: Lightbulb, target: Target,
  shield: Shield, zap: Zap, globe: Globe, music: Music, camera: Camera, 'book-open': BookOpen, briefcase: Briefcase,
  'bar-chart': BarChart, 'dollar-sign': DollarSign, leaf: Leaf, sparkles: Sparkles, 'message-circle': MessageCircle, rocket: Rocket,
});

function EditableCell({ as: Tag = 'span', value, label, onCommit, style = {}, attrs = {} }) {
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const ref = useRef(null);
  useEffect(() => { if (editing) ref.current?.focus(); }, [editing]);
  const tapToEdit = useTouchTapToEdit(ref, { enabled: !!onCommit, editing, setEditing });
  const commit = () => {
    const text = readTypedText(ref.current).trim();
    if (text !== value && onCommit?.(text) === false) {
      setInvalid(true);
      if (ref.current) ref.current.textContent = value;
    } else setInvalid(false);
    setEditing(false);
  };
  return <Tag
    {...attrs}
    ref={ref}
    data-vc-evidence-cell="true"
    data-vc-inline-editable={onCommit ? 'true' : undefined}
    contentEditable={editing}
    suppressContentEditableWarning
    tabIndex={onCommit ? 0 : undefined}
    aria-label={onCommit ? `Editar ${label}` : undefined}
    aria-invalid={invalid || undefined}
    title={invalid ? 'O texto excedeu o limite do quadro. Divida a informação em outro slide e tente novamente.' : onCommit ? 'Duplo clique (no celular, um toque) ou Enter para editar; clique fora para salvar' : undefined}
    onDoubleClick={onCommit ? (event) => { event.stopPropagation(); setEditing(true); } : undefined}
    onPointerDown={tapToEdit.onPointerDown}
    onClick={tapToEdit.onClick}
    onBlur={editing ? commit : undefined}
    onPaste={editing ? (event) => {
      event.preventDefault();
      const text = event.clipboardData.getData('text/plain');
      const selection = window.getSelection?.();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0); range.deleteContents();
      const node = document.createTextNode(text); range.insertNode(node); range.setStartAfter(node); range.collapse(true);
      selection.removeAllRanges(); selection.addRange(range);
    } : undefined}
    onKeyDown={onCommit ? (event) => {
      event.stopPropagation();
      if (!editing && event.key === 'Enter') { event.preventDefault(); setEditing(true); }
      else if (editing && event.key === 'Escape') {
        event.preventDefault(); if (ref.current) ref.current.textContent = value; setEditing(false);
      } else if (editing && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); commit(); }
    } : undefined}
    style={{ whiteSpace: 'pre-wrap', overflowWrap: 'break-word', wordBreak: 'normal', ...style,
      ...(editing ? { outline: '2px solid var(--accent)', outlineOffset: 2, cursor: 'text' } : invalid ? { outline: '2px solid #d14343', outlineOffset: 2 } : {}) }}
  >{value}</Tag>;
}

// Largura real do texto na fonte do quadro (canvas). Sem canvas (SSR/testes),
// estimativa conservadora de fonte monoespaçada.
const widthCache = new Map();
export function measureMetricText(text, fontFamily, weight = 600) {
  const value = String(text || '');
  const key = `${weight}|${fontFamily}|${value}`;
  if (widthCache.has(key)) return widthCache.get(key);
  let perPx = [...value].length * 0.62;
  try {
    const ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
    if (ctx) {
      // Medida em tamanho pequeno: fontes com eixo óptico (Fraunces, no
      // Editorial) ficam mais estreitas em corpo grande; medir a 100 px
      // subestimava a largura real a ~50 px e "Terça a domingo" era cortado.
      ctx.font = `${weight} 32px ${fontFamily || 'sans-serif'}`;
      const measured = ctx.measureText(value).width / 32;
      if (measured > 0) perPx = measured;
    }
  } catch { /* estimativa acima */ }
  widthCache.set(key, perPx);
  return perPx;
}

/**
 * Tamanho do valor da métrica (MF-13): o maior que cabe na coluna, até o teto
 * do layout. Abaixo do mínimo legível, o valor quebra em linhas em vez de ser
 * cortado na borda (o "36 horas" e o horário no quadro de 4 valores).
 */
export function metricValueFit({ value, columnPx, unit, count, fontFamily, weight }) {
  const max = (count > 3 ? 72 : 96) * unit;
  const min = 30 * unit;
  const perPx = measureMetricText(value, fontFamily, weight);
  const fits = perPx > 0 ? (columnPx * 0.92) / perPx : max;
  if (fits >= min) return { fontSize: Math.min(max, fits), wrap: false };
  return { fontSize: min, wrap: true };
}

/**
 * Mesmo tamanho para todos os valores da linha, como num painel: o menor que
 * cabe, com piso legível. Um valor longo demais para o piso ("Ter-Dom,
 * 7h–13h") quebra em linhas no mesmo tamanho dos outros.
 *
 * QA 24/11: a quebra é só entre palavras. No piso, o valor era partido em
 * qualquer letra ("US$ 1.299,9 / 0", "41.20 / 0"); agora a linha desce de
 * tamanho até a maior palavra caber na coluna: número fica inteiro e
 * "US$ 1.299,90" só quebra depois da moeda.
 */
export function metricRowFit({ values, columnPx, unit, fontFamily, weight }) {
  const count = values.length;
  const max = (count > 3 ? 72 : 96) * unit;
  const floor = 44 * unit;
  const limit = columnPx * 0.92;
  const fits = values.map(value => metricValueFit({ value, columnPx, unit, count, fontFamily, weight }));
  let size = Math.min(max, Math.max(floor, Math.min(...fits.map(fit => (fit.wrap ? 0 : fit.fontSize)))));
  const widths = values.map(value => ({
    perPx: measureMetricText(value, fontFamily, weight),
    widestWord: Math.max(0, ...String(value || '').trim().split(/\s+/).filter(Boolean).map(word => measureMetricText(word, fontFamily, weight))),
  }));
  for (const { perPx, widestWord } of widths) {
    if (perPx * size > limit && widestWord > 0) size = Math.min(size, limit / widestWord);
  }
  // Folga de arredondamento: o valor que desceu até caber fica numa linha.
  return widths.map(({ perPx }) => ({ fontSize: size, wrap: perPx * size > limit * 1.0005 }));
}

/**
 * Destaque da marca própria nos blocos (numerais, pílula, fios). A cor ia crua:
 * amarelo claro sumia no Executivo, azul-escuro no Técnico (GA-09). Mede contra
 * o fundo onde o marcador aparece (painel da família ou fundo do slide) e
 * ajusta o mesmo tom até 3:1, como o destaque de texto do card. Destaque que já
 * lê, e família sem marca própria, saem como estavam. O texto da pílula é
 * preto ou branco, o que ler melhor sobre ela.
 */
export function evidenceStyleForBrand(familyStyle, brandAccent, background) {
  let st = familyStyle;
  if (brandAccent) {
    const own = String(familyStyle.accent || '').toLowerCase();
    const accent = accentInkOnSurface(brandAccent, familyStyle.panel ? familyStyle.panelColor : background, 3);
    st = Object.fromEntries(Object.entries(familyStyle)
      .map(([name, value]) => [name, typeof value === 'string' && value.toLowerCase() === own ? accent : value]));
  }
  const pillInk = wcagContrast('#ffffff', st.accent) >= wcagContrast('#000000', st.accent) ? '#ffffff' : '#000000';
  return { ...st, pillInk };
}

/** A small, allowlisted set of editable primitives shared by preview and export.
 * React escapes every value; generated content never controls markup or CSS. */
/** Linhas de um texto quebrado por palavras numa coluna (largura medida por px de fonte). */
function wrappedLines(text, widthPx, sizePx, fontFamily, weight) {
  const space = measureMetricText(' ', fontFamily, weight);
  let lines = 1; let used = 0;
  for (const word of String(text || '').split(/\s+/).filter(Boolean)) {
    const w = measureMetricText(word, fontFamily, weight) * sizePx;
    if (used && used + space * sizePx + w > widthPx) { lines += 1; used = w; } else used += (used ? space * sizePx : 0) + w;
  }
  return lines;
}

/**
 * Tamanho da citação (fase 3): o maior, em passos de 4 px, cuja frase, o sinal
 * de citação e a autoria cabem na zona. Nunca abaixo de 40 px.
 */
export function quoteTextFit({ text, author, widthPx, heightPx, unit, fontFamily, weight }) {
  const markPx = 96 * unit;
  for (let size = 72; size >= 40; size -= 4) {
    const px = size * unit;
    const lines = wrappedLines(text, widthPx, px, fontFamily, weight);
    const total = markPx * 0.62 + lines * px * 1.18 + (author ? 26 * unit * 1.4 + 22 * unit : 0);
    if (total <= heightPx) return { fontSize: px, lines };
  }
  return { fontSize: 40 * unit, lines: wrappedLines(text, widthPx, 40 * unit, fontFamily, weight) };
}

/**
 * Número grande (fase 3): enche a largura da zona numa linha, entre 96 e
 * 400 px (revisão livre-f3: a 260 px o número ficava miúdo na coluna larga).
 */
export function bigNumberFit({ value, widthPx, heightPx, unit, fontFamily, weight }) {
  const perPx = measureMetricText(value, fontFamily, weight);
  const byWidth = perPx > 0 ? (widthPx * 0.95) / perPx : 400 * unit;
  return Math.max(Math.min(96 * unit, byWidth), Math.min(400 * unit, heightPx * 0.5, byWidth));
}

/**
 * Quadro de etapas por slide (relatório 09/12, item 18). A letra era fixa (28 px
 * no título, 26 no apoio) e, com 3 etapas numa zona alta, o terço de baixo
 * ficava vazio. Regra: a letra cresce com a zona até o teto de leitura
 * (`maxScale`, o título da etapa não passa de ~45 px em 1920 e fica abaixo do
 * título do slide); com 3 etapas ou menos, se lado a lado o quadro ainda
 * ocuparia menos de 70% da altura, as etapas são empilhadas. Nunca encolhe
 * abaixo do tamanho de antes. A altura é estimada com a largura real das
 * palavras (mesma medida das métricas), com folga de 6% contra o corte.
 *
 * Devolve { scale, columns, height } com a altura estimada do conteúdo em px.
 */
export function stepBoardFit({ items = [], zoneW, zoneH, unit = 1, columns = 1, gapPx = 24, fontFamily, markerPx = 40, markerPadPx = 0,
  bodyPx = 26, panel = false, minFontPx = 0, maxScale = 1.6, allowStack = true }) {
  const n = items.length || 1;
  const limit = zoneH * 0.94;
  const heightAt = (scale, cols) => {
    const colW = (zoneW - (cols - 1) * gapPx) / cols - (panel ? 44 * unit : 0);
    const titlePx = Math.max(28 * scale, minFontPx) * unit;
    const textPx = Math.max(bodyPx * scale, minFontPx) * unit;
    const rows = [];
    items.forEach((item, index) => {
      const marker = /^[A-Z][.)]?$/.test(String(item?.title || '')) ? 0
        : Math.max(markerPx * scale, minFontPx) * unit + markerPadPx * unit * scale + 14 * unit * scale;
      const title = wrappedLines(item?.title, colW, titlePx, fontFamily, 600) * titlePx * 1.2;
      const body = item?.body ? 8 * unit * scale + wrappedLines(item.body, colW, textPx, fontFamily, 400) * textPx * 1.4 : 0;
      const pad = panel ? 44 * unit : 16 * unit;
      const row = Math.floor(index / cols);
      rows[row] = Math.max(rows[row] || 0, pad + 6 * unit + marker + title + body);
    });
    return rows.reduce((sum, h) => sum + h, 0) + (rows.length - 1) * gapPx;
  };
  const best = (cols) => {
    for (let scale = maxScale; scale > 1; scale = Math.round((scale - 0.05) * 100) / 100) {
      const height = heightAt(scale, cols);
      if (height <= limit) return { scale, columns: cols, height };
    }
    return { scale: 1, columns: cols, height: heightAt(1, cols) };
  };
  const side = best(columns);
  if (!allowStack || n > 3 || columns === 1 || side.height >= zoneH * 0.7) return side;
  const stacked = best(1);
  return stacked.height <= limit && stacked.height > side.height ? stacked : side;
}

/** Mistura duas cores hex (t = 1 é `a`); cor sólida, que o html2canvas desenha igual à tela. */
function mixSolid(a, b, t) {
  const rgb = hex => [1, 3, 5].map(i => parseInt(String(hex).slice(i, i + 2), 16));
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return b;
  const A = rgb(a); const B = rgb(b);
  return `#${A.map((c, i) => Math.round(c * t + B[i] * (1 - t)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/**
 * Selo dos ícones (revisão da folha livre-f3): o ícone de 60 px ficava pequeno
 * no slide. Círculo de até 160 px na cor de destaque suave, que encolhe com a
 * coluna (no máximo 60% dela), e o desenho a 54% do selo.
 */
export function iconBadgeSize({ zoneWidthPx, columns, gapPx, unit, panelPadPx = 0 }) {
  const column = (zoneWidthPx - (columns - 1) * gapPx) / columns - panelPadPx;
  const badge = Math.round(Math.min(160 * unit, column * 0.6));
  return { badge, glyph: Math.round(badge * 0.54) };
}

export default function PresentationBlocks({ fitSteps = true, blocks: raw, rect, frame, ink, strongInk, background, fontFamily, family = 'executive', accent, numericTypography, onChange, forExport = false, artDirectionVersion = 2, paletteOverrides = {}, anchor, minFontPx = 0, minimumTextContrast = 3, allowChart = false, lang = 'pt-BR', layerZ }) {
  // Mede de novo quando as fontes terminam de carregar (a exportação espera
  // por elas; a primeira medida pode usar a fonte de reserva).
  const [, setFontsReady] = useState(0);
  // Gráficos nativos: o controle de formato aparece com o foco ou o ponteiro sobre o quadro.
  const [formatVisible, setFormatVisible] = useState(false);
  // Ícones que não cabem na zona (ZEUS 9 no Feed: os selos saíam cortados em
  // cima e embaixo): a grade encolhe até caber. O selo cede primeiro (até 45%);
  // o texto, no máximo 18%, para continuar legível.
  // A escala volta a 1 quando a zona, o formato ou o conteúdo mudam.
  const iconListRef = useRef(null);
  const fitKey = `${rect?.w}:${rect?.h}:${frame?.w}:${frame?.h}:${JSON.stringify(raw)}`;
  const [iconFitState, setIconFitState] = useState({ key: fitKey, fit: 1 });
  const iconFit = iconFitState.key === fitKey ? iconFitState.fit : 1;
  useLayoutEffect(() => {
    const list = iconListRef.current;
    const items = list ? [...list.children] : [];
    if (!items.length || !list.clientHeight) return;
    const top = Math.min(...items.map(item => item.offsetTop));
    const bottom = Math.max(...items.map(item => item.offsetTop + item.offsetHeight));
    if (bottom - top <= list.clientHeight + 1) return;
    const next = Math.max(0.45, iconFit * (list.clientHeight / (bottom - top)) * 0.98);
    if (next < iconFit - 0.005) setIconFitState({ key: fitKey, fit: next });
  });
  const metricFont = (() => {
    const k = normalizeFamilyKey(family);
    return { family: numericTypography?.fontFamily || familyFont(k, 'numeric').css || fontFamily, weight: numericTypography?.weight || familyFont(k, 'numeric').weight || 600 };
  })();
  useEffect(() => {
    let alive = true;
    const remeasure = () => { if (alive) { widthCache.clear(); setFontsReady(n => n + 1); } };
    // Lote B (21/11): a fonte serifada do Editorial só começa a carregar
    // quando é usada; fonts.ready já estava resolvido e a medida ficava com a
    // fonte de reserva, mais estreita ("Terça a domingo" cortado). Carrega a
    // fonte do valor explicitamente e mede de novo a cada carga concluída.
    document.fonts?.load?.(`${metricFont.weight} 100px ${metricFont.family}`).then(remeasure, () => {});
    document.fonts?.ready?.then(remeasure);
    document.fonts?.addEventListener?.('loadingdone', remeasure);
    return () => { alive = false; document.fonts?.removeEventListener?.('loadingdone', remeasure); };
  }, [metricFont.family, metricFont.weight]);
  if (artDirectionVersion !== 2) return <LegacyPresentationBlocks blocks={raw} rect={rect} frame={frame} ink={ink} background={background} fontFamily={fontFamily} family={family} accent={accent} numericTypography={numericTypography} onChange={onChange} forExport={forExport} />;
  const blocks = normalizePresentationBlocks(raw);
  if (!blocks.length || !rect) return null;
  const block = blocks[0];
  const unit = frame.w / (frame.h >= frame.w ? 1080 : 1920);
  // O Livre social usa um piso próprio de leitura em 1080, sem mudar os
  // tamanhos da apresentação ou dos carrosséis que já existem.
  const readable = px => Math.max(px, Number(minFontPx) || 0) * unit;
  const readableFit = px => Math.max(px, (Number(minFontPx) || 0) * unit);
  const fontSize = readable(26);
  // Tratamento de evidência da família (fios, zebra, painel, numeração).
  const key = normalizeFamilyKey(family);
  // Reteste 22/11: números e fios dos blocos seguem o destaque da marca própria.
  const st = evidenceStyleForBrand(familyEvidenceStyle(key, paletteOverrides), paletteOverrides?.accent, background);
  const panel = st.panel;
  const ruleColor = st.metricRuleColor || accent || ink;
  const headerFont = familyFont(key, st.headerRole === 'display' ? 'display' : st.headerRole === 'label' ? 'label' : 'text');
  const numberFont = numericTypography?.fontFamily || familyFont(key, 'numeric').css || fontFamily;
  const panelInk = panel ? st.ink : ink;
  // Spec 1.1 (entrega 4): descrição das colunas com piso de 25 px e 4,5:1.
  const detailSurface = panel ? st.panelColor : background;
  const metricDetail = evidenceDetailInk(panelInk, detailSurface, st.detailOpacity);
  const stepBody = evidenceDetailInk(panelInk, detailSurface, st.stepBodyOpacity);
  const roman = ['I', 'II', 'III', 'IV', 'V'];
  // Valor da métrica cabe numa linha da coluna (mesmo cálculo da galeria).
  const metricColumnPx = (count) => {
    const cols = metricsGridColumns(count, frame.h > frame.w);
    return ((rect.w / 100) * frame.w - (cols - 1) * 28 * unit) / cols - (panel ? 52 * unit : 0);
  };
  const marker = (index) => st.stepMarker === 'roman' ? roman[index] : st.stepMarker === 'code' ? `0${index + 1}/` : String(index + 1).padStart(2, '0');
  const stepColumns = frame.h === frame.w ? Math.min(block.items?.length || 1, 2)
    : frame.h > frame.w ? ((block.items?.length || 0) > 3 ? 2 : 1) : Math.min(block.items?.length || 1, 4);
  // Paisagem com mais etapas que colunas (5): linhas iguais e a última centralizada.
  const stepGrid = frame.h < frame.w ? balancedStepGrid(block.items?.length, 4) : null;
  const balancedSteps = stepGrid?.span === 2;
  // Item 18 (09/12): letra e colunas das etapas pela zona deste slide.
  const stepMarkerBase = st.stepMarker === 'pill' ? 20 : (st.stepMarkerPx || 40);
  // No Livre a composição mede o quadro e fura a grade na altura dele
  // (free-design.js, evidenceContentH): lá as etapas ficam no corpo medido.
  const stepFit = block.type === 'steps' && rect && fitSteps ? stepBoardFit({
    items: block.items || [], zoneW: (rect.w / 100) * frame.w, zoneH: (rect.h / 100) * frame.h, unit,
    columns: balancedSteps ? stepGrid.columns : stepColumns, gapPx: 24 * unit, fontFamily,
    markerPx: stepMarkerBase, markerPadPx: st.stepMarker === 'pill' ? 16 : 0, bodyPx: Math.max(26, st.detailPx),
    panel, minFontPx: Number(minFontPx) || 0,
  }) : { scale: 1, columns: stepColumns };
  const stepScale = stepFit.scale;
  const stepsStacked = stepFit.columns === 1 && (balancedSteps || stepColumns > 1);
  const stepRows = Math.ceil((block.items?.length || 1) / (stepsStacked ? 1 : balancedSteps ? stepGrid.columns : stepColumns));
  const editable = !forExport && !!onChange;
  const commitBlock = (path, value) => {
    const next = JSON.parse(JSON.stringify(blocks));
    let parent = next[0];
    path.slice(0, -1).forEach((key) => { parent = parent[key]; });
    parent[path[path.length - 1]] = value;
    if (!normalizePresentationBlocks(next).length) return false;
    onChange(next);
    return true;
  };
  // Blocos da fase 3: tinta forte (título do slide no modo livre) e destaque
  // medidos contra a superfície onde o bloco fica, como os outros blocos.
  const strong = evidenceDetailInk(strongInk || panelInk, detailSurface, 1).color;
  const accentInk = accentInkOnSurface(st.accent, detailSurface, minimumTextContrast);
  const displayFont = numericTypography?.fontFamily || familyFont(key, 'display').css || fontFamily;
  const displayWeight = numericTypography?.weight || familyFont(key, 'display').weight || 600;
  const zonePx = { w: (rect.w / 100) * frame.w, h: (rect.h / 100) * frame.h };
  // Âncora da citação e do número grande (modo livre): começo ou fim da zona.
  const justify = anchor === 'start' ? 'flex-start' : anchor === 'end' ? 'flex-end' : 'center';
  // Quadrado: duas colunas, como no Feed; quatro colunas de 1/4 da largura
  // quebravam as palavras no meio ("respond/e", ZEUS 9).
  const iconColumns = frame.h >= frame.w ? Math.min(block.items?.length || 1, 2) : (block.items?.length || 1);
  const iconTextFit = Math.max(0.82, iconFit);
  const iconGap = 48 * unit * Math.max(0.6, iconFit);
  const iconBase = iconBadgeSize({ zoneWidthPx: zonePx.w, columns: iconColumns, gapPx: iconGap, unit, panelPadPx: panel ? 52 * unit : 0 });
  const iconSize = { badge: Math.round(iconBase.badge * iconFit), glyph: Math.round(iconBase.glyph * iconFit) };
  const badgeColor = mixSolid(st.accent, detailSurface, 0.14);
  const badgeInk = accentInkOnSurface(st.accent, badgeColor, 3);
  // Famílias com grade (Suíço, Técnico): a zona do quadro fica sem fundo para
  // a grade aparecer no espaço livre (09/12, item 19), mas o conteúdo mantém o
  // fundo do slide: fio da grade não corta texto (M6, reteste 04/12).
  const knockout = !panel && st.boardBackground === 'transparent' ? { backgroundColor: background } : {};
  const panelBox = panel ? { backgroundColor: st.panelColor, borderRadius: st.radius * unit, padding: `${36 * unit}px ${40 * unit}px`, boxSizing: 'border-box' } : knockout;
  const inner = { w: zonePx.w - (panel ? 80 * unit : 0), h: zonePx.h - (panel ? 72 * unit : 0) };
  // Gráficos nativos: apresentação e Livre social, direção v2 (allowChart). Qualquer
  // dúvida na leitura das células desenha a tabela de sempre.
  const chart = allowChart && block.type === 'comparison' ? chartModel(block, { lang }) : null;
  // Tabela de 5 ou 6 colunas (defeitos 09/12, item 10): letra e respiro
  // menores para caber na largura; até 4 colunas, nada muda.
  const wideTable = block.type === 'comparison' && block.headers.length > 4;
  const tablePad = wideTable ? `${12 * unit}px ${12 * unit}px` : `${14 * unit}px ${18 * unit}px`;
  const cell = (value, path, label, style, attrs) => <EditableCell
    key={path.join('.')}
    value={value}
    label={label}
    style={style}
    attrs={attrs}
    onCommit={editable ? (text) => commitBlock(path, text) : undefined}
  />;
  // Controle de formato (tabela, barras, linha, rosca): irmão do quadro, fora
  // da área com overflow hidden, logo acima dela.
  const formatOptions = editable && allowChart && block.type === 'comparison' && block.variant !== 'pairs' && comparisonVariant(block) !== 'pairs'
    ? [['table', 'Tabela'], ['bar', 'Barras'], ['line', 'Linha'], ['donut', 'Rosca']] : null;
  const drawn = chart?.ok ? chart.kind : 'table';
  const formatHeight = 52 * unit;
  const showFormat = () => setFormatVisible(true);
  const hideFormat = (event) => { if (!event?.currentTarget?.contains?.(event.relatedTarget)) setFormatVisible(false); };
  const formatControl = formatOptions && <div role="group" aria-label="Formato do quadro" data-vc-chart-format
    onFocus={showFormat} onBlur={hideFormat} onPointerEnter={showFormat} onPointerLeave={hideFormat}
    style={{ position: 'absolute', left: `${rect.x}%`, top: `max(0px, calc(${rect.y}% - ${formatHeight + 8 * unit}px))`, zIndex: 6,
      display: 'flex', gap: 4, padding: 4, borderRadius: 10, backgroundColor: 'var(--bg-card, #FFFFFF)', border: '1px solid var(--border, rgba(0,0,0,0.16))',
      fontFamily: 'var(--font-ui, system-ui, sans-serif)', fontSize: 13, lineHeight: 1, opacity: formatVisible ? 1 : 0, transition: 'opacity 120ms ease' }}>
    {formatOptions.map(([kind, label]) => {
      const state = chartOptionState(block, kind, { lang });
      const pressed = drawn === kind;
      return <button key={kind} type="button" aria-pressed={pressed} disabled={!state.enabled} title={state.enabled ? undefined : state.reason}
        // Tabela também limpa um chart gravado que não está sendo desenhado (célula não numérica).
        onClick={(event) => { event.stopPropagation(); if (!pressed || (kind === 'table' && block.chart)) onChange([blockWithChart(block, kind), ...blocks.slice(1)]); }}
        style={{ minHeight: 32, padding: '6px 10px', borderRadius: 7, border: 0, cursor: state.enabled ? 'pointer' : 'not-allowed',
          backgroundColor: pressed ? 'var(--accent, #4F46E5)' : 'transparent', color: pressed ? '#FFFFFF' : 'var(--text-primary, #111111)', opacity: state.enabled ? 1 : 0.45, font: 'inherit' }}>{label}</button>;
    })}
  </div>;
  return <>{formatControl}<div
    onFocus={formatOptions ? showFormat : undefined}
    onBlur={formatOptions ? hideFormat : undefined}
    onPointerEnter={formatOptions ? showFormat : undefined}
    onPointerLeave={formatOptions ? hideFormat : undefined}
    onPointerDown={formatOptions ? (event) => { if (event.pointerType === 'touch') showFormat(); } : undefined}
    data-vc-quality-zone="evidence"
    data-vc-layer="blocks"
    data-vc-presentation-block={block.type}
    data-vc-evidence-surface="true"
    data-vc-evidence-design={family}
    style={{ position: 'absolute', left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%`,
      boxSizing: 'border-box', overflow: 'hidden', zIndex: Number.isFinite(layerZ) ? layerZ : 5, color: ink, backgroundColor: panel || st.boardBackground === 'transparent' ? 'transparent' : background,
      fontFamily, fontSize, lineHeight: 1.4, textAlign: 'left', textShadow: 'none' }}
  >
    {chart?.ok ? <PresentationChart model={chart} zonePx={zonePx} unit={unit} panelInk={panelInk} strongInk={strongInk ? strong : panelInk} accentInk={accentInk}
      surface={detailSurface} fontFamily={fontFamily} numberFont={numberFont} readable={readable} cell={cell}
      panelBox={panelBox} padPx={panel ? { w: 80 * unit, h: 72 * unit } : { w: 0, h: 0 }}/>
    : block.type === 'comparison' && strongInk && comparisonVariant(block) === 'pairs' ? (() => {
      // Direção de arte, parte 5 (modo livre): personalidade em duas colunas,
      // "traço / sem ser…". Traço na cor de destaque (4,5:1 sobre a superfície),
      // negação na tinta do texto, sem zebra nem fios; cabeçalho como rótulo.
      const traitInk = accentInkOnSurface(st.accent, detailSurface, 4.5);
      const pairType = COMPARISON_PAIRS_TYPE;
      const pad = `${pairType.rowPadding * unit}px ${pairType.columnPadding * unit}px ${pairType.rowPadding * unit}px 0`;
      return <table aria-label="Comparação" data-vc-comparison-variant="pairs" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: readable(pairType.bodyPx), color: panelInk, ...panelBox }}>
        <thead><tr>{block.headers.map((value, col) => <th key={col} scope="col" style={{ textAlign: 'left', padding: `0 ${pairType.columnPadding * unit}px ${pairType.headerPadding * unit}px 0`, fontFamily, fontWeight: 600, fontSize: readable(pairType.headerPx), letterSpacing: '0.12em', textTransform: 'uppercase', color: metricDetail.color }}>
          {cell(value, ['headers', col], `cabeçalho ${col + 1}`)}
        </th>)}</tr></thead>
        <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, col) => <td key={col} style={{ verticalAlign: 'top', padding: pad, fontWeight: col === 0 ? 500 : 400, color: col === 0 ? traitInk : panelInk }}>
          {cell(value, ['rows', rowIndex, col], `linha ${rowIndex + 1}, coluna ${col + 1}`)}
        </td>)}</tr>)}</tbody>
      </table>;
    })() : block.type === 'comparison' ? <table aria-label="Comparação" data-vc-comparison-columns={block.headers.length} style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: wideTable ? readable(22) : 'inherit', color: panelInk,
      ...(panel ? { backgroundColor: st.panelColor, borderRadius: st.radius * unit, overflow: 'hidden', boxShadow: st.offsetShadow ? `${10 * unit}px ${10 * unit}px 0 ${st.offsetShadow}` : 'none' } : knockout) }}>
      <thead><tr>{block.headers.map((value, col) => <th key={col} scope="col" style={{ textAlign: 'left', verticalAlign: 'bottom', padding: tablePad, borderBottom: `${Math.max(1, st.headerRule * unit)}px solid ${panelInk}`,
        fontFamily: headerFont.css, fontWeight: st.headerRole === 'display' ? headerFont.weight : 600, fontSynthesisWeight: 'none',
        fontSize: readable((st.headerRole === 'label' ? 19 : st.headerRole === 'display' ? 30 : 23) - (wideTable ? 3 : 0)),
        textTransform: st.headerCase === 'upper' ? 'uppercase' : 'none', letterSpacing: `${st.headerTracking}em` }}>
        {cell(value, ['headers', col], `cabeçalho ${col + 1}`)}
      </th>)}</tr></thead>
      <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex} style={{ backgroundColor: rowIndex % 2 === 0 ? st.zebra : 'transparent' }}>{row.map((value, col) => <td key={col} style={{ verticalAlign: 'top', padding: tablePad, borderBottom: `${Math.max(1, unit)}px solid ${panel ? 'rgba(0,0,0,0.12)' : 'rgba(127,127,127,0.3)'}`, fontWeight: col === 0 ? 600 : 400,
        ...(col === 0 && key === 'technical' ? { fontFamily: numberFont, fontSize: readable(wideTable ? 20 : 23) } : {}) }}>
        {cell(value, ['rows', rowIndex, col], `linha ${rowIndex + 1}, coluna ${col + 1}`)}
      </td>)}</tr>)}</tbody>
    </table> : block.type === 'metrics' ? <div style={{ display: 'grid', gridTemplateColumns: `repeat(${metricsGridColumns(block.items.length, frame.h > frame.w)}, minmax(0, 1fr))`, gap: 28 * unit,
      // Reteste real 04/12 (M8): com mais de uma linha de números, as linhas
      // dividem a altura da zona do quadro em vez de ficarem coladas no topo
      // (5 números terminavam em 54% da zona, com o resto vazio).
      ...(Math.ceil(block.items.length / metricsGridColumns(block.items.length, frame.h > frame.w)) > 1 ? { height: '100%', gridAutoRows: 'minmax(min-content, 1fr)' } : {}) }}>
      {block.items.map((item, index) => <div key={index} style={{ minWidth: 0, padding: panel ? `${26 * unit}px` : `${22 * unit}px 0 0`, borderTop: st.metricRule ? `${st.metricRule * unit}px solid ${ruleColor}` : 'none', borderRadius: st.radius * unit, backgroundColor: panel ? st.panelColor : 'transparent', color: panelInk }}>
        {(() => {
          const weight = numericTypography?.weight || familyFont(key, 'numeric').weight || 600;
          const fit = metricRowFit({ values: block.items.map(entry => entry.value), columnPx: metricColumnPx(block.items.length), unit, fontFamily: numberFont, weight })[index];
          return cell(item.value, ['items', index, 'value'], `valor ${index + 1}`, { display: 'block', whiteSpace: fit.wrap ? 'normal' : 'nowrap', overflowWrap: 'normal', fontFamily: numberFont, fontSize: readableFit(fit.fontSize), letterSpacing: '-0.02em', lineHeight: fit.wrap ? 1.1 : 1.18, fontWeight: weight, fontSynthesisWeight: 'none',
            // QA livre-f2: sobre a superfície o número saía no cinza do apoio.
            // No modo livre ele usa a tinta do título, medida contra o quadro.
            ...(strongInk ? { color: strong } : {}) });
        })()}
        {cell(item.label, ['items', index, 'label'], `indicador ${index + 1}`, { display: 'block', fontSize: readable(26), marginTop: 18 * unit, fontWeight: 600 })}
        {item.detail && cell(item.detail, ['items', index, 'detail'], `condição ${index + 1}`, { display: 'block', fontSize: readable(st.detailPx), marginTop: 8 * unit, color: metricDetail.color, opacity: metricDetail.opacity })}
      </div>)}
    </div> : block.type === 'quote' ? (() => {
      const fit = quoteTextFit({ text: block.text, author: block.author, widthPx: inner.w - 8 * unit, heightPx: inner.h, unit, fontFamily: displayFont, weight: displayWeight });
      return <figure style={{ margin: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: justify, color: strong, ...panelBox }}>
        <span aria-hidden style={{ display: 'block', fontFamily: displayFont, fontWeight: displayWeight, fontSize: 96 * unit, lineHeight: 0.62, height: 96 * unit * 0.62, color: accentInk }}>“</span>
        <blockquote style={{ margin: 0 }}>
          {cell(block.text, ['text'], 'citação', { display: 'block', fontFamily: displayFont, fontWeight: displayWeight, fontSynthesisWeight: 'none', fontSize: readableFit(fit.fontSize), lineHeight: 1.18, letterSpacing: '-0.01em', color: strong }, { 'data-vc-quote-text': 'true' })}
        </blockquote>
        {block.author && <figcaption style={{ display: 'flex', gap: 10 * unit, marginTop: 22 * unit, fontSize: readable(26), fontWeight: 600, color: metricDetail.color }}>
          <span aria-hidden>—</span>
          {cell(block.author, ['author'], 'autoria', { display: 'block', fontSize: readable(26), fontWeight: 600, color: metricDetail.color, opacity: metricDetail.opacity }, { 'data-vc-quote-author': 'true' })}
        </figcaption>}
      </figure>;
    })() : block.type === 'bignumber' ? (() => {
      const size = bigNumberFit({ value: block.value, widthPx: inner.w, heightPx: inner.h, unit, fontFamily: displayFont, weight: displayWeight });
      return <div style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: justify, color: strong, ...panelBox }}>
        {cell(block.value, ['value'], 'número', { display: 'block', whiteSpace: 'nowrap', overflowWrap: 'normal', fontFamily: displayFont, fontWeight: displayWeight, fontSynthesisWeight: 'none', fontSize: readableFit(size), lineHeight: 1.02, letterSpacing: '-0.03em', color: accentInk }, { 'data-vc-bignumber-value': 'true' })}
        {cell(block.label, ['label'], 'rótulo do número', { display: 'block', marginTop: 18 * unit, fontSize: 36 * unit, lineHeight: 1.2, fontWeight: 600, color: strong }, { 'data-vc-bignumber-label': 'true' })}
        {block.detail && cell(block.detail, ['detail'], 'apoio do número', { display: 'block', marginTop: 10 * unit, fontSize: readable(Math.max(26, st.detailPx)), lineHeight: 1.35, color: metricDetail.color, opacity: metricDetail.opacity }, { 'data-vc-bignumber-detail': 'true' })}
      </div>;
    })() : block.type === 'icons' ? <ul ref={iconListRef} data-vc-icons-fit={iconFit < 1 ? iconFit.toFixed(2) : undefined} style={{ ...knockout, margin: 0, padding: 0, listStyle: 'none', height: '100%', alignContent: anchor === 'start' ? 'start' : 'center', display: 'grid',
      gridTemplateColumns: `repeat(${iconColumns}, minmax(0, 1fr))`, gap: iconGap }}>
      {block.items.map((item, index) => {
        const Icon = ICON_COMPONENTS[item.icon] || Check;
        const next = PRESENTATION_ICON_NAMES[(PRESENTATION_ICON_NAMES.indexOf(item.icon) + 1) % PRESENTATION_ICON_NAMES.length];
        return <li key={index} style={{ minWidth: 0, color: strong, ...(panel ? { backgroundColor: st.panelColor, borderRadius: st.radius * unit, padding: `${26 * unit * iconFit}px` } : {}) }}>
          <span
            data-vc-icon={item.icon}
            role={editable ? 'button' : undefined}
            tabIndex={editable ? 0 : undefined}
            aria-label={editable ? `Trocar ícone ${index + 1}` : undefined}
            title={editable ? 'Clique para trocar o ícone' : undefined}
            onClick={editable ? (event) => { event.stopPropagation(); commitBlock(['items', index, 'icon'], next); } : undefined}
            onKeyDown={editable ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); commitBlock(['items', index, 'icon'], next); } } : undefined}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: iconSize.badge, height: iconSize.badge, borderRadius: '50%', backgroundColor: badgeColor, marginBottom: 28 * unit * iconFit, cursor: editable ? 'pointer' : undefined }}
          ><Icon aria-hidden="true" size={iconSize.glyph} color={badgeInk} strokeWidth={1.75} /></span>
          {cell(item.title, ['items', index, 'title'], `título do item ${index + 1}`, { display: 'block', fontWeight: 600, fontSize: Math.max(38 * unit * iconTextFit, (Number(minFontPx) || 0) * unit), lineHeight: 1.18, color: strong }, { 'data-vc-icons-title': 'true' })}
          {item.body && cell(item.body, ['items', index, 'body'], `linha do item ${index + 1}`, { display: 'block', marginTop: 12 * unit * iconFit, fontSize: Math.max(Math.max(28, st.detailPx) * unit * iconTextFit, (Number(minFontPx) || 0) * unit), lineHeight: 1.4, color: stepBody.color, opacity: stepBody.opacity }, { 'data-vc-icons-body': 'true' })}
        </li>;
      })}
    </ul> : <ol data-vc-steps-scale={stepScale > 1 ? stepScale.toFixed(2) : undefined} data-vc-steps-stacked={stepsStacked ? 'true' : undefined} style={{ ...knockout, margin: 0, padding: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: `repeat(${stepsStacked ? 1 : balancedSteps ? stepGrid.tracks : stepColumns}, minmax(0, 1fr))`, gap: 24 * unit,
      // Mais de uma linha de etapas: as linhas dividem a altura da zona.
      ...(stepRows > 1 && fitSteps ? { height: '100%', gridAutoRows: 'minmax(min-content, 1fr)' } : {}) }}>
      {block.items.map((item, index) => <li key={index} style={{ minWidth: 0, ...(balancedSteps && !stepsStacked ? { gridColumn: index === stepGrid.lastRowFirst && stepGrid.lastRowStart ? `${stepGrid.lastRowStart} / span 2` : 'span 2' } : {}), borderTop: st.metricRule ? `${Math.max(1, (st.metricRule > 4 ? 6 : 2) * unit)}px solid ${ruleColor}` : 'none', padding: panel ? `${22 * unit}px` : `${16 * unit}px 0 0`, borderRadius: st.radius * unit, backgroundColor: panel ? st.panelColor : 'transparent', color: panelInk }}>
        {!/^[A-Z][.)]?$/.test(item.title) && <span aria-hidden style={{ display: st.stepMarker === 'pill' ? 'inline-block' : 'block', fontFamily: numberFont, fontSize: readable(stepMarkerBase * stepScale), lineHeight: 1, marginBottom: 14 * unit * stepScale, color: minimumTextContrast > 3 ? accentInk : st.accent,
          // Item 20 (09/12): no Luxo o romano fica de pé e maior; em itálico a
          // 40 px o traço fino do V sumia e IV/V não pareciam o I.
          fontStyle: st.stepMarker === 'roman' && !st.stepMarkerUpright ? 'italic' : 'normal',
          ...(st.stepMarkerUpright ? { fontOpticalSizing: 'none', fontWeight: 500, fontSynthesisWeight: 'none' } : {}),
          ...(st.stepMarker === 'pill' ? { backgroundColor: st.accent, color: st.pillInk, borderRadius: 40 * unit, padding: `${8 * unit * stepScale}px ${16 * unit * stepScale}px` } : {}) }}>{marker(index)}</span>}
        {cell(item.title, ['items', index, 'title'], `etapa ${index + 1}`, { display: 'block', fontWeight: 600, fontSize: 28 * unit * stepScale, lineHeight: 1.2 })}
        {item.body && cell(item.body, ['items', index, 'body'], `explicação da etapa ${index + 1}`, { display: 'block', fontSize: readable(Math.max(26, st.detailPx) * stepScale), marginTop: 8 * unit * stepScale, color: stepBody.color, opacity: stepBody.opacity })}
      </li>)}
    </ol>}
  </div></>;
}

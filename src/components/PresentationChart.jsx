// Gráficos nativos (docs/superpowers/specs/2026-12-01-graficos-nativos-design.md):
// desenha a tabela numérica como barras, linha ou rosca. Todo texto é a
// própria célula (HTML editável), nunca <text> de SVG; barras são blocos de
// cor sólida e linha e rosca são SVG simples, que a exportação desenha igual
// (prova em tests/e2e/chart-svg-export-proof.spec.js). Barras e linha partem
// do zero; sem eixo com marcações, sem tendência, sem total calculado.
import React, { useId } from 'react';
import { wcagContrast } from '../utils/wcag.js';

const HEX = /^#[0-9a-f]{6}$/i;
/** Mistura sólida de duas cores hex (t = 1 é `a`). */
function mix(a, b, t) {
  if (!HEX.test(a) || !HEX.test(b)) return a;
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const A = rgb(a); const B = rgb(b);
  return `#${A.map((c, i) => Math.round(c * t + B[i] * (1 - t)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
const readsOn = (color, surface) => !HEX.test(color) || !HEX.test(surface) || wcagContrast(color, surface) >= 3;

/** Cores das séries: destaque, depois o destaque misturado à superfície (70% e 45%), cada uma com 3:1. */
export function chartSeriesColors(accent, surface, ink, count) {
  return [1, 0.7, 0.45].slice(0, count).map((t) => {
    const color = t === 1 ? accent : mix(accent, surface, t);
    return readsOn(color, surface) ? color : ink;
  });
}

/** Grupos de uma escala; séries de mesma cor no mesmo grupo viram um gráfico cada. */
function splitGroups(groups, colors) {
  return groups.flatMap(group => (new Set(group.map(index => colors[index])).size === group.length ? [group] : group.map(index => [index])));
}

const KIND_LABEL = { bar: 'Gráfico de barras', line: 'Gráfico de linha', donut: 'Gráfico de rosca' };
const hidden = { position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 };

export default function PresentationChart({ model, zonePx, unit, panelInk, strongInk, accentInk, surface, fontFamily, numberFont, readable, cell, panelBox = {}, padPx = { w: 0, h: 0 } }) {
  const id = useId();
  const describedBy = `${id}-dados`;
  const colors = chartSeriesColors(accentInk, surface, panelInk, model.series.length);
  const groups = model.kind === 'donut' ? [[0]] : splitGroups(model.groups, colors);
  const gap = 28 * unit;
  const valueFont = readable(28);
  const labelFont = readable(26);
  const inner = { w: zonePx.w - padPx.w, h: zonePx.h - padPx.h };
  const groupW = (inner.w - (groups.length - 1) * gap) / groups.length;
  const lineH = 1.25;
  // Folga para a linha do valor: a métrica da fonte varia entre a tela e a
  // captura da exportação, e o quadro corta o que passa da área.
  const valueBox = valueFont * 1.5 + 18 * unit;
  const catBox = labelFont * lineH * 3 + 14 * unit;
  const legendBox = labelFont * 1.4 + 18 * unit;
  const valueCell = (s, i, style = {}) => cell(model.series[s].labels[i], ['rows', i, s + 1], `linha ${i + 1}, coluna ${s + 2}`,
    { display: 'block', fontFamily: numberFont, fontSize: style.fontSize || valueFont, fontWeight: 600, lineHeight: lineH, color: strongInk, whiteSpace: 'nowrap', ...style });
  const categoryCell = (i, columnW) => cell(model.categories[i], ['rows', i, 0], `linha ${i + 1}, coluna 1`,
    { display: 'block', maxWidth: columnW, whiteSpace: 'normal', overflowWrap: 'break-word', fontSize: labelFont, lineHeight: lineH, color: panelInk, textAlign: 'center', margin: '0 auto' },
    { 'data-vc-chart-category': String(i) });
  const legend = (group) => <div data-vc-chart-legend style={{ display: 'flex', flexWrap: 'wrap', gap: `${10 * unit}px ${28 * unit}px`, marginBottom: 18 * unit }}>
    {group.map(s => <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 10 * unit, fontSize: labelFont, color: panelInk }}>
      <span aria-hidden style={{ width: 22 * unit, height: 22 * unit, borderRadius: 4 * unit, backgroundColor: colors[s], flex: 'none' }}/>
      {cell(model.series[s].name, ['headers', s + 1], `cabeçalho ${s + 2}`, { display: 'block', fontSize: labelFont, fontWeight: 600 })}
    </span>)}
  </div>;

  // Com mais de um gráfico lado a lado, cada um diz qual coluna mostra.
  const legendFor = group => group.length > 1 || groups.length > 1;
  const barGroup = (group, gi) => {
    const hasLegend = legendFor(group);
    const plotH = Math.max(0, inner.h - (hasLegend ? legendBox : 0) - catBox - valueBox);
    const max = Math.max(...group.flatMap(s => model.series[s].values));
    const columnW = groupW / model.categories.length;
    const barW = Math.min((columnW * 0.8) / group.length, 180 * unit);
    // Valor mais largo que a barra encosta no vizinho: o tamanho desce até o
    // piso de leitura (estimativa de largura por caractere, monoespaçada na pior hipótese).
    const longest = Math.max(...group.flatMap(s => model.series[s].labels.map(label => label.length)));
    // Uma série: o valor cabe na coluna inteira; várias: cabe na barra.
    const room = group.length > 1 ? barW + 6 * unit : columnW - 12 * unit;
    const groupValueFont = Math.max(readable(26), Math.min(valueFont, room / (longest * 0.62)));
    return <div key={gi} data-vc-chart-group={String(gi)} style={{ width: groupW, height: '100%', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      {hasLegend && legend(group)}
      <div style={{ display: 'flex', alignItems: 'flex-end', height: plotH + valueBox, borderBottom: `${Math.max(1, 2 * unit)}px solid ${panelInk}` }}>
        {model.categories.map((_, i) => <div key={i} style={{ width: columnW, display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 8 * unit }}>
          {group.map(s => {
            const height = max > 0 ? (model.series[s].values[i] / max) * plotH : 0;
            return <div key={s} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', width: barW }}>
              {valueCell(s, i, { textAlign: 'center', marginBottom: 10 * unit, fontSize: groupValueFont })}
              <div data-vc-chart-bar="true" data-series={String(s)} data-index={String(i)} style={{ width: barW, height: Math.round(height * 100) / 100, backgroundColor: colors[s] }}/>
            </div>;
          })}
        </div>)}
      </div>
      <div style={{ display: 'flex', paddingTop: 14 * unit }}>
        {model.categories.map((_, i) => <div key={i} style={{ width: columnW, padding: `0 ${6 * unit}px`, boxSizing: 'border-box' }}>{categoryCell(i, columnW - 12 * unit)}</div>)}
      </div>
    </div>;
  };

  const lineGroup = (group, gi) => {
    const hasLegend = legendFor(group);
    const plotH = Math.max(0, inner.h - (hasLegend ? legendBox : 0) - catBox - valueBox * group.length);
    const max = Math.max(...group.flatMap(s => model.series[s].values));
    const columnW = groupW / model.categories.length;
    const pad = 12 * unit;
    const x = i => columnW * i + columnW / 2;
    const y = v => (max > 0 ? plotH - (v / max) * plotH : plotH);
    const top = valueBox * group.length;
    return <div key={gi} data-vc-chart-group={String(gi)} style={{ width: groupW, height: '100%', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      {hasLegend && legend(group)}
      <div style={{ position: 'relative', height: plotH + top, borderBottom: `${Math.max(1, 2 * unit)}px solid ${panelInk}` }}>
        {/* SVG em fluxo, sem deslocamento próprio: a captura da exportação
            desenhava mais abaixo o SVG posicionado por top, margem ou div
            absoluta. Um espaçador faz a altura dos valores. */}
        <div aria-hidden style={{ height: top - pad }}/>
        <svg aria-hidden width={groupW} height={plotH + pad * 2} viewBox={`0 ${-pad} ${groupW} ${plotH + pad * 2}`} style={{ display: 'block' }}>
          {group.map(s => <g key={s}>
            <polyline data-vc-chart-line={String(s)} points={model.series[s].values.map((v, i) => `${Math.round(x(i) * 100) / 100},${Math.round(y(v) * 100) / 100}`).join(' ')}
              fill="none" stroke={colors[s]} strokeWidth={6 * unit} strokeLinejoin="round" strokeLinecap="round"/>
            {model.series[s].values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={9 * unit} fill={colors[s]}/>)}
          </g>)}
        </svg>
        {group.map((s, order) => model.series[s].values.map((v, i) => <div key={`${s}-${i}`} data-vc-chart-point={`${s}-${i}`}
          style={{ position: 'absolute', left: x(i) - columnW / 2, width: columnW, top: Math.max(0, top + y(v) - valueBox * (group.length - order) - 6 * unit), textAlign: 'center' }}>
          {valueCell(s, i, { textAlign: 'center', color: group.length > 1 ? colors[s] : strongInk })}
        </div>))}
      </div>
      <div style={{ display: 'flex', paddingTop: 14 * unit }}>
        {model.categories.map((_, i) => <div key={i} style={{ width: columnW, padding: `0 ${6 * unit}px`, boxSizing: 'border-box' }}>{categoryCell(i, columnW - 12 * unit)}</div>)}
      </div>
    </div>;
  };

  const donut = () => {
    const values = model.series[0].values;
    const total = values.reduce((sum, v) => sum + v, 0);
    const size = Math.max(0, Math.min(inner.h, inner.w * 0.42));
    const r = size / 2; const hole = r * 0.56; const pad = 8;
    const sliceColors = values.map((_, i) => {
      const options = [accentInk, mix(accentInk, surface, 0.7), mix(accentInk, surface, 0.45), panelInk, mix(panelInk, surface, 0.6)];
      const color = options[i % options.length];
      return readsOn(color, surface) ? color : panelInk;
    });
    let angle = -Math.PI / 2;
    const point = (a, radius) => `${(r + radius * Math.cos(a)).toFixed(2)} ${(r + radius * Math.sin(a)).toFixed(2)}`;
    const slices = values.map((v, i) => {
      const sweep = total > 0 ? (v / total) * Math.PI * 2 : 0;
      const start = angle; angle += sweep;
      if (sweep <= 0) return null;
      // Fatia única (100%): dois meios arcos, que o SVG desenha.
      const end = sweep >= Math.PI * 2 - 1e-6 ? start + Math.PI * 2 - 1e-4 : angle;
      const large = end - start > Math.PI ? 1 : 0;
      const d = `M ${point(start, r)} A ${r} ${r} 0 ${large} 1 ${point(end, r)} L ${point(end, hole)} A ${hole} ${hole} 0 ${large} 0 ${point(start, hole)} Z`;
      return <path key={i} data-vc-chart-slice={String(i)} d={d} fill={sliceColors[i]}/>;
    });
    return <div data-vc-chart-group="0" style={{ display: 'flex', alignItems: 'center', gap: 48 * unit, height: '100%' }}>
      <svg aria-hidden width={size + pad * 2} height={size + pad * 2} viewBox={`${-pad} ${-pad} ${size + pad * 2} ${size + pad * 2}`} style={{ flex: 'none' }}>{slices}</svg>
      <div data-vc-chart-legend style={{ display: 'flex', flexDirection: 'column', gap: 16 * unit, minWidth: 0 }}>
        {model.categories.map((_, i) => <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 14 * unit, fontSize: labelFont, color: panelInk }}>
          <span aria-hidden style={{ width: 22 * unit, height: 22 * unit, borderRadius: 4 * unit, backgroundColor: sliceColors[i], flex: 'none', alignSelf: 'center' }}/>
          {cell(model.categories[i], ['rows', i, 0], `linha ${i + 1}, coluna 1`, { display: 'block', fontSize: labelFont, lineHeight: lineH, whiteSpace: 'normal', overflowWrap: 'break-word' }, { 'data-vc-chart-category': String(i) })}
          {valueCell(0, i)}
        </div>)}
      </div>
    </div>;
  };

  const description = model.series.map(series => `${model.series.length > 1 ? `${series.name}: ` : ''}${model.categories.map((category, i) => `${category}, ${series.labels[i]}`).join('; ')}.`).join(' ');
  return <div role="figure" aria-label={`${KIND_LABEL[model.kind]}: ${model.series.map(series => series.name).join(', ')}.`} aria-describedby={describedBy}
    data-vc-chart={model.kind} style={{ position: 'relative', width: '100%', height: '100%', boxSizing: 'border-box', fontFamily, color: panelInk, ...panelBox }}>
    <p id={describedBy} style={hidden}>{description}</p>
    {model.kind === 'donut' ? donut() : <div style={{ display: 'flex', gap, height: '100%' }}>
      {groups.map((group, gi) => (model.kind === 'line' ? lineGroup(group, gi) : barGroup(group, gi)))}
    </div>}
  </div>;
}

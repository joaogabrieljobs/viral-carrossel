import React from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Slider } from '../ui/primitives.jsx';
import { TextOverlayEditor } from './TextAreaPanel.jsx';
import { FontFamilySelect } from '../ui/font-pickers.jsx';
import {
  ELEMENT_CATALOG,
  normalizeOverlays,
  updateOverlayOnSlide,
} from '../../utils/card-overlays.js';

/**
 * Painel estilo Canva — grelha de elementos para inserir no card activo.
 */
export function ElementsPanel({
  slide = null,
  brand = {},
  selectedOverlayId = null,
  onInsert = () => {},
  onRemove = () => {},
  onUpdate = () => {},
  onSelect = () => {},
  onAddPhotos = null,
  toast,
}) {
  const overlays = normalizeOverlays(slide?.overlays);
  const selected = overlays.find((o) => o.id === selectedOverlayId) || null;
  const groups = React.useMemo(() => {
    const map = new Map();
    for (const item of ELEMENT_CATALOG) {
      if (!map.has(item.group)) map.set(item.group, []);
      map.get(item.group).push(item);
    }
    return [...map.entries()];
  }, []);

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="vc-hint">
        Clique para inserir. No card: arraste, Delete remove. Abaixo, edite o texto e as cores do item selecionado.
      </p>

      {onAddPhotos ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="vc-caps">Fotos</div>
          <button
            type="button"
            className="vc-btn vc-btn-ghost"
            onClick={onAddPhotos}
            style={{ width: '100%', minHeight: 44, justifyContent: 'center', gap: 8 }}
          >
            <ImagePlus size={14} /> Adicionar fotos
          </button>
          <p className="vc-hint vc-hint--sm" style={{ margin: 0 }}>
            Uma ou várias, além da foto principal. No card: arraste para posicionar.
          </p>
        </div>
      ) : null}

      {groups.map(([group, items]) => (
        <div key={group} style={{ display: 'grid', gap: 8 }}>
          <div className="vc-caps">
            {group}
          </div>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 8,
          }}>
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onInsert(item.factory());
                  toast?.(`${item.label} inserido no card.`, 'success', 2500);
                }}
                title={item.hint}
                className="vc-panel-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'stretch',
                  gap: 8,
                  padding: 10,
                  minHeight: 96,
                }}
                onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.97)'; }}
                onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; }}
              >
                <ElementPreview kind={item.preview} />
                <span className="vc-title-sm">
                  {item.label}
                </span>
                <span className="vc-caps">
                  {item.hint}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}

      {selected ? (
        <OverlayEditor
          overlay={selected}
          brand={brand}
          onChange={(patch) => {
            const next = updateOverlayOnSlide(slide, selected.id, patch);
            onUpdate(next.overlays);
          }}
          onRemove={() => onRemove(selected.id)}
        />
      ) : null}

      {overlays.length ? (
        <div style={{
          marginTop: 4, paddingTop: 12, borderTop: '1px solid var(--hairline)',
          display: 'grid', gap: 6,
        }}>
          <div className="vc-caps">
            Neste card · {overlays.length}
          </div>
          {overlays.map((ov, idx) => (
            <div
              key={ov.id}
              className={`vc-panel-card vc-panel-card--quiet ${ov.id === selectedOverlayId ? 'is-selected' : ''}`}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px' }}
            >
              <button
                type="button"
                onClick={() => onSelect(ov.id)}
                className="vc-title-sm"
                style={{
                  flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8,
                  background: 'transparent', border: 0, padding: 0, cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                {ov.type === 'image' && ov.imageSrc ? (
                  <img src={ov.imageSrc} alt="" style={{ width: 22, height: 22, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />
                ) : null}
                {ov.type === 'rule' ? (
                  <span
                    aria-hidden
                    style={{
                      width: 22,
                      height: Math.max(2, Math.min(10, Number(ov.thickness) || 2)),
                      background: ov.color,
                      borderRadius: 99,
                      flexShrink: 0,
                    }}
                  />
                ) : null}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {ov.type === 'cta' ? (ov.text || 'CTA') : ov.type === 'rule' ? 'Traço' : ov.type === 'image' ? 'Foto' : (ov.text || 'Texto').split('\n')[0]}
                </span>
              </button>
              <span className="vc-hint vc-hint--sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
                #{idx + 1}
              </span>
              <button
                type="button"
                aria-label="Remover elemento"
                onClick={() => onRemove(ov.id)}
                className="vc-btn vc-btn-danger vc-btn-sm"
                style={{ width: 36, padding: 0 }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function OverlayEditor({ overlay, onChange, onRemove, brand }) {
  if (overlay.type === 'text') {
    return (
      <div data-vc-overlay-editor="">
        <TextOverlayEditor overlay={overlay} brand={brand} onChange={onChange} onRemove={onRemove} />
      </div>
    );
  }
  if (overlay.type === 'image') {
    return (
      <div data-vc-overlay-editor="" className="vc-panel-card vc-panel-card--accent" style={editorBox}>
        <div className="vc-caps">Editar foto</div>
        <Slider
          label="Largura"
          value={Math.max(5, Math.min(150, Math.round(Number(overlay.w) || 40)))}
          min={5}
          max={150}
          onChange={(w) => onChange({ w })}
        />
        <Slider
          label="Cantos"
          value={Math.max(0, Math.min(50, Math.round(Number(overlay.radius) || 0)))}
          min={0}
          max={50}
          onChange={(radius) => onChange({ radius })}
        />
        <button type="button" className="vc-btn vc-btn-danger" onClick={onRemove}>
          <Trash2 size={12} /> Remover foto
        </button>
      </div>
    );
  }
  if (overlay.type === 'rule') {
    return (
      <div data-vc-overlay-editor="" className="vc-panel-card vc-panel-card--accent" style={editorBox}>
        <div className="vc-caps">Editar traço</div>
        <Slider
          label="Espessura"
          value={Math.max(1, Math.min(48, Math.round(Number(overlay.thickness) || 2)))}
          min={1}
          max={48}
          onChange={(thickness) => onChange({ thickness })}
        />
        <Slider
          label="Comprimento"
          value={Math.max(8, Math.min(90, Math.round(Number(overlay.w) || 28)))}
          min={8}
          max={90}
          onChange={(w) => onChange({ w })}
        />
        <label className="vc-label-sm" style={fieldLabel}>
          Cor
          <input
            type="color"
            aria-label="Cor do traço"
            value={toColorInput(overlay.color)}
            onChange={(e) => onChange({ color: e.target.value })}
            style={colorInput}
          />
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {ruleSwatches(brand).map((hex) => {
            const active = toColorInput(overlay.color).toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                aria-label={`Cor ${hex}`}
                title={hex}
                onClick={() => onChange({ color: hex })}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 999,
                  background: hex,
                  border: active ? '2px solid var(--accent)' : '1px solid var(--hairline)',
                  boxShadow: active ? 'inset 0 0 0 2px #fff' : 'none',
                  cursor: 'pointer',
                  padding: 0,
                }}
              />
            );
          })}
        </div>
        <button type="button" className="vc-btn vc-btn-danger" onClick={onRemove}>
          <Trash2 size={12} /> Remover
        </button>
      </div>
    );
  }
  if (overlay.type !== 'cta') return null;
  return (
    <div data-vc-overlay-editor="" className="vc-panel-card vc-panel-card--accent" style={editorBox}>
      <div className="vc-caps">Editar CTA</div>
      <FontFamilySelect label="Fonte da chamada" value={overlay.fontFamily || ''} brand={brand} onChange={fontFamily => onChange({ fontFamily })} />
      <Slider
        label="Tamanho"
        value={Number(overlay.size) || 100}
        min={50}
        max={240}
        onChange={(size) => onChange({ size })}
      />
      <label className="vc-label-sm" style={fieldLabel}>
        Texto
        <input
          className="vc-input"
          value={overlay.text || ''}
          maxLength={80}
          onChange={(e) => onChange({ text: e.target.value })}
        />
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
        <label className="vc-label-sm" style={fieldLabel}>
          Fundo
          <input type="color" value={toColorInput(overlay.bg)} onChange={(e) => onChange({ bg: e.target.value, variant: 'filled' })} style={colorInput} />
        </label>
        <label className="vc-label-sm" style={fieldLabel}>
          Texto
          <input type="color" value={toColorInput(overlay.fg)} onChange={(e) => onChange({ fg: e.target.value })} style={colorInput} />
        </label>
        <label className="vc-label-sm" style={fieldLabel}>
          Borda
          <input type="color" value={toColorInput(overlay.border)} onChange={(e) => onChange({ border: e.target.value })} style={colorInput} />
        </label>
      </div>
      <label className="vc-label-sm" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
        <input
          type="checkbox"
          checked={overlay.arrow !== false}
          onChange={(e) => onChange({ arrow: e.target.checked })}
        />
        Seta
      </label>
      <button type="button" className="vc-btn vc-btn-danger" onClick={onRemove}>
        <Trash2 size={12} /> Remover
      </button>
    </div>
  );
}

/** Só layout: superfície e borda vêm de .vc-panel-card--accent. */
const editorBox = { display: 'grid', gap: 10 };

/** Só layout: tipo e cor vêm de .vc-label-sm. */
const fieldLabel = { display: 'grid', gap: 4, margin: 0 };

const colorInput = {
  width: '100%',
  height: 36,
  border: '1px solid var(--hairline)',
  borderRadius: 8,
  padding: 2,
  background: 'var(--bg-card)',
  cursor: 'pointer',
};

function toColorInput(value) {
  const v = String(value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v;
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  }
  const rgb = v.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (rgb) {
    const hex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `#${hex(rgb[1])}${hex(rgb[2])}${hex(rgb[3])}`;
  }
  return '#111111';
}

function ruleSwatches(brand) {
  const list = [];
  const push = (hex) => {
    if (typeof hex !== 'string' || !hex.trim()) return;
    const color = toColorInput(hex);
    if (!list.some((item) => item.toLowerCase() === color.toLowerCase())) list.push(color);
  };
  push(brand?.accent);
  push(brand?.titleColor);
  // Cores da marca primeiro; depois só neutros. Qualquer outra cor vem do seletor.
  ['#111111', '#FFFFFF', '#8C8C8C', '#D6D6D6'].forEach(push);
  return list.slice(0, 7);
}

/** Fundo neutro das miniaturas; o escuro serve aos elementos claros (para foto). */
const PREVIEW_LIGHT = '#D6D6D6';
const PREVIEW_DARK = '#4A4A4A';

function ElementPreview({ kind }) {
  const base = {
    height: 44,
    borderRadius: 8,
    background: PREVIEW_LIGHT,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  };
  const pill = (style, label = 'CTA ›', dark = false) => (
    <div style={{ ...base, background: dark ? PREVIEW_DARK : PREVIEW_LIGHT }}>
      <span style={{
        padding: '5px 10px', borderRadius: 9999, fontSize: 7, fontWeight: 600,
        letterSpacing: '0.06em', ...style,
      }}>
        {label}
      </span>
    </div>
  );
  if (kind === 'filled') return pill({ background: '#3A3A3A', color: '#fff', border: '1px solid rgba(255,255,255,0.7)' });
  if (kind === 'outline') return pill({ background: 'transparent', color: '#1A1A1A', border: '1px solid #1A1A1A' });
  if (kind === 'glass') {
    return pill({
      background: 'rgba(24,24,24,0.45)', color: '#FFFFFF',
      border: '1px solid rgba(255,255,255,0.7)', backdropFilter: 'blur(4px)',
    }, 'CTA ›', true);
  }
  if (kind === 'ink') return pill({ background: '#0A0A0A', color: '#fff', border: '1px solid rgba(255,255,255,0.3)' }, 'SAIBA ›');
  if (kind === 'cream') return pill({ background: '#EDEDED', color: '#1A1A1A', border: '1px solid rgba(0,0,0,0.2)' }, 'MÉTODO ›');
  if (kind === 'gold') return pill({ background: '#2B2B2B', color: '#FFFFFF', border: '1px solid #A6A6A6' });
  if (kind === 'white') return pill({ background: 'rgba(255,255,255,0.94)', color: '#111111', border: '1px solid #fff' }, 'COMEÇAR ›', true);
  if (kind === 'outline_light') return pill({ background: 'transparent', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.9)' }, 'CTA ›', true);
  if (kind === 'rule' || kind === 'rule_light' || kind === 'rule_accent' || kind === 'rule_medium' || kind === 'rule_long' || kind === 'rule_bold') {
    const lines = {
      rule: { color: '#222222', width: '38%', height: 2 },
      rule_light: { color: 'rgba(255,255,255,0.9)', width: '32%', height: 2, dark: true },
      rule_accent: { color: '#8C8C8C', width: '28%', height: 3, dark: true },
      rule_medium: { color: '#222222', width: '55%', height: 6 },
      rule_long: { color: '#222222', width: '88%', height: 4 },
      rule_bold: { color: '#111111', width: '70%', height: 10 },
    };
    const line = lines[kind];
    return (
      <div style={{ ...base, justifyContent: 'flex-start', paddingLeft: 12, background: line.dark ? PREVIEW_DARK : PREVIEW_LIGHT }}>
        <span style={{ width: line.width, height: line.height, background: line.color, borderRadius: 99 }} />
      </div>
    );
  }
  return <div style={base} />;
}

import React from 'react';
import { AlignLeft, AlignCenter, AlignRight, Trash2, Type } from 'lucide-react';
import { normalizeOverlays, updateOverlayOnSlide } from '../../utils/card-overlays.js';
import { FontFamilySelect } from '../ui/font-pickers.jsx';

/** Criação e edição de textos livres, independentes do título e do subtítulo. */
export function TextAreaPanel({
  slide = null,
  brand = null,
  selectedOverlayId = null,
  onCreate = null,
  onUpdate = () => {},
  onRemove = () => {},
}) {
  const selected = normalizeOverlays(slide?.overlays).find((overlay) => (
    overlay.id === selectedOverlayId && overlay.type === 'text'
  ));

  return (
    <section aria-label="Áreas de texto" style={{ display: 'grid', gap: 12 }}>
      <button
        type="button"
        className="vc-btn vc-btn-primary"
        disabled={!slide || !onCreate}
        onClick={() => onCreate?.()}
        style={{ width: '100%' }}
      >
        <Type size={15} aria-hidden /> Criar texto
      </button>
      <p className="vc-hint vc-hint--sm">
        Control + clique no card para criar texto naquele ponto.
      </p>
      {selected ? (
        <TextOverlayEditor
          overlay={selected}
          brand={brand}
          onChange={(patch) => onUpdate(updateOverlayOnSlide(slide, selected.id, patch).overlays)}
          onRemove={() => onRemove(selected.id)}
        />
      ) : (
        <p className="vc-hint">
          Selecione uma área de texto no card para editar.
        </p>
      )}
    </section>
  );
}

export function TextOverlayEditor({ overlay, onChange, onRemove, brand = null }) {
  return (
    <div className="vc-panel-card vc-panel-card--accent" style={{ display: 'grid', gap: 12 }}>
      <label className="vc-label-sm" style={fieldLabel}>
        Texto da área
        <textarea
          className="vc-input vc-textarea"
          value={overlay.text ?? ''}
          onChange={(event) => onChange({ text: event.target.value })}
          rows={4}
          placeholder="Digite seu texto"
        />
      </label>
      <FontFamilySelect
        label="Fonte deste texto"
        value={overlay.fontFamily || ''}
        onChange={(fontFamily) => onChange({ fontFamily })}
        brand={brand}
      />
      <label className="vc-label-sm" style={fieldLabel}>
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          Tamanho
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{Number(overlay.size).toLocaleString('pt-BR')}</span>
        </span>
        <input
          type="range"
          min={1.5}
          max={8}
          step={0.1}
          value={overlay.size}
          aria-label="Tamanho do texto"
          onChange={(event) => onChange({ size: Number(event.target.value) })}
          style={{ width: '100%', accentColor: 'var(--accent)' }}
        />
      </label>
      <label className="vc-label-sm" style={fieldLabel}>
        Cor do texto
        <input
          type="color"
          value={colorInputValue(overlay.color)}
          onChange={(event) => onChange({ color: event.target.value })}
          style={{
            width: '100%', height: 36, padding: 2, borderRadius: 8,
            border: '1px solid var(--hairline)', background: 'var(--bg-card)', cursor: 'pointer',
          }}
        />
      </label>
      <div role="group" aria-label="Alinhamento do texto" className="vc-seg" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {[
          { value: 'left', label: 'Alinhar à esquerda', Icon: AlignLeft },
          { value: 'center', label: 'Centralizar texto', Icon: AlignCenter },
          { value: 'right', label: 'Alinhar à direita', Icon: AlignRight },
        ].map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={overlay.align === value}
            onClick={() => onChange({ align: value })}
            className="vc-seg-item"
          >
            <Icon size={15} aria-hidden />
          </button>
        ))}
      </div>
      <button type="button" className="vc-btn vc-btn-danger" onClick={onRemove}>
        <Trash2 size={12} aria-hidden /> Remover texto
      </button>
    </div>
  );
}

/** Só layout: tipo e cor vêm de .vc-label-sm. */
const fieldLabel = { display: 'grid', gap: 6, margin: 0 };

function colorInputValue(value) {
  const color = String(value || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  if (/^#[0-9a-f]{3}$/i.test(color)) {
    return `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`;
  }
  return '#3A322C';
}

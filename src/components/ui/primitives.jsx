// Extraído de ViralCarrossel.jsx pelo extrator AST (scripts/extract-module.mjs).
import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import WcagBadge from '../WcagBadge.jsx';

// Slider with dynamic fill
const Slider = ({ label, value, min, max, onChange }) => {
  const pct = ((value - min) / (max - min)) * 100;
  const apply = (v) => {
    const n = +v;
    if (Number.isNaN(n)) return;
    onChange(Math.min(max, Math.max(min, n)));
  };
  return (
    <div>
      <div className="vc-slider-head">
        <span className="vc-slider-head__label">{label}</span>
        <span className="vc-slider-head__value">{value}</span>
      </div>
      <input
        type="range" min={min} max={max} value={value}
        onChange={(e) => apply(e.target.value)}
        onInput={(e) => apply(e.target.value)}
        aria-label={typeof label === 'string' ? label : undefined}
        style={{ '--pct': `${pct}%`, touchAction: 'pan-x', minHeight: 32 }}
      />
    </div>
  );
};

// Toggle switch. UX-08: papel de interruptor com estado anunciado, e sem
// `outline:'none'` para o anel de foco global aparecer no teclado.
const Toggle = ({ label, value, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={!!value}
    onClick={()=>onChange(!value)}
    className="vc-switch-row"
  >
    <span>{label}</span>
    <span className="vc-switch-row__track" aria-hidden="true">
      <span className="vc-switch-row__thumb"/>
    </span>
  </button>
);

const ColorRow = ({ label, value, onChange, contrastBg, contrastKind }) => (
  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
    <div style={{ position:'relative', flexShrink:0 }}>
      <div className="vc-swatch" style={{ background:value }}>
        <input type="color" value={value} onChange={e=>onChange(e.target.value)} />
      </div>
    </div>
    <input
      value={value} onChange={e=>onChange(e.target.value)}
      className="vc-input" style={{ fontSize:12, flex:1, minWidth:0, paddingLeft:6, paddingRight:6, fontVariantNumeric:'tabular-nums' }}
    />
    {contrastBg ? <WcagBadge fg={value} bg={contrastBg} kind={contrastKind || 'body'} /> : null}
    <span className="vc-hint" style={{ flexShrink:0, width:60, textAlign:'right', fontWeight:600 }}>
      {label}
    </span>
  </div>
);

// ─── SAVED INDICATOR — mostra "Salvo há Xs" perto do nome do projeto ─────────
// Reduz ansiedade do user ("vou perder?") sem ser intrusivo. Atualiza
// progressivamente: agora → "agora mesmo", < 60s → "Xs", < 1h → "Xmin",
// > 1h → "Xh". Re-renderiza a cada 30s pra refrescar o texto.
function SavedIndicator({ savedAt, notice, onUpdate, unsaved = false }) {
  const [, force] = React.useReducer(x => x + 1, 0);
  React.useEffect(() => {
    if (!savedAt || notice) return;
    const id = setInterval(force, 30000);
    return () => clearInterval(id);
  }, [savedAt, notice]);
  if (unsaved && !notice) {
    return (
      <span role="status" style={{
        display: 'inline-flex', alignItems: 'center',
        fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-ui)',
      }}>
        Não salvo
      </span>
    );
  }
  if (notice) {
    const text = notice.kind === 'copy'
      ? 'Sua edição foi para uma cópia. Este projeto mudou em outro lugar.'
      : 'Este projeto mudou em outro lugar.';
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
        fontSize: 12, color: 'var(--text-primary)', fontFamily: 'var(--font-ui)',
      }}>
        <span>{text}</span>
        {onUpdate ? (
          <button
            type="button"
            onClick={onUpdate}
            style={{
              minHeight: 28, padding: '0 12px', borderRadius: 9999, border: '1px solid var(--text-primary)',
              background: 'var(--text-primary)', color: 'var(--bg-base)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
            }}
          >
            Atualizar
          </button>
        ) : null}
      </span>
    );
  }
  if (!savedAt) return null;
  const diff = Date.now() - savedAt;
  let label;
  if (diff < 5000) label = 'agora mesmo';
  else if (diff < 60000) label = `há ${Math.round(diff / 1000)}s`;
  else if (diff < 3600000) label = `há ${Math.round(diff / 60000)}min`;
  else label = `há ${Math.round(diff / 3600000)}h`;
  return (
    <span
      title="Auto-save: alterações são gravadas automaticamente. Clique no botão 'Meus projetos' pra gerenciar versões."
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-ui)',
        letterSpacing: '-0.005em', opacity: 0.7,
        cursor: 'help',
      }}
    >
      <span style={{ color: 'var(--success-text)', fontSize: 9 }}>✓</span>
      Salvo {label}
    </span>
  );
}

function ToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  // Container "polite" não rouba o foco. Item de error usa role="alert" pra anúncio
  // imediato em screen readers (warning também pra não passar despercebido).
  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map(t => {
        const isUrgent = t.kind === 'error' || t.kind === 'warning';
        return (
          <div
            key={t.id}
            className={`toast-item toast-${t.kind}`}
            role={isUrgent ? 'alert' : 'status'}
            aria-live={isUrgent ? 'assertive' : 'polite'}
          >
            <span style={{ flex:1 }}>{t.message}</span>
            {t.action ? (
              <button
                type="button"
                className="toast-action"
                onClick={() => { onDismiss(t.id); t.action.onClick(); }}
              >
                {t.action.label}
              </button>
            ) : null}
            <button type="button" onClick={()=>onDismiss(t.id)} aria-label="Fechar notificação">
              <X size={12}/>
            </button>
          </div>
        );
      })}
    </div>
  );
}

export {
  Slider,
  Toggle,
  ColorRow,
  SavedIndicator,
  ToastStack,
};

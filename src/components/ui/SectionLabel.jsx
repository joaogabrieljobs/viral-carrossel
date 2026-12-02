import React from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Label de secção — hierarquia UX:
 * - kicker: passo / domínio (ex. "1 · Abrir")
 * - title: o que fazer aqui
 * - hint: uma frase de apoio (opcional)
 * - fold: a secção nasce fechada; o título vira o resumo
 */
export function SectionLabel({ title, children, className = '', hint, kicker, sectionId, fold = false }) {
  if (fold) {
    return (
      <details
        className={`vc-fold ${className}`.trim()}
        data-vc-editor-section={sectionId || undefined}
      >
        <summary>
          <span className="vc-fold-copy">
            {kicker ? <span className="vc-fold-kicker">{kicker}</span> : null}
            <span className="section-label">{title}</span>
            {hint ? <span className="vc-fold-hint">{hint}</span> : null}
          </span>
          <ChevronDown size={16} className="vc-fold-chevron" aria-hidden />
        </summary>
        <div className="vc-fold-body">{children}</div>
      </details>
    );
  }

  return (
    <div className={className} data-vc-editor-section={sectionId || undefined} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {kicker ? (
        <div className="vc-caps" style={{ color: 'var(--accent)' }}>
          {kicker}
        </div>
      ) : null}
      <div className="section-label" style={kicker ? { marginTop: -2 } : undefined}>{title}</div>
      {hint ? (
        <div className="vc-hint" style={{ marginTop: -4, marginBottom: 2 }}>
          {hint}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Intro de página — uma frase, um propósito. Evita dashboard visual. */
export function PageIntro({ title, children }) {
  return (
    <div
      role="note"
      className="vc-panel-card vc-panel-card--quiet"
      style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}
    >
      <div className="vc-title-sm">
        {title}
      </div>
      {children ? (
        <div className="vc-hint">
          {children}
        </div>
      ) : null}
    </div>
  );
}

export default SectionLabel;

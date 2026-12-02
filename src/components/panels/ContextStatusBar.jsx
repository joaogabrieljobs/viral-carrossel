import React from 'react';
import { buildIdentityChecklist } from '../../utils/context-status.js';

/**
 * Barra compacta de qualidade de contexto (Controle profissional — Fatia 3).
 * Informa — não bloqueia geração.
 * Ex.: MUSA · Contexto completo · Brief ✓ · Tom ✓ · Logo ✓ · Estilo ✓ · 3 referências
 */
export function ContextStatusBar({
  brand,
  styleKit,
  material,
  projectName = '',
}) {
  const { status, items } = buildIdentityChecklist({ brand, styleKit, material });
  const nome = (projectName || '').trim() || 'Projeto';
  const readyCount = items.filter((i) => i.ready).length;
  const summary = items
    .filter((i) => i.id !== 'material' || i.ready)
    .map((item) => (item.ready ? `${item.label} ✓` : item.label))
    .join(' · ');

  return (
    <div
      role="status"
      className="vc-panel-card"
      style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px' }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <div className="vc-title-sm">
          {nome} · {status.label}
        </div>
        <div className="vc-caps">
          {readyCount}/{items.length}
        </div>
      </div>
      <div className="vc-hint vc-hint--sm" style={{ color: 'var(--text-secondary)' }}>
        {summary}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {items.map((item) => (
          <span
            key={item.id}
            title={item.hint}
            className="vc-chip"
            style={item.ready ? {
              borderColor: 'rgba(30, 166, 74, 0.35)',
              background: 'rgba(30, 166, 74, 0.08)',
              color: 'var(--success)',
            } : undefined}
          >
            {item.ready ? '✓ ' : ''}{item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Building2, Check, Plus } from 'lucide-react';
import { brandHasContext } from '../../utils/brand-context.js';
import { normalizeStyleKit, styleKitHasContent } from '../../utils/style-kit.js';

/**
 * Home · Marcas: escolher marca activa, editar contexto (brief/estilo),
 * ver quantos projetos pertencem a ela. Projetos novos herdam este contexto.
 */
export function BrandWorkspacePanel({
  brandRoster = [],
  activeBrandId = 'default',
  onSelectBrand = () => {},
  onSaveBrandContext = null,
  onOpenBrands = null,
  projectCount = 0,
  toast,
  part = 'all',
}) {
  const active = brandRoster.find((b) => b.id === activeBrandId) || brandRoster[0] || null;
  const [draftBrief, setDraftBrief] = useState('');
  const [draftStyle, setDraftStyle] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const kit = normalizeStyleKit(active?.styleKit);
    setDraftBrief(kit.contextMd || '');
    setDraftStyle(kit.stylePrompt || '');
    setDirty(false);
  }, [active?.id, active?.styleKit?.contextMd, active?.styleKit?.stylePrompt]);

  if (!brandRoster.length) return null;

  const hasCtx = brandHasContext({ styleKit: { contextMd: draftBrief, stylePrompt: draftStyle, refImages: active?.styleKit?.refImages || [] } })
    || styleKitHasContent(active?.styleKit);

  const save = () => {
    if (!active || !onSaveBrandContext) return;
    onSaveBrandContext(active.id, {
      ...(active.styleKit || {}),
      contextMd: draftBrief,
      stylePrompt: draftStyle,
    });
    setDirty(false);
    toast?.('Contexto da marca salvo. Projetos novos herdam essas informações.', 'success', 3500);
  };

  const editors = (
    <div className="vc-panel-card vc-panel-card--quiet" style={{ display: 'grid', gap: 8 }}>
      <p className="vc-hint">
        Vale para projetos novos desta marca. O projeto aberto continua com o contexto dele.
      </p>
      <label style={{ display: 'grid', gap: 4 }}>
        <span className="vc-caps">
          Brief da marca
        </span>
        <textarea
          className="vc-input vc-textarea"
          rows={3}
          value={draftBrief}
          placeholder="Produto, público, voz, restrições… (herdado por projetos novos)"
          onChange={(e) => { setDraftBrief(e.target.value); setDirty(true); }}
          style={{ minHeight: 64 }}
        />
      </label>
      <label style={{ display: 'grid', gap: 4 }}>
        <span className="vc-caps">
          Estilo visual
        </span>
        <textarea
          className="vc-input vc-textarea"
          rows={2}
          value={draftStyle}
          placeholder="Composição, tipografia, luz, atmosfera…"
          onChange={(e) => { setDraftStyle(e.target.value); setDirty(true); }}
          style={{ minHeight: 48 }}
        />
      </label>
      {onSaveBrandContext ? (
        <button
          type="button"
          className="vc-btn vc-btn-primary vc-btn-sm"
          disabled={!dirty}
          onClick={save}
        >
          <Check size={13} />
          Salvar contexto da marca
        </button>
      ) : null}
    </div>
  );

  if (part === 'editors') {
    return active ? editors : null;
  }

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: part === 'switcher' ? 0 : 12 }}>
      {part === 'all' ? (
        <>
          <div className="vc-caps">
            Marcas
          </div>
          <p className="vc-hint">
            Cada marca tem um contexto. Ao criar um projeto nela, o brief e o estilo já vêm preenchidos.
          </p>
        </>
      ) : null}

      <div
        role="listbox"
        aria-label="Marcas"
        style={{
          display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2,
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {brandRoster.map((b) => {
          const on = b.id === (active?.id || activeBrandId);
          const ctx = brandHasContext(b);
          return (
            <button
              key={b.id}
              type="button"
              role="option"
              aria-selected={on}
              onClick={() => onSelectBrand(b.id)}
              className={`vc-chip ${on ? 'is-active' : ''}`}
              style={{ flex: '0 0 auto', minHeight: 36 }}
            >
              <Building2 size={12} color={on ? 'var(--accent)' : 'currentColor'} />
              {b.name || 'Sem nome'}
              {ctx ? (
                <span style={{
                  width: 6, height: 6, borderRadius: 99,
                  background: 'var(--success)', flexShrink: 0,
                }} title="Com contexto" />
              ) : null}
            </button>
          );
        })}
        {onOpenBrands ? (
          <button
            type="button"
            onClick={onOpenBrands}
            aria-label="Gerenciar marcas"
            className="vc-chip"
            style={{ flex: '0 0 auto', minHeight: 36, borderStyle: 'dashed' }}
          >
            <Plus size={12} /> Gerenciar
          </button>
        ) : null}
      </div>

      {active && part === 'switcher' ? (
        <div className="vc-hint">
          {projectCount} projeto{projectCount === 1 ? '' : 's'}
          {hasCtx ? ' · contexto da marca ligado' : ' · sem brief de marca'}
        </div>
      ) : null}
      {active && part === 'all' ? editors : null}
    </section>
  );
}

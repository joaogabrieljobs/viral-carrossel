import React from 'react';
import { resolveSlideBrandBg } from '../../utils/brand-helpers.js';
import { BACKGROUND_COVERED_LINE, BACKGROUND_FAMILY_LINE, backgroundHiddenReason } from '../../utils/chat-background.js';
import { slideBackgroundPatch } from '../../utils/slide-background.js';

/**
 * Relatório 09/12 (item 23): "Fundo deste slide" na aba Visual, ao lado do
 * fundo do projeto. Antes só a conversa com IA gravava `customBg`. O campo de
 * texto guarda o rascunho e só grava quando o hex está completo.
 */
export function SlideBackgroundRow({ slide, slideIdx = 0, brand = {}, itemLabel = 'slide', onUpdate }) {
  const own = typeof slide?.customBg === 'string' && slide.customBg.trim() ? slide.customBg.trim() : '';
  const shown = own || resolveSlideBrandBg(brand, slideIdx, { ...(slide || {}), customBg: undefined }) || '#FFFFFF';
  const [draft, setDraft] = React.useState(shown);
  React.useEffect(() => { setDraft(shown); }, [shown]);
  const commit = (value) => {
    setDraft(value);
    const patch = slideBackgroundPatch(slide, value, { brand });
    if (patch) onUpdate?.(patch);
  };
  const hidden = own ? backgroundHiddenReason(slide) : null;
  return (
    <div data-vc-slide-bg style={{ display: 'grid', gap: 6, marginTop: 6 }}>
      <span className="vc-label-sm">Fundo deste {itemLabel}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div className="vc-swatch" style={{ background: shown, flexShrink: 0 }}>
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(shown) ? shown : '#ffffff'} aria-label={`Escolher o fundo deste ${itemLabel}`}
            onChange={(e) => commit(e.target.value)} />
        </div>
        <input
          value={draft}
          onChange={(e) => commit(e.target.value)}
          aria-label={`Cor do fundo deste ${itemLabel}`}
          className="vc-input"
          style={{ fontSize: 12, flex: 1, minWidth: 0, paddingLeft: 6, paddingRight: 6, fontVariantNumeric: 'tabular-nums' }}
        />
        {own ? (
          <button type="button" className="vc-btn vc-btn-ghost vc-btn-sm" style={{ flexShrink: 0 }} onClick={() => onUpdate?.({ customBg: undefined })}>
            Usar o do projeto
          </button>
        ) : null}
      </div>
      <div className="vc-hint vc-hint--sm">
        {hidden === 'photo' ? `Neste ${itemLabel}, ${BACKGROUND_COVERED_LINE}`
          : hidden === 'family' ? `Neste ${itemLabel}, ${BACKGROUND_FAMILY_LINE}`
            : own ? `Só este ${itemLabel} usa esta cor. Os outros seguem o fundo do projeto.`
              : `Muda só este ${itemLabel}. O fundo acima vale para o projeto.`}
      </div>
    </div>
  );
}

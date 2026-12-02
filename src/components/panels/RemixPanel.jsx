import React, { useState } from 'react';
import { REMIX_TONES } from '../../utils/carousel-remix.js';
import { GenerationScopePicker } from '../GenerationScopePicker.jsx';

export function RemixPanel({ onRemix, busy, hasImages }) {
  const [toneId, setToneId] = useState('');
  const [scope, setScope] = useState('text');
  const tone = REMIX_TONES.find(item => item.id === toneId);
  const effectiveScope = hasImages ? scope : 'text';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div role="group" aria-label="Tom do remix" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {REMIX_TONES.map(opt => (
          <button key={opt.id} type="button" aria-label={opt.label} aria-pressed={toneId === opt.id} disabled={busy} onClick={() => setToneId(opt.id)}
            className="vc-panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: 10 }}>
            <span className="vc-title-sm">{opt.label}</span>
            <span className="vc-hint vc-hint--sm">{opt.blurb}</span>
          </button>
        ))}
      </div>
      <GenerationScopePicker value={effectiveScope} onChange={setScope} disabled={busy} hasImages={hasImages} remix />
      <button type="button" className="vc-btn vc-btn-primary" disabled={busy || !tone} onClick={() => onRemix(tone.hint, tone.label, { withImages: effectiveScope === 'text_images' })}>
        {busy ? 'Gerando…' : effectiveScope === 'text' ? 'Refazer só texto' : 'Refazer texto e imagens'}
      </button>
    </div>
  );
}

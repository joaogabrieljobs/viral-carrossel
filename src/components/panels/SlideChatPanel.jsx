// Editar por conversa (docs/superpowers/specs/2026-12-01-editar-por-conversa-design.md):
// a conversa da aba Texto. Sem estado de negócio: o monólito chama a IA, grava
// no histórico e desfaz. O único estado aqui é o texto do campo.
import React, { useId, useState } from 'react';
import { ArrowUp, X } from 'lucide-react';
import { BLOCK_SHORTCUT_IDS, slideChatDeckCostHint, slideChatShortcuts } from '../../utils/slide-chat.js';

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
// O <select> fica com o desenho próprio: .vc-input tira a seta nativa (appearance: none).
const selectStyle = { minHeight: 32, padding: '4px 8px', borderRadius: 8, border: '1px solid var(--border, rgba(0,0,0,0.16))', backgroundColor: 'transparent',
  color: 'var(--text-primary, #111111)', fontFamily: 'var(--font-ui, system-ui, sans-serif)', fontSize: 13, cursor: 'pointer' };
const BTN = 'vc-btn vc-btn-ghost vc-btn-sm';
const BTN_PRIMARY = 'vc-btn vc-btn-primary vc-btn-sm';

function Message({ message, busy, onUndo, onApplyPending, onCancelPending, onConfirmRecompose }) {
  const mine = message.role === 'user';
  return <li data-vc-chat-message={message.role} className={mine ? 'vc-note vc-note--accent' : 'vc-note'} style={{ listStyle: 'none', alignSelf: mine ? 'flex-end' : 'stretch', maxWidth: mine ? '85%' : '100%',
    padding: '8px 10px', fontSize: 13,
    color: message.tone === 'error' ? 'var(--danger, #B42318)' : 'var(--text-primary, #111111)' }}>
    <p style={{ margin: 0 }}>{message.text}</p>
    {Array.isArray(message.lines) && message.lines.length > 0 && <ul style={{ margin: '6px 0 0', padding: 0 }}>
      {message.lines.map((line, index) => <li key={index} style={{ listStyle: 'none', color: 'var(--text-secondary, #444444)' }}>{line}</li>)}
    </ul>}
    {message.pending && <div style={{ marginTop: 8 }}>
      <ul style={{ margin: 0, padding: 0 }}>{message.pending.lines.map((line, index) => <li key={index} style={{ listStyle: 'none', color: 'var(--text-secondary, #444444)' }}>{line}</li>)}</ul>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={() => onApplyPending?.(message.id)}>Aplicar tudo</button>
        <button type="button" className={BTN} disabled={busy} onClick={() => onCancelPending?.(message.id)}>Cancelar</button>
      </div>
    </div>}
    {message.confirm && <div style={{ marginTop: 8 }}>
      <p style={{ margin: 0 }}>{message.confirm.text}</p>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={() => onConfirmRecompose?.(message.id, true)}>Reorganizar</button>
        <button type="button" className={BTN} disabled={busy} onClick={() => onConfirmRecompose?.(message.id, false)}>Manter como está</button>
      </div>
    </div>}
    {message.undoable === true && <button type="button" className={BTN} style={{ marginTop: 8 }} disabled={busy} onClick={() => onUndo?.(message.id)}>Desfazer</button>}
    {message.undoable === false && Array.isArray(message.lines) && message.lines.length > 0 && <p className="vc-hint" style={{ marginTop: 8 }}>
      {`Para desfazer, use ${isMac() ? '⌘Z' : 'Ctrl+Z'}`}
    </p>}
  </li>;
}

export default function SlideChatPanel({
  messages = [], busy = false, scope = 'slide', onScopeChange, onSend, onUndo, onApplyPending, onCancelPending, onConfirmRecompose, onCancel,
  hasTextAI = true, freePlan = false, onUpgrade, chartsAvailable = false, slideNumber = 1, slideCount = 1, ownTextKey = false,
  // Carrossel (03/12): fala em cards; atalhos de quadro só no card que desenha quadro (Livre social).
  carousel = false, blocksAvailable = true,
}) {
  const [draft, setDraft] = useState('');
  const id = useId();
  const send = (instruction) => {
    const value = String(instruction || '').trim();
    if (!value || busy) return;
    onSend?.(value);
    setDraft('');
  };
  const shortcuts = slideChatShortcuts({ carousel }).filter(item => (chartsAvailable || item.id !== 'chart') && (blocksAvailable || !BLOCK_SHORTCUT_IDS.includes(item.id)));
  const costHint = scope === 'deck' ? slideChatDeckCostHint(slideCount, { ownKey: ownTextKey, carousel }) : '';
  const empty = carousel
    ? `Peça em uma frase. O Moont altera ${blocksAvailable ? 'o texto, o quadro ou a aparência do card' : 'o texto ou a aparência do card'}, e você pode desfazer.`
    : 'Peça em uma frase. O Moont altera o texto ou o quadro, e você pode desfazer.';
  return <section aria-labelledby={`${id}-titulo`} data-vc-slide-chat className="vc-panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
    <h3 id={`${id}-titulo`} className="vc-title-sm" style={{ margin: 0 }}>Conversa</h3>
    {freePlan ? <div>
      <p style={{ margin: 0, fontSize: 13 }}>A conversa usa IA, que faz parte dos planos pagos.</p>
      {onUpgrade && <button type="button" className={BTN} style={{ marginTop: 8 }} onClick={() => onUpgrade('text')}>Ver planos com IA</button>}
    </div> : !hasTextAI ? <p style={{ margin: 0, fontSize: 13 }}>Configure o acesso à IA para usar a conversa.</p> : <>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
        <span>Sobre</span>
        <select value={scope} disabled={busy} onChange={event => onScopeChange?.(event.target.value)}
          style={selectStyle}>
          <option value="slide">{carousel ? `Este card (${slideNumber} de ${slideCount})` : `Este slide (${slideNumber} de ${slideCount})`}</option>
          <option value="deck">{carousel ? `Carrossel inteiro (${slideCount} cards)` : `Deck inteiro (${slideCount} slides)`}</option>
        </select>
      </label>
      {costHint && <p className="vc-hint" data-vc-chat-cost style={{ margin: 0 }}>{costHint}</p>}
      <ol role="log" aria-live="polite" aria-label="Mensagens da conversa" style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: 0, padding: 0, maxHeight: 320, overflowY: 'auto' }}>
        {messages.length === 0
          ? <li className="vc-hint" style={{ listStyle: 'none' }}>{empty}</li>
          : messages.map(message => <Message key={message.id} message={message} busy={busy} onUndo={onUndo} onApplyPending={onApplyPending} onCancelPending={onCancelPending} onConfirmRecompose={onConfirmRecompose}/>)}
      </ol>
      <div role="group" aria-label="Atalhos da conversa" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {shortcuts.map(item => <button key={item.id} type="button" className={BTN} disabled={busy} onClick={() => send(item.instruction)}>{item.label}</button>)}
      </div>
      <label htmlFor={`${id}-campo`} className="vc-label" style={{ marginBottom: 0 }}>Peça uma mudança</label>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
        <textarea id={`${id}-campo`} rows={2} value={draft} disabled={busy} placeholder={carousel ? 'Ex.: deixe este card mais curto' : 'Ex.: deixe este slide mais curto'}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) { event.preventDefault(); send(draft); } }}
          className="vc-input vc-textarea" style={{ flex: 1, minHeight: 44 }}/>
        {busy
          ? <button type="button" aria-label="Cancelar" className="vc-btn vc-btn-ghost" style={{ minWidth: 44, padding: 0 }} onClick={() => onCancel?.()}><X size={16} aria-hidden/></button>
          : <button type="button" aria-label="Enviar pedido" className="vc-btn vc-btn-primary" style={{ minWidth: 44, padding: 0 }} disabled={!draft.trim()} onClick={() => send(draft)}><ArrowUp size={16} aria-hidden/></button>}
      </div>
    </>}
  </section>;
}

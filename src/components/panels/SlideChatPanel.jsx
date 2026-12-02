// Editar por conversa (docs/superpowers/specs/2026-12-01-editar-por-conversa-design.md):
// a conversa da aba Texto. Sem estado de negócio: o monólito chama a IA, grava
// no histórico e desfaz. O único estado aqui é o texto do campo.
import React, { useId, useState } from 'react';
import { ArrowUp, X } from 'lucide-react';
import { SLIDE_CHAT_SHORTCUTS } from '../../utils/slide-chat.js';

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
const box = { border: '1px solid var(--border, rgba(0,0,0,0.14))', borderRadius: 10, padding: 12, backgroundColor: 'var(--bg-card, #FFFFFF)' };
const button = { minHeight: 36, padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border, rgba(0,0,0,0.16))', backgroundColor: 'transparent',
  color: 'var(--text-primary, #111111)', fontFamily: 'var(--font-ui, system-ui, sans-serif)', fontSize: 13, cursor: 'pointer' };
const primary = { ...button, border: 0, backgroundColor: 'var(--accent, #4F46E5)', color: 'var(--text-on-accent, #FFFFFF)' };

function Message({ message, busy, onUndo, onApplyPending, onCancelPending, onConfirmRecompose }) {
  const mine = message.role === 'user';
  return <li data-vc-chat-message={message.role} style={{ listStyle: 'none', alignSelf: mine ? 'flex-end' : 'stretch', maxWidth: mine ? '85%' : '100%',
    padding: '8px 10px', borderRadius: 10, fontSize: 13, lineHeight: 1.45,
    backgroundColor: mine ? 'var(--accent-surface, rgba(79,70,229,0.10))' : 'transparent',
    color: message.tone === 'error' ? 'var(--danger, #B42318)' : 'var(--text-primary, #111111)',
    border: mine ? 0 : '1px solid var(--hairline, rgba(0,0,0,0.08))' }}>
    <p style={{ margin: 0 }}>{message.text}</p>
    {Array.isArray(message.lines) && message.lines.length > 0 && <ul style={{ margin: '6px 0 0', padding: 0 }}>
      {message.lines.map((line, index) => <li key={index} style={{ listStyle: 'none', color: 'var(--text-secondary, #444444)' }}>{line}</li>)}
    </ul>}
    {message.pending && <div style={{ marginTop: 8 }}>
      <ul style={{ margin: 0, padding: 0 }}>{message.pending.lines.map((line, index) => <li key={index} style={{ listStyle: 'none', color: 'var(--text-secondary, #444444)' }}>{line}</li>)}</ul>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" style={primary} disabled={busy} onClick={() => onApplyPending?.(message.id)}>Aplicar tudo</button>
        <button type="button" style={button} disabled={busy} onClick={() => onCancelPending?.(message.id)}>Cancelar</button>
      </div>
    </div>}
    {message.confirm && <div style={{ marginTop: 8 }}>
      <p style={{ margin: 0 }}>{message.confirm.text}</p>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" style={primary} disabled={busy} onClick={() => onConfirmRecompose?.(message.id, true)}>Reorganizar</button>
        <button type="button" style={button} disabled={busy} onClick={() => onConfirmRecompose?.(message.id, false)}>Manter como está</button>
      </div>
    </div>}
    {message.undoable === true && <button type="button" style={{ ...button, marginTop: 8 }} disabled={busy} onClick={() => onUndo?.(message.id)}>Desfazer</button>}
    {message.undoable === false && Array.isArray(message.lines) && message.lines.length > 0 && <p style={{ margin: '8px 0 0', color: 'var(--text-muted, #666666)' }}>
      {`Para desfazer, use ${isMac() ? '⌘Z' : 'Ctrl+Z'}`}
    </p>}
  </li>;
}

export default function SlideChatPanel({
  messages = [], busy = false, scope = 'slide', onScopeChange, onSend, onUndo, onApplyPending, onCancelPending, onConfirmRecompose, onCancel,
  hasTextAI = true, freePlan = false, onUpgrade, chartsAvailable = false, slideNumber = 1, slideCount = 1,
}) {
  const [draft, setDraft] = useState('');
  const id = useId();
  const send = (instruction) => {
    const value = String(instruction || '').trim();
    if (!value || busy) return;
    onSend?.(value);
    setDraft('');
  };
  const shortcuts = SLIDE_CHAT_SHORTCUTS.filter(item => chartsAvailable || item.id !== 'chart');
  return <section aria-labelledby={`${id}-titulo`} data-vc-slide-chat style={{ ...box, display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
    <h3 id={`${id}-titulo`} style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-primary, #111111)' }}>Conversa</h3>
    {freePlan ? <div>
      <p style={{ margin: 0, fontSize: 13 }}>A conversa usa IA, que faz parte dos planos pagos.</p>
      {onUpgrade && <button type="button" style={{ ...button, marginTop: 8 }} onClick={() => onUpgrade('text')}>Ver planos com IA</button>}
    </div> : !hasTextAI ? <p style={{ margin: 0, fontSize: 13 }}>Configure o acesso à IA para usar a conversa.</p> : <>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
        <span>Sobre</span>
        <select value={scope} disabled={busy} onChange={event => onScopeChange?.(event.target.value)}
          style={{ ...button, minHeight: 32, padding: '4px 8px' }}>
          <option value="slide">{`Este slide (${slideNumber} de ${slideCount})`}</option>
          <option value="deck">{`Deck inteiro (${slideCount} slides)`}</option>
        </select>
      </label>
      <ol role="log" aria-live="polite" aria-label="Mensagens da conversa" style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: 0, padding: 0, maxHeight: 320, overflowY: 'auto' }}>
        {messages.length === 0
          ? <li style={{ listStyle: 'none', fontSize: 13, color: 'var(--text-muted, #666666)' }}>Peça em uma frase. O Moont altera o texto ou o quadro, e você pode desfazer.</li>
          : messages.map(message => <Message key={message.id} message={message} busy={busy} onUndo={onUndo} onApplyPending={onApplyPending} onCancelPending={onCancelPending} onConfirmRecompose={onConfirmRecompose}/>)}
      </ol>
      <div role="group" aria-label="Atalhos da conversa" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {shortcuts.map(item => <button key={item.id} type="button" style={button} disabled={busy} onClick={() => send(item.instruction)}>{item.label}</button>)}
      </div>
      <label htmlFor={`${id}-campo`} style={{ fontSize: 13, fontWeight: 600 }}>Peça uma mudança</label>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
        <textarea id={`${id}-campo`} rows={2} value={draft} disabled={busy} placeholder="Ex.: deixe este slide mais curto"
          onChange={event => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) { event.preventDefault(); send(draft); } }}
          style={{ flex: 1, minHeight: 44, resize: 'vertical', padding: 8, borderRadius: 8, border: '1px solid var(--border, rgba(0,0,0,0.16))',
            fontFamily: 'var(--font-ui, system-ui, sans-serif)', fontSize: 13, color: 'var(--text-primary, #111111)', backgroundColor: 'transparent' }}/>
        {busy
          ? <button type="button" aria-label="Cancelar" style={{ ...button, minWidth: 44, minHeight: 44 }} onClick={() => onCancel?.()}><X size={16} aria-hidden/></button>
          : <button type="button" aria-label="Enviar pedido" style={{ ...primary, minWidth: 44, minHeight: 44 }} disabled={!draft.trim()} onClick={() => send(draft)}><ArrowUp size={16} aria-hidden/></button>}
      </div>
    </>}
  </section>;
}

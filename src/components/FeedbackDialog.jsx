import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useModalDialog } from '../hooks/useModalDialog.js';
import { FEEDBACK_LIMITES, FEEDBACK_TIPOS, FEEDBACK_TIPO_LABELS, validarFeedback } from '../../shared/feedback.js';
import { erroDoCampo, submitFeedback } from '../lib/inbox-client.js';
import { loadedBundle } from '../utils/app-version.js';

/** Contexto anexado sem digitação: tela, versão do app (pacote carregado) e navegador. */
export function feedbackContext(page) {
  const nav = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return { page: page || (typeof window !== 'undefined' ? window.location.pathname : ''), appVersion: loadedBundle() || '', userAgent: nav };
}

/**
 * Diálogo "Enviar feedback". `page` é a tela atual (ex.: "conta/perfil"). Só
 * funciona com sessão: sem ela o servidor responde 401 e o diálogo diz isso.
 */
export default function FeedbackDialog({ open, onClose, page = '', submit = submitFeedback }) {
  const [type, setType] = useState('sugestao');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const messageRef = useRef(null);
  const { overlayRef, dialogRef, onDialogKeyDown } = useModalDialog({ open, onClose, initialFocusRef: messageRef });

  useEffect(() => {
    if (!open) return;
    setType('sugestao'); setMessage(''); setErrors({}); setFormError(''); setSending(false); setDone(false);
  }, [open]);

  if (!open) return null;

  const onSubmit = async (event) => {
    event.preventDefault();
    if (sending) return;
    setFormError('');
    const payload = { type, message, ...feedbackContext(page) };
    const check = validarFeedback(payload);
    if (!check.ok) { setErrors(check.campos); return; }
    setErrors({});
    setSending(true);
    try {
      await submit(payload);
      setDone(true);
    } catch (error) {
      if (error.campos) setErrors(error.campos);
      else setFormError(error.message || 'Não foi possível enviar agora. Tente de novo em instantes.');
    } finally {
      setSending(false);
    }
  };

  const restantes = [...message].length;
  return (
    <div ref={overlayRef} className="modal-overlay" onClick={onClose} role="presentation" style={{ zIndex: 12000 }}>
      <div ref={dialogRef} className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="feedback-title" tabIndex={-1}
        onKeyDown={onDialogKeyDown} onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 440, width: 'min(440px, calc(100vw - 24px))', padding: 0, maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto' }}>
        <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '20px 20px 0' }}>
          <div>
            <p className="vc-eyebrow" style={{ margin: '0 0 6px' }}>Feedback</p>
            <h2 id="feedback-title" style={{ margin: 0, fontSize: 20, fontWeight: 600, letterSpacing: '-0.022em' }}>Enviar feedback</h2>
          </div>
          <button type="button" onClick={onClose} className="vc-icon-btn" aria-label="Fechar"><X size={17} /></button>
        </header>
        {done ? (
          <div role="status" style={{ padding: 20, display: 'grid', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Obrigado! Recebemos seu feedback e vamos ler com atenção.</p>
            <button type="button" className="vc-btn" style={{ minHeight: 44 }} onClick={onClose}>Fechar</button>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate aria-busy={sending} style={{ padding: 20, display: 'grid', gap: 14 }}>
            <div style={{ display: 'grid', gap: 6 }}>
              <label htmlFor="feedback-type" style={{ fontSize: 13, fontWeight: 600 }}>Tipo</label>
              <select id="feedback-type" className="vc-input" value={type} disabled={sending} onChange={(e) => setType(e.target.value)}>
                {FEEDBACK_TIPOS.map((t) => <option key={t} value={t}>{FEEDBACK_TIPO_LABELS[t]}</option>)}
              </select>
              {errors.type && <p role="alert" style={{ margin: 0, fontSize: 12, color: 'var(--danger, #d95c5c)' }}>{erroDoCampo(errors.type)}</p>}
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <label htmlFor="feedback-message" style={{ fontSize: 13, fontWeight: 600 }}>Mensagem</label>
              <textarea id="feedback-message" ref={messageRef} className="vc-input" rows={5} maxLength={FEEDBACK_LIMITES.mensagem} disabled={sending}
                value={message} aria-invalid={errors.message ? 'true' : undefined} aria-describedby={errors.message ? 'feedback-message-erro' : undefined}
                onChange={(e) => { setMessage(e.target.value); if (errors.message) setErrors((x) => ({ ...x, message: undefined })); }} />
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>{restantes}/{FEEDBACK_LIMITES.mensagem}. Mandamos junto a tela em que você está e a versão do app.</p>
              {errors.message && <p id="feedback-message-erro" role="alert" style={{ margin: 0, fontSize: 12, color: 'var(--danger, #d95c5c)' }}>{erroDoCampo(errors.message)}</p>}
            </div>
            {formError && <p role="alert" style={{ margin: 0, fontSize: 12, color: 'var(--danger, #d95c5c)' }}>{formError}</p>}
            <button type="submit" className="vc-btn" disabled={sending} style={{ minHeight: 44 }}>{sending ? 'Enviando…' : 'Enviar feedback'}</button>
          </form>
        )}
      </div>
    </div>
  );
}

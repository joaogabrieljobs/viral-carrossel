import React, { useState } from 'react';
import { AREAS, AREA_LABELS, CAMPO_ISCA, LIMITES, validarCandidatura } from '../../shared/creators.js';
import { erroDoCampo, submitCreatorApplication } from '../lib/inbox-client.js';

const fieldStyle = { display: 'grid', gap: 6 };
const labelStyle = { fontSize: 13, fontWeight: 600 };
const hintStyle = { margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 };
const errorStyle = { margin: 0, fontSize: 12, color: 'var(--danger, #d95c5c)', lineHeight: 1.4 };
// Fora da tela e fora da ordem de Tab: só robô preenche.
const iscaStyle = { position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' };

/**
 * Formulário "Seja um Moont Creator". Valida com as mesmas regras do servidor
 * (shared/creators.js) para mostrar o erro ao lado do campo; o servidor decide.
 * Enquanto envia, tudo fica desabilitado; ao terminar, o aviso de sucesso
 * substitui o formulário.
 */
export default function CreatorApplicationForm({ initialEmail = '', submit = submitCreatorApplication }) {
  const [values, setValues] = useState({ name: '', email: initialEmail, bio: '', area: '', proposal: '' });
  const [links, setLinks] = useState(['']);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  // Prefill chega depois do carregamento da sessão; não sobrescreve o que a pessoa já digitou.
  const [lastPrefill, setLastPrefill] = useState(initialEmail);
  if (initialEmail && initialEmail !== lastPrefill) {
    setLastPrefill(initialEmail);
    if (!values.email) setValues((v) => ({ ...v, email: initialEmail }));
  }

  const set = (name) => (event) => {
    const value = event.target.value;
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: undefined }));
  };

  if (done) {
    return (
      <div role="status" style={{ padding: 20, borderRadius: 14, border: '1px solid var(--border)', background: 'var(--bg-card)', display: 'grid', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 20 }}>Recebemos sua candidatura</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--text-muted)' }}>
          Obrigado pelo interesse em ser um Moont Creator. Vamos ler com atenção e responder pelo e-mail informado.
        </p>
        <a href="/" style={{ color: 'inherit', fontSize: 14 }}>Voltar ao Moont</a>
      </div>
    );
  }

  const onSubmit = async (event) => {
    event.preventDefault();
    if (sending) return;
    setFormError('');
    const payload = { ...values, links, proposal: values.proposal, [CAMPO_ISCA]: event.currentTarget.elements?.[CAMPO_ISCA]?.value || '' };
    const check = validarCandidatura(payload);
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

  const err = (name) => (errors[name] ? <p id={`creator-${name}-erro`} role="alert" style={errorStyle}>{erroDoCampo(errors[name])}</p> : null);
  const aria = (name) => ({ 'aria-invalid': errors[name] ? 'true' : undefined, 'aria-describedby': errors[name] ? `creator-${name}-erro` : undefined });
  const count = (text, max) => `${[...text].length}/${max}`;

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={sending} style={{ display: 'grid', gap: 18, position: 'relative' }}>
      <div style={fieldStyle}>
        <label htmlFor="creator-name" style={labelStyle}>Nome</label>
        <input id="creator-name" name="name" className="vc-input" autoComplete="name" maxLength={LIMITES.nome} disabled={sending}
          value={values.name} onChange={set('name')} {...aria('name')} />
        {err('name')}
      </div>
      <div style={fieldStyle}>
        <label htmlFor="creator-email" style={labelStyle}>E-mail de contato</label>
        <input id="creator-email" name="email" type="email" className="vc-input" autoComplete="email" maxLength={LIMITES.email} disabled={sending}
          value={values.email} onChange={set('email')} {...aria('email')} />
        {err('email')}
      </div>
      <div style={fieldStyle}>
        <label htmlFor="creator-area" style={labelStyle}>Sua área</label>
        <select id="creator-area" name="area" className="vc-input" disabled={sending} value={values.area} onChange={set('area')} {...aria('area')}>
          <option value="">Escolha uma</option>
          {AREAS.map((a) => <option key={a} value={a}>{AREA_LABELS[a]}</option>)}
        </select>
        {err('area')}
      </div>
      <div style={fieldStyle}>
        <label htmlFor="creator-bio" style={labelStyle}>Conte um pouco sobre você</label>
        <textarea id="creator-bio" name="bio" className="vc-input" rows={4} maxLength={LIMITES.bio} disabled={sending}
          value={values.bio} onChange={set('bio')} {...aria('bio')} />
        <p style={hintStyle}>Quem você é e o que produz. {count(values.bio, LIMITES.bio)}</p>
        {err('bio')}
      </div>
      <fieldset style={{ ...fieldStyle, border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <legend style={{ ...labelStyle, padding: 0, marginBottom: 6 }}>Redes ou portfólio</legend>
        {links.map((link, index) => (
          <div key={index} style={{ display: 'flex', gap: 8 }}>
            <input aria-label={`Link ${index + 1}`} name={`link-${index + 1}`} type="url" inputMode="url" className="vc-input" style={{ flex: 1, minWidth: 0 }}
              placeholder="https://instagram.com/seuperfil" maxLength={LIMITES.link} disabled={sending} value={link}
              onChange={(e) => { const value = e.target.value; setLinks((l) => l.map((x, i) => (i === index ? value : x))); if (errors.links) setErrors((x) => ({ ...x, links: undefined })); }}
              {...aria('links')} />
            {links.length > 1 && (
              <button type="button" className="vc-btn vc-btn-ghost" disabled={sending} aria-label={`Remover link ${index + 1}`}
                onClick={() => setLinks((l) => l.filter((_, i) => i !== index))}>Remover</button>
            )}
          </div>
        ))}
        {links.length < LIMITES.links && (
          <button type="button" className="vc-btn vc-btn-ghost" disabled={sending} style={{ justifySelf: 'start' }}
            onClick={() => setLinks((l) => [...l, ''])}>Adicionar link</button>
        )}
        <p style={hintStyle}>De 1 a {LIMITES.links} links, começando por http ou https.</p>
        {err('links')}
      </fieldset>
      <div style={fieldStyle}>
        <label htmlFor="creator-proposal" style={labelStyle}>Como podemos trabalhar juntos? <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(opcional)</span></label>
        <textarea id="creator-proposal" name="proposal" className="vc-input" rows={5} maxLength={LIMITES.proposta} disabled={sending}
          value={values.proposal} onChange={set('proposal')} {...aria('proposal')} />
        <p style={hintStyle}>{count(values.proposal, LIMITES.proposta)}</p>
        {err('proposal')}
      </div>
      <div style={iscaStyle} aria-hidden="true">
        <label>Cupom <input name={CAMPO_ISCA} tabIndex={-1} autoComplete="off" defaultValue="" /></label>
      </div>
      {formError && <p role="alert" style={errorStyle}>{formError}</p>}
      <button type="submit" className="vc-btn" disabled={sending} style={{ minHeight: 44 }}>
        {sending ? 'Enviando…' : 'Enviar candidatura'}
      </button>
      <p style={hintStyle}>
        Usamos estes dados só para avaliar sua candidatura. Saiba mais na <a href="/privacidade" style={{ color: 'inherit' }}>Política de privacidade</a>.
      </p>
    </form>
  );
}

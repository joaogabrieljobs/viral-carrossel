import React, { useEffect, useRef, useState } from 'react';
import {
  Camera, CreditCard, Instagram, MapPin, Pencil, Settings, User, X,
} from 'lucide-react';
import {
  DEFAULT_USER_PROFILE,
  loadUserProfile,
  normalizeUserProfile,
  profileDisplayName,
  profileInitials,
  saveUserProfile,
} from '../utils/user-profile.js';
import { TEXT_PROVIDERS, IMAGE_PROVIDERS } from '../config/ai-providers.js';
import { normalizeAccountUsage, planImageStatusLabel, subscriptionEnding, SUBSCRIPTION_END_AFTERMATH } from '../utils/account-usage.js';
import AgentAccessPanel from './AgentAccessPanel.jsx';
import { useModalDialog } from '../hooks/useModalDialog.js';
import { accountHasPassword, confirmCurrentPassword } from '../lib/billing.js';
import PasswordField from './PasswordField.jsx';

/**
 * Confirma "Sair e apagar deste aparelho". Pede a senha da conta aberta; conta
 * que entra só com Google (sem senha) confirma digitando o próprio e-mail.
 */
export function WipeDeviceDialog({ open, email, onClose, onConfirmed, hasPassword = null }) {
  const [password, setPassword] = useState('');
  const [typedEmail, setTypedEmail] = useState('');
  const [noPassword, setNoPassword] = useState(false);
  // GB-13: quem abre o diálogo pergunta ao servidor se a conta tem senha.
  // `hasPassword` nulo = ainda consultando; o diálogo não pede senha antes de saber.
  const checking = hasPassword == null;
  const needsEmail = hasPassword === false || noPassword;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const { overlayRef, dialogRef, onDialogKeyDown } = useModalDialog({ open, onClose, initialFocusRef: needsEmail ? inputRef : null });
  useEffect(() => {
    if (!open) return;
    setPassword(''); setTypedEmail(''); setNoPassword(false); setBusy(false); setError('');
  }, [open]);
  // Quando a consulta termina, o foco vai para o campo que apareceu.
  useEffect(() => {
    if (!open || checking) return;
    dialogRef.current?.querySelector('input')?.focus?.({ preventScroll: true });
  }, [open, checking, dialogRef]);
  if (!open) return null;
  const submit = async (event) => {
    event.preventDefault();
    if (busy || checking) return;
    setError('');
    if (needsEmail) {
      if (typedEmail.trim().toLowerCase() !== String(email || '').trim().toLowerCase()) {
        setError('O e-mail digitado não é o desta conta.');
        return;
      }
      onConfirmed();
      return;
    }
    if (!password) { setError('Digite sua senha.'); return; }
    setBusy(true);
    try {
      const result = await confirmCurrentPassword(password);
      if (result.verified) { onConfirmed(); return; }
      if (!result.hasPassword) { setNoPassword(true); return; }
      setError(result.error || 'Senha incorreta.');
    } catch (err) {
      setError(err?.message || 'Não foi possível confirmar a senha agora.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div ref={overlayRef} className="modal-overlay" onClick={onClose} role="presentation" style={{ zIndex: 12000 }}>
      <form
        ref={dialogRef}
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wipe-device-title"
        onKeyDown={onDialogKeyDown}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        style={{ width: 'min(440px, calc(100vw - 24px))', padding: 20, display: 'grid', gap: 14 }}
      >
        <h2 id="wipe-device-title" style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Sair e apagar deste aparelho</h2>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>
          O Moont confirma o salvamento na sua conta e apaga deste aparelho os projetos, imagens e preferências. A conta e os projetos na nuvem continuam.
        </p>
        {checking ? (
          <p role="status" style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Verificando como esta conta entra…</p>
        ) : needsEmail ? (
          <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
            Esta conta entra com Google e não tem senha. Digite seu e-mail para confirmar.
            <input ref={inputRef} className="vc-input" type="email" autoComplete="off" value={typedEmail}
              onChange={(e) => setTypedEmail(e.target.value)} placeholder={email || 'seu e-mail'} style={{ minHeight: 44 }} />
          </label>
        ) : (
          <PasswordField label="Senha" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password" disabled={busy} />
        )}
        {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--danger, #d95c5c)' }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" className="vc-btn vc-btn-ghost" style={{ minHeight: 44 }} onClick={onClose}>Cancelar</button>
          <button type="submit" disabled={busy || checking} style={{
            minHeight: 44, padding: '0 18px', borderRadius: 9999, border: '1px solid var(--danger, #d95c5c)',
            background: 'var(--danger, #d95c5c)', color: '#fff', fontWeight: 600, fontSize: 13, cursor: busy ? 'wait' : 'pointer',
          }}>{busy ? 'Confirmando…' : 'Apagar deste aparelho'}</button>
        </div>
      </form>
    </div>
  );
}

const SOCIAL_FIELDS = [
  { id: 'instagram', prefix: 'instagram.com/', placeholder: 'seuhandle' },
  { id: 'x', prefix: 'x.com/', placeholder: 'seuhandle' },
  { id: 'youtube', prefix: 'youtube.com/@', placeholder: 'canal' },
  { id: 'tiktok', prefix: 'tiktok.com/@', placeholder: 'seuhandle' },
];

function Avatar({ profile, name, size = 72 }) {
  const initials = profileInitials(name);
  if (profile.avatarDataUrl) {
    return (
      <img
        src={profile.avatarDataUrl}
        alt=""
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          border: '1px solid var(--border)',
          background: 'var(--bg-pearl)',
        }}
      />
    );
  }
  return (
    <div
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: '1px solid var(--border)',
        background: 'var(--accent-surface)',
        color: 'var(--text-primary)',
        display: 'grid',
        placeItems: 'center',
        fontSize: size > 56 ? 22 : 14,
        fontWeight: 600,
        fontFamily: 'var(--font-display)',
      }}
    >
      {initials}
    </div>
  );
}

function EditProfileModal({ open, draft, onChange, onClose, onSave, email }) {
  const fileRef = useRef(null);
  const [avatarError, setAvatarError] = useState('');
  const { overlayRef, dialogRef, onDialogKeyDown } = useModalDialog({ open, onClose });

  const setField = (key, value) => onChange({ ...draft, [key]: value });
  const setSocial = (key, value) => onChange({
    ...draft,
    socials: { ...draft.socials, [key]: value },
  });

  const onPickAvatar = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    // Limite do ficheiro de entrada; a data URL final é comprimida (~256px / JPEG).
    if (file.size > 2.5 * 1024 * 1024) {
      setAvatarError('Use uma imagem até 2,5 MB.');
      return;
    }
    setAvatarError('');
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          onChange({ ...draft, avatarDataUrl: raw });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        // JPEG ~0.82: avatar 256px fica tipicamente <80 KB (FE-012).
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        onChange({ ...draft, avatarDataUrl: compressed });
      };
      img.onerror = () => onChange({ ...draft, avatarDataUrl: raw });
      img.src = raw;
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  return (
    <div ref={overlayRef} className="modal-overlay" onClick={onClose} role="presentation" style={{ zIndex: 12000 }}>
      <div
        ref={dialogRef}
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-profile-title"
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 520,
          width: 'min(520px, calc(100vw - 24px))',
          maxHeight: 'min(860px, calc(100vh - 24px))',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <header style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '16px 18px',
          borderBottom: '1px solid var(--border)',
          position: 'sticky',
          top: 0,
          background: 'var(--bg-sidebar)',
          zIndex: 2,
        }}>
          <h2 id="edit-profile-title" style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>
            Editar perfil
          </h2>
          <button type="button" className="vc-icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={17} />
          </button>
        </header>

        <div style={{ padding: 18, overflowY: 'auto', display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Avatar profile={draft} name={profileDisplayName(draft, email)} size={72} />
            <div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                style={{
                  height: 36,
                  padding: '0 14px',
                  borderRadius: 9999,
                  border: '1px solid var(--border)',
                  background: 'var(--bg-pearl)',
                  color: 'var(--text-primary)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                }}
              >
                <Camera size={14} /> Upload
              </button>
              {draft.avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => setField('avatarDataUrl', '')}
                  style={{
                    marginLeft: 8,
                    height: 36,
                    padding: '0 12px',
                    borderRadius: 9999,
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Remover
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickAvatar} />
            </div>
          </div>
          {avatarError ? (
            <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--danger, #b42318)', fontWeight: 600 }}>
              {avatarError}
            </p>
          ) : null}

          <Field label="Nome">
            <input
              className="vc-input"
              value={draft.name}
              onChange={(e) => setField('name', e.target.value)}
              placeholder="Seu nome"
              maxLength={80}
            />
          </Field>

          <Field label="Headline">
            <input
              className="vc-input"
              value={draft.headline}
              onChange={(e) => setField('headline', e.target.value)}
              placeholder="Ex: Criadora de conteúdo · marca pessoal"
              maxLength={120}
            />
          </Field>

          <Field label={`Bio (${draft.bio.length}/300)`}>
            <textarea
              className="vc-input"
              value={draft.bio}
              onChange={(e) => setField('bio', e.target.value.slice(0, 300))}
              placeholder="Conte quem você é e o que publica…"
              rows={4}
              style={{ resize: 'vertical', minHeight: 96, paddingTop: 12, paddingBottom: 12 }}
            />
          </Field>

          <Field label="Localização">
            <input
              className="vc-input"
              value={draft.location}
              onChange={(e) => setField('location', e.target.value)}
              placeholder="Onde você está?"
              maxLength={80}
            />
          </Field>

          <div>
            <div className="vc-label" style={{ marginBottom: 8 }}>Redes</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {SOCIAL_FIELDS.map((social) => (
                <div
                  key={social.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    background: 'var(--bg-pearl)',
                  }}
                >
                  <span style={{
                    padding: '0 10px',
                    fontSize: 11,
                    color: 'var(--text-muted)',
                    fontFamily: 'var(--font-mono)',
                    whiteSpace: 'nowrap',
                  }}>
                    {social.prefix}
                  </span>
                  <input
                    value={draft.socials[social.id] || ''}
                    onChange={(e) => setSocial(social.id, e.target.value.replace(/^@/, ''))}
                    placeholder={social.placeholder}
                    style={{
                      flex: 1,
                      height: 42,
                      border: 'none',
                      outline: 'none',
                      background: 'var(--bg-card)',
                      color: 'var(--text-primary)',
                      padding: '0 12px',
                      fontSize: 13,
                      fontFamily: 'var(--font-ui)',
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

          {email && (
            <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted)' }}>
              E-mail da conta: <strong style={{ color: 'var(--text-secondary)' }}>{email}</strong> (vindo da assinatura)
            </p>
          )}
        </div>

        <footer style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
          padding: '14px 18px',
          borderTop: '1px solid var(--border)',
          background: 'var(--bg-sidebar)',
        }}>
          <button type="button" className="vc-btn vc-btn-ghost" onClick={onClose} style={{ height: 40, padding: '0 16px' }}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={onSave}
            style={{
              height: 40,
              padding: '0 18px',
              borderRadius: 9999,
              border: 'none',
              background: 'var(--text-primary)',
              color: 'var(--bg-base)',
              fontWeight: 600,
              cursor: 'pointer',
              fontFamily: 'var(--font-ui)',
            }}
          >
            Salvar
          </button>
        </footer>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label style={{ display: 'grid', gap: 6 }}>
      <span className="vc-label">{label}</span>
      {children}
    </label>
  );
}

function subscriptionAccessCopy(access, currentPeriodEnd) {
  if (access?.billingDisabled) return 'A cobrança está desativada neste ambiente.';
  if (access?.verificationRefreshing) return 'Verificando o acesso à assinatura…';
  if (access?.verificationUnavailable || ['offline', 'timeout', 'error'].includes(access?.status)) {
    return 'Não foi possível verificar o acesso à assinatura agora. Tente atualizar novamente.';
  }
  if (access?.active === true && access?.status === 'active') {
    if (access.billingExempt === true && access.accessSource === 'exempt') {
      const quotaEnd = access.quotaPeriodEnd ? new Date(access.quotaPeriodEnd) : null;
      return `Conta isenta de cobrança${quotaEnd && Number.isFinite(quotaEnd.getTime()) ? ` · ciclo de créditos até ${quotaEnd.toLocaleDateString('pt-BR')}` : ''}.`;
    }
    // MT-04: assinatura cancelada segue ativa até a data, mas não renova.
    const { ending, endsAt } = subscriptionEnding({ cancelAtPeriodEnd: access.cancelAtPeriodEnd, cancelAt: access.cancelAt, currentPeriodEnd });
    if (ending) {
      return `${endsAt ? `Assinatura encerra em ${new Date(endsAt).toLocaleDateString('pt-BR')}.` : 'Assinatura encerra no fim deste ciclo.'} ${SUBSCRIPTION_END_AFTERMATH}`;
    }
    const end = currentPeriodEnd ? new Date(currentPeriodEnd) : null;
    return `Acesso à assinatura confirmado${end && Number.isFinite(end.getTime()) ? ` · período atual até ${end.toLocaleDateString('pt-BR')}` : ''}.`;
  }
  if (access?.free === true && access?.active === false) {
    return 'Você cria à mão e os projetos ficam neste aparelho. IA, imagem gerada e projetos guardados na conta fazem parte dos planos pagos.';
  }
  if (access?.active === false && access?.status === 'inactive') {
    return 'Acesso à assinatura não confirmado. Confira sua conta no portal do cliente.';
  }
  return 'Acesso à assinatura ainda não verificado.';
}

export default function AccountProfile({
  email,
  libraryCount = 0,
  brandCount = 0,
  totalCards = 0,
  aiSettings,
  hasTextAI,
  hasImageAI,
  isMobile,
  onOpenSettings,
  onManageBilling,
  onOpenBrands,
  onLogout,
  currentPeriodEnd,
  planTier,
  imageQuota,
  accessStatus,
  onRefreshAccess,
  onOpenUsage,
  onUpgrade,
  onProfileSaved,
  cloudProfile,
  onClose,
  onOpenFeedback,
}) {
  const [profile, setProfile] = useState(() => loadUserProfile());
  const [editing, setEditing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [wipeOpen, setWipeOpen] = useState(false);
  // GB-13: null enquanto consulta; se a consulta falhar, pede a senha como antes.
  const [wipeHasPassword, setWipeHasPassword] = useState(null);
  const openWipeDialog = () => {
    setWipeHasPassword(null);
    setWipeOpen(true);
    accountHasPassword().then((has) => setWipeHasPassword(has !== false)).catch(() => setWipeHasPassword(true));
  };
  const [draft, setDraft] = useState(DEFAULT_USER_PROFILE);

  useEffect(() => {
    if (editing || typeof onClose !== 'function') return undefined;
    const handleEscape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [editing, onClose]);

  useEffect(() => {
    setProfile(cloudProfile === undefined
      ? loadUserProfile()
      : normalizeUserProfile(cloudProfile || {}));
  }, [cloudProfile]);

  const name = profileDisplayName(profile, email);
  const textProvider = TEXT_PROVIDERS[aiSettings?.textProvider] || TEXT_PROVIDERS.openai;
  const imageProvider = IMAGE_PROVIDERS[aiSettings?.imageProvider] || IMAGE_PROVIDERS.openai;
  const usage = normalizeAccountUsage({ imageQuota, planTier, currentPeriodEnd });
  /** Plano grátis: sem IA e sem portal de cobrança — o caminho é ver os planos. */
  const freePlan = accessStatus?.free === true && accessStatus?.active !== true;
  const aiReady = !freePlan && hasTextAI && hasImageAI;
  const confirmedExempt = accessStatus?.active === true && accessStatus?.status === 'active'
    && accessStatus.billingExempt === true && accessStatus.accessSource === 'exempt'
    && !accessStatus.verificationUnavailable && !accessStatus.verificationRefreshing;
  const imageStatus = aiSettings?.useOwnImageKey
    ? `${imageProvider.name}${hasImageAI ? '' : ' · falta chave'}`
    : planImageStatusLabel(usage);

  const openEdit = () => {
    setDraft(normalizeUserProfile(profile));
    setEditing(true);
  };

  const saveEdit = () => {
    let next;
    try { next = saveUserProfile(draft); }
    catch { next = normalizeUserProfile(draft); } // a cópia em nuvem ainda pode ser salva
    setProfile(next);
    setEditing(false);
    onProfileSaved?.(next);
  };

  const socialLinks = SOCIAL_FIELDS
    .map((s) => {
      const handle = profile.socials?.[s.id]?.trim();
      if (!handle) return null;
      return { ...s, handle, href: `https://${s.prefix}${handle}` };
    })
    .filter(Boolean);

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <header style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        padding: isMobile ? 16 : 20,
        borderRadius: 16,
        border: '1px solid var(--border)',
        background: 'var(--bg-card)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
          <Avatar profile={profile} name={name} size={isMobile ? 64 : 80} />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{
                margin: 0,
                fontSize: isMobile ? 22 : 26,
                fontWeight: 600,
                letterSpacing: '-0.024em',
                fontFamily: 'var(--font-display)',
              }}>
                {name}
              </h2>
              <button
                type="button"
                onClick={openEdit}
                aria-label="Editar perfil"
                style={{
                  height: 30,
                  padding: '0 10px',
                  borderRadius: 9999,
                  border: '1px solid var(--border)',
                  background: 'var(--bg-pearl)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                <Pencil size={12} /> Editar
              </button>
            </div>
            {email && (
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{email}</p>
            )}
            {profile.headline && (
              <p style={{ margin: '8px 0 0', fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                {profile.headline}
              </p>
            )}
            {profile.location && (
              <p style={{
                margin: '8px 0 0',
                fontSize: 12,
                color: 'var(--text-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}>
                <MapPin size={12} /> {profile.location}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={openEdit}
          style={{
            height: 40,
            padding: '0 16px',
            borderRadius: 9999,
            border: 'none',
            background: 'var(--text-primary)',
            color: 'var(--bg-base)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
          }}
        >
          <User size={14} /> Editar perfil
        </button>
      </header>

      {profile.bio && (
        <section style={{
          padding: 18,
          borderRadius: 16,
          border: '1px solid var(--border)',
          background: 'var(--bg-pearl)',
        }}>
          <div className="vc-eyebrow" style={{ marginBottom: 8 }}>Bio</div>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
            {profile.bio}
          </p>
        </section>
      )}

      <section style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : '1.1fr 1fr',
        gap: 12,
      }}>
        <div role="region" aria-label="Assinatura e acesso" style={{
          padding: 18,
          borderRadius: 16,
          border: '1px solid var(--border)',
          background: 'var(--bg-card)',
          display: 'grid',
          gap: 14,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="vc-eyebrow" style={{ marginBottom: 4 }}>{confirmedExempt ? 'Acesso e créditos' : 'Assinatura'}</div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{usage.planName || 'Plano não informado'}</h3>
            </div>
            <CreditCard size={18} color="var(--text-muted)" />
          </div>
          <p role="status" style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            {subscriptionAccessCopy(accessStatus, currentPeriodEnd)}
            {!freePlan && onManageBilling && !accessStatus?.billingDisabled && !confirmedExempt ? ' Pagamento e cancelamento no portal seguro.' : ''}
          </p>
          {confirmedExempt && onManageBilling && <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            A isenção de acesso não cancela assinaturas anteriores. Você pode gerenciá-las no portal do cliente.
          </p>}
          {freePlan && onUpgrade && <button type="button" className="vc-btn vc-btn-primary" style={{ minHeight: 44 }} onClick={() => onUpgrade('text')}>
            Ver planos
          </button>}
          {!freePlan && onRefreshAccess && <button type="button" className="vc-btn vc-btn-ghost"
            disabled={!!accessStatus?.verificationRefreshing}
            onClick={() => { Promise.resolve().then(() => onRefreshAccess()).catch(() => {}); }}>
            {accessStatus?.verificationRefreshing ? 'Verificando acesso…' : 'Atualizar acesso'}
          </button>}
          {freePlan ? null : onManageBilling ? (
            <button
              type="button"
              onClick={onManageBilling}
              style={{
                height: 40,
                borderRadius: 9999,
                border: 'none',
                background: 'var(--text-primary)',
                color: 'var(--bg-base)',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Abrir portal do cliente
            </button>
          ) : (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
              {accessStatus?.billingDisabled ? 'Cobrança desativada neste ambiente.' : 'Portal do cliente indisponível neste momento.'}
            </p>
          )}
          {onLogout && (
            <div style={{ display: 'grid', gap: 8 }}>
              <button
                type="button"
                disabled={loggingOut}
                aria-busy={loggingOut}
                onClick={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (loggingOut) return;
                  setLoggingOut(true);
                  try { await onLogout(); }
                  catch (err) { console.warn('[logout]', err); }
                  finally { setLoggingOut(false); }
                }}
                style={{
                  height: 38,
                  borderRadius: 9999,
                  border: '1px solid var(--border)',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: loggingOut ? 'wait' : 'pointer',
                }}
              >
                {loggingOut ? 'Salvando e saindo…' : 'Sair da conta'}
              </button>
              {freePlan && <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: 'var(--text-muted)' }}>
                Ao sair, seus projetos ficam guardados neste navegador e voltam quando você entrar de novo com esta conta.
              </p>}
            </div>
          )}
        </div>

        <div style={{
          padding: 18,
          borderRadius: 16,
          border: '1px solid var(--border)',
          background: 'var(--bg-card)',
          display: 'grid',
          gap: 14,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="vc-eyebrow" style={{ marginBottom: 4 }}>IA</div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
                {freePlan ? 'Sem IA no plano grátis' : aiReady ? 'Pronta para gerar' : hasTextAI ? 'Texto pronto · confira as imagens' : 'Configure a IA'}
              </h3>
            </div>
            <Settings size={18} color="var(--text-muted)" />
          </div>
          {freePlan ? <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Texto com IA, imagem gerada e chave própria fazem parte dos planos pagos. No grátis você escreve, diagrama e envia suas fotos.
          </p> : <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Texto: {textProvider.name}{hasTextAI || textProvider.id === 'zai' ? '' : ' · falta chave'}
            {' · '}
            Imagens: {imageStatus}
          </p>}
          {!freePlan && <button type="button" onClick={onOpenUsage} style={{ minHeight: 40, borderRadius: 9999, border: '1px solid var(--border)', background: 'var(--accent-surface)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
            Ver uso e saldo de imagens
          </button>}
          <button
            type="button"
            onClick={freePlan && onUpgrade ? () => onUpgrade('text') : onOpenSettings}
            style={{
              height: 40,
              borderRadius: 9999,
              border: 'none',
              background: aiReady ? 'var(--bg-pearl)' : 'var(--accent)',
              color: aiReady ? 'var(--text-primary)' : '#fff',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            {freePlan ? 'Ver planos com IA' : aiReady ? 'Ajustar configuração' : 'Configurar IA'}
          </button>
        </div>
      </section>

      <section style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
        gap: 10,
      }}>
        {[
          { label: 'Projetos', value: libraryCount },
          { label: 'Marcas', value: brandCount, action: onOpenBrands },
          { label: 'Cards', value: totalCards },
        ].map((stat) => (
          <button
            key={stat.label}
            type="button"
            onClick={stat.action}
            disabled={!stat.action}
            style={{
              textAlign: 'left',
              padding: '14px 16px',
              borderRadius: 12,
              border: '1px solid var(--hairline)',
              background: 'var(--bg-pearl)',
              cursor: stat.action ? 'pointer' : 'default',
              color: 'var(--text-primary)',
            }}
          >
            <div style={{
              fontSize: 10,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
              marginBottom: 6,
            }}>
              {stat.label}
            </div>
            <div style={{
              fontSize: 26,
              fontWeight: 600,
              fontFamily: 'var(--font-display)',
              letterSpacing: '-0.028em',
            }}>
              {stat.value}
            </div>
          </button>
        ))}
      </section>

      {freePlan ? <section data-vc-free-agents aria-label="Integrações de IA" style={{
        padding: 18, borderRadius: 16, border: '1px solid var(--border)', background: 'var(--bg-card)', display: 'grid', gap: 12,
      }}>
        <div>
          <div className="vc-eyebrow" style={{ marginBottom: 4 }}>Integrações de IA</div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Claude, ChatGPT e Codex nos planos pagos</h3>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.45 }}>
          Conectar um assistente para ler e editar seus projetos exige assinatura ativa e projetos guardados na conta.
        </p>
        {onUpgrade && <button type="button" className="vc-btn vc-btn-ghost" style={{ minHeight: 44, justifySelf: 'start' }} onClick={() => onUpgrade('agents')}>Ver planos</button>}
      </section> : <AgentAccessPanel />}

      <section style={{
        padding: 18,
        borderRadius: 16,
        border: '1px solid var(--border)',
        background: 'var(--bg-card)',
      }}>
        <div className="vc-eyebrow" style={{ marginBottom: 10 }}>Redes</div>
        {socialLinks.length === 0 ? (
          <div style={{
            padding: '28px 16px',
            textAlign: 'center',
            border: '1px dashed var(--hairline)',
            borderRadius: 12,
            color: 'var(--text-muted)',
          }}>
            <Instagram size={22} style={{ marginBottom: 8, opacity: 0.7 }} />
            <p style={{ margin: '0 0 12px', fontSize: 13 }}>Ainda sem redes no perfil.</p>
            <button
              type="button"
              onClick={openEdit}
              style={{
                height: 36,
                padding: '0 14px',
                borderRadius: 9999,
                border: '1px solid var(--border)',
                background: 'var(--bg-pearl)',
                fontWeight: 600,
                fontSize: 12,
                cursor: 'pointer',
                color: 'var(--text-primary)',
              }}
            >
              Adicionar redes
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {socialLinks.map((s) => (
              <a
                key={s.id}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 9999,
                  border: '1px solid var(--border)',
                  background: 'var(--bg-pearl)',
                  color: 'var(--text-primary)',
                  textDecoration: 'none',
                  fontSize: 12,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                @{s.handle}
              </a>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Programa de parceria e feedback" style={{
        padding: 18, borderRadius: 16, border: '1px solid var(--border)', background: 'var(--bg-card)', display: 'grid', gap: 10,
      }}>
        <div className="vc-eyebrow">Parceria e feedback</div>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>
          Produz conteúdo, tem uma produtora, marca ou agência? Candidate-se ao programa de parceria. E, se algo no Moont pode melhorar, conte para nós.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <a href="/creators" className="vc-btn vc-btn-ghost" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
            Seja um Moont Creator
          </a>
          {typeof onOpenFeedback === 'function' && (
            <button type="button" className="vc-btn vc-btn-ghost" style={{ minHeight: 44 }} onClick={onOpenFeedback}>Enviar feedback</button>
          )}
        </div>
      </section>

      {/* Ação destrutiva fica por último no Perfil e pede a senha (João, 19/11).
          No grátis não existe: os projetos estão só neste aparelho. */}
      {onLogout && !freePlan && (
        <section aria-label="Apagar dados deste aparelho" style={{
          padding: 18, borderRadius: 16, border: '1px solid rgba(217,92,92,0.35)', background: 'var(--bg-card)',
          display: 'grid', gap: 10,
        }}>
          <div className="vc-eyebrow">Este aparelho</div>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>
            Sai da conta e apaga deste navegador os projetos, imagens e preferências. A conta e a nuvem continuam.
          </p>
          <button type="button" disabled={loggingOut} onClick={openWipeDialog} style={{
            minHeight: 44, borderRadius: 9999, border: '1px solid var(--danger, #d95c5c)', background: 'transparent',
            color: 'var(--danger, #d95c5c)', fontWeight: 600, fontSize: 13, cursor: loggingOut ? 'wait' : 'pointer',
          }}>
            Sair e apagar deste aparelho
          </button>
        </section>
      )}
      <WipeDeviceDialog
        open={wipeOpen}
        hasPassword={wipeHasPassword}
        email={email}
        onClose={() => setWipeOpen(false)}
        onConfirmed={async () => {
          setWipeOpen(false);
          setLoggingOut(true);
          try { await onLogout({ wipeDevice: true }); }
          catch (err) { console.warn('[logout/wipe-device]', err); }
          finally { setLoggingOut(false); }
        }}
      />

      <EditProfileModal
        open={editing}
        draft={draft}
        onChange={setDraft}
        onClose={() => setEditing(false)}
        onSave={saveEdit}
        email={email}
      />
    </div>
  );
}

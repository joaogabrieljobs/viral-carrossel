import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, KeyRound, Link2, Trash2 } from 'lucide-react';

const MCP_URL = 'https://moont.ai/mcp';

async function agentRequest(method, body) {
  const response = await fetch('/api/agent-access', {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível acessar as integrações.');
  return data;
}

const buttonStyle = {
  minHeight: 38,
  borderRadius: 9999,
  padding: '0 15px',
  border: '1px solid var(--border)',
  background: 'var(--bg-pearl)',
  color: 'var(--text-primary)',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
};

export default function AgentAccessPanel() {
  const [credentials, setCredentials] = useState([]);
  const [oneTimeToken, setOneTimeToken] = useState('');
  const [label, setLabel] = useState('Assistente de IA');
  // Gerar imagem gasta crédito do plano: a chave só recebe isso se a pessoa marcar.
  const [allowImages, setAllowImages] = useState(false);
  const [confirmId, setConfirmId] = useState('');
  const [copied, setCopied] = useState(false);
  const [urlCopied, setUrlCopied] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    agentRequest('GET')
      .then(({ credentials: items }) => {
        if (active) setCredentials(Array.isArray(items) ? items : []);
      })
      .catch((cause) => { if (active) setError(cause.message); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);

  async function create() {
    setBusy('create');
    setError('');
    setOneTimeToken('');
    setCopied(false);
    try {
      const result = await agentRequest('POST', {
        label: label.trim() || 'Assistente de IA',
        scopes: allowImages
          ? ['projects:read', 'projects:write', 'images:generate']
          : ['projects:read', 'projects:write'],
      });
      setOneTimeToken(result.token);
      setCredentials((current) => [result.credential, ...current]);
    } catch (cause) { setError(cause.message); }
    finally { setBusy(''); }
  }

  async function copy(value) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setError('Não foi possível copiar automaticamente. Selecione a chave para copiar.');
    }
  }

  function connectionKey(item) {
    return item.kind === 'oauth' && item.oauthClientId ? `oauth:${item.oauthClientId}` : item.id;
  }

  async function revoke(item) {
    const key = connectionKey(item);
    if (confirmId !== key) {
      setConfirmId(key);
      return;
    }
    setBusy(key);
    setError('');
    try {
      // Conexão OAuth é revogada pelo cliente inteiro (refresh + acesso): o
      // token de acesso dela dura 1 h e pode nem existir mais na listagem.
      await agentRequest('DELETE', item.kind === 'oauth' && item.oauthClientId
        ? { oauthClientId: item.oauthClientId }
        : { id: item.id });
      setCredentials((current) => current.map((entry) => (
        connectionKey(entry) === key
          ? { ...entry, revokedAt: new Date().toISOString(), active: false }
          : entry
      )));
      setOneTimeToken('');
      setConfirmId('');
    } catch (cause) { setError(cause.message); }
    finally { setBusy(''); }
  }

  // O servidor diz se a conexão ainda dá acesso (`active`). Para OAuth isso
  // depende da renovação viva, não do token de acesso de 1 h.
  const visibleTokens = credentials.filter((item) => (
    typeof item.active === 'boolean'
      ? item.active
      : !item.revokedAt && !item.invalidated && Date.parse(item.expiresAt) > Date.now()
  ));

  function expiryNote(item) {
    if (item.kind === 'oauth') {
      const until = Date.parse(item.connectionExpiresAt);
      const date = Number.isFinite(until) ? new Date(until).toLocaleDateString('pt-BR') : '';
      return date
        ? `Conexão OAuth · renova sozinha a cada uso. Sem uso, encerra em ${date}.`
        : 'Conexão OAuth · renova sozinha a cada uso.';
    }
    const iso = item.expiresAt;
    const ms = Date.parse(iso) - Date.now();
    if (!Number.isFinite(ms) || ms <= 0) {
      return 'Vencida. Crie outra chave aqui e cole no plugin.';
    }
    const days = Math.ceil(ms / 86_400_000);
    if (days <= 7) return `Vence em ${days} dia(s). Crie uma nova chave antes que a atual pare de funcionar.`;
    return `Vence em ${new Date(iso).toLocaleDateString('pt-BR')}`;
  }

  return (
    <section style={{ padding: 18, borderRadius: 16, border: '1px solid var(--border)', background: 'var(--bg-card)', display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div className="vc-eyebrow" style={{ marginBottom: 5 }}>Integrações de IA</div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Conecte Claude, ChatGPT ou Codex</h3>
        </div>
        <KeyRound size={19} color="var(--text-muted)" aria-hidden />
      </div>
      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.5 }}>
        O MCP remoto do Moont permite que um assistente leia projetos, mostre prévias, edite textos e visual, crie projetos e desfaça alterações. Com sua autorização, ele também pode gerar imagens que usam crédito de imagem do plano; desfazer não devolve esse crédito. A assinatura precisa estar ativa e cada conexão pode ser revogada aqui.
      </p>

      <div style={{ display: 'grid', gap: 9, padding: 14, border: '1px solid var(--border)', borderRadius: 12, background: 'var(--bg-pearl)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 13 }}>Endereço do MCP</strong>
            <div style={{ marginTop: 3, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>{MCP_URL}</div>
          </div>
          <button type="button" style={buttonStyle} onClick={() => navigator.clipboard.writeText(MCP_URL).then(() => setUrlCopied(true)).catch(() => setError('Não foi possível copiar o endereço.'))}>
            {urlCopied ? <Check size={14} aria-hidden /> : <Link2 size={14} aria-hidden />}
            {urlCopied ? 'Copiado' : 'Copiar endereço'}
          </button>
        </div>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 12, lineHeight: 1.45 }}>
          Use este mesmo endereço no Claude, ChatGPT ou outro cliente MCP. Escolha OAuth quando essa opção aparecer: o login, as permissões e a renovação da conexão acontecem com segurança no Moont.
        </p>
      </div>

      <div style={{ display: 'grid', gap: 10, padding: 14, border: '1px solid var(--accent)', borderRadius: 12, background: 'var(--accent-surface)' }}>
        <div>
          <strong style={{ fontSize: 13 }}>Conectar no Claude</strong>
          <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: 12, lineHeight: 1.5 }}>
            No Claude, abra Configurações → Conectores → Adicionar conector personalizado. Dê o nome “Moont”, cole o endereço acima e clique em Conectar. O Claude abrirá o Moont para você entrar e autorizar a conta.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a href="https://claude.ai/settings/connectors" target="_blank" rel="noopener noreferrer" style={{ ...buttonStyle, textDecoration: 'none', background: 'var(--text-primary)', color: 'var(--bg-base)', borderColor: 'transparent' }}>
            <ExternalLink size={14} aria-hidden /> Abrir conectores do Claude
          </a>
          <button type="button" style={buttonStyle} onClick={() => navigator.clipboard.writeText(MCP_URL).then(() => setUrlCopied(true)).catch(() => setError('Não foi possível copiar o endereço.'))}>
            {urlCopied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
            {urlCopied ? 'Endereço copiado' : 'Copiar para o Claude'}
          </button>
        </div>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 11, lineHeight: 1.45 }}>
          Disponível no Claude e Claude Desktop para contas Pro, Max, Team e Enterprise. Em contas Team ou Enterprise, um administrador precisa liberar o conector da organização.
        </p>
      </div>

      <div className="vc-eyebrow">Opção avançada · chave manual</div>
      <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 600 }}>
        Nome da conexão
        <input
          aria-label="Nome da chave de integração"
          value={label}
          onChange={(event) => setLabel(event.target.value.slice(0, 40))}
          style={{ minHeight: 38, padding: '0 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-base)', color: 'var(--text-primary)', fontSize: 14, fontWeight: 480 }}
        />
      </label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, lineHeight: 1.45, color: 'var(--text-secondary)' }}>
        <input
          type="checkbox"
          checked={allowImages}
          onChange={(event) => setAllowImages(event.target.checked)}
          style={{ marginTop: 2 }}
        />
        <span>Permitir que esta chave gere imagens que usam crédito de imagem do plano (1 por card). Desfazer não devolve o crédito.</span>
      </label>
      <div>
        <button type="button" style={{ ...buttonStyle, background: 'var(--text-primary)', color: 'var(--bg-base)', borderColor: 'transparent' }} disabled={!!busy} onClick={create}>
          <KeyRound size={14} aria-hidden /> {busy === 'create' ? 'Criando…' : 'Criar chave Bearer'}
        </button>
      </div>

      {oneTimeToken && (
        <div style={{ display: 'grid', gap: 9, padding: 14, border: '1px solid var(--accent)', borderRadius: 12, background: 'var(--accent-surface)' }}>
          <strong style={{ fontSize: 13 }}>Copie esta chave agora</strong>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: 'var(--text-secondary)' }}>
            Por segurança, ela só aparece uma vez. Use como Bearer token na configuração privada do cliente MCP e não cole a chave em conversas. No plugin local do Codex, você também pode usar o instalador do Moont. Ela vence em 90 dias.
          </p>
          <input
            aria-label="Chave de integração Moont, exibida uma única vez"
            value={oneTimeToken}
            readOnly
            onFocus={(event) => event.target.select()}
            autoComplete="off"
            spellCheck={false}
            style={{ minWidth: 0, width: '100%', boxSizing: 'border-box', padding: '9px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-card)', color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontSize: 12 }}
          />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={buttonStyle} onClick={() => copy(oneTimeToken)}>
              {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
              {copied ? 'Chave copiada' : 'Copiar chave'}
            </button>
            <button type="button" style={buttonStyle} onClick={() => setOneTimeToken('')}>Já guardei</button>
          </div>
        </div>
      )}

      {error && <p role="alert" style={{ margin: 0, color: 'var(--danger, #e34a42)', fontSize: 12 }}>{error}</p>}

      {loaded && visibleTokens.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="vc-eyebrow">Conexões e chaves ativas</div>
          {visibleTokens.map((item) => {
            const key = connectionKey(item);
            const name = item.label || 'Assistente de IA';
            return (
              <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '9px 11px', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-pearl)' }}>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: 13 }}>{name}</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{expiryNote(item)}</div>
                </div>
                <button type="button" onClick={() => revoke(item)} disabled={!!busy} aria-label={confirmId === key ? `Confirmar revogação de ${name}` : `Revogar ${name}`} style={{ ...buttonStyle, minHeight: 34, padding: '0 10px', color: 'var(--danger, #e34a42)' }}>
                  <Trash2 size={13} aria-hidden /> {busy === key ? 'Revogando…' : confirmId === key ? 'Confirmar' : 'Revogar'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/**
 * Abas "Creators" e "Feedback" do console admin: lista (mais novo primeiro) com
 * filtro, detalhe, e mudança de status/nota. Só admin enxerga as abas. A tela
 * manda só o campo que mudou (status e/ou nota).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { adminCreators, adminFeedback, adminUpdateCreator, adminUpdateFeedback } from '../lib/admin-client.js';
import { AREA_LABELS, CREATOR_STATUS, CREATOR_STATUS_LABELS, linkSeguro, transicaoCreatorValida } from '../../shared/creators.js';
import { FEEDBACK_STATUS, FEEDBACK_STATUS_LABELS, FEEDBACK_TIPOS, FEEDBACK_TIPO_LABELS, transicaoFeedbackValida } from '../../shared/feedback.js';

const card = { background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 14, padding: 18, minWidth: 0 };
const muted = { color: 'var(--text-muted)', fontSize: 12, lineHeight: 1.5 };
const dataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const pre = { margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 14, lineHeight: 1.5, fontFamily: 'inherit' };

function useList(loader, deps) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try { setState({ loading: false, data: await loader(), error: '' }); }
    catch (error) { setState({ loading: false, data: null, error: error.message }); }
  }, deps);
  useEffect(() => { load(); }, [load]);
  return [state, load];
}

/** Status e nota de um item. Só o que mudou vai ao servidor. */
export function EditItem({ item, statusList, labels, canMove, save, onSaved }) {
  const [status, setStatus] = useState(item.status);
  const [note, setNote] = useState(item.adminNote || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: '', text: '' });
  const changes = {};
  if (status !== item.status) changes.status = status;
  if (note !== (item.adminNote || '')) changes.note = note;
  const dirty = Object.keys(changes).length > 0;

  const onSave = async () => {
    if (!dirty || busy) return;
    setBusy(true);
    setMessage({ kind: '', text: '' });
    try {
      const { item: saved } = await save(item.id, changes);
      setMessage({ kind: 'ok', text: 'Salvo.' });
      onSaved(saved);
    } catch (error) {
      setMessage({ kind: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
        Status
        <select className="vc-input" value={status} disabled={busy} onChange={(e) => setStatus(e.target.value)}>
          {statusList.map((s) => <option key={s} value={s} disabled={!canMove(item.status, s)}>{labels[s]}</option>)}
        </select>
      </label>
      <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
        Nota interna
        <textarea className="vc-input" rows={3} maxLength={2000} disabled={busy} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <button type="button" className="vc-btn" style={{ minHeight: 44 }} disabled={!dirty || busy} onClick={onSave}>{busy ? 'Salvando…' : 'Salvar'}</button>
        {message.text && <span role={message.kind === 'error' ? 'alert' : 'status'} style={{ ...muted, color: message.kind === 'error' ? 'var(--danger, #d95c5c)' : 'var(--text-muted)' }}>{message.text}</span>}
      </div>
    </div>
  );
}

function Filters({ children }) {
  return <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>{children}</div>;
}

function Select({ label, value, onChange, options }) {
  return (
    <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
      {label}
      <select className="vc-input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Todos</option>
        {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
    </label>
  );
}

function Pager({ page, hasMore, setPage }) {
  if (page === 1 && !hasMore) return null;
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <button type="button" className="vc-btn vc-btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
      <span style={muted}>Página {page}</span>
      <button type="button" className="vc-btn vc-btn-ghost" disabled={!hasMore} onClick={() => setPage(page + 1)}>Próxima</button>
    </div>
  );
}

function Counts({ counts, labels }) {
  return <p style={{ ...muted, margin: 0 }}>{Object.entries(counts || {}).map(([k, n]) => `${labels[k]}: ${n}`).join(' · ')}</p>;
}

export function CreatorsPanel() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [state, load] = useList(() => adminCreators(status, page), [status, page]);
  const data = state.data;

  return (
    <section aria-label="Candidaturas de creator" style={{ display: 'grid', gap: 14 }}>
      <Filters>
        <Select label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); setSelected(null); }} options={CREATOR_STATUS.map((s) => [s, CREATOR_STATUS_LABELS[s]])} />
        <button type="button" className="vc-btn vc-btn-ghost" onClick={load}>Atualizar</button>
      </Filters>
      {state.loading && !data && <p role="status" style={muted}>Carregando…</p>}
      {state.error && <p role="alert" style={{ margin: 0 }}>{state.error}</p>}
      {data && (
        <>
          <Counts counts={data.counts} labels={CREATOR_STATUS_LABELS} />
          {data.items.length === 0 && <p style={muted}>Nenhuma candidatura {status ? 'neste status' : 'ainda'}.</p>}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
            {data.items.map((item) => (
              <li key={item.id} style={card}>
                <button type="button" onClick={() => setSelected(selected === item.id ? null : item.id)} aria-expanded={selected === item.id}
                  style={{ all: 'unset', cursor: 'pointer', display: 'grid', gap: 4, width: '100%' }}>
                  <strong style={{ fontSize: 15 }}>{item.name}</strong>
                  <span style={muted}>{AREA_LABELS[item.area] || item.area} · {item.email} · {dataHora(item.createdAt)} · {CREATOR_STATUS_LABELS[item.status]}</span>
                </button>
                {selected === item.id && (
                  <div style={{ display: 'grid', gap: 12, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                    <div><div style={muted}>Bio</div><p style={pre}>{item.bio}</p></div>
                    <div>
                      <div style={muted}>Links</div>
                      <ul style={{ margin: 0, paddingLeft: 18 }}>
                        {item.links.map((l) => {
                          const href = linkSeguro(l);
                          return <li key={l} style={{ overflowWrap: 'anywhere', fontSize: 14 }}>{href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow">{href}</a> : <span>{l} (link não seguro, não clicável)</span>}</li>;
                        })}
                      </ul>
                    </div>
                    {item.proposal && <div><div style={muted}>Como podemos trabalhar juntos</div><p style={pre}>{item.proposal}</p></div>}
                    <div style={muted}>{item.userId ? `Conta: ${item.userId}` : 'Sem conta (candidatura pública)'}</div>
                    <EditItem key={`${item.id}-${item.updatedAt}`} item={item} statusList={CREATOR_STATUS} labels={CREATOR_STATUS_LABELS}
                      canMove={transicaoCreatorValida} save={adminUpdateCreator} onSaved={() => load()} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Pager page={page} hasMore={data.hasMore} setPage={(p) => { setPage(p); setSelected(null); }} />
        </>
      )}
    </section>
  );
}

export function FeedbackPanel() {
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [state, load] = useList(() => adminFeedback(status, type, page), [status, type, page]);
  const data = state.data;
  const reset = () => { setPage(1); setSelected(null); };

  return (
    <section aria-label="Feedback dos usuários" style={{ display: 'grid', gap: 14 }}>
      <Filters>
        <Select label="Tipo" value={type} onChange={(v) => { setType(v); reset(); }} options={FEEDBACK_TIPOS.map((t) => [t, FEEDBACK_TIPO_LABELS[t]])} />
        <Select label="Status" value={status} onChange={(v) => { setStatus(v); reset(); }} options={FEEDBACK_STATUS.map((s) => [s, FEEDBACK_STATUS_LABELS[s]])} />
        <button type="button" className="vc-btn vc-btn-ghost" onClick={load}>Atualizar</button>
      </Filters>
      {state.loading && !data && <p role="status" style={muted}>Carregando…</p>}
      {state.error && <p role="alert" style={{ margin: 0 }}>{state.error}</p>}
      {data && (
        <>
          <Counts counts={data.counts} labels={FEEDBACK_STATUS_LABELS} />
          {data.items.length === 0 && <p style={muted}>Nenhum feedback com este filtro.</p>}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
            {data.items.map((item) => (
              <li key={item.id} style={card}>
                <button type="button" onClick={() => setSelected(selected === item.id ? null : item.id)} aria-expanded={selected === item.id}
                  style={{ all: 'unset', cursor: 'pointer', display: 'grid', gap: 4, width: '100%' }}>
                  <strong style={{ fontSize: 15 }}>{FEEDBACK_TIPO_LABELS[item.type]} · {[...item.message].slice(0, 80).join('')}{[...item.message].length > 80 ? '…' : ''}</strong>
                  <span style={muted}>{dataHora(item.createdAt)} · {FEEDBACK_STATUS_LABELS[item.status]}{item.page ? ` · ${item.page}` : ''}</span>
                </button>
                {selected === item.id && (
                  <div style={{ display: 'grid', gap: 12, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                    <p style={pre}>{item.message}</p>
                    <div style={muted}>Conta: {item.userId}<br />Tela: {item.page || '—'}<br />Versão: {item.appVersion || '—'}<br />Navegador: {item.userAgent || '—'}</div>
                    <EditItem key={`${item.id}-${item.updatedAt}`} item={item} statusList={FEEDBACK_STATUS} labels={FEEDBACK_STATUS_LABELS}
                      canMove={transicaoFeedbackValida} save={adminUpdateFeedback} onSaved={() => load()} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Pager page={page} hasMore={data.hasMore} setPage={(p) => { setPage(p); setSelected(null); }} />
        </>
      )}
    </section>
  );
}

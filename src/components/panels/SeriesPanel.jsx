import React, { useState, useEffect, useRef } from 'react';
import { Layers, Loader2, X, Check } from 'lucide-react';
import { callAI } from '../../utils/ai-client.js';
import {
  getAIGenerationCount,
  isGenerationCancelled,
  startAIJob,
} from '../../utils/generation-control.js';
import { OBJECTIVE_TEMPLATES } from '../../utils/objective-templates.js';
import {
  buildSeriesIdeasPrompt,
  normalizeSeriesIdeas,
  buildSeriesDraftSeed,
} from '../../utils/series-drafts.js';
import { trackEvent } from '../../utils/telemetry.js';

/**
 * Gerar série (Fatia 3): ideias → seleção → rascunhos.
 * Não gera carrosséis completos — cria projetos com contexto herdado.
 */
export function SeriesPanel({
  open,
  onClose,
  projectId = null,
  brand = {},
  styleKit = null,
  folderId: initialFolderId = '',
  folders = [],
  onCreateFolder = null,
  openaiKey = '',
  onCreateDrafts,
  toast,
}) {
  const [objectiveId, setObjectiveId] = useState('educar');
  const [ideaCount, setIdeaCount] = useState(5);
  const [variety, setVariety] = useState('media');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [ideas, setIdeas] = useState([]);
  const [ideasObjectiveId, setIdeasObjectiveId] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [err, setErr] = useState('');
  const [folderId, setFolderId] = useState(initialFolderId || '');
  const [publicationDate, setPublicationDate] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const dialogRef = useRef(null);
  const returnFocusRef = useRef(null);
  const ideasJobRef = useRef(null);

  const cancelIdeas = () => {
    ideasJobRef.current?.cancel?.();
    ideasJobRef.current = null;
    setBusy(false);
  };

  const closePanel = () => {
    cancelIdeas();
    onClose?.();
  };

  // Sync pasta do projeto aberto quando o modal abre
  useEffect(() => {
    if (open) setFolderId(initialFolderId || '');
  }, [open, initialFolderId]);

  useEffect(() => {
    setObjectiveId('educar');
    setIdeaCount(5);
    setVariety('media');
    setIdeas([]);
    setIdeasObjectiveId(null);
    setSelected(new Set());
    setErr('');
    setPublicationDate('');
    setNewFolderName('');
    cancelIdeas();
  }, [projectId]);

  useEffect(() => () => ideasJobRef.current?.cancel?.(), []);

  useEffect(() => {
    if (!open) return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = window.requestAnimationFrame(() => dialogRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(focusTimer);
      returnFocusRef.current?.focus?.();
    };
  }, [open]);

  const onDialogKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePanel();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const controls = [...dialogRef.current.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )].filter((element) => element.getClientRects().length > 0);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!first) {
      event.preventDefault();
      dialogRef.current.focus();
    } else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!open) return null;

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const runIdeas = async () => {
    if (getAIGenerationCount() > 0) {
      toast?.('Conclua ou cancele a geração atual antes de iniciar a série.', 'info');
      return;
    }
    const request = { objectiveId, ideaCount, variety };
    const job = startAIJob();
    ideasJobRef.current = job;
    setBusy(true);
    setErr('');
    setIdeas([]);
    setSelected(new Set());
    try {
      const prompt = buildSeriesIdeasPrompt({
        brandBio: brand?.bio || '',
        contextMd: styleKit?.contextMd || '',
        objectiveId: request.objectiveId,
        ideaCount: request.ideaCount,
        variety: request.variety,
      });
      const raw = await callAI(prompt, {
        json: true,
        openaiKey,
        maxTokens: 2048,
        signal: job.signal,
      });
      if (job.signal.aborted) return;
      const list = normalizeSeriesIdeas(raw, { max: request.ideaCount });
      if (!list.length) throw new Error('A IA não devolveu ideias utilizáveis. Tente novamente.');
      setIdeas(list);
      setIdeasObjectiveId(request.objectiveId);
      setSelected(new Set(list.map((i) => i.id)));
      trackEvent('series_ideas', { count: String(list.length), objective: request.objectiveId });
    } catch (e) {
      if (isGenerationCancelled(e)) return;
      setErr(e.message || 'Falha ao gerar ideias.');
    } finally {
      job.finish?.();
      if (ideasJobRef.current === job) ideasJobRef.current = null;
      setBusy(false);
    }
  };

  const invalidateIdeas = (message) => {
    if (!ideas.length) return;
    setIdeas([]);
    setSelected(new Set());
    setIdeasObjectiveId(null);
    setErr(message);
  };

  const createDrafts = async () => {
    const picked = ideas.filter((i) => selected.has(i.id));
    if (!picked.length) {
      toast?.('Selecione pelo menos uma ideia.', 'info');
      return;
    }
    setCreating(true);
    try {
      const drafts = picked.map((idea) => buildSeriesDraftSeed({
        idea,
        brand,
        styleKit,
        objectiveId: ideasObjectiveId || objectiveId,
        folderId,
        publicationDate,
      }));
      await onCreateDrafts?.(drafts);
      trackEvent('series_drafts', {
        count: String(drafts.length),
        objective: ideasObjectiveId || objectiveId,
        with_folder: folderId ? '1' : '0',
        with_date: publicationDate ? '1' : '0',
      });
      const where = [
        folderId ? 'na mesma pasta' : null,
        publicationDate ? 'com data editorial' : null,
      ].filter(Boolean).join(' e ');
      toast?.(
        `${drafts.length} rascunho${drafts.length === 1 ? '' : 's'} criado${drafts.length === 1 ? '' : 's'}${where ? ` ${where}` : ''} — contexto herdado.`,
        'success',
        5500,
      );
      closePanel();
    } catch (e) {
      toast?.(e.message || 'Não foi possível criar os rascunhos.', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={closePanel}>
      <div
        ref={dialogRef}
        className="modal-panel modal-panel-wide"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onDialogKeyDown}
        role="dialog"
        aria-modal="true"
        aria-label="Gerar série"
        aria-busy={busy || creating}
        tabIndex={-1}
      >
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: '1px solid var(--border)',
          position: 'sticky', top: 0, background: 'var(--bg-sidebar)', zIndex: 1,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 8,
              background: 'var(--accent)', color: 'var(--text-on-accent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Layers size={14} />
            </div>
            <div>
              <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.022em' }}>
                Gerar série
              </div>
              <div className="vc-eyebrow">Ideias → seleção → rascunhos</div>
            </div>
          </div>
          <button type="button" onClick={closePanel} className="vc-icon-btn" aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p className="vc-hint" style={{ color: 'var(--text-secondary)' }}>
            Gera ideias para aprovar. Só depois cria projetos rascunho com o brief, tom e logo deste projeto — sem gerar cinco carrosséis de uma vez.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {OBJECTIVE_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="vc-chip"
                disabled={busy || creating}
                onClick={() => {
                  if (t.id !== objectiveId && ideas.length) {
                    invalidateIdeas('Objetivo alterado. Gere novas ideias para manter a série coerente.');
                  }
                  setObjectiveId(t.id);
                }}
                aria-pressed={objectiveId === t.id}
                style={{ minHeight: 36 }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="vc-label-sm" style={{ marginBottom: 0 }}>Quantidade</span>
              <select
                value={ideaCount}
                disabled={busy || creating}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (next !== ideaCount) invalidateIdeas('Quantidade alterada. Gere novas ideias para atualizar a série.');
                  setIdeaCount(next);
                }}
                className="vc-input"
                style={{ minHeight: 40, minWidth: 100 }}
              >
                {[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} ideias</option>)}
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="vc-label-sm" style={{ marginBottom: 0 }}>Variedade</span>
              <select
                value={variety}
                disabled={busy || creating}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next !== variety) invalidateIdeas('Variedade alterada. Gere novas ideias para atualizar a série.');
                  setVariety(next);
                }}
                className="vc-input"
                style={{ minHeight: 40, minWidth: 120 }}
              >
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
              </select>
            </label>
          </div>

          <div className="vc-panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px' }}>
            <div className="vc-title-sm">
              Destino dos rascunhos
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="vc-label-sm" style={{ marginBottom: 0 }}>Pasta</span>
              <select
                className="vc-input"
                value={folderId || ''}
                onChange={(e) => setFolderId(e.target.value)}
                style={{ minHeight: 40 }}
              >
                <option value="">Sem pasta</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </label>
            {onCreateFolder ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="vc-input"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Nova pasta para a série"
                  style={{ flex: 1, minHeight: 40 }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    const name = String(newFolderName || '').trim();
                    if (!name) return;
                    const id = onCreateFolder(name);
                    if (id) {
                      setFolderId(id);
                      setNewFolderName('');
                      toast?.(`Pasta «${name}» criada.`, 'success', 2800);
                    }
                  }}
                />
                <button
                  type="button"
                  className="vc-btn vc-btn-ghost vc-btn-sm"
                  disabled={!String(newFolderName || '').trim()}
                  onClick={() => {
                    const name = String(newFolderName || '').trim();
                    if (!name) return;
                    const id = onCreateFolder(name);
                    if (id) {
                      setFolderId(id);
                      setNewFolderName('');
                      toast?.(`Pasta «${name}» criada.`, 'success', 2800);
                    }
                  }}
                  style={{ minHeight: 40 }}
                >
                  Criar
                </button>
              </div>
            ) : null}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="vc-label-sm" style={{ marginBottom: 0 }}>Data editorial (opcional, todos os rascunhos)</span>
              <input
                type="date"
                className="vc-input"
                value={publicationDate}
                onChange={(e) => setPublicationDate(e.target.value)}
                style={{ minHeight: 40, colorScheme: 'dark' }}
              />
            </label>
            <p className="vc-hint vc-hint--sm">
              A data é planejamento local — não publica no Instagram. Sem data, os rascunhos ficam em Rascunho.
            </p>
          </div>

          {busy ? (
            <button
              type="button"
              className="vc-btn vc-btn-ghost"
              onClick={cancelIdeas}
              style={{ minHeight: 48 }}
            >
              <Loader2 size={14} className="vc-spin" /> Cancelar geração de ideias
            </button>
          ) : (
            <button
              type="button"
              className="vc-btn vc-btn-primary"
              disabled={creating}
              onClick={runIdeas}
              style={{ minHeight: 48 }}
            >
              Gerar ideias
            </button>
          )}

          <span id="series-status" className="vc-sr-only" role="status" aria-live="polite">
            {busy
              ? 'Gerando ideias para a série.'
              : creating
                ? 'Criando os rascunhos selecionados.'
                : ideas.length
                  ? `${ideas.length} ideias geradas. ${selected.size} selecionadas.`
                  : ''}
          </span>

          {err ? (
            <p role="alert" aria-live="assertive" style={{ margin: 0, fontSize: 13, color: 'var(--danger-text)' }}>{err}</p>
          ) : null}

          {ideas.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="vc-title-sm">
                Selecione as ideias para criar rascunhos ({selected.size}/{ideas.length})
              </div>
              {ideas.map((idea) => {
                const on = selected.has(idea.id);
                return (
                  <button
                    key={idea.id}
                    type="button"
                    className="vc-panel-card"
                    onClick={() => toggle(idea.id)}
                    aria-pressed={on}
                    style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}
                  >
                    <span aria-hidden="true" style={{
                      width: 20, height: 20, borderRadius: 6, flexShrink: 0, marginTop: 2,
                      border: `1px solid ${on ? 'var(--accent)' : 'var(--control-border)'}`,
                      background: on ? 'var(--accent)' : 'transparent',
                      color: 'var(--text-on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {on ? <Check size={12} /> : null}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="vc-title-sm" style={{ display: 'block' }}>
                        {idea.title}
                      </span>
                      {idea.angle ? (
                        <span className="vc-hint" style={{ display: 'block', marginTop: 4 }}>
                          {idea.angle}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                className="vc-btn vc-btn-primary"
                disabled={creating || selected.size === 0}
                onClick={createDrafts}
                style={{ minHeight: 48, marginTop: 4 }}
              >
                {creating
                  ? 'Criando rascunhos…'
                  : `Criar ${selected.size} rascunho${selected.size === 1 ? '' : 's'}`}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

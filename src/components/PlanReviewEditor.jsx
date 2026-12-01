import React, { useId } from 'react';
import { ArrowDown, ArrowUp, Sparkles, Trash2 } from 'lucide-react';
import { PLAN_REVIEW_LIMITS, canMovePlanSlide, canRemovePlanSlide, movePlanSlide, planReviewIncompleteSlide, removePlanSlide } from '../utils/plan-review.js';

// Roteiro parado para a pessoa revisar antes da redação. Só edita o draft
// (tese, pergunta e mensagem por slide, ordem e exclusão); as regras de capa,
// fecho e mínimo de slides vêm de plan-review.js.
export default function PlanReviewEditor({ draft, gaps = [], busy = false, onChange, onWrite, onBack }) {
  const baseId = useId();
  const slides = draft?.slides || [];
  const lastIndex = slides.length - 1;
  const atMinimum = slides.length <= PLAN_REVIEW_LIMITS.minSlides;
  const gapList = (Array.isArray(gaps) ? gaps : []).filter(gap => String(gap || '').trim());
  const editSlide = (key, field, value) => onChange?.({ ...draft, slides: slides.map(slide => slide.key === key ? { ...slide, [field]: value } : slide) });
  const fieldId = (key, field) => `${baseId}-${key}-${field}`;
  // Pergunta ou mensagem vazia: o aviso fica junto do primeiro campo vazio e escrever espera.
  const incompleteAt = planReviewIncompleteSlide(draft);
  const incompleteField = incompleteAt < 0 ? null : String(slides[incompleteAt].question ?? '').trim() ? 'keyMessage' : 'question';
  const hintId = `${baseId}-incomplete`;
  const hint = <p id={hintId} role="status" className="vc-plan-review-hint">{`Preencha a pergunta e a mensagem do slide ${incompleteAt + 1} para escrever.`}</p>;
  const invalid = (index, field) => (index === incompleteAt && field === incompleteField ? { 'aria-describedby': hintId, 'aria-invalid': true } : {});

  return <section className="vc-plan-review" aria-labelledby={`${baseId}-title`}>
    <header className="vc-plan-review-head">
      <h2 id={`${baseId}-title`}>Roteiro para revisar</h2>
      <p className="vc-create-note">Ajuste a mensagem de cada slide, mude a ordem ou tire o que não serve. A capa e o fecho ficam no lugar.</p>
    </header>
    <div className="vc-create-field">
      <label htmlFor={`${baseId}-thesis`}>Ideia central</label>
      {/* Campo de várias linhas: a ideia central chega a 180 caracteres e não pode ficar cortada. */}
      <textarea id={`${baseId}-thesis`} className="vc-input" rows={2} value={draft?.thesis || ''} maxLength={PLAN_REVIEW_LIMITS.thesis} disabled={busy} onChange={e => onChange?.({ ...draft, thesis: e.target.value })}/>
    </div>
    <ol className="vc-plan-review-list">
      {slides.map((slide, i) => {
        const n = i + 1;
        const fixed = i === 0 || i === lastIndex;
        return <li key={slide.key} className="vc-plan-review-slide">
          <div className="vc-plan-review-slide-head">
            <span className="vc-plan-review-number">{i === 0 ? `${n} · Capa` : i === lastIndex ? `${n} · Fecho` : n}</span>
            {!fixed && <div className="vc-plan-review-actions">
              <button type="button" className="vc-plan-review-icon" aria-label={`Subir slide ${n}`} disabled={busy || !canMovePlanSlide(draft, slide.key, -1)} onClick={() => onChange?.(movePlanSlide(draft, slide.key, -1))}><ArrowUp size={16} aria-hidden/></button>
              <button type="button" className="vc-plan-review-icon" aria-label={`Descer slide ${n}`} disabled={busy || !canMovePlanSlide(draft, slide.key, 1)} onClick={() => onChange?.(movePlanSlide(draft, slide.key, 1))}><ArrowDown size={16} aria-hidden/></button>
              <button type="button" className="vc-plan-review-icon" aria-label={`Excluir slide ${n}`} disabled={busy || !canRemovePlanSlide(draft, slide.key)} onClick={() => onChange?.(removePlanSlide(draft, slide.key))}><Trash2 size={16} aria-hidden/></button>
            </div>}
          </div>
          <div className="vc-create-field">
            <label htmlFor={fieldId(slide.key, 'question')}>{`Pergunta do slide ${n}`}</label>
            <textarea id={fieldId(slide.key, 'question')} className="vc-input" rows={2} value={slide.question} maxLength={PLAN_REVIEW_LIMITS.question} disabled={busy} {...invalid(i, 'question')} onChange={e => editSlide(slide.key, 'question', e.target.value)}/>
            {i === incompleteAt && incompleteField === 'question' && hint}
          </div>
          <div className="vc-create-field">
            <label htmlFor={fieldId(slide.key, 'keyMessage')}>{`Mensagem do slide ${n}`}</label>
            <textarea id={fieldId(slide.key, 'keyMessage')} className="vc-input" rows={3} value={slide.keyMessage} maxLength={PLAN_REVIEW_LIMITS.keyMessage} disabled={busy} {...invalid(i, 'keyMessage')} onChange={e => editSlide(slide.key, 'keyMessage', e.target.value)}/>
            {i === incompleteAt && incompleteField === 'keyMessage' && hint}
          </div>
        </li>;
      })}
    </ol>
    {atMinimum && <p role="status" className="vc-create-note">Uma apresentação precisa de pelo menos 5 slides.</p>}
    {gapList.length > 0 && <div className="vc-plan-review-gaps">
      <h3>O material não traz</h3>
      <ul>{gapList.map((gap, i) => <li key={i}>{gap}</li>)}</ul>
    </div>}
    <div className="vc-plan-review-footer">
      <button type="button" className="vc-btn vc-btn-ghost" disabled={busy} onClick={() => onBack?.()}>Voltar às escolhas</button>
      <button type="button" className="vc-create-primary" disabled={busy || incompleteAt >= 0} onClick={() => onWrite?.()}><Sparkles size={15} aria-hidden/> {`Escrever a apresentação (${slides.length} slides)`}</button>
    </div>
  </section>;
}

import React, { useId } from 'react';
import { ArrowDown, ArrowUp, Sparkles, Trash2 } from 'lucide-react';
import { PLAN_REVIEW_LIMITS, canMovePlanSlide, canRemovePlanSlide, movePlanSlide, planReviewIncompleteSlide, planReviewMinSlides, removePlanSlide } from '../utils/plan-review.js';
import { CAROUSEL_PLAN_ROLE_LABELS } from '../utils/carousel-plan.js';

// Roteiro parado para a pessoa revisar antes da redação. Só edita o draft
// (tese, pergunta e mensagem por slide, ordem e exclusão); as regras de capa,
// fecho e mínimo de slides vêm de plan-review.js.
// Carrossel (kind 'carousel', 03/12): o mesmo editor, em cards. Cada card mostra
// o papel (capa, desenvolvimento, prova, virada, fecho) e um campo, a ideia.
export default function PlanReviewEditor({ kind = 'presentation', draft, gaps = [], busy = false, onChange, onWrite, onBack }) {
  const baseId = useId();
  const carousel = kind === 'carousel';
  const unit = carousel ? 'card' : 'slide';
  const slides = draft?.slides || [];
  const lastIndex = slides.length - 1;
  const minSlides = carousel ? planReviewMinSlides({ kind: 'carousel' }) : PLAN_REVIEW_LIMITS.minSlides;
  const atMinimum = slides.length <= minSlides;
  const gapList = (Array.isArray(gaps) ? gaps : []).filter(gap => String(gap || '').trim());
  const editSlide = (key, field, value) => onChange?.({ ...draft, slides: slides.map(slide => slide.key === key ? { ...slide, [field]: value } : slide) });
  const fieldId = (key, field) => `${baseId}-${key}-${field}`;
  // Pergunta ou mensagem vazia: o aviso fica junto do primeiro campo vazio e escrever espera.
  const incompleteAt = planReviewIncompleteSlide(draft);
  const incompleteField = incompleteAt < 0 ? null : carousel || String(slides[incompleteAt].question ?? '').trim() ? 'keyMessage' : 'question';
  const hintId = `${baseId}-incomplete`;
  const hint = <p id={hintId} role="status" className="vc-plan-review-hint">{carousel ? `Preencha a ideia do card ${incompleteAt + 1} para escrever.` : `Preencha a pergunta e a mensagem do slide ${incompleteAt + 1} para escrever.`}</p>;
  const invalid = (index, field) => (index === incompleteAt && field === incompleteField ? { 'aria-describedby': hintId, 'aria-invalid': true } : {});

  return <section className="vc-plan-review" aria-labelledby={`${baseId}-title`}>
    <header className="vc-plan-review-head">
      <h2 id={`${baseId}-title`}>Roteiro para revisar</h2>
      {carousel
        ? <p className="vc-create-note">Ajuste a ideia de cada card, mude a ordem ou tire o que não serve. A capa e o fecho ficam no lugar. Fatos e números que você escrever aqui valem como fonte do texto.</p>
        : <p className="vc-create-note">Ajuste a mensagem de cada slide, mude a ordem ou tire o que não serve. A capa e o fecho ficam no lugar.</p>}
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
        // Carrossel: o papel acompanha o card ao reordenar; capa e fecho ficam no lugar.
        const label = i === 0 ? `${n} · Capa` : i === lastIndex ? `${n} · Fecho`
          : carousel ? `${n} · ${CAROUSEL_PLAN_ROLE_LABELS[slide.role] || CAROUSEL_PLAN_ROLE_LABELS.development}` : n;
        return <li key={slide.key} className="vc-plan-review-slide">
          <div className="vc-plan-review-slide-head">
            <span className="vc-plan-review-number">{label}</span>
            {!fixed && <div className="vc-plan-review-actions">
              <button type="button" className="vc-plan-review-icon" aria-label={`Subir ${unit} ${n}`} disabled={busy || !canMovePlanSlide(draft, slide.key, -1)} onClick={() => onChange?.(movePlanSlide(draft, slide.key, -1))}><ArrowUp size={16} aria-hidden/></button>
              <button type="button" className="vc-plan-review-icon" aria-label={`Descer ${unit} ${n}`} disabled={busy || !canMovePlanSlide(draft, slide.key, 1)} onClick={() => onChange?.(movePlanSlide(draft, slide.key, 1))}><ArrowDown size={16} aria-hidden/></button>
              <button type="button" className="vc-plan-review-icon" aria-label={`Excluir ${unit} ${n}`} disabled={busy || !canRemovePlanSlide(draft, slide.key)} onClick={() => onChange?.(removePlanSlide(draft, slide.key))}><Trash2 size={16} aria-hidden/></button>
            </div>}
          </div>
          {carousel ? <div className="vc-create-field">
            <label htmlFor={fieldId(slide.key, 'keyMessage')}>{`Ideia do card ${n}`}</label>
            <textarea id={fieldId(slide.key, 'keyMessage')} className="vc-input" rows={3} value={slide.keyMessage} maxLength={PLAN_REVIEW_LIMITS.keyMessage} disabled={busy} {...invalid(i, 'keyMessage')} onChange={e => editSlide(slide.key, 'keyMessage', e.target.value)}/>
            {i === incompleteAt && incompleteField === 'keyMessage' && hint}
          </div> : <>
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
          </>}
        </li>;
      })}
    </ol>
    {atMinimum && <p role="status" className="vc-create-note">{carousel ? `O roteiro do carrossel precisa de pelo menos ${minSlides} cards.` : 'Uma apresentação precisa de pelo menos 5 slides.'}</p>}
    {gapList.length > 0 && <div className="vc-plan-review-gaps">
      <h3>O material não traz</h3>
      <ul>{gapList.map((gap, i) => <li key={i}>{gap}</li>)}</ul>
    </div>}
    <div className="vc-plan-review-footer">
      <button type="button" className="vc-btn vc-btn-ghost" disabled={busy} onClick={() => onBack?.()}>Voltar às escolhas</button>
      <button type="button" className="vc-create-primary" disabled={busy || incompleteAt >= 0} onClick={() => onWrite?.()}><Sparkles size={15} aria-hidden/> {carousel ? `Escrever o carrossel (${slides.length} cards)` : `Escrever a apresentação (${slides.length} slides)`}</button>
    </div>
  </section>;
}

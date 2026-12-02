// Moont UI — primitivas reutilizáveis. Estilo em primitives.css (escopo .mds),
// valores em tokens.css (gerado de replica/design/tokens.json).
import React, { useId } from 'react';
import { ChevronDown, Loader2, Sparkles, X } from 'lucide-react';

const cx = (...c) => c.filter(Boolean).join(' ');

export function Button({ variant = 'primary', size = 'md', block, loading, icon: Icon, iconRight: IconRight, children, className, ...rest }) {
  return (
    <button
      type="button"
      className={cx('mds-btn', `mds-btn--${variant}`, size !== 'md' && `mds-btn--${size}`, block && 'mds-btn--block', className)}
      aria-busy={loading ? 'true' : undefined}
      disabled={rest.disabled}
      {...rest}
    >
      {loading && <span className="mds-btn__spin" aria-hidden="true"><Loader2 /></span>}
      <span className="mds-btn__label" style={{ display: 'inline-flex', alignItems: 'center', gap: 'inherit' }}>
        {Icon && <Icon aria-hidden="true" />}
        {children}
        {IconRight && <IconRight aria-hidden="true" />}
      </span>
    </button>
  );
}

export function IconButton({ label, icon: Icon, variant, size, className, ...rest }) {
  return (
    <button type="button" aria-label={label} title={label}
      className={cx('mds-icon-btn', variant && `mds-icon-btn--${variant}`, size === 'sm' && 'mds-icon-btn--sm', className)} {...rest}>
      <Icon aria-hidden="true" />
    </button>
  );
}

export function SplitButton({ label, menuLabel, onAction, onMenu }) {
  return (
    <span className="mds-split">
      <button type="button" onClick={onAction}>{label}</button>
      <button type="button" aria-label={menuLabel} aria-haspopup="menu" onClick={onMenu}><ChevronDown aria-hidden="true" /></button>
    </span>
  );
}

export function Segmented({ label, options, value, onChange, block }) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('mds-seg', block && 'mds-seg--block')}
      onKeyDown={(e) => {
        const i = options.findIndex((o) => o.value === value);
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); onChange(options[(i + 1) % options.length].value); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); onChange(options[(i - 1 + options.length) % options.length].value); }
      }}>
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)}>
            {Icon && <Icon aria-hidden="true" />}{o.label}
          </button>
        );
      })}
    </div>
  );
}

export function PillSelect({ label, icon: Icon, value, options, onChange, field }) {
  const current = options.find((o) => o.value === value);
  return (
    <label className={cx('mds-select', field && 'mds-select--field')}>
      {Icon && <Icon aria-hidden="true" />}
      <span>{current?.label}</span>
      <ChevronDown className="mds-select__chev" aria-hidden="true" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function TextField({ label, hint, error, optional, ...rest }) {
  const id = useId();
  return (
    <div className="mds-field">
      <label className="mds-field__label" htmlFor={id}>{label}{optional && <span className="mds-field__hint">opcional</span>}</label>
      <input id={id} className="mds-input" aria-invalid={error ? 'true' : undefined}
        aria-describedby={error || hint ? `${id}-d` : undefined} {...rest} />
      {error ? <span id={`${id}-d`} className="mds-field__error">{error}</span>
        : hint ? <span id={`${id}-d`} className="mds-field__hint">{hint}</span> : null}
    </div>
  );
}

export function Checkbox({ label, hint, checked, onChange }) {
  return (
    <label className="mds-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="mds-check__text">{label}{hint && <small>{hint}</small>}</span>
    </label>
  );
}

export function Switch({ label, checked, onChange, hint }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="mds-switch" onClick={() => onChange(!checked)}>
      <span className="mds-check__text">{label}{hint && <small>{hint}</small>}</span>
      <span className="mds-switch__track" aria-hidden="true"><span className="mds-switch__thumb" /></span>
    </button>
  );
}

export function Slider({ label, value, min = 0, max = 100, onChange, unit = '' }) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="mds-slider">
      <div className="mds-slider__head">
        <label htmlFor={id}>{label}</label>
        <span className="mds-slider__value" aria-hidden="true">{value}{unit}</span>
      </div>
      <input id={id} type="range" min={min} max={max} value={value} style={{ '--pct': `${pct}%` }}
        onChange={(e) => onChange(+e.target.value)} />
    </div>
  );
}

export function ChoiceCards({ label, options, value, onChange }) {
  return (
    <div role="radiogroup" aria-label={label} className="mds-choice-grid">
      {options.map((o) => {
        const Icon = o.icon;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className="mds-choice" onClick={() => onChange(o.value)}>
            <Icon aria-hidden="true" />{o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({ pressed, onClick, children, icon: Icon }) {
  return (
    <button type="button" className="mds-chip" aria-pressed={pressed} onClick={onClick}>
      {Icon && <Icon aria-hidden="true" />}{children}
    </button>
  );
}

export function Badge({ tone, icon: Icon, children }) {
  return <span className={cx('mds-badge', tone && `mds-badge--${tone}`)}>{Icon && <Icon aria-hidden="true" />}{children}</span>;
}

export function Tabs({ label, tabs, value, onChange }) {
  return (
    <div role="tablist" aria-label={label} className="mds-tabs">
      {tabs.map((t) => {
        const Icon = t.icon;
        return (
          <button key={t.value} type="button" role="tab" aria-selected={t.value === value} tabIndex={t.value === value ? 0 : -1} onClick={() => onChange(t.value)}>
            {Icon && <Icon aria-hidden="true" />}{t.label}
          </button>
        );
      })}
    </div>
  );
}

export function Dots({ total, current }) {
  return (
    <div className="mds-dots" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => <i key={i} data-on={i === current ? '' : undefined} data-done={i < current ? '' : undefined} />)}
    </div>
  );
}

export function GuidePopover({ step, total, title, children, onBack, onNext, onClose, nextLabel = 'Próximo', backLabel }) {
  return (
    <div className="mds-pop mds-guide" role="dialog" aria-label={title}>
      <div className="mds-guide__top">
        <Sparkles className="mds-guide__spark" aria-hidden="true" />
        <button type="button" className="mds-icon-btn mds-icon-btn--sm mds-icon-btn--plain" aria-label="Fechar guia" onClick={onClose}><X /></button>
      </div>
      <div className="mds-guide__top">
        <p className="mds-eyebrow">Guia rápido</p>
        <span className="mds-guide__step">{step + 1} de {total}</span>
      </div>
      <h4>{title}</h4>
      <p>{children}</p>
      <Dots total={total} current={step} />
      <div className="mds-guide__actions">
        <Button variant="secondary" onClick={onBack}>{backLabel || (step === 0 ? 'Pular' : 'Voltar')}</Button>
        <Button onClick={onNext}>{step === total - 1 ? 'Entendi' : nextLabel}</Button>
      </div>
    </div>
  );
}

export const cxs = cx;

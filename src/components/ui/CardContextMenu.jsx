import React from 'react';
import {
  ArrowDown, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUp, ArrowUpToLine, BetweenVerticalStart, BetweenVerticalEnd, Copy, CopyPlus, Expand, ImagePlus, Lock, LockOpen, Plus, Trash2,
} from 'lucide-react';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
const MOD = MAC ? '⌘' : 'Ctrl+';
const ALT = MAC ? '⌥' : 'Alt+';

export const CARD_MENU_SHORTCUTS = Object.freeze({
  forward: `${MOD}]`,
  front: `${ALT}${MOD}]`,
  backward: `${MOD}[`,
  back: `${ALT}${MOD}[`,
  duplicate: `${MOD}D`,
  delete: MAC ? '⌫' : 'Del',
});

const ICONS = {
  forward: ArrowUp,
  front: ArrowUpToLine,
  backward: ArrowDown,
  back: ArrowDownToLine,
  duplicate: CopyPlus,
  detach: Expand,
  lock: Lock,
  unlock: LockOpen,
  delete: Trash2,
  duplicateCard: Copy,
  addCard: Plus,
  addPhoto: ImagePlus,
  addCardBefore: BetweenVerticalStart,
  addCardAfter: BetweenVerticalEnd,
  moveCardBack: ArrowLeft,
  moveCardForward: ArrowRight,
  deleteCard: Trash2,
};

/**
 * Menu do botão direito no card (pedido do João, 08/12, a partir do menu do
 * Canva). `items` vem pronto de quem abre: `{ id, label, shortcut?, disabled?,
 * danger?, separatorBefore? }`. Fecha com Esc, clique fora, rolagem ou ao
 * escolher. Setas navegam entre os itens habilitados.
 */
export default function CardContextMenu({ x, y, title, items, onPick, onClose }) {
  const ref = React.useRef(null);
  const [pos, setPos] = React.useState({ left: x, top: y });

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(pad, Math.min(x, window.innerWidth - box.width - pad));
    const top = Math.max(pad, Math.min(y, window.innerHeight - box.height - pad));
    setPos({ left, top });
    const first = el.querySelector('[role="menuitem"]:not([disabled])');
    first?.focus({ preventScroll: true });
  }, [x, y]);

  React.useEffect(() => {
    const onDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) onClose();
    };
    const onKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); }
    };
    const onScroll = () => onClose();
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScroll);
    window.addEventListener('wheel', onScroll, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('wheel', onScroll);
    };
  }, [onClose]);

  const onMenuKey = (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const list = [...(ref.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])];
    if (!list.length) return;
    const i = list.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? list.length - 1
        : event.key === 'ArrowDown' ? (i + 1) % list.length
          : (i - 1 + list.length) % list.length;
    list[next].focus();
  };

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={title || 'Ações do card'}
      data-vc-card-menu
      onKeyDown={onMenuKey}
      onContextMenu={(event) => event.preventDefault()}
      style={{
        position: 'fixed', left: pos.left, top: pos.top, zIndex: 1000,
        minWidth: 248, padding: 4,
        background: 'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 100%), var(--bg-secondary)',
        backdropFilter: 'blur(32px) saturate(180%)',
        WebkitBackdropFilter: 'blur(32px) saturate(180%)',
        border: '1px solid var(--glass-border-strong)',
        borderRadius: 12,
        boxShadow: '0 16px 48px rgba(0, 0, 0, 0.42)',
        fontFamily: 'var(--font-ui)',
      }}
    >
      {title ? (
        <div style={{ padding: '6px 10px 4px', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.02em' }}>
          {title}
        </div>
      ) : null}
      {items.map((item) => {
        const Icon = ICONS[item.id];
        return (
          <React.Fragment key={item.id}>
            {item.separatorBefore ? (
              <div role="separator" style={{ height: 1, margin: '4px 6px', background: 'var(--glass-border-strong)' }} />
            ) : null}
            <button
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => { if (!item.disabled) onPick(item.id); }}
              className="vc-card-menu-item"
              style={{
                display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                minHeight: 34, padding: '6px 10px', border: 0, borderRadius: 8,
                background: 'transparent', textAlign: 'left',
                color: item.disabled ? 'var(--text-muted)' : item.danger ? '#FF8A80' : 'var(--text-primary)',
                opacity: item.disabled ? 0.5 : 1,
                cursor: item.disabled ? 'default' : 'pointer',
                fontSize: 13, fontWeight: 500, fontFamily: 'inherit',
              }}
              onMouseEnter={(e) => { if (!item.disabled) e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              onFocus={(e) => { if (!item.disabled) e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
              onBlur={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              {Icon ? <Icon size={15} strokeWidth={2} aria-hidden style={{ flexShrink: 0, opacity: 0.85 }} /> : <span style={{ width: 15 }} />}
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.shortcut ? (
                <kbd style={{
                  fontFamily: 'inherit', fontSize: 11, color: 'var(--text-muted)',
                  padding: '2px 6px', borderRadius: 6, background: 'rgba(255,255,255,0.06)',
                }}>{item.shortcut}</kbd>
              ) : null}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}

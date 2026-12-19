// 通用小部件：弹层、进度条、分段切换、空状态。样式在 kit.css。
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CatFace } from './cats';
import { AnimatedCat } from './AnimatedCat';
import './kit.css';

export function ProgressBar({
  value,
  label,
  tone = 'accent',
}: {
  value: number;
  label?: string;
  tone?: 'accent' | 'success' | 'warm';
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className={`os-progress os-progress-${tone}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
    >
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

export function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="segmented os-seg" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={value === item.id ? 'on' : ''}
          aria-pressed={value === item.id}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="os-empty">
      <AnimatedCat
        tone="cream"
        mood="sleepy"
        size={92}
        className="os-empty-cat"
        label="趴着打盹的年糕"
        pettable
        fallback={<CatFace tone="cream" mood="sleepy" size={84} />}
      />
      <p className="os-empty-title">{title}</p>
      {hint && <p className="hint">{hint}</p>}
      {action}
    </div>
  );
}

/** 底部弹层：挂到 body，避免被卡片的 transform 困住；Esc 可关，打开后焦点进弹层。 */
export function BottomSheet({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => {
      const box = boxRef.current;
      if (box && !box.contains(document.activeElement)) box.focus();
    }, 20);
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="os-sheet-mask"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`os-sheet${wide ? ' os-sheet-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={boxRef}
      >
        <div className="os-sheet-head">
          <h3>{title}</h3>
          <button type="button" className="os-sheet-close" aria-label="关闭" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="os-sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

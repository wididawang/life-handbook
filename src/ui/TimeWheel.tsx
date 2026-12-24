// 时分双列滚轮 + 还原 + 圆勾。

import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import './timeWheel.css';

const ITEM = 40;

interface Props {
  title?: string;
  value: string;
  /** 打开时的原始值，「还原」就回到这里。 */
  original?: string;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}

const pad = (n: number): string => String(n).padStart(2, '0');
const split = (value: string): [number, number] => {
  const [h, m] = value.split(':').map((part) => Number.parseInt(part, 10));
  return [
    Number.isFinite(h) ? Math.min(23, Math.max(0, h)) : 0,
    Number.isFinite(m) ? Math.min(59, Math.max(0, m)) : 0,
  ];
};

/** 一列滚轮：上下各留两行空白，好让任意一项都能停在正中间。 */
function Wheel({
  items,
  index,
  onIndex,
}: {
  items: string[];
  index: number;
  onIndex: (next: number) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const settle = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTop = index * ITEM;
    // 只在挂载和外部改值（还原）时对位，用户滚动时不要抢
  }, [index]);

  const onScroll = (): void => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const next = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ITEM)));
      if (next !== index) onIndex(next);
    }, 120);
  };

  return (
    <div className="tw-col">
      <div className="tw-wheel" ref={ref} onScroll={onScroll}>
        <div className="tw-pad" />
        {items.map((label, i) => (
          <button
            key={label}
            type="button"
            className={`tw-item${i === index ? ' on' : ''}`}
            style={{ height: ITEM }}
            onClick={() => {
              const el = ref.current;
              if (el) el.scrollTo({ top: i * ITEM, behavior: 'smooth' });
              onIndex(i);
            }}
          >
            {label}
          </button>
        ))}
        <div className="tw-pad" />
      </div>
    </div>
  );
}

export default function TimeWheel({
  title = '选择时间',
  value,
  original,
  onCancel,
  onConfirm,
}: Props) {
  const [hour, minute] = split(value);
  const [h, setH] = useState(hour);
  const [m, setM] = useState(minute);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const sheet = sheetRef.current;
    sheet?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const nodes = sheet?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      );
      if (!nodes || nodes.length === 0) return;
      const list = Array.from(nodes);
      const firstNode = list[0];
      const lastNode = list[list.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === firstNode || !sheet?.contains(active))) {
        event.preventDefault();
        lastNode.focus();
      } else if (!event.shiftKey && active === lastNode) {
        event.preventDefault();
        firstNode.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  const hours = Array.from({ length: 24 }, (_, i) => pad(i));
  const minutes = Array.from({ length: 60 }, (_, i) => pad(i));

  const restore = (): void => {
    const [oh, om] = split(original ?? value);
    setH(oh);
    setM(om);
  };

  return createPortal(
    <div className="tw-mask" role="dialog" aria-modal="true" aria-label={title} onClick={onCancel}>
      <div className="tw-sheet" ref={sheetRef} onClick={(e) => e.stopPropagation()}>
        <p className="tw-title">{title}</p>
        <div className="tw-box">
          <div className="tw-band" aria-hidden="true" />
          <Wheel items={hours} index={h} onIndex={setH} />
          <span className="tw-colon" aria-hidden="true">
            :
          </span>
          <Wheel items={minutes} index={m} onIndex={setM} />
        </div>
        <div className="tw-actions">
          <button type="button" className="tw-reset" onClick={restore}>
            还原
          </button>
          <button
            type="button"
            className="tw-ok"
            aria-label="确定"
            onClick={() => onConfirm(`${pad(h)}:${pad(m)}`)}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M9.2 16.4 4.9 12.2l-1.3 1.3 5.6 5.6L20.4 7.9l-1.3-1.3z"
                fill="currentColor"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>,
    // 挂到 body，位置永远相对屏幕。
    document.body,
  );
}

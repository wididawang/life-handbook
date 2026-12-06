import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, keyOf, parseKey, todayKey } from '../core/time';
import { monthCells, monthLabel, shiftMonth } from './calendar';
import './date-picker.css';

const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

/** 方向键在月历上的位移：左右一天，上下各一周。 */
const STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

interface Props {
  open: boolean;
  value: string;
  onPick: (key: string) => void;
  onClose: () => void;
}

/** 日期模块点开后的月历，选一天就进那天的数据。 */
export function DatePicker({ open, value, onPick, onClose }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);
  /** 方向键挪到的日期：换月后要等这一格画出来再抢焦点。 */
  const pendingFocus = useRef<string | null>(null);
  const [ym, setYm] = useState(() => {
    const d = parseKey(value);
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });

  useEffect(() => {
    if (!open) return;
    const d = parseKey(value);
    setYm({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }, [open, value]);

  // 弹层打开时把焦点搬进来（选中的那天），关掉再还给原来那个日期按钮。
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => {
      const sheet = sheetRef.current;
      if (!sheet) return;
      const selected = sheet.querySelector<HTMLElement>('[aria-pressed="true"]');
      const target = selected ?? sheet.querySelector<HTMLElement>('button');
      target?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      back?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab') {
        // 方向键在格子上走：左右一天、上下各一周，跨月自动翻页。
        const step = STEPS[event.key];
        if (step === undefined) return;
        const sheet = sheetRef.current;
        if (!sheet) return;
        // 只在焦点落在某一格时接管，别把月份按钮上的方向键也抢了。
        const base = (document.activeElement as HTMLElement | null)?.dataset?.key;
        if (!base) return;
        event.preventDefault();
        const next = keyOf(addDays(parseKey(base), step));
        // 同一个月里这一格已经在，直接搬焦点；跨月才翻页并等新格画出来。
        const target = sheet.querySelector<HTMLElement>(`[data-key="${next}"]`);
        if (target) {
          target.focus();
          return;
        }
        const date = parseKey(next);
        pendingFocus.current = next;
        setYm({ year: date.getFullYear(), month: date.getMonth() + 1 });
        return;
      }
      // 焦点在弹层里转圈，别跑到后面的标签栏去。
      const sheet = sheetRef.current;
      if (!sheet) return;
      const buttons = [...sheet.querySelectorAll<HTMLElement>('button:not([disabled])')];
      if (!buttons.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const cells = useMemo(() => monthCells(ym.year, ym.month), [ym.year, ym.month]);
  const today = todayKey();

  // 方向键可能会翻到上/下个月：等新的一格画出来再把焦点放上去。
  useEffect(() => {
    const key = pendingFocus.current;
    if (!open || !key) return;
    const target = sheetRef.current?.querySelector<HTMLElement>(`[data-key="${key}"]`);
    if (!target) return;
    pendingFocus.current = null;
    target.focus();
  }, [open, ym.year, ym.month]);

  if (!open) return null;

  return (
    <div
      className="cal-mask"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="cal-sheet" role="dialog" aria-modal="true" aria-label="选择日期" ref={sheetRef}>
        <div className="cal-head">
          <button
            type="button"
            aria-label="上个月"
            onClick={() => setYm(shiftMonth(ym.year, ym.month, -1))}
          >
            ‹
          </button>
          <span className="cal-month">{monthLabel(ym.year, ym.month)}</span>
          <button
            type="button"
            aria-label="下个月"
            onClick={() => setYm(shiftMonth(ym.year, ym.month, 1))}
          >
            ›
          </button>
          <button type="button" className="cal-close" aria-label="关闭" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="cal-week" aria-hidden="true">
          {WEEK.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>

        <div className="cal-grid">
          {cells.map((cell) => (
            <button
              key={cell.key}
              type="button"
              className={[
                'cal-day',
                cell.inMonth ? '' : 'is-out',
                cell.key === value ? 'is-on' : '',
                cell.key === today ? 'is-today' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-pressed={cell.key === value}
              data-key={cell.key}
              onClick={() => onPick(cell.key)}
            >
              {cell.day}
            </button>
          ))}
        </div>

        <div className="cal-foot">
          <button type="button" className="btn" onClick={() => onPick(today)}>
            回到今天
          </button>
          <span>选中的日期会打开当天的时间块和打卡</span>
        </div>
      </div>
    </div>
  );
}

export default DatePicker;

import { useEffect, useMemo, useState } from 'react';
import { parseKey, todayKey } from '../core/time';
import { monthCells, monthLabel, shiftMonth } from './calendar';
import './date-picker.css';

const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

interface Props {
  open: boolean;
  value: string;
  onPick: (key: string) => void;
  onClose: () => void;
}

/** 日期模块点开后的月历，选一天就进那天的数据。 */
export function DatePicker({ open, value, onPick, onClose }: Props) {
  const [ym, setYm] = useState(() => {
    const d = parseKey(value);
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });

  useEffect(() => {
    if (!open) return;
    const d = parseKey(value);
    setYm({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const cells = useMemo(() => monthCells(ym.year, ym.month), [ym.year, ym.month]);
  const today = todayKey();

  if (!open) return null;

  return (
    <div
      className="cal-mask"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="cal-sheet" role="dialog" aria-modal="true" aria-label="选择日期">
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

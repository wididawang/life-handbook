// Anniversary countdown / elapsed-days math, kept apart from the UI so the
// date edge cases can be tested directly.

import type { Anniversary } from '../../core/types';
import { parseKey } from '../../core/time';

const DAY_MS = 86_400_000;

export interface AnniInfo {
  /** Short headline, e.g. "还有 12 天" or "已经 300 天". */
  value: string;
  /** Small caption under the title. */
  note: string;
  /** Days until (positive) or since (negative for one-off past events). */
  days: number;
}

const midnight = (d: Date): Date => {
  const copy = new Date(d.getTime());
  copy.setHours(0, 0, 0, 0);
  return copy;
};

export function anniInfo(a: Anniversary, now: Date = new Date()): AnniInfo {
  const base = parseKey(a.date);
  const today = midnight(now);

  if (Number.isNaN(base.getTime())) {
    return { value: '日期有误', note: '改一下日期', days: 0 };
  }

  if (a.repeat) {
    let next = new Date(today.getFullYear(), base.getMonth(), base.getDate());
    if (next < today) {
      next = new Date(today.getFullYear() + 1, base.getMonth(), base.getDate());
    }
    const days = Math.round((next.getTime() - today.getTime()) / DAY_MS);
    const yearNo = next.getFullYear() - base.getFullYear();
    const note = yearNo > 0 ? `第 ${yearNo} 年 · 每年` : '每年';
    return { value: days === 0 ? '就是今天' : `还有 ${days} 天`, note, days };
  }

  const days = Math.round((today.getTime() - base.getTime()) / DAY_MS);
  if (days >= 0) {
    return { value: `已经 ${days} 天`, note: '只记这一次', days };
  }
  return { value: `还有 ${-days} 天`, note: '只记这一次', days };
}

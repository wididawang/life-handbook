// 戒断的连续天数与累计天数。

import type { QuitHabit } from '../../core/types';
import { addDays, keyOf } from '../../core/time';

export interface QuitStats {
  /** 累计守住的天数。 */
  total: number;
  /** 连续天数，到昨天或今天。 */
  streak: number;
  todayKept: boolean;
}

export function quitStats(q: QuitHabit, now: Date = new Date()): QuitStats {
  const log = q.log ?? {};
  const todayKey = keyOf(now);
  const todayKept = !!log[todayKey];
  const total = Object.keys(log).length;

  let cursor = todayKept ? new Date(now.getTime()) : addDays(now, -1);
  cursor.setHours(12, 0, 0, 0);
  let streak = 0;
  while (log[keyOf(cursor)]) {
    streak++;
    cursor = addDays(cursor, -1);
  }

  return { total, streak, todayKept };
}

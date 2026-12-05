// Weekly and 30-day aggregation. Everything here reads state and returns
// plain numbers so the page stays a thin rendering layer.

import type { LifeState } from '../../core/types';
import { calc, isLive, planFor, recordOf } from '../../core/plan';
import { addDays, keyOf, startOfWeek } from '../../core/time';

const startOfDay = (d: Date): Date => {
  const next = new Date(d.getTime());
  next.setHours(0, 0, 0, 0);
  return next;
};

export interface ReviewDay {
  key: string;
  date: Date;
  pct: number;
  future: boolean;
}

export interface ModuleStat {
  m: string;
  /** Items due in the week. */
  t: number;
  /** Items done or done-to-minimum. */
  o: number;
  /** Completion ratio 0..1. */
  p: number;
}

export interface WeeklyReview {
  days: ReviewDay[];
  totalMust: number;
  doneMust: number;
  ratio: number;
  modules: ModuleStat[];
}

/** Monday..Sunday review for the week containing `reference`. */
export function buildWeeklyReview(
  state: LifeState,
  reference: Date,
  now: Date = new Date(),
): WeeklyReview {
  const today = startOfDay(now);
  const start = startOfWeek(reference);

  const days: ReviewDay[] = [];
  let totalMust = 0;
  let doneMust = 0;
  const modules = new Map<string, { t: number; o: number }>();

  for (let i = 0; i < 7; i++) {
    const date = addDays(start, i);
    const key = keyOf(date);
    const future = date.getTime() > today.getTime();
    const progress = calc(state, key, date);
    const pct = progress.mustTotal
      ? Math.round((progress.mustDone / progress.mustTotal) * 100)
      : 0;
    days.push({ key, date, pct, future });

    if (future) continue;
    totalMust += progress.mustTotal;
    doneMust += progress.mustDone;

    const st = recordOf(state, key).st ?? {};
    for (const item of planFor(state, date)) {
      if (!isLive(item, date)) continue;
      const entry = modules.get(item.m) ?? { t: 0, o: 0 };
      entry.t++;
      if (st[item.id] === 'done' || st[item.id] === 'min') entry.o++;
      modules.set(item.m, entry);
    }
  }

  const stats = [...modules.entries()]
    .map(([m, { t, o }]) => ({ m, t, o, p: t ? o / t : 0 }))
    .sort((a, b) => b.p - a.p);

  return {
    days,
    totalMust,
    doneMust,
    ratio: totalMust ? doneMust / totalMust : 0,
    modules: stats,
  };
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatDay {
  key: string;
  has: boolean;
  ratio: number;
  level: HeatLevel;
}

function heatLevel(has: boolean, ratio: number): HeatLevel {
  if (!has) return 0;
  if (ratio >= 0.999) return 4;
  if (ratio >= 0.67) return 3;
  if (ratio >= 0.34) return 2;
  return 1;
}

/** The last 30 days ending on `end`, oldest first. */
export function buildLast30(state: LifeState, end: Date): HeatDay[] {
  const last = startOfDay(end);
  const out: HeatDay[] = [];
  for (let offset = 29; offset >= 0; offset--) {
    const date = addDays(last, -offset);
    const key = keyOf(date);
    const progress = calc(state, key, date);
    const rec = recordOf(state, key);
    const has = !!(rec.st && Object.keys(rec.st).length);
    const ratio = progress.mustTotal ? progress.mustDone / progress.mustTotal : 0;
    out.push({ key, has, ratio, level: heatLevel(has, ratio) });
  }
  return out;
}

// Weekly and 30-day aggregation. Everything here reads state and returns
// plain numbers so the page stays a thin rendering layer.

import type { LifeState } from '../../core/types';
import { calc, isLive, planFor, recordOf } from '../../core/plan';
import { addDays, keyOf, pct, startOfDay, startOfWeek } from '../../core/time';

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
    const pctValue = pct(progress.mustDone, progress.mustTotal);
    days.push({ key, date, pct: pctValue, future });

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
    // 只有到点自动留痕、从没确认过的日子不算「有记录」：
    // 否则热力图会亮一格，点开却是 0% 完成，看着像数据错了。
    const has = Object.values(rec.st ?? {}).some(
      (status) => status === 'done' || status === 'min' || status === 'skip',
    );
    const ratio = progress.mustTotal ? progress.mustDone / progress.mustTotal : 0;
    out.push({ key, has, ratio, level: heatLevel(has, ratio) });
  }
  return out;
}

/** 当天核心底线是否全守住（没有必做项不算）。 */
function dayHeld(state: LifeState, date: Date): boolean {
  const progress = calc(state, keyOf(date), date);
  return progress.mustTotal > 0 && progress.mustDone >= progress.mustTotal;
}

/**
 * 连续守住核心底线的天数。今天还没做完不算断——从昨天往前数，
 * 这样白天打开页面不会看到「连续 0 天」把昨天的记录抹掉。
 */
export function buildStreak(state: LifeState, end: Date, max = 365): number {
  let cursor = startOfDay(end);
  if (!dayHeld(state, cursor)) cursor = addDays(cursor, -1);
  let days = 0;
  while (days < max && dayHeld(state, cursor)) {
    days++;
    cursor = addDays(cursor, -1);
  }
  return days;
}

export interface SkippedStat {
  t: string;
  n: number;
}

/** 这一周最常被跳过的任务；一次都没跳过就返回 null。 */
export function mostSkipped(
  state: LifeState,
  reference: Date,
  now: Date = new Date(),
): SkippedStat | null {
  const today = startOfDay(now);
  const start = startOfWeek(reference);
  const counts = new Map<string, number>();

  for (let i = 0; i < 7; i++) {
    const date = addDays(start, i);
    if (date.getTime() > today.getTime()) continue;
    const key = keyOf(date);
    const statuses = recordOf(state, key).st ?? {};
    for (const item of planFor(state, date)) {
      if (!isLive(item, date) || statuses[item.id] !== 'skip') continue;
      counts.set(item.t, (counts.get(item.t) ?? 0) + 1);
    }
  }

  let best: SkippedStat | null = null;
  for (const [t, n] of counts) {
    if (!best || n > best.n) best = { t, n };
  }
  return best;
}

export interface WeekCompare {
  /** 这一周已过去那几天的核心完成度（0..1）。 */
  current: number;
  /** 上周同样几天的完成度（0..1）。 */
  previous: number;
  /** 相差的百分点，按整数算。 */
  delta: number;
  /** 参与比较的天数：本周已经走过的天数。 */
  days: number;
  /** 上周没有任何必做项时，不给对比，免得拿 0 说事。 */
  hasPrev: boolean;
}

/**
 * 本周 vs 上周。只比「已经走过的天数」：周三就看本周一到周三，
 * 拿上周同样三天来比，而不是半周对整周——那会永远显示「退步」。
 */
export function compareWeeks(
  state: LifeState,
  reference: Date,
  now: Date = new Date(),
): WeekCompare {
  const today = startOfDay(now);
  const start = startOfWeek(reference);
  const thisStart = startOfWeek(today);
  // 翻到过去的某一周就整周比；看本周只比走到今天的那几天。
  const span =
    start.getTime() < thisStart.getTime()
      ? 7
      : Math.min(7, Math.max(0, Math.round((today.getTime() - start.getTime()) / 86_400_000) + 1));

  const total = (from: Date): { t: number; o: number } => {
    let t = 0;
    let o = 0;
    for (let i = 0; i < span; i++) {
      const date = addDays(from, i);
      const progress = calc(state, keyOf(date), date);
      t += progress.mustTotal;
      o += progress.mustDone;
    }
    return { t, o };
  };

  const cur = total(start);
  const prev = total(addDays(start, -7));
  const current = cur.t ? cur.o / cur.t : 0;
  const previous = prev.t ? prev.o / prev.t : 0;

  return {
    current,
    previous,
    delta: Math.round((current - previous) * 100),
    days: span,
    hasPrev: span > 0 && prev.t > 0,
  };
}

// Pure planning logic: turn stored state + a date into the day's schedule.
// Keeping this free of React and localStorage makes it easy to test.

import { RS, WK } from '../data/builtin';
import type {
  DayRecord,
  LifeState,
  PlanItem,
  PlanTable,
  ScheduleItem,
  TaskKind,
  TaskStatus,
  Weekday,
} from './types';
import { isRestDay, toMin, weekdayOf } from './time';

export const baseTable = (table: PlanTable): ScheduleItem[] =>
  table === 'rest' ? RS : WK;

export const tableFor = (d: Date): PlanTable => (isRestDay(d) ? 'rest' : 'wk');

export const isLive = (item: { only?: Weekday[] }, d: Date): boolean =>
  !item.only || item.only.includes(weekdayOf(d));

export const isMust = (item: { k?: TaskKind }): boolean =>
  item.k === 'core' || item.k === 'hard';

const byStart = (a: { s: string }, b: { s: string }): number =>
  toMin(a.s) - toMin(b.s);

/** Apply a user's per-item edits on top of one built-in table. */
export function build(state: LifeState, table: PlanTable): PlanItem[] {
  const edits = state.planEdit[table] ?? {};
  const out: PlanItem[] = [];
  for (const item of baseTable(table)) {
    const edit = edits[item.id];
    if (!edit) {
      out.push({ ...item });
      continue;
    }
    if (edit.del) continue;
    out.push({
      ...item,
      s: edit.s ?? item.s,
      e: edit.e ?? item.e,
      t: edit.t ?? item.t,
      k: edit.k ?? item.k,
      m: edit.m ?? item.m,
      ed: 1,
    });
  }
  return out.sort(byStart);
}

/** Built-in template items plus the user's own tasks for a given date. */
export function planFor(state: LifeState, d: Date): PlanItem[] {
  const list = build(state, tableFor(d));
  const wd = weekdayOf(d);
  for (const task of state.tasks) {
    if (task.on === false) continue;
    if (task.days && task.days.length && !task.days.includes(wd)) continue;
    list.push({
      id: task.id,
      s: task.s,
      e: task.e,
      t: task.t,
      k: task.k ?? 'flex',
      m: task.m ?? '自定义',
      min: task.min ?? '—',
      cu: 1,
    });
  }
  return list.sort(byStart);
}

export const recordOf = (state: LifeState, key: string): DayRecord =>
  state.days[key] ?? {};

export const statusOf = (state: LifeState, key: string, id: string): TaskStatus | undefined =>
  state.days[key]?.st?.[id];

export const minOf = (state: LifeState, item: PlanItem): string =>
  state.min[item.id] ?? item.min ?? '—';

export interface DayProgress {
  /** Core + hard items due today. */
  mustTotal: number;
  mustDone: number;
  /** Flex + soft items due today. */
  flexTotal: number;
  flexDone: number;
}

/** First free start time (minutes) that fits `duration`, or null if the day is full. */
export function findFree(
  state: LifeState,
  d: Date,
  from: number,
  duration: number,
  ignoreId?: string,
): number | null {
  const list = planFor(state, d).filter((item) => isLive(item, d) && item.id !== ignoreId);
  // 结束时间必须落在当天之内：1440 会被格式化成 00:00，看起来像跨了一天。
  for (let start = Math.max(0, from); start + duration < 1440; start += 5) {
    const overlaps = list.some((item) => {
      let a = toMin(item.s);
      let b = toMin(item.e);
      if (b < a) b += 1440;
      return start < b && a < start + duration;
    });
    if (!overlaps) return start;
  }
  return null;
}

export interface TaskAnalysis {
  tips: string[];
  /** Items that overlap the proposed task. */
  hit: PlanItem[];
  /** Effective duration used for placement, in minutes. */
  duration: number;
}

/** Check a proposed task against the day's existing schedule. */
export function analyzeTask(
  state: LifeState,
  d: Date,
  startClock: string,
  endClock: string,
  module: string,
): TaskAnalysis {
  const list = planFor(state, d).filter((item) => isLive(item, d));
  const start = toMin(startClock);
  let duration = toMin(endClock) - start;
  const tips: string[] = [];

  if (duration <= 0) {
    duration = 30;
    tips.push('结束要晚于开始');
  }
  if (duration < 10) tips.push(`只有 ${duration} 分钟，太碎`);

  const hit = list.filter((item) => {
    let a = toMin(item.s);
    let b = toMin(item.e);
    if (b < a) b += 1440;
    return start < b && a < start + duration;
  });
  if (hit.length) tips.push(`跟「${hit[0].t}」撞了`);

  const same = list.filter((item) => String(item.m) === String(module)).length;
  if (same >= 2) tips.push(`「${module}」今天已有 ${same} 块`);

  return { tips, hit, duration };
}

export function calc(state: LifeState, key: string, d: Date): DayProgress {
  const st = recordOf(state, key).st ?? {};
  let mustTotal = 0;
  let mustDone = 0;
  let flexTotal = 0;
  let flexDone = 0;
  for (const item of planFor(state, d)) {
    if (!isLive(item, d)) continue;
    const ok = st[item.id] === 'done' || st[item.id] === 'min';
    if (isMust(item)) {
      mustTotal++;
      if (ok) mustDone++;
    } else {
      flexTotal++;
      if (ok) flexDone++;
    }
  }
  return { mustTotal, mustDone, flexTotal, flexDone };
}

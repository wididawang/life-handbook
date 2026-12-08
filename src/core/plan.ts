// 状态 + 日期 → 当天时间表。纯函数，好测。

import { RS, WK } from '../data/builtin';
import type {
  Clock,
  DayRecord,
  LifeState,
  PlanItem,
  PlanTable,
  ScheduleItem,
  TaskKind,
  TaskStatus,
  Weekday,
} from './types';
import { hm, toMin, weekdayOf } from './time';

export const baseTable = (table: PlanTable): ScheduleItem[] =>
  table === 'rest' ? RS : WK;

/** 哪几天算休息日由用户定：单休的人只留周日，周六就按工作日表走。 */
export const tableFor = (d: Date, restDays: Weekday[] = [0, 6]): PlanTable =>
  restDays.includes(weekdayOf(d)) ? 'rest' : 'wk';

/**
 * 结束不晚于开始时，补成「开始后 30 分钟」；开始太晚就贴着 23:59，
 * 免得补出 `24:20` 这种转天的时间。返回新结束时间与是否补过。
 */
export function fixEnd(s: string, e: string): { e: string; fixed: boolean } {
  const start = toMin(s);
  if (toMin(e) > start) return { e, fixed: false };
  return { e: hm(Math.min(start + 30, 1439)), fixed: true };
}

export const isLive = (item: { only?: Weekday[] }, d: Date): boolean =>
  !item.only || item.only.includes(weekdayOf(d));

/** 时间块按开始时间分三段：上午到 11:59、下午到 17:59、剩下算晚上。 */
export type DayPart = 'am' | 'pm' | 'night';

export function partOf(clock: Clock): DayPart {
  const start = toMin(clock);
  if (start < 12 * 60) return 'am';
  if (start < 18 * 60) return 'pm';
  return 'night';
}

export const isMust = (item: { k?: TaskKind }): boolean =>
  item.k === 'core' || item.k === 'hard';

const byStart = (a: { s: string }, b: { s: string }): number =>
  toMin(a.s) - toMin(b.s);

/** [start, start+duration) 是否压到这一块上；跨零点的块按「接着排到次日」算。 */
const overlaps = (item: { s: string; e: string }, start: number, duration: number): boolean => {
  let a = toMin(item.s);
  let b = toMin(item.e);
  if (b < a) b += 1440;
  return start < b && a < start + duration;
};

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
      ...(edit.remind === undefined ? {} : { remind: edit.remind }),
      ...(edit.only ? { only: edit.only } : {}),
      ed: 1,
    });
  }
  return out.sort(byStart);
}

/** 某天的表：模板块 + 自己加的块。 */
export function planFor(state: LifeState, d: Date): PlanItem[] {
  const list = build(state, tableFor(d, state.restDays));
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
      m: task.m || '自定义',
      min: task.min || '—',
      cu: 1,
      ...(task.remind === undefined ? {} : { remind: task.remind }),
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
  /** 今天必做的那批。 */
  mustTotal: number;
  mustDone: number;
  /** 今天弹性的那批。 */
  flexTotal: number;
  flexDone: number;
}

/** 放得下这段的第一个空档；排满返回 null。 */
export function findFree(
  state: LifeState,
  d: Date,
  from: number,
  duration: number,
  ignoreId?: string,
): number | null {
  const list = planFor(state, d).filter((item) => isLive(item, d) && item.id !== ignoreId);
  // 结束时间不能跨天，1440 会显示成 00:00。
  for (let start = Math.max(0, from); start + duration < 1440; start += 5) {
    if (!list.some((item) => overlaps(item, start, duration))) return start;
  }
  return null;
}

export interface TaskAnalysis {
  tips: string[];
  /** 和这段撞车的块。 */
  hit: PlanItem[];
  /** 排位用的实际时长（分钟）。 */
  duration: number;
}

/** 查这段能不能排进当天。 */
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

  const hit = list.filter((item) => overlaps(item, start, duration));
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

// 习惯统计：连续天数、月历与周期完成率（纯函数，便于测试）。
import type { OsHabit } from './lifeos';
import { addDays, keyOf, parseKey } from './time';
import type { DateKey } from './types';

/** 习惯创建当天（本地日期）；没有有效创建时间时返回 null，表示不设创建日截断。 */
export function habitStartDay(habit: Pick<OsHabit, 'createdAt'>): DateKey | null {
  const createdAt = habit.createdAt;
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt) || createdAt <= 0) return null;
  return keyOf(new Date(createdAt));
}

/** 某天所在自然周的周一。 */
export function weekStartKey(day: DateKey): DateKey {
  const date = parseKey(day);
  const dow = (date.getDay() + 6) % 7;
  return keyOf(addDays(date, -dow));
}

function daysBetween(from: DateKey, to: DateKey): DateKey[] {
  if (from > to) return [];
  const out: DateKey[] = [];
  let cursor = parseKey(from);
  const end = parseKey(to);
  let guard = 0;
  while (cursor <= end && guard < 400) {
    out.push(keyOf(cursor));
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return out;
}

export interface HabitPeriodStats {
  /** 日频：有效打卡天数；周频：达标周数。 */
  done: number;
  /** 日频：有效统计天数；周频：参与统计的周数。 */
  target: number;
  /** 完成率 0-100。 */
  rate: number;
  /** 统计范围内且不早于创建日的实际打卡次数（日频时等于 done）。 */
  checkins: number;
}

/**
 * 周期统计统一规则（月报、月历、周报共用）：
 * - 创建日之前的日期不参与统计；
 * - 只读取 [from, to] 范围内的打卡，不跨月/跨周期借日期；
 * - 日频：每个有效日看是否打卡；
 * - 周频：按自然周（周一至周日）分组；某周有效天数 = 该周落在 [from, to] 且不早于创建日的天数；
 *   当周目标 = min(习惯设定次数, 有效天数)，避免创建当天只有 1 天却要求完成 3 次；
 *   当周打卡只算有效天数内的记录，首尾不完整周不借用范围外日期。
 */
export function habitPeriodStats(
  habit: Pick<OsHabit, 'freq' | 'target' | 'log' | 'createdAt'>,
  from: DateKey,
  to: DateKey,
): HabitPeriodStats {
  const all = daysBetween(from, to);
  const start = habitStartDay(habit);
  const valid = start ? all.filter((day) => day >= start) : all;
  if (!valid.length) return { done: 0, target: 0, rate: 0, checkins: 0 };

  if (habit.freq === 'weekly') {
    const targetPerWeek = Math.max(1, Math.round(habit.target));
    const weeks = new Map<DateKey, DateKey[]>();
    for (const day of valid) {
      const key = weekStartKey(day);
      const list = weeks.get(key);
      if (list) list.push(day);
      else weeks.set(key, [day]);
    }
    let achieved = 0;
    let checkins = 0;
    for (const days of weeks.values()) {
      const doneDays = days.filter((day) => Boolean(habit.log[day])).length;
      checkins += doneDays;
      if (doneDays >= Math.min(targetPerWeek, days.length)) achieved += 1;
    }
    const totalWeeks = weeks.size;
    return {
      done: achieved,
      target: totalWeeks,
      rate: totalWeeks ? Math.round((achieved / totalWeeks) * 100) : 0,
      checkins,
    };
  }

  const done = valid.filter((day) => Boolean(habit.log[day])).length;
  return {
    done,
    target: valid.length,
    rate: valid.length ? Math.round((done / valid.length) * 100) : 0,
    checkins: done,
  };
}

/** 连续完成天数：日频按天算到今天的连续打卡（今天没打则从昨天往前算）；周频按达标周数算。 */
export function habitStreak(habit: Pick<OsHabit, 'freq' | 'target' | 'log' | 'createdAt'>, today: DateKey): number {
  const start = habitStartDay(habit);
  if (habit.freq === 'weekly') {
    const achieved = (cursor: Date): boolean => {
      const day = keyOf(cursor);
      const weekStart = weekStartKey(day);
      const weekEnd = keyOf(addDays(parseKey(weekStart), 6));
      const stats = habitPeriodStats(habit, weekStart, weekEnd);
      return stats.target > 0 && stats.done >= stats.target;
    };
    let streak = 0;
    let cursor = parseKey(today);
    // 本周未达标时，从上周开始算，避免周一显示 0。
    if (!achieved(cursor)) cursor = addDays(cursor, -7);
    let guard = 0;
    while (guard < 520) {
      if (!achieved(cursor)) break;
      streak += 1;
      cursor = addDays(cursor, -7);
      guard += 1;
    }
    return streak;
  }
  let cursor = parseKey(today);
  if (!habit.log[today]) cursor = addDays(cursor, -1);
  let streak = 0;
  let guard = 0;
  while (guard < 3650) {
    const day = keyOf(cursor);
    if (start && day < start) break;
    if (!habit.log[day]) break;
    streak += 1;
    cursor = addDays(cursor, -1);
    guard += 1;
  }
  return streak;
}

/** 某年某月每天是否打卡；返回从 1 号到月末的布尔数组（下标 0 = 1 号）。 */
export function habitMonthDays(habit: Pick<OsHabit, 'log'>, year: number, month: number): { day: DateKey; done: boolean }[] {
  const last = new Date(year, month, 0).getDate();
  const out: { day: DateKey; done: boolean }[] = [];
  for (let d = 1; d <= last; d++) {
    const day = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    out.push({ day, done: Boolean(habit.log[day]) });
  }
  return out;
}

/** 指定月份的完成统计，口径与周报月报共用 habitPeriodStats。 */
export function habitMonthStats(
  habit: Pick<OsHabit, 'freq' | 'target' | 'log' | 'createdAt'>,
  year: number,
  month: number,
): { done: number; target: number; rate: number } {
  const last = new Date(year, month, 0).getDate();
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  const to = `${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
  const stats = habitPeriodStats(habit, from, to);
  return { done: stats.done, target: stats.target, rate: stats.rate };
}

/** 从旧到新，返回最近 n 天里打过卡的日子。 */
export function recentHabitDays(habit: Pick<OsHabit, 'log'>, today: DateKey, n = 7): { day: DateKey; done: boolean }[] {
  const end = parseKey(today);
  return Array.from({ length: n }, (_, i) => {
    const day = keyOf(addDays(end, i - (n - 1)));
    return { day, done: Boolean(habit.log[day]) };
  });
}
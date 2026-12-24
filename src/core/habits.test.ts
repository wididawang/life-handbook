import { describe, expect, it } from 'vitest';
import {
  habitMonthDays,
  habitMonthStats,
  habitPeriodStats,
  habitStreak,
  recentHabitDays,
} from './habits';
import { habitCountInWeek, habitDone } from './lifeos';
import type { OsHabit } from './lifeos';

const localDay = (y: number, m: number, d: number): number => new Date(y, m - 1, d).getTime();

const base = (patch: Partial<OsHabit> = {}): OsHabit => ({
  id: 'h1',
  title: '阅读',
  kind: 'build',
  freq: 'daily',
  target: 1,
  minimum: '看一页',
  log: {},
  createdAt: localDay(2026, 1, 1),
  ...patch,
});

describe('habit stats', () => {
  it('counts daily streak including today, or up to yesterday if today not logged yet', () => {
    const habit = base({
      log: { '2026-12-22': 1, '2026-12-23': 1, '2026-12-24': 1 },
    });
    expect(habitStreak(habit, '2026-12-24')).toBe(3);
    const noToday = base({ log: { '2026-12-22': 1, '2026-12-23': 1 } });
    expect(habitStreak(noToday, '2026-12-24')).toBe(2);
    expect(habitStreak(base(), '2026-12-24')).toBe(0);
  });

  it('counts weekly streak by completed weeks', () => {
    const habit = base({
      freq: 'weekly',
      target: 2,
      log: {
        '2026-12-14': 1,
        '2026-12-16': 1,
        '2026-12-21': 1,
        '2026-12-23': 1,
      },
    });
    expect(habitStreak(habit, '2026-12-24')).toBe(2);
  });

  it('builds month calendar and computes completion stats', () => {
    const habit = base({ log: { '2026-12-01': 1, '2026-12-24': 1 } });
    const days = habitMonthDays(habit, 2026, 12);
    expect(days).toHaveLength(31);
    expect(days[0]).toEqual({ day: '2026-12-01', done: true });
    expect(days[23]).toEqual({ day: '2026-12-24', done: true });
    expect(habitMonthStats(habit, 2026, 12)).toEqual({
      done: 2,
      target: 31,
      rate: Math.round((2 / 31) * 100),
    });
    expect(recentHabitDays(habit, '2026-12-24', 7)).toHaveLength(7);
    expect(recentHabitDays(habit, '2026-12-24', 7)[6]).toEqual({ day: '2026-12-24', done: true });
  });

  it('counts weekly habit monthly stats by covered weeks and in-month check-ins', () => {
    const habit = base({
      freq: 'weekly',
      target: 2,
      createdAt: localDay(2026, 12, 1),
      log: {
        '2026-12-01': 1,
        '2026-12-02': 1,
        '2026-12-08': 1,
        '2026-12-09': 1,
        '2026-12-15': 1,
      },
    });
    // 2026-12 覆盖 5 个自然周；达标 2 周（12/1-2、12/8-9）；按旧算法 round(31/7)=4 会算错周数。
    expect(habitMonthStats(habit, 2026, 12)).toEqual({ done: 2, target: 5, rate: 40 });
    expect(habitPeriodStats(habit, '2026-12-01', '2026-12-31').checkins).toBe(5);
  });

  it('excludes days before creation date and counts partial creation week by valid days', () => {
    const habit = base({
      freq: 'weekly',
      target: 2,
      createdAt: localDay(2026, 12, 20), // 周日创建，该周只剩 1 天
      log: {
        '2026-12-13': 1, // 创建前，不应计入
        '2026-12-19': 1, // 创建前，不应计入
        '2026-12-20': 1,
        '2026-12-21': 1,
        '2026-12-22': 1,
      },
    });
    // 有效日期 12/20-12/31，涉及 3 个自然周；
    // 12/14 那周有效天数仅 12/20 一天 → 目标按 min(2,1)=1 封顶并达标；
    // 12/21 那周达到 2 次；12/28 那周 0 次。
    const stats = habitPeriodStats(habit, '2026-12-01', '2026-12-31');
    expect(stats).toEqual({ done: 2, target: 3, rate: 67, checkins: 3 });
    expect(habitMonthStats(habit, 2026, 12)).toEqual({ done: 2, target: 3, rate: 67 });
  });

  it('does not borrow check-ins from outside the month in cross-month partial weeks', () => {
    const habit = base({
      freq: 'weekly',
      target: 2,
      createdAt: localDay(2026, 12, 1),
      log: {
        '2026-11-30': 1, // 属于 12 月首个自然周，但不在 12 月范围内
        '2026-12-01': 1,
      },
    });
    // 12/1 所在自然周从 11/30 开始，但 12 月只允许统计 12/1 之后；只有 1 次，不算达标。
    expect(habitMonthStats(habit, 2026, 12)).toEqual({ done: 0, target: 5, rate: 0 });
    expect(habitPeriodStats(habit, '2026-12-01', '2026-12-31').checkins).toBe(1);
    const withSecond = base({
      ...habit,
      log: { ...habit.log, '2026-12-02': 1 },
    });
    expect(habitMonthStats(withSecond, 2026, 12)).toEqual({ done: 1, target: 5, rate: 20 });
  });

  it('caps weekly target by valid days for habitDone/habitCountInWeek', () => {
    const habit = base({
      freq: 'weekly',
      target: 3,
      createdAt: localDay(2026, 12, 27), // 周日创建，本周只剩 1 天
      log: { '2026-12-26': 1, '2026-12-27': 1 },
    });
    expect(habitCountInWeek(habit, '2026-12-27')).toBe(1);
    expect(habitDone(habit, '2026-12-27')).toBe(true);
    expect(habitDone(habit, '2026-12-26')).toBe(false);
  });
});
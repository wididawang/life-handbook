import { describe, expect, it } from 'vitest';
import { addTransaction, emptyFinance } from './finance';
import { addOsEvent, addOsHabit, addOsTask, emptyLifeOs } from './lifeos';
import { buildPeriodReport, monthRange, reportMonthBudgets, weekRange } from './reports';
import { emptyState } from './schema';

describe('report ranges', () => {
  it('builds Monday-based week range and month range', () => {
    const week = weekRange('2026-12-24');
    expect(week).toMatchObject({ from: '2026-12-21', to: '2026-12-27', kind: 'week' });
    const month = monthRange('2026-02');
    expect(month).toMatchObject({ from: '2026-02-01', to: '2026-02-28', kind: 'month' });
    expect(monthRange('2026-12')).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('period report', () => {
  it('aggregates real tasks, habits, diary, finance and events in range', () => {
    const state = emptyState();
    state.notes = {
      '2026-12-22': [
        { id: 'n1', hm: '09:00', tag: '生活', text: '散步', pic: 'p1', mood: '平静' },
        { id: 'n2', hm: '10:00', tag: '学习', text: '读书', pics: ['p1', 'p2'] },
      ],
      '2026-12-28': [{ id: 'n3', hm: '09:00', tag: '', text: '下周了' }],
    };
    let os = emptyLifeOs();
    os = addOsTask(os, { title: '做周报', dueDate: '2026-12-24' });
    os = addOsTask(os, { title: '买菜', scheduledDate: '2026-12-22' });
    os = {
      ...os,
      tasks: os.tasks.map((t) => (t.title === '做周报' ? { ...t, status: 'done' } : t)),
    };
    os = addOsHabit(os, { title: '阅读', freq: 'daily' });
    os = addOsHabit(os, { title: '运动', freq: 'weekly', target: 2 });
    os.habits = os.habits.map((h) => {
      const log: Record<string, 1> =
        h.title === '阅读'
          ? { '2026-12-21': 1, '2026-12-22': 1, '2026-12-23': 1 }
          : { '2026-12-22': 1, '2026-12-24': 1 };
      return {
        ...h,
        createdAt: new Date('2026-01-01T00:00:00Z').getTime(),
        log,
      };
    });
    os = addOsEvent(os, { title: '体检', date: '2026-12-25' });
    let fin = emptyFinance();
    fin = addTransaction(fin, { type: 'income', amountCents: 100000, date: '2026-12-21', category: '工资' });
    fin = addTransaction(fin, { type: 'expense', amountCents: 3500, date: '2026-12-22', category: '餐饮' });
    fin = addTransaction(fin, { type: 'expense', amountCents: 900, date: '2026-12-29', category: '交通' });
    os = { ...os, finance: fin };
    os = {
      ...os,
      reviews: {
        'day:2026-12-22': { type: 'day', period: '2026-12-22', answers: ['', '', ''], mood: '平静', updatedAt: 1 },
      },
    };

    const report = buildPeriodReport(state, os, weekRange('2026-12-24'));
    expect(report.tasks).toMatchObject({ total: 2, done: 1, rate: 50 });
    expect(report.habits.rows.find((r) => r.title === '阅读')).toMatchObject({ done: 3, total: 7 });
    expect(report.habits.rows.find((r) => r.title === '运动')).toMatchObject({ done: 1, total: 1 });
    expect(report.diary).toEqual({ notes: 2, days: 1, photos: 2 });
    expect(report.finance.summary).toMatchObject({
      incomeCents: 100000,
      expenseCents: 3500,
      balanceCents: 96500,
      count: 2,
    });
    expect(report.finance.expenseByCategory[0]).toMatchObject({ category: '餐饮', cents: 3500 });
    expect(report.events).toEqual([{ title: '体检', date: '2026-12-25' }]);
    expect(report.reviews).toBe(1);
  });

  it('expands recurring tasks into actual occurrences and counts per-day completions', () => {
    let os = emptyLifeOs();
    os = addOsTask(os, {
      title: '每天阅读 30 分钟',
      repeat: 'daily',
      scheduledDate: '2026-12-21',
      dueDate: '2026-12-21',
    });
    const id = os.tasks[0].id;
    os = {
      ...os,
      tasks: os.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              completionLog: {
                '2026-12-21': 1,
                '2026-12-22': 1,
                '2026-12-23': 1,
                '2026-12-24': 1,
                '2026-12-25': 1,
              },
            }
          : t,
      ),
    };
    const report = buildPeriodReport(emptyState(), os, weekRange('2026-12-24'), '2026-12-24');
    expect(report.tasks).toMatchObject({ total: 7, done: 5, rate: 71, overdue: 0 });
  });

  it('uses shared weekly habit rules for mid-month creation and cross-month edge weeks', () => {
    let os = emptyLifeOs();
    os = addOsHabit(os, { title: '周频月中创建', freq: 'weekly', target: 2 });
    const midId = os.habits[0].id;
    os = {
      ...os,
      habits: os.habits.map((h) =>
        h.id === midId
          ? {
              ...h,
              createdAt: new Date(2026, 11, 20).getTime(),
              log: {
                '2026-12-13': 1,
                '2026-12-19': 1,
                '2026-12-20': 1,
                '2026-12-21': 1,
                '2026-12-22': 1,
              },
            }
          : h,
      ),
    };
    let report = buildPeriodReport(emptyState(), os, monthRange('2026-12'), '2026-12-31');
    // 只算 12/20 之后；3 个自然周里达标 2 周（12/20 那周按 1 天封顶、12/21 那周 2 次）。
    expect(report.habits.rows[0]).toMatchObject({ unit: 'week', done: 2, total: 3, rate: 67 });

    let os2 = emptyLifeOs();
    os2 = addOsHabit(os2, { title: '跨月周', freq: 'weekly', target: 2 });
    const crossId = os2.habits[0].id;
    os2 = {
      ...os2,
      habits: os2.habits.map((h) =>
        h.id === crossId
          ? {
              ...h,
              createdAt: new Date(2026, 11, 1).getTime(),
              log: { '2026-11-30': 1, '2026-12-01': 1 },
            }
          : h,
      ),
    };
    report = buildPeriodReport(emptyState(), os2, monthRange('2026-12'), '2026-12-31');
    // 12 月首个自然周跨 11/30，但 11/30 不计入 12 月，只有 12/1 一次，不算达标；共覆盖 5 周。
    expect(report.habits.rows[0]).toMatchObject({ unit: 'week', done: 0, total: 5, rate: 0 });
    os2 = {
      ...os2,
      habits: os2.habits.map((h) =>
        h.id === crossId ? { ...h, log: { ...h.log, '2026-12-02': 1 } } : h,
      ),
    };
    report = buildPeriodReport(emptyState(), os2, monthRange('2026-12'), '2026-12-31');
    expect(report.habits.rows[0]).toMatchObject({ unit: 'week', done: 1, total: 5, rate: 20 });
  });

  it('caps weekly habit target by valid days in a partial report week', () => {
    let os = emptyLifeOs();
    os = addOsHabit(os, { title: '周日创建', freq: 'weekly', target: 3 });
    const id = os.habits[0].id;
    os = {
      ...os,
      habits: os.habits.map((h) =>
        h.id === id
          ? { ...h, createdAt: new Date(2026, 11, 27).getTime(), log: { '2026-12-27': 1 } }
          : h,
      ),
    };
    const report = buildPeriodReport(emptyState(), os, weekRange('2026-12-27'), '2026-12-27');
    // 12/21-27 这周只剩 12/27 一天有效，当周目标封顶为 1，打卡 1 次即达标。
    expect(report.habits.rows[0]).toMatchObject({ unit: 'week', done: 1, total: 1, rate: 100 });
  });

  it('returns zeroed report for an empty period and computes month budgets', () => {
    const state = emptyState();
    const os = emptyLifeOs();
    const report = buildPeriodReport(state, os, monthRange('2026-12'));
    expect(report.tasks).toEqual({ total: 0, done: 0, rate: 0, overdue: 0 });
    expect(report.habits.rate).toBe(0);
    expect(report.finance.summary.count).toBe(0);
    expect(reportMonthBudgets(os, '2026-12')).toEqual([]);
  });
});
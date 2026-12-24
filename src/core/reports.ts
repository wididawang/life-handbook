// 周报 / 月报：从真实任务、习惯、日记与账本数据计算，统计周期明确。
import {
  monthTransactions,
  normalizeMonth,
  summarize,
  type CategoryTotal,
  categoryTotals,
  type FinanceSummary,
} from './finance';
import { habitPeriodStats } from './habits';
import {
  isRepeatingTask,
  isTaskDoneOn,
  taskOccursOn,
  type LifeOs,
  type OsHabit,
} from './lifeos';
import { addDays, keyOf, parseKey } from './time';
import type { DateKey, LifeState } from './types';

export interface ReportRange {
  from: DateKey;
  to: DateKey;
  label: string;
  kind: 'week' | 'month';
}

/** 以周一为一周开始。 */
export function weekRange(anchor: DateKey): ReportRange {
  const d = parseKey(anchor);
  const dow = (d.getDay() + 6) % 7;
  const from = keyOf(addDays(d, -dow));
  const to = keyOf(addDays(d, 6 - dow));
  return {
    from,
    to,
    label: `${from.slice(5).replace('-', '/')} - ${to.slice(5).replace('-', '/')}`,
    kind: 'week',
  };
}

export function monthRange(month: string): ReportRange {
  const m = normalizeMonth(month);
  if (!m) {
    const fallback = weekRange(keyOf(new Date()));
    return fallback;
  }
  const [y, mo] = m.split('-').map(Number);
  const last = new Date(y, mo, 0).getDate();
  const from = `${m}-01`;
  const to = `${m}-${String(last).padStart(2, '0')}`;
  return { from, to, label: m, kind: 'month' };
}

export function daysInRange(from: DateKey, to: DateKey): DateKey[] {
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

export interface HabitReportRow {
  id: string;
  title: string;
  unit: 'day' | 'week';
  done: number;
  total: number;
  rate: number;
}

export interface PeriodReport {
  range: ReportRange;
  tasks: { total: number; done: number; rate: number; overdue: number };
  habits: { rows: HabitReportRow[]; done: number; total: number; rate: number };
  diary: { notes: number; days: number; photos: number };
  finance: {
    summary: FinanceSummary;
    expenseByCategory: CategoryTotal[];
    incomeByCategory: CategoryTotal[];
  };
  events: { title: string; date: DateKey }[];
  reviews: number;
}

function taskDate(t: { dueDate?: DateKey; scheduledDate?: DateKey }): DateKey | null {
  return t.scheduledDate ?? t.dueDate ?? null;
}

function habitDoneInPeriod(habit: OsHabit, days: DateKey[]): { done: number; total: number } {
  if (!days.length) return { done: 0, total: 0 };
  // 与月历、月报共用同一套规则：创建日之前不计；只统计周期内打卡；周频首尾不完整周按可用天数封顶目标。
  const stats = habitPeriodStats(habit, days[0], days[days.length - 1]);
  return { done: stats.done, total: stats.target };
}

export function buildPeriodReport(
  state: LifeState,
  os: LifeOs,
  range: ReportRange,
  today: DateKey = keyOf(new Date()),
): PeriodReport {
  const days = daysInRange(range.from, range.to);
  const inRange = (date?: DateKey): boolean => Boolean(date && date >= range.from && date <= range.to);

  // 任务：普通任务按计划/截止日期统计；重复任务按周期内每个实际发生日展开，完成状态取 daily completionLog。
  let totalTasks = 0;
  let doneTasks = 0;
  let overdue = 0;
  for (const t of os.tasks) {
    if (isRepeatingTask(t)) {
      for (const day of days) {
        if (!taskOccursOn(t, day)) continue;
        totalTasks += 1;
        if (isTaskDoneOn(t, day)) doneTasks += 1;
        else if (day < today) overdue += 1;
      }
      continue;
    }
    const plannedDay = taskDate(t);
    if (plannedDay) {
      if (!inRange(plannedDay)) continue;
      totalTasks += 1;
      if (t.status === 'done') doneTasks += 1;
      else if (plannedDay < today) overdue += 1;
    } else if (t.status === 'done') {
      // 没有计划日期但本周期内完成的普通任务也算一次完成记录。
      const doneDay = keyOf(new Date(t.updatedAt || t.createdAt));
      if (inRange(doneDay)) {
        totalTasks += 1;
        doneTasks += 1;
      }
    }
  }

  const habitRows: HabitReportRow[] = os.habits.map((h) => {
    const res = habitDoneInPeriod(h, days);
    return {
      id: h.id,
      title: h.title,
      unit: h.freq === 'weekly' ? 'week' : 'day',
      done: res.done,
      total: res.total,
      rate: res.total ? Math.round((res.done / res.total) * 100) : 0,
    };
  });
  const habitDoneSum = habitRows.reduce((s, r) => s + r.done, 0);
  const habitTotalSum = habitRows.reduce((s, r) => s + r.total, 0);

  let notes = 0;
  const photoIds = new Set<string>();
  let diaryDays = 0;
  for (const [date, list] of Object.entries(state.notes)) {
    if (!inRange(date) || !list.length) continue;
    diaryDays += 1;
    notes += list.length;
    for (const note of list) {
      if (note.pic) photoIds.add(note.pic);
      for (const id of note.pics ?? []) photoIds.add(id);
    }
  }

  // 财务账本：周报/月报都以周期内实际交易日期为准；如果只是月报且旧消费小记有数据，提示里另行说明。
  const txs = os.finance.transactions.filter((t) => inRange(t.date));
  const summary = summarize(txs);
  const finance = {
    summary,
    expenseByCategory: categoryTotals(txs, 'expense'),
    incomeByCategory: categoryTotals(txs, 'income'),
  };

  const events = os.events
    .filter((e) => inRange(e.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ title: e.title, date: e.date }));

  const reviewDays = new Set<string>();
  for (const key of Object.keys(os.reviews)) {
    if (!key.startsWith('day:')) continue;
    const day = key.slice(4);
    if (inRange(day)) reviewDays.add(day);
  }

  return {
    range,
    tasks: {
      total: totalTasks,
      done: doneTasks,
      rate: totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0,
      overdue,
    },
    habits: {
      rows: habitRows,
      done: habitDoneSum,
      total: habitTotalSum,
      rate: habitTotalSum ? Math.round((habitDoneSum / habitTotalSum) * 100) : 0,
    },
    diary: { notes, days: diaryDays, photos: photoIds.size },
    finance,
    events,
    reviews: reviewDays.size,
  };
}

/** 月报中预算进度仍按整月计算。 */
export function reportMonthBudgets(os: LifeOs, month: string) {
  const m = normalizeMonth(month);
  if (!m) return [];
  const txs = monthTransactions(os.finance, m).filter((t) => t.type === 'expense');
  return os.finance.budgets
    .filter((b) => b.month === m)
    .map((b) => {
      const spentCents = b.category
        ? txs.filter((t) => t.category === b.category).reduce((s, t) => s + t.amountCents, 0)
        : txs.reduce((s, t) => s + t.amountCents, 0);
      return {
        category: b.category || '整月总预算',
        budgetCents: b.amountCents,
        spentCents,
        pct: b.amountCents > 0 ? Math.round((spentCents / b.amountCents) * 100) : 0,
        over: spentCents > b.amountCents,
      };
    });
}
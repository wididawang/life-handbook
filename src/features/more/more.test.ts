import { describe, expect, it } from 'vitest';
import { emptyState, normalizeState } from '../../core/schema';
import type { Anniversary, QuitHabit } from '../../core/types';
import { anniInfo } from './anni';
import { toCsv, buildMonthDetailCsv, buildMonthSummaryCsv } from './exportCsv';
import { addQuit, pickQuitBest, setQuitMethod, toggleQuitLog } from '../../core/mutations';
import { quitStats } from './quit';

const now = new Date(2026, 11, 4);

const anni = (patch: Partial<Anniversary>): Anniversary => ({
  id: 'a1',
  title: '纪念日',
  date: '2020-12-10',
  repeat: true,
  note: '',
  ...patch,
});

describe('anniInfo', () => {
  it('counts down to the next yearly occurrence', () => {
    const info = anniInfo(anni({}), now);
    expect(info.value).toBe('还有 6 天');
    expect(info.note).toBe('第 6 年 · 每年');
  });

  it('says today on the day itself', () => {
    const info = anniInfo(anni({ date: '1990-12-04' }), now);
    expect(info.value).toBe('就是今天');
    expect(info.note).toBe('第 36 年 · 每年');
  });

  it('counts elapsed days for past one-off dates', () => {
    const info = anniInfo(anni({ date: '2026-11-04', repeat: false }), now);
    expect(info.value).toBe('已经 30 天');
    expect(info.note).toBe('只记这一次');
  });

  it('counts down to future one-off dates', () => {
    const info = anniInfo(anni({ date: '2026-12-14', repeat: false }), now);
    expect(info.value).toBe('还有 10 天');
  });

  it('keeps a Feb 29 anniversary on Feb 28 in a non-leap year', () => {
    const info = anniInfo(anni({ date: '2020-02-29' }), new Date(2027, 1, 27));
    expect(info.value).toBe('还有 1 天');
  });
});

const habit = (log: Record<string, 1>): QuitHabit => ({
  id: 'q1',
  name: '睡前刷手机',
  tip: ['', ''],
  abi: ['', ''],
  mot: ['', ''],
  best: null,
  log,
});

describe('quitStats', () => {
  it('counts total days and a streak including today', () => {
    const stats = quitStats(habit({ '2026-12-04': 1, '2026-12-03': 1, '2026-12-01': 1 }), now);
    expect(stats.total).toBe(3);
    expect(stats.streak).toBe(2);
    expect(stats.todayKept).toBe(true);
  });

  it('keeps the streak alive from yesterday when today is not logged', () => {
    const stats = quitStats(habit({ '2026-12-03': 1, '2026-12-02': 1 }), now);
    expect(stats.streak).toBe(2);
    expect(stats.todayKept).toBe(false);
  });

  it('handles a habit with no log yet', () => {
    expect(quitStats(habit({}), now)).toEqual({ total: 0, streak: 0, todayKept: false });
  });
});

describe('quit mutations', () => {
  it('toggles today, edits methods and picks a best method', () => {
    const start = addQuit(emptyState(), '睡前刷手机');
    const id = start.quit[0].id;

    const kept = toggleQuitLog(start, id, '2026-12-04');
    expect(kept.quit[0].log['2026-12-04']).toBe(1);
    expect(toggleQuitLog(kept, id, '2026-12-04').quit[0].log['2026-12-04']).toBeUndefined();

    const edited = setQuitMethod(start, id, 'tip', 0, '手机放客厅');
    expect(edited.quit[0].tip[0]).toBe('手机放客厅');
    expect(start.quit[0].tip[0]).toBe('');

    const picked = pickQuitBest(edited, id, 'tip', 0);
    expect(picked.quit[0].best).toEqual({ g: 'tip', i: 0 });
    expect(pickQuitBest(picked, id, 'tip', 0).quit[0].best).toBeNull();
  });
});

describe('CSV export', () => {
  it('escapes commas and quotes', () => {
    expect(toCsv([['a,b', 'say "hi"']])).toBe('"a,b","say ""hi"""');
  });

  it('stops formula-looking text from running in Excel', () => {
    expect(toCsv([['=1+1', '-5', '@cmd', '正常标题']])).toBe("'=1+1,'-5,'@cmd,正常标题");
  });

  it('builds one summary row per day of the month', () => {
    const state = normalizeState({
      days: { '2026-12-01': { st: { w1: 'done' } } },
    }).state;
    const data = buildMonthSummaryCsv(state, new Date(2026, 11, 1));
    const lines = data.csv.split('\r\n');
    expect(lines).toHaveLength(32);
    expect(lines[0]).toContain('核心完成');
    expect(data.fileName).toContain('2026-12');
  });

  it('includes each live item and its status in the detail export', () => {
    const state = normalizeState({
      days: { '2026-12-01': { st: { w1: 'done' } } },
    }).state;
    const data = buildMonthDetailCsv(state, new Date(2026, 11, 1));
    expect(data.csv).toContain('待定义');
    expect(data.csv).toContain('已完成');
    expect(data.csv).toContain('未记录');
  });

  it('leaves the score blank for days that have not happened yet', () => {
    const future = new Date(new Date().getFullYear() + 30, 0, 1);
    const data = buildMonthSummaryCsv(emptyState(), future);
    const rows = data.csv.split('\r\n').slice(1);
    expect(rows.length).toBeGreaterThan(27);
    expect(rows.every((row) => row.includes('—'))).toBe(true);
  });
});

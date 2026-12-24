import { describe, expect, it } from 'vitest';
import { isValidDateKey, normalizeState } from './schema';
import type { LifeState } from './types';
import { calc, isLive, planFor, statusOf } from './plan';
import { importBackup, MAX_IMPORT_BYTES } from './storage';

// 老版本真实存过的数据形状。以后改 schema，这份样本必须还能读出来，不能丢用户数据。
const legacy = {
  days: {
    '2026-12-04': {
      st: { w1: 'done', b1: 'min', x1: 'skip', broken: 'nope' },
      nt: { w1: '早起了' },
      freeze: 0,
    },
  },
  min: { w1: '起床' },
  diet: { '5': { b: '鸡蛋', l: '米饭', d: '鱼', s: '坚果' } },
  planEdit: {
    wk: {
      f1: { s: '12:30', e: '13:10', t: '午饭', k: 'flex', m: '吃饭' },
      j1: { del: 1 },
    },
    rest: {},
  },
  tasks: [
    {
      id: 't1',
      t: '写周报',
      s: '09:00',
      e: '09:30',
      k: 'flex',
      m: '工作',
      min: '5min',
      days: [5],
      on: true,
    },
    { id: 'bad', t: '' },
  ],
  notes: {
    '2026-12-04': [
      { id: 'n1', hm: '09:00', tag: '想法', text: '记一句' },
      { id: 'n2', text: '' },
    ],
  },
  anni: [{ id: 'a1', title: '结婚纪念日', date: '2024-05-20', repeat: true, note: '' }],
  quit: [
    {
      id: 'q1',
      name: '刷短视频',
      tip: ['', ''],
      abi: ['', ''],
      mot: ['', ''],
      best: null,
      log: { '2026-12-03': 1 },
    },
  ],
};

describe('normalizeState', () => {
  it('keeps every field the original app stored', () => {
    const { state } = normalizeState(legacy);

    expect(state.days['2026-12-04'].st).toEqual({ w1: 'done', b1: 'min', x1: 'skip' });
    expect(state.days['2026-12-04'].nt).toEqual({ w1: '早起了' });
    expect(state.min).toEqual({ w1: '起床' });
    expect(state.diet['5']).toEqual({ b: '鸡蛋', l: '米饭', d: '鱼', s: '坚果' });
    expect(state.planEdit.wk.f1).toEqual({
      s: '12:30',
      e: '13:10',
      t: '午饭',
      k: 'flex',
      m: '吃饭',
    });
    expect(state.planEdit.wk.j1.del).toBe(1);
    expect(state.tasks).toHaveLength(1);
    expect(state.notes['2026-12-04']).toHaveLength(1);
    expect(state.anni[0].repeat).toBe(true);
    expect(state.quit[0].log).toEqual({ '2026-12-03': 1 });
  });

  it('never throws and returns an empty state for junk input', () => {
    for (const junk of [null, undefined, 42, 'nope', []]) {
      const { state } = normalizeState(junk);
      expect(state.tasks).toEqual([]);
      expect(state.days).toEqual({});
    }
  });
});

describe('planFor / calc', () => {
  const state: LifeState = normalizeState(legacy).state;
  const friday = new Date(2026, 11, 4);

  it('applies edits, deletions and custom tasks', () => {
    const items = planFor(state, friday);
    const ids = items.map((i) => i.id);
    expect(ids).toContain('f1');
    expect(ids).not.toContain('j1');
    expect(ids).toContain('t1');
    const f1 = items.find((i) => i.id === 'f1');
    expect(f1?.s).toBe('12:30');
    expect(f1?.ed).toBe(1);
  });

  it('respects rest-day tables and weekday-only items', () => {
    const sunday = new Date(2026, 11, 6);
    expect(isLive({ only: [1, 3, 5] }, sunday)).toBe(false);
    expect(planFor(state, sunday).some((i) => i.id === 'rw1')).toBe(true);
    expect(statusOf(state, '2026-12-04', 'w1')).toBe('done');
    const progress = calc(state, '2026-12-04', friday);
    expect(progress.mustDone).toBeGreaterThanOrEqual(1);
  });
});

describe('normalizeState hardening', () => {
  it('pads clocks and drops tasks with impossible times instead of guessing 00:00', () => {
    const { state, stats, warnings } = normalizeState({
      planEdit: { wk: { g1: { s: '9:00', e: '99:99' } } },
      tasks: [
        { id: 't1', t: '写周报', s: '24:00', e: '09:30' },
        { id: 't2', t: '晨跑', s: '7:05', e: '7:45' },
      ],
    });
    expect(state.planEdit.wk.g1.s).toBe('09:00');
    expect(state.planEdit.wk.g1.e).toBeUndefined();
    expect(state.tasks).toHaveLength(1);
    expect(state.tasks[0].id).toBe('t2');
    expect(state.tasks[0].s).toBe('07:05');
    expect(state.tasks[0].e).toBe('07:45');
    expect(stats.badTaskTimes).toBe(1);
    expect(warnings.some((item) => item.includes('时间格式不对'))).toBe(true);
  });

  it('drops impossible dates and duplicate weekday entries', () => {
    const { state } = normalizeState({
      days: {
        '2026-02-30': { st: { w1: 'done' } },
        '2026-12-04': { st: { w1: 'done' } },
      },
      tasks: [{ id: 't1', t: '写周报', s: '09:00', e: '09:30', days: [5, 5, 9] }],
    });
    expect(Object.keys(state.days)).toEqual(['2026-12-04']);
    expect(state.tasks[0].days).toEqual([5]);
  });

  it('keeps only real weekday meal slots and cleans note times', () => {
    const { state } = normalizeState({
      diet: { '5': { b: '米饭' }, '99': { b: '野数据' }, monday: { b: '野数据' } },
      notes: { '2026-12-04': [{ id: 'n1', text: '记一句', hm: '9:05' }] },
    });
    expect(Object.keys(state.diet)).toEqual(['5']);
    expect(state.notes['2026-12-04'][0].hm).toBe('09:05');
  });

  it('cleans empty day records without calling them broken', () => {
    const { state, warnings } = normalizeState({
      days: { '2026-12-04': {}, '2026-12-05': 'nope' },
    });
    expect(state.days).toEqual({});
    // 空 `{}` 只是删任务留下的壳，不该弹「数据格式不对」；真的坏数据才提醒。
    expect(warnings.some((w) => w.includes('打卡记录'))).toBe(true);
    expect(normalizeState({ days: { '2026-12-04': {} } }).warnings).toHaveLength(0);
  });
});

describe('importBackup', () => {
  it('rejects non-JSON', () => {
    const result = importBackup('{not json');
    expect(result.ok).toBe(false);
  });

  it('rejects a file far larger than any real backup', () => {
    const result = importBackup('x'.repeat(MAX_IMPORT_BYTES + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('64 MB');
  });

  it('normalizes valid backups', () => {
    const result = importBackup(JSON.stringify(legacy));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.state.tasks).toHaveLength(1);
  });
});

describe('isValidDateKey', () => {
  it('accepts real calendar dates including leap day', () => {
    expect(isValidDateKey('2026-12-18')).toBe(true);
    expect(isValidDateKey('2024-02-29')).toBe(true);
  });

  it('rejects impossible dates and non-date strings', () => {
    expect(isValidDateKey('2026-02-29')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('2026-04-31')).toBe(false);
    expect(isValidDateKey('2026-1-5')).toBe(false);
    expect(isValidDateKey('明天')).toBe(false);
    expect(isValidDateKey(20261218)).toBe(false);
  });
});

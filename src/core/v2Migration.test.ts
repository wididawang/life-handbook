import { describe, expect, it } from 'vitest';
import { addTransaction, emptyFinance, parseAmountToCents } from './finance';
import {
  emptyLifeOs,
  isTaskDoneOn,
  normalizeLifeOs,
  saveDailyReview,
  setProfile,
  taskOccursOn,
  addOsHabit,
  updateOsHabit,
  type OsTask,
} from './lifeos';
import { addNote, updateNote } from './mutations';
import { emptyState, normalizeState } from './schema';
import { backupFitsImportLimit, backupTextBytes, exportBackup, importBackup, MAX_IMPORT_BYTES } from './storage';

describe('V2 data migration and compatibility', () => {
  it('normalizes a v1 LifeOs without finance/profile and preserves old data', () => {
    const old = {
      version: 1,
      modules: { focus: true },
      layout: { widgets: [{ id: 'focus', visible: true }] },
      tasks: [
        {
          id: 't1',
          title: '旧任务',
          status: 'planned',
          priority: 'high',
          dueDate: '2026-12-20',
          repeat: 'weekly',
          createdAt: 1,
          updatedAt: 2,
        },
      ],
      events: [],
      goals: [],
      projects: [],
      habits: [
        {
          id: 'h1',
          title: '旧习惯',
          kind: 'build',
          freq: 'daily',
          target: 1,
          minimum: '做了就算',
          log: { '2026-12-20': 1 },
          createdAt: 1,
        },
      ],
      logs: {},
      reviews: {
        'day:2026-12-20': {
          type: 'day',
          period: '2026-12-20',
          answers: ['做成了', '卡住了', '明天先做'],
          updatedAt: 1,
        },
      },
      templates: [],
      focus: null,
      focusSessions: [],
      favNotes: ['n1'],
    };
    const os = normalizeLifeOs(old);
    expect(os.version).toBe(2);
    expect(os.tasks[0]).toMatchObject({ id: 't1', title: '旧任务', repeat: 'weekly' });
    expect(os.habits[0].log['2026-12-20']).toBe(1);
    expect(os.reviews['day:2026-12-20'].answers).toEqual(['做成了', '卡住了', '明天先做']);
    expect(os.favNotes).toEqual(['n1']);
    expect(os.finance.transactions).toEqual([]);
    expect(os.finance.categories.some((c) => c.name === '餐饮')).toBe(true);
  });

  it('normalizes new task categories/repeat days, habit category and review fields', () => {
    const os = normalizeLifeOs({
      tasks: [
        {
          id: 't2',
          title: '每周一三五跑步',
          status: 'planned',
          priority: 'normal',
          category: '健康',
          repeat: 'custom',
          repeatDays: [5, 1, 3, 1, 99],
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      habits: [{ id: 'h2', title: '喝水', freq: 'daily', category: '健康', log: {}, createdAt: 1 }],
      reviews: {
        'day:2026-12-24': {
          type: 'day',
          period: '2026-12-24',
          answers: ['', '', ''],
          mood: '平静',
          summary: '还行',
          important: '写完报告',
          memory: '晚霞',
          tomorrow: '早睡',
          updatedAt: 1,
        },
      },
      profile: { name: ' 小林 ', motto: '慢慢来', focus: '睡眠' },
    });
    expect(os.tasks[0].category).toBe('健康');
    expect(os.tasks[0].repeatDays).toEqual([1, 3, 5]);
    expect(os.habits[0].category).toBe('健康');
    expect(os.reviews['day:2026-12-24']).toMatchObject({
      mood: '平静',
      summary: '还行',
      important: '写完报告',
      memory: '晚霞',
      tomorrow: '早睡',
    });
    expect(os.profile).toEqual({ name: '小林', motto: '慢慢来', focus: '睡眠' });
  });

  it('supports daily, weekdays, weekly, monthly and custom task occurrence rules', () => {
    const base: OsTask = {
      id: 't',
      title: '任务',
      status: 'planned',
      priority: 'normal',
      scheduledDate: '2026-12-21',
      createdAt: 1,
      updatedAt: 1,
    };
    expect(taskOccursOn({ ...base, repeat: 'none' }, '2026-12-21')).toBe(true);
    expect(taskOccursOn({ ...base, repeat: 'none' }, '2026-12-22')).toBe(false);
    expect(taskOccursOn({ ...base, repeat: 'daily' }, '2026-12-25')).toBe(true);
    expect(taskOccursOn({ ...base, repeat: 'weekdays' }, '2026-12-26')).toBe(false);
    expect(taskOccursOn({ ...base, repeat: 'weekdays' }, '2026-12-25')).toBe(true);
    expect(taskOccursOn({ ...base, repeat: 'weekly' }, '2026-12-28')).toBe(true);
    expect(taskOccursOn({ ...base, repeat: 'weekly' }, '2026-12-29')).toBe(false);
    expect(taskOccursOn({ ...base, repeat: 'monthly' }, '2027-01-21')).toBe(true);
    expect(taskOccursOn({ ...base, repeat: 'monthly' }, '2027-01-22')).toBe(false);
    expect(taskOccursOn({ ...base, repeat: 'custom', repeatDays: [1, 3, 5] }, '2026-12-23')).toBe(true);
    expect(taskOccursOn({ ...base, repeat: 'custom', repeatDays: [1, 3, 5] }, '2026-12-24')).toBe(false);
    expect(taskOccursOn({ ...base, status: 'done', repeat: 'daily' }, '2026-12-22')).toBe(true);
    expect(isTaskDoneOn({ ...base, status: 'done', repeat: 'daily' }, '2026-12-21')).toBe(true);
    expect(isTaskDoneOn({ ...base, status: 'done', repeat: 'daily' }, '2026-12-22')).toBe(false);
  });

  it('saves daily review with only mood and updates habit fields', () => {
    let os = emptyLifeOs();
    os = saveDailyReview(os, '2026-12-24', { mood: '开心' });
    expect(os.reviews['day:2026-12-24'].mood).toBe('开心');
    expect(os.reviews['day:2026-12-24'].answers).toEqual(['', '', '']);
    os = saveDailyReview(os, '2026-12-24', { summary: '整体不错' });
    expect(os.reviews['day:2026-12-24'].summary).toBe('整体不错');
    expect(os.reviews['day:2026-12-24'].mood).toBe('开心');
    os = addOsHabit(os, { title: '早睡', category: '健康' });
    const id = os.habits[0].id;
    os = updateOsHabit(os, id, { title: '23 点前睡', category: '生活', freq: 'weekly', target: 5 });
    expect(os.habits[0]).toMatchObject({ title: '23 点前睡', category: '生活', freq: 'weekly', target: 5 });
    os = setProfile(os, { name: '阿林' });
    expect(os.profile?.name).toBe('阿林');
  });

  it('keeps multi-photo/mood notes and V2 finance through backup export & import', () => {
    let state = emptyState();
    state = addNote(state, '2026-12-24', '多图记录', '生活', '09:00', 'p1111', ['p1111', 'p2222'], '开心');
    const noteId = state.notes['2026-12-24'][0].id;
    state = updateNote(state, '2026-12-24', noteId, '改一下', '学习', '10:00', {
      mood: '平静',
      pics: ['p2222', 'p3333'],
    });
    const normalized = normalizeState(state).state;
    expect(normalized.notes['2026-12-24'][0]).toMatchObject({
      pic: 'p2222',
      pics: ['p2222', 'p3333'],
      mood: '平静',
      tag: '学习',
      hm: '10:00',
    });

    let os = emptyLifeOs();
    os = updateOsHabitForFinance(os);
    os = setProfile(os, { name: '小周', motto: '今天也算数' });
    const backup = exportBackup(normalized, os);
    const parsed = JSON.parse(backup) as { schemaVersion?: number };
    expect(parsed.schemaVersion).toBe(2);
    const restored = importBackup(backup);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.state.notes['2026-12-24'][0].pics).toEqual(['p2222', 'p3333']);
    expect(restored.lifeOs?.finance.transactions[0]).toMatchObject({
      type: 'expense',
      amountCents: 1999,
      category: '餐饮',
    });
    expect(restored.lifeOs?.profile?.name).toBe('小周');
    expect(restored.lifeOs?.version).toBe(2);
  });

  it('detects photo backups that would exceed the import size limit', () => {
    expect(backupFitsImportLimit('{"a":1}')).toBe(true);
    expect(backupTextBytes('中文')).toBe(6);
    const tooBig = 'x'.repeat(MAX_IMPORT_BYTES + 1);
    expect(backupFitsImportLimit(tooBig)).toBe(false);
    expect(backupFitsImportLimit('x'.repeat(MAX_IMPORT_BYTES))).toBe(true);
  });
});

function updateOsHabitForFinance(os: ReturnType<typeof emptyLifeOs>) {
  let fin = emptyFinance();
  fin = addTransaction(fin, {
    type: 'expense',
    amountCents: parseAmountToCents('19.99')!,
    date: '2026-12-24',
    category: '餐饮',
  });
  return { ...os, finance: fin };
}
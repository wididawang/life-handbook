import { describe, expect, it } from 'vitest';
import { emptyState } from './schema';
import type { Task } from './types';
import {
  addNote,
  addTask,
  deletePlanItem,
  placeTask,
  removeNote,
  removeTask,
  resetPlanItem,
  setMin,
  updatePlanEdit,
  updateTask,
} from './mutations';
import { analyzeTask, findFree } from './plan';

const sample: Task = {
  id: 't1',
  t: '写周报',
  s: '09:00',
  e: '09:30',
  k: 'flex',
  m: '工作',
  min: '5min',
  days: [5],
  on: true,
};

describe('task mutations', () => {
  it('adds, edits and removes tasks without mutating the input', () => {
    const state = emptyState();
    const withTask = addTask(state, sample);
    expect(state.tasks).toHaveLength(0);
    expect(withTask.tasks).toHaveLength(1);

    const edited = updateTask(withTask, 't1', { t: '写月报', min: '10min' });
    expect(edited.tasks[0].t).toBe('写月报');
    expect(edited.tasks[0].min).toBe('10min');
    expect(withTask.tasks[0].t).toBe('写周报');

    expect(removeTask(edited, 't1').tasks).toHaveLength(0);
  });
});

describe('template mutations', () => {
  it('edits, deletes and restores a template item', () => {
    const state = emptyState();
    const edited = updatePlanEdit(state, 'wk', 'g1', { s: '19:10', t: '健身' });
    expect(edited.planEdit.wk.g1).toEqual({ s: '19:10', t: '健身' });

    const deleted = deletePlanItem(edited, 'wk', 'g1');
    expect(deleted.planEdit.wk.g1.del).toBe(1);

    const restored = resetPlanItem(deleted, 'wk', 'g1');
    expect(restored.planEdit.wk.g1).toBeUndefined();
  });

  it('sets and clears a custom minimum line', () => {
    const state = setMin(emptyState(), 'g1', '10min');
    expect(state.min.g1).toBe('10min');
    expect(setMin(state, 'g1', '—').min.g1).toBeUndefined();
  });
});

describe('conflict + placement', () => {
  const friday = new Date(2026, 11, 4);

  it('detects an overlap with an existing block', () => {
    const analysis = analyzeTask(emptyState(), friday, '08:15', '08:45', '工作');
    expect(analysis.hit.length).toBeGreaterThan(0);
  });

  it('finds a free slot and places a pending task', () => {
    const state = addTask(emptyState(), { ...sample, s: '03:00', e: '03:05', on: false });
    expect(findFree(state, friday, 180, 15)).not.toBeNull();

    const result = placeTask(state, 't1', friday);
    expect(result.state.tasks[0].on).toBe(true);
    expect(result.message).toContain('已排到');
  });

  it('does not push an already placed task out of its own slot', () => {
    const state = addTask(emptyState(), { ...sample, s: '03:00', e: '03:10', on: true, days: [5] });
    expect(placeTask(state, 't1', friday).state.tasks[0].s).toBe('03:00');
  });

  it('never returns a slot that would end at midnight', () => {
    const state = emptyState();
    // 23:10 + 50 分钟 = 24:00，结束时间会被格式化成 00:00，不能给这种空档。
    expect(findFree(state, friday, 23 * 60 + 10, 50)).toBeNull();
    expect(findFree(state, friday, 24 * 60, 10)).toBeNull();
  });
});

describe('task removal cleanup', () => {
  it('drops check-ins that point at the removed task', () => {
    const withTask = addTask(emptyState(), sample);
    const day = '2026-12-04';
    const checkIns = {
      ...withTask,
      days: { [day]: { st: { t1: 'done', w1: 'done' } as const } },
    };
    const after = removeTask(checkIns, 't1');
    expect(after.days[day].st).toEqual({ w1: 'done' });
  });

  it('drops the whole day record when the removed task was its only content', () => {
    const withTask = addTask(emptyState(), sample);
    const day = '2026-12-04';
    const onlyThatTask = { ...withTask, days: { [day]: { st: { t1: 'done' as const } } } };
    const after = removeTask(onlyThatTask, 't1');
    // 只剩空壳的 `{ st: {} }` 会让「N 天记录」虚增，也占存储，直接删整条。
    expect(after.days[day]).toBeUndefined();
  });
});

describe('note mutations', () => {
  it('adds notes to a day and removes them cleanly', () => {
    const day = '2026-12-04';
    const first = addNote(emptyState(), day, '记一句', '想法', '09:00');
    expect(first.notes[day]).toHaveLength(1);
    expect(first.notes[day][0]).toMatchObject({ hm: '09:00', tag: '想法', text: '记一句' });

    const second = addNote(first, day, '再记一句', '', '10:00');
    expect(second.notes[day]).toHaveLength(2);

    const id = second.notes[day][0].id;
    const afterOne = removeNote(second, day, id);
    expect(afterOne.notes[day]).toHaveLength(1);

    const lastId = afterOne.notes[day][0].id;
    expect(removeNote(afterOne, day, lastId).notes[day]).toBeUndefined();
  });
});

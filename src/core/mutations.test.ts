import { describe, expect, it } from 'vitest';
import { emptyState } from './schema';
import type { Task } from './types';
import {
  addNote,
  addQuit,
  addTask,
  deletePlanItem,
  detachTask,
  markAuto,
  markMany,
  markStatus,
  placeTask,
  removeNote,
  removeQuit,
  removeTask,
  resetPlanItem,
  resetPlanTable,
  restoreNote,
  restoreQuit,
  restoreTask,
  setMin,
  undoBulkMark,
  updateNote,
  updatePlanEdit,
  updateTask,
} from './mutations';
import { analyzeTask, calc, findFree } from './plan';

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

  it('resets a whole table back to defaults in one step', () => {
    let state = emptyState();
    state = updatePlanEdit(state, 'wk', 'f1', { s: '12:30' });
    state = deletePlanItem(state, 'wk', 'b1');
    state = setMin(state, 'w1', '10min');
    state = setMin(state, 'h1', '5min'); // 只改过最低线、没别的改动
    state = setMin(state, 'rw1', '3min'); // 另一张表的，不该被清

    const reset = resetPlanTable(state, 'wk');
    expect(reset.planEdit.wk).toEqual({});
    expect(reset.min.w1).toBeUndefined();
    expect(reset.min.h1).toBeUndefined();
    expect(reset.min.rw1).toBe('3min');
    // 另一张表不动。
    expect(state.planEdit.rest).toEqual(reset.planEdit.rest);
    // 没改动的表调用时原样返回，不产生多余写盘。
    expect(resetPlanTable(reset, 'wk')).toBe(reset);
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

  it('undoes a delete without rolling back later changes', () => {
    const two = addTask(addTask(emptyState(), sample), { ...sample, id: 't2', t: '第二件' });
    const state = {
      ...two,
      min: { t1: '3min' },
      days: {
        '2026-12-04': { st: { t1: 'done' as const, t2: 'done' as const } },
        '2026-12-05': { st: { t1: 'min' as const } },
      },
    };
    const cut = detachTask(state, 't1');
    expect(cut.removed).toMatchObject({ index: 0, min: '3min' });

    // 删完之后又改了另一条任务：撤销不能把这次改动抹掉。
    const later = {
      ...cut.state,
      days: { ...cut.state.days, '2026-12-04': { st: { t2: 'skip' as const } } },
    };
    const undone = restoreTask(later, cut.removed!);
    expect(undone.tasks.map((task) => task.id)).toEqual(['t1', 't2']);
    expect(undone.days['2026-12-04'].st).toEqual({ t2: 'skip', t1: 'done' });
    expect(undone.days['2026-12-05'].st).toEqual({ t1: 'min' });
    expect(undone.min.t1).toBe('3min');
  });
});

describe('auto status', () => {
  it('records only untouched items and never counts as done', () => {
    const withTask = addTask(emptyState(), sample);
    const day = '2026-12-04';
    const auto = markAuto(withTask, day, ['t1']);
    expect(auto.days[day].st).toEqual({ t1: 'auto' });

    // 已经有状态（含 auto 自己）就不再覆盖。
    expect(markAuto(auto, day, ['t1'])).toBe(auto);

    const progress = calc(auto, day, new Date(2026, 11, 4));
    expect(progress.flexDone).toBe(0);
    expect(progress.mustDone).toBe(0);

    const confirmed = markMany(auto, day, ['t1'], 'done');
    expect(calc(confirmed, day, new Date(2026, 11, 4)).flexDone).toBe(1);
  });

  it('bulk skip only touches the ids it was given', () => {
    const two = addTask(addTask(emptyState(), sample), { ...sample, id: 't2', t: '第二件' });
    const day = '2026-12-04';
    const auto = markAuto(two, day, ['t1', 't2']);
    const skipped = markMany(auto, day, ['t1'], 'skip');
    expect(skipped.days[day].st).toEqual({ t1: 'skip', t2: 'auto' });
  });

  it('undoing a bulk mark puts back only the blocks still in that state', () => {
    const three = addTask(
      addTask(addTask(emptyState(), sample), { ...sample, id: 't2', t: '第二件' }),
      { ...sample, id: 't3', t: '第三件' },
    );
    const day = '2026-12-04';
    const auto = markAuto(three, day, ['t1', 't2', 't3']);
    const confirmed = markMany(auto, day, ['t1', 't2', 't3'], 'done');

    // 撤销之前，用户手动把 t2 改成跳过、t3 改成最低线。
    const touched = markStatus(markStatus(confirmed, day, 't2', 'skip'), day, 't3', 'min');
    const undone = undoBulkMark(touched, day, ['t1', 't2', 't3'], 'done');

    // 只有还停在 done 的 t1 退回 auto，手动改过的两条原样保留。
    expect(undone.days[day].st).toEqual({ t1: 'auto', t2: 'skip', t3: 'min' });
  });

  it('undoing a bulk skip does not resurrect blocks already marked done', () => {
    const two = addTask(addTask(emptyState(), sample), { ...sample, id: 't2', t: '第二件' });
    const day = '2026-12-04';
    const skipped = markMany(markAuto(two, day, ['t1', 't2']), day, ['t1', 't2'], 'skip');
    const mixed = markStatus(skipped, day, 't2', 'done');

    const undone = undoBulkMark(mixed, day, ['t1', 't2'], 'skip');
    expect(undone.days[day].st).toEqual({ t1: 'auto', t2: 'done' });
  });

  it('undo with nothing left to revert returns the same object', () => {
    const one = markAuto(addTask(emptyState(), sample), '2026-12-04', ['t1']);
    expect(undoBulkMark(one, '2026-12-04', ['t1'], 'done')).toBe(one);
    expect(undoBulkMark(one, '2026-12-04', [], 'done')).toBe(one);
    // 那天压根没有数据时也不该凭空造一个空对象。
    expect(
      undoBulkMark(emptyState(), '2026-12-04', ['t1'], 'done').days['2026-12-04'],
    ).toBeUndefined();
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

  it('edits an existing note in place and leaves the count alone', () => {
    const day = '2026-12-04';
    const state = addNote(emptyState(), day, '原来的话', '想法', '09:00');
    const id = state.notes[day][0].id;

    const edited = updateNote(state, day, id, '改成这句话');
    expect(edited.notes[day]).toHaveLength(1);
    expect(edited.notes[day][0].text).toBe('改成这句话');
    expect(edited.notes[day][0].hm).toBe('09:00');
    // 空白内容不写回去，免得一条记录变成空壳。
    expect(updateNote(edited, day, id, '   ')).toBe(edited);
  });

  it('edits a note tag and time, ignoring malformed time', () => {
    const day = '2026-12-04';
    const state = addNote(emptyState(), day, '原来的话', '想法', '09:00');
    const id = state.notes[day][0].id;

    const changed = updateNote(state, day, id, '换个标签', '生活', '11:30');
    expect(changed.notes[day][0]).toMatchObject({ tag: '生活', hm: '11:30' });

    const badTime = updateNote(changed, day, id, '时间写错', '', '25:99');
    expect(badTime.notes[day][0].tag).toBe('');
    expect(badTime.notes[day][0].hm).toBe('11:30');
  });

  it('puts an undo-deleted note back where it was', () => {
    const day = '2026-12-04';
    const first = addNote(emptyState(), day, '最早', '', '09:00');
    const second = addNote(first, day, '后来', '', '10:00');
    const note = second.notes[day][1];

    const removed = removeNote(second, day, note.id);
    const restored = restoreNote(removed, day, note, 1);
    expect(restored.notes[day]).toHaveLength(2);
    expect(restored.notes[day][1].id).toBe(note.id);
    expect(restored.notes[day][1].text).toBe('后来');
  });
});

describe('quit mutations', () => {
  it('keeps the habit id and its days after an undo-delete', () => {
    const state = addQuit(emptyState(), '睡前刷手机');
    const habit = state.quit[0];
    habit.log = { '2026-12-01': 1, '2026-12-02': 1 };

    const removed = removeQuit(state, habit.id);
    expect(removed.quit).toHaveLength(0);

    const back = restoreQuit(removed, habit);
    expect(back.quit).toHaveLength(1);
    expect(back.quit[0].id).toBe(habit.id);
    expect(back.quit[0].log).toEqual({ '2026-12-01': 1, '2026-12-02': 1 });
    // 已经在的不重复加。
    expect(restoreQuit(back, habit)).toBe(back);
  });
});

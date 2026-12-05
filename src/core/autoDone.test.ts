import { describe, expect, it } from 'vitest';
import { dueForAutoDone } from './autoDone';
import { markDone } from './mutations';
import { emptyState } from './schema';
import { keyOf } from './time';
import type { LifeState, Task } from './types';

// 2026-12-07 是周一：工作日表里「起床」06:40 结束，「健身」只在周一/三/五 19:00。
const MONDAY = new Date(2026, 11, 7, 6, 39);
const at = (h: number, m: number): Date => new Date(2026, 11, 7, h, m);

const withTask = (state: LifeState, task: Task): LifeState => ({ ...state, tasks: [task] });

const overnight: Task = {
  id: 't-night',
  t: '夜里整理照片',
  s: '23:30',
  e: '00:30',
  k: 'flex',
  m: '自定义',
  days: [1],
  on: true,
};

describe('dueForAutoDone', () => {
  it('没到结束时间不补', () => {
    expect(dueForAutoDone(emptyState(), MONDAY)).not.toContain('w1');
  });

  it('到了结束时间就补，还没到的块不补', () => {
    const due = dueForAutoDone(emptyState(), at(7, 30));
    expect(due).toContain('w1');
    expect(due).toContain('b1');
    expect(due).not.toContain('j1');
  });

  it('已经勾过的块不覆盖', () => {
    const state = emptyState();
    state.days['2026-12-07'] = { st: { w1: 'skip' } };
    expect(dueForAutoDone(state, at(9, 0))).not.toContain('w1');
  });

  it('今天不排的块不补', () => {
    const due = dueForAutoDone(emptyState(), at(22, 0));
    expect(due).not.toContain('s1'); // 副业只在周二 / 周四
    expect(due).toContain('g1'); // 健身在周一
  });

  it('跨零点的块留到明天', () => {
    const state = withTask(emptyState(), overnight);
    expect(dueForAutoDone(state, at(23, 59))).not.toContain('t-night');
  });

  it('只写今天，昨天保持空白', () => {
    const tuesday = new Date(2026, 11, 8, 8, 0);
    const filled = markDone(emptyState(), keyOf(tuesday), dueForAutoDone(emptyState(), tuesday));

    expect(filled.days['2026-12-08'].st?.w1).toBe('done');
    expect(filled.days['2026-12-07']).toBeUndefined();
    expect(dueForAutoDone(filled, at(21, 0))).toContain('w1'); // 昨天的空白仍是空白
  });
});
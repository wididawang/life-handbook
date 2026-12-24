import { describe, expect, it } from 'vitest';
import {
  addOsTask,
  emptyLifeOs,
  isTaskDoneOn,
  normalizeLifeOs,
  taskOccursOn,
  toggleOsTask,
} from './lifeos';

describe('recurring task completion log', () => {
  it('completes only the selected day and keeps future occurrences alive', () => {
    let os = emptyLifeOs();
    os = addOsTask(os, {
      title: '每天跑步',
      repeat: 'daily',
      scheduledDate: '2026-12-24',
      dueDate: '2026-12-24',
    });
    const id = os.tasks[0].id;
    os = toggleOsTask(os, id, '2026-12-24');
    expect(os.tasks[0].status).toBe('planned');
    expect(os.tasks[0].completionLog).toEqual({ '2026-12-24': 1 });
    expect(isTaskDoneOn(os.tasks[0], '2026-12-24')).toBe(true);
    expect(isTaskDoneOn(os.tasks[0], '2026-12-25')).toBe(false);
    expect(taskOccursOn(os.tasks[0], '2026-12-24')).toBe(true);
    expect(taskOccursOn(os.tasks[0], '2026-12-25')).toBe(true);

    os = toggleOsTask(os, id, '2026-12-25');
    expect(os.tasks[0].completionLog).toEqual({ '2026-12-24': 1, '2026-12-25': 1 });
    os = toggleOsTask(os, id, '2026-12-24');
    expect(os.tasks[0].completionLog).toEqual({ '2026-12-25': 1 });
    os = toggleOsTask(os, id, '2026-12-25');
    expect(os.tasks[0].completionLog).toBeUndefined();
    expect(os.tasks[0].status).toBe('planned');
  });

  it('keeps normal one-off task completion behavior unchanged', () => {
    let os = addOsTask(emptyLifeOs(), { title: '交房租', dueDate: '2026-12-20' });
    const id = os.tasks[0].id;
    os = toggleOsTask(os, id);
    expect(os.tasks[0].status).toBe('done');
    expect(taskOccursOn(os.tasks[0], '2026-12-20')).toBe(false);
    os = toggleOsTask(os, id);
    expect(os.tasks[0].status).toBe('inbox');
  });

  it('migrates legacy done repeated tasks to completionLog on anchor day', () => {
    const os = normalizeLifeOs({
      tasks: [
        {
          id: 'old-repeat',
          title: '旧重复任务',
          status: 'done',
          priority: 'normal',
          dueDate: '2026-12-20',
          repeat: 'daily',
          createdAt: 1,
          updatedAt: 2,
        },
        {
          id: 'old-once',
          title: '旧普通任务',
          status: 'done',
          priority: 'normal',
          dueDate: '2026-12-20',
          createdAt: 1,
          updatedAt: 2,
        },
      ],
    });
    const repeat = os.tasks.find((t) => t.id === 'old-repeat')!;
    expect(repeat.status).toBe('planned');
    expect(repeat.completionLog).toEqual({ '2026-12-20': 1 });
    expect(taskOccursOn(repeat, '2026-12-21')).toBe(true);
    expect(isTaskDoneOn(repeat, '2026-12-21')).toBe(false);
    const once = os.tasks.find((t) => t.id === 'old-once')!;
    expect(once.status).toBe('done');
    expect(once.completionLog).toBeUndefined();
  });

  it('sanitizes corrupted completionLog entries on normalize', () => {
    const os = normalizeLifeOs({
      tasks: [
        {
          id: 't1',
          title: '坏日期',
          status: 'planned',
          priority: 'normal',
          repeat: 'daily',
          scheduledDate: '2026-12-24',
          completionLog: { '2026-12-24': 1, 'bad-date': 1, '2026-12-25': 0 },
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    });
    expect(os.tasks[0].completionLog).toEqual({ '2026-12-24': 1 });
  });
});
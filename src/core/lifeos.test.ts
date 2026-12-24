import { describe, expect, it } from 'vitest';
import {
  applyRolePreset,
  addGoalMilestone,
  addOsEvent,
  addOsGoal,
  addOsHabit,
  addOsProject,
  addOsTask,
  addSpend,
  addUserTemplate,
  DEFAULT_MODULES,
  deleteOsProject,
  emptyLifeOs,
  focusMinutesOn,
  goalProgress,
  habitCountInWeek,
  habitDone,
  moveWidget,
  normalizeLifeOs,
  overdueTasks,
  projectProgress,
  removeSpend,
  resetWidgets,
  saveReview,
  setModuleEnabled,
  setWidgetVisible,
  startFocus,
  stopFocus,
  toggleFavNote,
  toggleGoalMilestone,
  toggleHabitDay,
  toggleOsTask,
  updateLog,
} from './lifeos';
import { keyOf } from './time';

describe('lifeos defaults & layout', () => {
  it('starts with all optional modules off and six default widgets', () => {
    const os = emptyLifeOs();
    expect(os.modules).toEqual(DEFAULT_MODULES);
    expect(Object.values(os.modules).every((v) => v === false)).toBe(true);
    expect(os.layout.widgets.map((w) => w.id)).toEqual([
      'focus',
      'goals',
      'habits',
      'life',
      'review',
      'timeline',
    ]);
    expect(os.layout.widgets.every((w) => w.visible)).toBe(true);
  });

  it('applies role presets without deleting existing data', () => {
    const base = addOsTask(emptyLifeOs(), { title: '交房租' });
    const next = applyRolePreset(base, 'student');
    expect(next.role).toBe('student');
    expect(next.modules.study).toBe(true);
    expect(next.modules.diet).toBe(false);
    expect(next.tasks).toHaveLength(1);
    expect(next.layout.widgets.every((w) => w.visible)).toBe(true);
  });

  it('turns modules on/off without touching other data', () => {
    const base = addOsTask(emptyLifeOs(), { title: '交房租', dueDate: '2026-12-20' });
    const next = setModuleEnabled(base, 'spend', true);
    expect(next.modules.spend).toBe(true);
    expect(next.tasks).toHaveLength(1);
    const off = setModuleEnabled(next, 'spend', false);
    expect(off.modules.spend).toBe(false);
    expect(off.tasks).toHaveLength(1);
  });

  it('moves, hides and resets widgets', () => {
    let os = emptyLifeOs();
    os = moveWidget(os, 'goals', -1);
    expect(os.layout.widgets.map((w) => w.id).slice(0, 3)).toEqual(['goals', 'focus', 'habits']);
    os = setWidgetVisible(os, 'habits', false);
    expect(os.layout.widgets.find((w) => w.id === 'habits')?.visible).toBe(false);
    os = resetWidgets(os);
    expect(os.layout.widgets.map((w) => w.id)).toEqual([
      'focus',
      'goals',
      'habits',
      'life',
      'review',
      'timeline',
    ]);
    expect(os.layout.widgets.every((w) => w.visible)).toBe(true);
  });

  it('normalizes broken raw data back to safe defaults', () => {
    const os = normalizeLifeOs({
      modules: { mood: true, spend: 'yes' },
      layout: {
        widgets: [
          { id: 'goalz', visible: true },
          { id: 'goals', visible: false },
        ],
      },
      tasks: [{ title: '' }, { id: 't1', title: '保留', status: 'weird' }],
      logs: {
        '2026-12-18': { mood: 99, spend: [{ amount: -1 }, { amount: 12, category: '吃饭' }] },
        bad: {},
      },
    });
    expect(os.modules.mood).toBe(true);
    expect(os.modules.spend).toBe(false);
    expect(os.layout.widgets.find((w) => w.id === 'goals')?.visible).toBe(false);
    expect(os.layout.widgets).toHaveLength(6);
    expect(os.tasks).toHaveLength(1);
    expect(os.tasks[0].status).toBe('inbox');
    expect(os.logs['2026-12-18'].mood).toBe(5);
    expect(os.logs['2026-12-18'].spend).toHaveLength(1);
    expect(os.logs.bad).toBeUndefined();
  });
});

describe('lifeos tasks, goals & projects', () => {
  it('adds tasks to inbox or plans them, and toggles done', () => {
    let os = addOsTask(emptyLifeOs(), { title: '写周报' });
    expect(os.tasks[0].status).toBe('inbox');
    os = addOsTask(os, { title: '开会', scheduledDate: '2026-12-18' });
    expect(os.tasks[0].status).toBe('planned');
    const id = os.tasks[0].id;
    os = toggleOsTask(os, id);
    expect(os.tasks.find((t) => t.id === id)?.status).toBe('done');
    os = toggleOsTask(os, id);
    expect(os.tasks.find((t) => t.id === id)?.status).toBe('planned');
  });

  it('finds overdue tasks only for undone ones with past due dates', () => {
    let os = addOsTask(emptyLifeOs(), { title: '过期', dueDate: '2026-12-17' });
    os = addOsTask(os, { title: '今天', dueDate: '2026-12-18' });
    os = addOsTask(os, { title: '完成', dueDate: '2026-12-16' });
    const done = os.tasks.find((t) => t.title === '完成')!;
    os = toggleOsTask(os, done.id);
    const overdue = overdueTasks(os, '2026-12-18');
    expect(overdue.map((t) => t.title)).toEqual(['过期']);
  });

  it('computes goal progress from milestones and linked tasks', () => {
    let os = addOsGoal(emptyLifeOs(), {
      title: '减脂 5 公斤',
      startDate: '2026-12-01',
      milestones: ['戒奶茶', '每周跑三次'],
    });
    const goal = os.goals[0];
    os = toggleGoalMilestone(os, goal.id, goal.milestones[0].id);
    os = addOsTask(os, { title: '跑步', goalId: goal.id });
    os = addOsGoal(os, { title: '空目标', startDate: '2026-12-01' });
    os = addGoalMilestone(os, goal.id, '睡前不刷手机');
    const updated = os.goals.find((g) => g.id === goal.id)!;
    expect(goalProgress(os, updated)).toEqual({ done: 1, total: 4, pct: 25 });
    expect(goalProgress(os, os.goals[0])).toEqual({ done: 0, total: 0, pct: 0 });
  });

  it('keeps tasks when a project is deleted', () => {
    let os = addOsProject(emptyLifeOs(), { title: '装修' });
    const project = os.projects[0];
    os = addOsTask(os, { title: '量房', projectId: project.id });
    os = addOsTask(os, { title: '刷墙', projectId: project.id });
    const first = os.tasks.find((t) => t.title === '量房')!;
    os = toggleOsTask(os, first.id);
    expect(projectProgress(os, project)).toEqual({ done: 1, total: 2, pct: 50 });
    os = deleteOsProject(os, project.id);
    expect(os.projects).toHaveLength(0);
    expect(os.tasks).toHaveLength(2);
    expect(os.tasks.every((t) => t.projectId === undefined)).toBe(true);
  });
});

describe('lifeos habits, logs, focus & misc', () => {
  it('handles daily and weekly habits with toggle and week counting', () => {
    let os = addOsHabit(emptyLifeOs(), { title: '喝奶茶', kind: 'reduce', freq: 'daily' });
    const daily = os.habits[0];
    // 固定在测试日期之前创建，避免把「创建日之前的日期」当成可统计日期。
    os = {
      ...os,
      habits: os.habits.map((h) =>
        h.id === daily.id ? { ...h, createdAt: new Date(2026, 11, 1).getTime() } : h,
      ),
    };
    os = toggleHabitDay(os, daily.id, '2026-12-18');
    expect(habitDone(os.habits[0], '2026-12-18')).toBe(true);
    os = toggleHabitDay(os, daily.id, '2026-12-18');
    expect(habitDone(os.habits[0], '2026-12-18')).toBe(false);

    os = addOsHabit(os, { title: '跑步', freq: 'weekly', target: 2 });
    const weekly = os.habits[1];
    os = {
      ...os,
      habits: os.habits.map((h) =>
        h.id === weekly.id ? { ...h, createdAt: new Date(2026, 11, 1).getTime() } : h,
      ),
    };
    os = toggleHabitDay(os, weekly.id, '2026-12-14'); // 周一
    expect(habitCountInWeek(os.habits[1], '2026-12-18')).toBe(1);
    expect(habitDone(os.habits[1], '2026-12-18')).toBe(false);
    os = toggleHabitDay(os, weekly.id, '2026-12-18');
    expect(habitCountInWeek(os.habits[1], '2026-12-18')).toBe(2);
    expect(habitDone(os.habits[1], '2026-12-18')).toBe(true);
  });

  it('updates logs and removes empty days; adds and removes spend', () => {
    let os = updateLog(emptyLifeOs(), '2026-12-18', { mood: 4, stress: undefined });
    expect(os.logs['2026-12-18'].mood).toBe(4);
    os = addSpend(os, '2026-12-18', { amount: 12.345, category: '吃饭', note: '面' });
    expect(os.logs['2026-12-18'].spend?.[0].amount).toBe(12.35);
    const sid = os.logs['2026-12-18'].spend![0].id;
    os = removeSpend(os, '2026-12-18', sid);
    expect(os.logs['2026-12-18'].spend).toBeUndefined();
    expect(os.logs['2026-12-18'].mood).toBe(4);
  });

  it('starts and stops focus with a session recorded', () => {
    let os = startFocus(emptyLifeOs(), '写方案', 25);
    expect(os.focus?.plannedMin).toBe(25);
    expect(startFocus(os, '另一个', 50)).toBe(os);
    os = stopFocus(os, true);
    expect(os.focus).toBeNull();
    expect(os.focusSessions).toHaveLength(1);
    expect(os.focusSessions[0].completed).toBe(true);
    expect(focusMinutesOn(os, keyOf(new Date()))).toBeGreaterThanOrEqual(1);
  });

  it('saves reviews, events, user templates and favorites', () => {
    let os = saveReview(emptyLifeOs(), 'day', '2026-12-18', ['赢了', '卡住', '明天先做一件']);
    expect(os.reviews['day:2026-12-18'].answers[0]).toBe('赢了');
    os = addOsEvent(os, { title: '体检', date: '2026-12-20', allDay: true });
    expect(os.events[0].allDay).toBe(true);
    os = addUserTemplate(os, { title: '周会记录', body: '结论：' });
    expect(os.templates[0].body).toBe('结论：');
    os = toggleFavNote(os, 'n1');
    expect(os.favNotes).toEqual(['n1']);
    os = toggleFavNote(os, 'n1');
    expect(os.favNotes).toEqual([]);
  });
});

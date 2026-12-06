// Pure state transitions. Each function returns a new LifeState and never
// mutates its input, so React can re-render reliably.

import type {
  Anniversary,
  Clock,
  DateKey,
  DayRecord,
  DietDay,
  LifeState,
  Note,
  PlanEdit,
  PlanTable,
  QuitGroup,
  QuitHabit,
  Task,
  TaskStatus,
  Weekday,
} from './types';
import { newId } from './ids';
import { findFree } from './plan';
import { hm, toMin, weekdayOf } from './time';

function withPlanTable(
  state: LifeState,
  table: PlanTable,
  edits: Record<string, PlanEdit>,
): LifeState {
  return { ...state, planEdit: { ...state.planEdit, [table]: edits } };
}

/** 删掉某个条目的自定义最低线；本来没有就原样返回，不做多余的拷贝。 */
function dropMin(state: LifeState, id: string): Pick<LifeState, 'min'> {
  if (!(id in state.min)) return { min: state.min };
  const min = { ...state.min };
  delete min[id];
  return { min };
}

/** Merge an edit onto a template item. */
export function updatePlanEdit(
  state: LifeState,
  table: PlanTable,
  id: string,
  patch: PlanEdit,
): LifeState {
  const edits = { ...state.planEdit[table] };
  edits[id] = { ...(edits[id] ?? {}), ...patch };
  return withPlanTable(state, table, edits);
}

/** Remove every override for a template item, returning it to its default. */
export function resetPlanItem(state: LifeState, table: PlanTable, id: string): LifeState {
  const edits = { ...state.planEdit[table] };
  delete edits[id];
  return { ...withPlanTable(state, table, edits), ...dropMin(state, id) };
}

/** Mark a template item as deleted (still restorable). */
export function deletePlanItem(state: LifeState, table: PlanTable, id: string): LifeState {
  const edits = { ...state.planEdit[table] };
  edits[id] = { ...(edits[id] ?? {}), del: 1 };
  return { ...withPlanTable(state, table, edits), ...dropMin(state, id) };
}

/** Set or clear a custom minimum line for one item. */
export function setMin(state: LifeState, id: string, min: string): LifeState {
  const next = { ...state.min };
  const value = min.trim();
  if (!value || value === '—') {
    delete next[id];
  } else {
    next[id] = value;
  }
  return { ...state, min: next };
}

export function addTask(state: LifeState, task: Task): LifeState {
  return { ...state, tasks: [...state.tasks, task] };
}

export function updateTask(state: LifeState, id: string, patch: Partial<Task>): LifeState {
  return {
    ...state,
    tasks: state.tasks.map((task) => (task.id === id ? { ...task, ...patch } : task)),
  };
}

export function removeTask(state: LifeState, id: string): LifeState {
  // 打卡记录里还留着这个任务 id 的话，会一直存在浏览器里，顺手清干净；
  // 某天只剩这一条打卡时，整条记录一起删掉，不留空壳。
  let days = state.days;
  for (const [key, day] of Object.entries(state.days)) {
    if (!day.st?.[id]) continue;
    if (days === state.days) days = { ...days };
    const st = { ...day.st };
    delete st[id];
    const next: DayRecord = { ...day };
    if (Object.keys(st).length) next.st = st;
    else delete next.st;
    if (Object.keys(next).length) days[key] = next;
    else delete days[key];
  }

  return {
    ...state,
    tasks: state.tasks.filter((task) => task.id !== id),
    ...dropMin(state, id),
    days,
  };
}

export interface PlaceResult {
  state: LifeState;
  message: string;
}

/** Move a custom task into the first free slot on `d`. */
export function placeTask(state: LifeState, id: string, d: Date): PlaceResult {
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return { state, message: '没找到这条任务' };

  let duration = toMin(task.e) - toMin(task.s);
  if (duration < 15) duration = 15;

  // 已经排着的任务不能跟自己抢位置，否则每次点「排进今天」都会往后挪。
  const start = findFree(state, d, toMin(task.s), duration, id);
  if (start === null) {
    return { state, message: `今天没有连续 ${duration} 分钟的空白` };
  }

  const weekday = weekdayOf(d);
  const days: Weekday[] = task.days && task.days.length ? [...task.days] : [0, 1, 2, 3, 4, 5, 6];
  if (!days.includes(weekday)) days.push(weekday);

  const next = updateTask(state, id, {
    s: hm(start),
    e: hm(start + duration),
    on: true,
    days,
  });
  return { state: next, message: `已排到 ${hm(start)}–${hm(start + duration)}` };
}

export function addNote(
  state: LifeState,
  dayKey: DateKey,
  text: string,
  tag: string,
  clock: Clock,
): LifeState {
  const note: Note = {
    id: newId('n'),
    hm: clock,
    tag,
    text,
  };
  return {
    ...state,
    notes: { ...state.notes, [dayKey]: [...(state.notes[dayKey] ?? []), note] },
  };
}

/** 给某天某一块打卡；状态没变就原样返回，不触发多余的渲染与写盘。 */
export function markStatus(
  state: LifeState,
  dayKey: DateKey,
  id: string,
  status: TaskStatus,
): LifeState {
  const day = state.days[dayKey] ?? {};
  if (day.st?.[id] === status) return state;
  const st = { ...(day.st ?? {}), [id]: status };
  return { ...state, days: { ...state.days, [dayKey]: { ...day, st } } };
}

/** 批量把某天的几块记为完成（到点自动补勾用，一次写完只触发一次保存）。 */
export function markDone(state: LifeState, dayKey: DateKey, ids: string[]): LifeState {
  if (!ids.length) return state;
  const day = state.days[dayKey] ?? {};
  const st = { ...(day.st ?? {}) };
  for (const id of ids) st[id] = 'done';
  return { ...state, days: { ...state.days, [dayKey]: { ...day, st } } };
}

export function removeNote(state: LifeState, dayKey: DateKey, id: string): LifeState {
  const remaining = (state.notes[dayKey] ?? []).filter((note) => note.id !== id);
  const notes = { ...state.notes };
  if (remaining.length) {
    notes[dayKey] = remaining;
  } else {
    delete notes[dayKey];
  }
  return { ...state, notes };
}

export function setDiet(state: LifeState, weekday: number, diet: DietDay): LifeState {
  return { ...state, diet: { ...state.diet, [String(weekday)]: diet } };
}

export function resetDiet(state: LifeState, weekday: number): LifeState {
  const diet = { ...state.diet };
  delete diet[String(weekday)];
  return { ...state, diet };
}

export function addAnniversary(state: LifeState, anni: Anniversary): LifeState {
  return { ...state, anni: [...state.anni, anni] };
}

export function removeAnniversary(state: LifeState, id: string): LifeState {
  return { ...state, anni: state.anni.filter((a) => a.id !== id) };
}

export function addQuit(state: LifeState, name: string): LifeState {
  const habit: QuitHabit = {
    id: newId('q'),
    name,
    tip: ['', ''],
    abi: ['', ''],
    mot: ['', ''],
    best: null,
    log: {},
  };
  return { ...state, quit: [...state.quit, habit] };
}

export function removeQuit(state: LifeState, id: string): LifeState {
  return { ...state, quit: state.quit.filter((q) => q.id !== id) };
}

export function toggleQuitLog(state: LifeState, id: string, dayKey: DateKey): LifeState {
  return {
    ...state,
    quit: state.quit.map((q) => {
      if (q.id !== id) return q;
      const log = { ...q.log };
      if (log[dayKey]) {
        delete log[dayKey];
      } else {
        log[dayKey] = 1;
      }
      return { ...q, log };
    }),
  };
}

export function setQuitMethod(
  state: LifeState,
  id: string,
  group: QuitGroup,
  index: 0 | 1,
  value: string,
): LifeState {
  return {
    ...state,
    quit: state.quit.map((q) => {
      if (q.id !== id) return q;
      const list = [...q[group]] as [string, string];
      list[index] = value;
      return { ...q, [group]: list };
    }),
  };
}

export function pickQuitBest(
  state: LifeState,
  id: string,
  group: QuitGroup,
  index: 0 | 1,
): LifeState {
  return {
    ...state,
    quit: state.quit.map((q) => {
      if (q.id !== id) return q;
      const same = q.best && q.best.g === group && q.best.i === index;
      return { ...q, best: same ? null : { g: group, i: index } };
    }),
  };
}

// 状态改动都在这里，返回新对象，不改原状态。

import type {
  Anniversary,
  BodyProfile,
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
import { baseTable, findFree } from './plan';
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

/** 把改动套到模板块上。 */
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

/** 清掉这个块的所有改动。 */
export function resetPlanItem(state: LifeState, table: PlanTable, id: string): LifeState {
  const edits = { ...state.planEdit[table] };
  delete edits[id];
  return { ...withPlanTable(state, table, edits), ...dropMin(state, id) };
}

/**
 * 整张表恢复默认：一次清掉这张表的全部改动（含删掉的块），
 * 顺手把这期间给这些块设的自定义最低线一起收回。
 */
export function resetPlanTable(state: LifeState, table: PlanTable): LifeState {
  const edits = state.planEdit[table] ?? {};
  const editIds = Object.keys(edits);
  // 按模板 id 全量收回。
  const ids = new Set([...baseTable(table).map((item) => item.id), ...editIds]);
  const minHits = [...ids].filter((id) => id in state.min);
  if (!editIds.length && !minHits.length) return state;

  let min = state.min;
  for (const id of minHits) {
    if (min === state.min) min = { ...min };
    delete min[id];
  }
  return { ...state, min, planEdit: { ...state.planEdit, [table]: {} } };
}

/** 标成已删，还能还原。 */
export function deletePlanItem(state: LifeState, table: PlanTable, id: string): LifeState {
  const edits = { ...state.planEdit[table] };
  edits[id] = { ...(edits[id] ?? {}), del: 1 };
  return { ...withPlanTable(state, table, edits), ...dropMin(state, id) };
}

/** 设或清一块的最低线。 */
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
  // 顺手清掉打卡里的旧 id。
  // 空的记录一起删。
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

export interface TaskRemoval {
  task: Task;
  /** 原来的位置，撤销时按原位插回。 */
  index: number;
  /** 这条任务被清掉的打卡：日期 → 状态。 */
  statuses: Record<DateKey, TaskStatus>;
  min?: string;
}

/**
 * 删任务，同时把「删掉了什么」单独记下来。
 * 撤销时只把这些放回去，不会像整片回滚那样把之后勾的别的任务也抹掉。
 */
export function detachTask(
  state: LifeState,
  id: string,
): { state: LifeState; removed: TaskRemoval | null } {
  const index = state.tasks.findIndex((task) => task.id === id);
  if (index === -1) return { state, removed: null };

  const statuses: Record<DateKey, TaskStatus> = {};
  for (const [key, day] of Object.entries(state.days)) {
    const status = day.st?.[id];
    if (status !== undefined) statuses[key] = status;
  }

  return {
    state: removeTask(state, id),
    removed: { task: state.tasks[index], index, statuses, min: state.min[id] },
  };
}

/** 把 detachTask 拿掉的那条放回去；只补空缺，不覆盖这期间的新改动。 */
export function restoreTask(state: LifeState, removed: TaskRemoval): LifeState {
  const { task, index, statuses, min } = removed;
  if (state.tasks.some((item) => item.id === task.id)) return state;

  const tasks = [...state.tasks];
  tasks.splice(Math.min(Math.max(index, 0), tasks.length), 0, task);

  let days = state.days;
  for (const [key, status] of Object.entries(statuses)) {
    const day = (days[key] ?? {}) as DayRecord;
    if (day.st?.[task.id] !== undefined) continue;
    if (days === state.days) days = { ...days };
    days[key] = { ...day, st: { ...(day.st ?? {}), [task.id]: status } };
  }

  return {
    ...state,
    tasks,
    days,
    min: min ? { ...state.min, [task.id]: min } : state.min,
  };
}

export interface PlaceResult {
  state: LifeState;
  message: string;
}

/** 把这块排进当天的空档。 */
export function placeTask(state: LifeState, id: string, d: Date): PlaceResult {
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return { state, message: '没找到这条任务' };

  let duration = toMin(task.e) - toMin(task.s);
  if (duration < 15) duration = 15;

  // 排着的任务不跟自己抢位置。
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
  pic?: string,
  pics?: string[],
  mood?: string,
): LifeState {
  const allPics = [...new Set([...(pics ?? []), ...(pic ? [pic] : [])])].slice(0, 9);
  const cleanMood = mood?.trim().slice(0, 12) || undefined;
  const note: Note = {
    id: newId('n'),
    hm: clock,
    tag,
    text,
    ...(allPics[0] ? { pic: allPics[0] } : {}),
    ...(allPics.length ? { pics: allPics } : {}),
    ...(cleanMood ? { mood: cleanMood } : {}),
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
/** 到点自动记一笔：只写还没定状态的块，而且记成 auto，不算完成。 */
export function markAuto(state: LifeState, dayKey: DateKey, ids: string[]): LifeState {
  if (!ids.length) return state;
  const day = state.days[dayKey] ?? {};
  const st = { ...(day.st ?? {}) };
  let changed = false;
  for (const id of ids) {
    if (st[id] !== undefined) continue;
    st[id] = 'auto';
    changed = true;
  }
  if (!changed) return state;
  return { ...state, days: { ...state.days, [dayKey]: { ...day, st } } };
}

/** 批量把某天的几块记成同一状态（确认全部自动卡 / 全部改跳过用）。 */
export function markMany(
  state: LifeState,
  dayKey: DateKey,
  ids: string[],
  status: TaskStatus,
): LifeState {
  if (!ids.length) return state;
  const day = state.days[dayKey] ?? {};
  const st = { ...(day.st ?? {}) };
  let changed = false;
  for (const id of ids) {
    if (st[id] === status) continue;
    st[id] = status;
    changed = true;
  }
  if (!changed) return state;
  return { ...state, days: { ...state.days, [dayKey]: { ...day, st } } };
}

/**
 * 批量出口的「撤销」：只把这些块里仍然停在当初那个状态的退回 `auto`，
 * 期间被手动改过（或在别处已经定稿）的不覆盖。没有可回退的就把原对象还回去。
 */
export function undoBulkMark(
  state: LifeState,
  dayKey: DateKey,
  ids: string[],
  status: TaskStatus,
): LifeState {
  let next = state;
  for (const id of ids) {
    if (next.days[dayKey]?.st?.[id] !== status) continue;
    next = markStatus(next, dayKey, id, 'auto');
  }
  return next;
}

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

/** 改一条已有记录的文字、标签和时间；文字仍是必填，空白内容不写进去。 */
export function updateNote(
  state: LifeState,
  dayKey: DateKey,
  id: string,
  text: string,
  tag?: string,
  hmValue?: string,
  extra?: { mood?: string; pics?: string[] },
): LifeState {
  const value = text.trim();
  if (!value) return state;
  const nextHm = hmValue && /^[0-2]\d:[0-5]\d$/.test(hmValue) ? hmValue : undefined;
  const pics = extra?.pics
    ? [...new Set(extra.pics)].slice(0, 9)
    : undefined;
  const mood = extra?.mood !== undefined ? extra.mood.trim().slice(0, 12) || undefined : undefined;
  return {
    ...state,
    notes: {
      ...state.notes,
      [dayKey]: (state.notes[dayKey] ?? []).map((note) => {
        if (note.id !== id) return note;
        const next: Note = {
          ...note,
          text: value,
          ...(tag === undefined ? {} : { tag: tag.trim() }),
          ...(nextHm ? { hm: nextHm } : {}),
        };
        if (extra?.pics !== undefined) {
          if (pics && pics.length) {
            next.pic = pics[0];
            next.pics = pics;
          } else {
            delete next.pic;
            delete next.pics;
          }
        }
        if (extra?.mood !== undefined) {
          if (mood) next.mood = mood;
          else delete next.mood;
        }
        return next;
      }),
    },
  };
}

/** 把误删的记录放回原来的位置（撤销删除用）。 */
export function restoreNote(
  state: LifeState,
  dayKey: DateKey,
  note: Note,
  index: number,
): LifeState {
  const list = [...(state.notes[dayKey] ?? [])];
  const at = Math.max(0, Math.min(index, list.length));
  list.splice(at, 0, note);
  return { ...state, notes: { ...state.notes, [dayKey]: list } };
}

export function setDiet(state: LifeState, weekday: number, diet: DietDay): LifeState {
  return { ...state, diet: { ...state.diet, [String(weekday)]: diet } };
}

/** 身体数据整份替换；传 null 就是清掉，回到定性建议。 */
export function setBody(state: LifeState, body: BodyProfile | null): LifeState {
  if (!body) {
    if (!state.body) return state;
    const next = { ...state };
    delete next.body;
    return next;
  }
  return { ...state, body };
}

/** 记一次体重；同一个日子重复记以最后一次为准。 */
export function logWeight(state: LifeState, dayKey: DateKey, kg: number): LifeState {
  const value = Math.round(kg * 10) / 10;
  if (!Number.isFinite(value) || value < 25 || value > 250) return state;
  return { ...state, weigh: { ...(state.weigh ?? {}), [dayKey]: value } };
}

/** 给某一餐加一张图（最多 3 张）。 */
export function addPhotoRef(state: LifeState, slot: string, id: string): LifeState {
  const list = state.photo?.[slot] ?? [];
  if (list.includes(id) || list.length >= 3) return state;
  return { ...state, photo: { ...(state.photo ?? {}), [slot]: [...list, id] } };
}

/** 从某一餐拿掉一张图；空了就把这一格删掉。 */
export function removePhotoRef(state: LifeState, slot: string, id: string): LifeState {
  const list = (state.photo?.[slot] ?? []).filter((x) => x !== id);
  const photo = { ...(state.photo ?? {}) };
  if (list.length) photo[slot] = list;
  else delete photo[slot];
  return { ...state, photo };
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

/** 把删掉的习惯原样放回去（撤销删除用，id 和已守的天数都保留）。 */
export function restoreQuit(state: LifeState, habit: QuitHabit): LifeState {
  if (state.quit.some((q) => q.id === habit.id)) return state;
  return { ...state, quit: [...state.quit, habit] };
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

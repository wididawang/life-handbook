// Validation + migration for persisted data.
//
// Old backups are untrusted input: a user can paste arbitrary JSON, and a
// previous version may have written fields we no longer use. `normalizeState`
// never throws. It coerces whatever it can, drops what it cannot understand,
// and reports what it repaired so the UI can warn the user.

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
  TaskKind,
  TaskStatus,
  Weekday,
} from './types';

type Obj = Record<string, unknown>;

const TASK_KINDS: TaskKind[] = ['core', 'flex', 'hard', 'soft'];
const TASK_STATUSES: TaskStatus[] = ['done', 'min', 'skip'];
const QUIT_GROUPS: QuitGroup[] = ['tip', 'abi', 'mot'];

export const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const asStr = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : fallback;

const asBool = (v: unknown, fallback = false): boolean =>
  typeof v === 'boolean' ? v : fallback;

const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const asClock = (v: unknown, fallback: Clock): Clock =>
  typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v) ? v : fallback;

const asKind = (v: unknown, fallback: TaskKind = 'flex'): TaskKind =>
  TASK_KINDS.includes(v as TaskKind) ? (v as TaskKind) : fallback;

const asWeekday = (v: unknown): Weekday | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? (n as Weekday) : null;
};

const asStringRecord = (v: unknown): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!isObj(v)) return out;
  for (const [k, val] of Object.entries(v)) {
    if (typeof val === 'string') out[k] = val;
  }
  return out;
};

function normalizeDays(raw: unknown): Record<DateKey, DayRecord> {
  const out: Record<DateKey, DayRecord> = {};
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!isObj(value)) continue;
    const st: Record<string, TaskStatus> = {};
    if (isObj(value.st)) {
      for (const [id, s] of Object.entries(value.st)) {
        if (TASK_STATUSES.includes(s as TaskStatus)) st[id] = s as TaskStatus;
      }
    }
    const day: DayRecord = {};
    if (Object.keys(st).length) day.st = st;
    const nt = asStringRecord(value.nt);
    if (Object.keys(nt).length) day.nt = nt;
    if (value.freeze === 1 || value.freeze === 0) day.freeze = value.freeze;
    if (Object.keys(day).length) out[key] = day;
  }
  return out;
}

function normalizePlanEdit(raw: unknown): Record<string, PlanEdit> {
  const out: Record<string, PlanEdit> = {};
  if (!isObj(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    if (!isObj(value)) continue;
    const edit: PlanEdit = {};
    if (value.del === 1) edit.del = 1;
    if (typeof value.s === 'string') edit.s = asClock(value.s, '00:00');
    if (typeof value.e === 'string') edit.e = asClock(value.e, '00:00');
    if (typeof value.t === 'string') edit.t = value.t;
    if (value.k !== undefined) edit.k = asKind(value.k);
    if (typeof value.m === 'string') edit.m = value.m;
    out[id] = edit;
  }
  return out;
}

function normalizePlanEditTable(raw: unknown): Record<PlanTable, Record<string, PlanEdit>> {
  const o = isObj(raw) ? raw : {};
  return {
    wk: normalizePlanEdit(o.wk),
    rest: normalizePlanEdit(o.rest),
  };
}

function normalizeDiet(raw: unknown): Record<string, DietDay> {
  const out: Record<string, DietDay> = {};
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!isObj(value)) continue;
    out[key] = {
      b: asStr(value.b),
      l: asStr(value.l),
      d: asStr(value.d),
      s: asStr(value.s),
    };
  }
  return out;
}

function normalizeTask(raw: unknown): Task | null {
  if (!isObj(raw)) return null;
  const id = asStr(raw.id);
  const t = asStr(raw.t);
  if (!id || !t) return null;
  const task: Task = {
    id,
    t,
    s: asClock(raw.s, '00:00'),
    e: asClock(raw.e, '00:00'),
  };
  if (raw.k !== undefined) task.k = asKind(raw.k);
  if (typeof raw.m === 'string') task.m = raw.m;
  if (typeof raw.min === 'string') task.min = raw.min;
  if (Array.isArray(raw.days)) {
    const days = raw.days.map(asWeekday).filter((d): d is Weekday => d !== null);
    if (days.length) task.days = days;
  }
  if (typeof raw.on === 'boolean') task.on = raw.on;
  return task;
}

function normalizeNotes(raw: unknown): Record<DateKey, Note[]> {
  const out: Record<DateKey, Note[]> = {};
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    const notes = asArr(value).map((n): Note | null => {
      if (!isObj(n)) return null;
      const id = asStr(n.id);
      const text = asStr(n.text);
      if (!id || !text) return null;
      return { id, hm: asStr(n.hm), tag: asStr(n.tag), text };
    }).filter((n): n is Note => n !== null);
    if (notes.length) out[key] = notes;
  }
  return out;
}

function normalizeAnniversary(raw: unknown): Anniversary | null {
  if (!isObj(raw)) return null;
  const id = asStr(raw.id);
  const title = asStr(raw.title);
  const date = asStr(raw.date);
  if (!id || !title || !date) return null;
  return {
    id,
    title,
    date,
    repeat: asBool(raw.repeat),
    note: asStr(raw.note),
  };
}

const asPair = (v: unknown): [string, string] => {
  const arr = asArr(v);
  return [asStr(arr[0]), asStr(arr[1])];
};

function normalizeQuit(raw: unknown): QuitHabit | null {
  if (!isObj(raw)) return null;
  const id = asStr(raw.id);
  const name = asStr(raw.name);
  if (!id || !name) return null;
  let best: QuitHabit['best'] = null;
  if (isObj(raw.best) && QUIT_GROUPS.includes(raw.best.g as QuitGroup)) {
    const i = Number(raw.best.i);
    if (i === 0 || i === 1) best = { g: raw.best.g as QuitGroup, i };
  }
  const log: Record<DateKey, 1> = {};
  if (isObj(raw.log)) {
    for (const [key, value] of Object.entries(raw.log)) {
      if (value === 1 || value === true) log[key] = 1;
    }
  }
  return {
    id,
    name,
    tip: asPair(raw.tip),
    abi: asPair(raw.abi),
    mot: asPair(raw.mot),
    best,
    log,
  };
}

export interface NormalizeResult {
  state: LifeState;
  warnings: string[];
}

/** Coerce any stored/imported value into a valid `LifeState`. Never throws. */
export function normalizeState(raw: unknown): NormalizeResult {
  const warnings: string[] = [];
  let source: Obj = {};
  if (isObj(raw)) {
    source = raw;
  } else if (raw !== null && raw !== undefined) {
    warnings.push('数据格式不对，已从空数据开始。');
  }

  const tasks = asArr(source.tasks)
    .map(normalizeTask)
    .filter((t): t is Task => t !== null);

  const notes = normalizeNotes(source.notes);
  const anni = asArr(source.anni)
    .map(normalizeAnniversary)
    .filter((a): a is Anniversary => a !== null);
  const quit = asArr(source.quit)
    .map(normalizeQuit)
    .filter((q): q is QuitHabit => q !== null);

  const state: LifeState = {
    days: normalizeDays(source.days),
    min: asStringRecord(source.min),
    diet: normalizeDiet(source.diet),
    planEdit: normalizePlanEditTable(source.planEdit),
    tasks,
    notes,
    anni,
    quit,
  };

  if (isObj(source.days) && Object.keys(source.days).length !== Object.keys(state.days).length) {
    warnings.push('有部分打卡记录格式不对，已跳过。');
  }
  if (asArr(source.tasks).length !== tasks.length) {
    warnings.push('有部分任务格式不对，已跳过。');
  }
  if (asArr(source.anni).length !== anni.length) {
    warnings.push('有部分纪念日格式不对，已跳过。');
  }
  if (asArr(source.quit).length !== quit.length) {
    warnings.push('有部分习惯记录格式不对，已跳过。');
  }

  return { state, warnings };
}

export function emptyState(): LifeState {
  return normalizeState({}).state;
}

/** True when the state has any user data worth protecting. */
export function hasUserData(state: LifeState): boolean {
  return (
    Object.keys(state.days).length > 0 ||
    state.tasks.length > 0 ||
    Object.keys(state.notes).length > 0 ||
    state.anni.length > 0 ||
    state.quit.length > 0
  );
}


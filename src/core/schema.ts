// Validation + migration for persisted data.
//
// Old backups are untrusted input: a user can paste arbitrary JSON, and a
// previous version may have written fields we no longer use. `normalizeState`
// never throws. It coerces whatever it can, drops what it cannot understand,
// and reports what it repaired so the UI can warn the user.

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
  TaskKind,
  TaskStatus,
  Weekday,
} from './types';

type Obj = Record<string, unknown>;

const TASK_KINDS: TaskKind[] = ['core', 'flex', 'hard', 'soft'];
const TASK_STATUSES: TaskStatus[] = ['done', 'min', 'skip', 'auto'];
const QUIT_GROUPS: QuitGroup[] = ['tip', 'abi', 'mot'];

export const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const asStr = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : fallback;

const asBool = (v: unknown, fallback = false): boolean =>
  typeof v === 'boolean' ? v : fallback;

const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** `HH:mm`，顺带把「9:00」补成「09:00」；看不懂或越界就返回 null，交给调用方决定兜底。 */
const asClock = (v: unknown): Clock | null => {
  if (typeof v !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return `${h < 10 ? `0${h}` : h}:${m[2]}`;
};

/** 只认真实存在的 `YYYY-MM-DD`，避免把「明天」「2026-13-45」写进日期计算。 */
const asDateKey = (v: unknown): DateKey | null => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? v : null;
};

const asKind = (v: unknown, fallback: TaskKind = 'flex'): TaskKind =>
  TASK_KINDS.includes(v as TaskKind) ? (v as TaskKind) : fallback;

const asWeekday = (v: unknown): Weekday | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? (n as Weekday) : null;
};

/** 提醒开关只认 0 / 1；别的值当作没设，交给默认规则。 */
const asRemind = (v: unknown): 0 | 1 | undefined => (v === 1 ? 1 : v === 0 ? 0 : undefined);

const asStringRecord = (v: unknown): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!isObj(v)) return out;
  for (const [k, val] of Object.entries(v)) {
    if (typeof val === 'string') out[k] = val;
  }
  return out;
};

function normalizeDays(raw: unknown): { days: Record<DateKey, DayRecord>; dropped: number } {
  const out: Record<DateKey, DayRecord> = {};
  let dropped = 0;
  if (!isObj(raw)) return { days: out, dropped };
  for (const [key, value] of Object.entries(raw)) {
    if (!isObj(value) || !asDateKey(key)) {
      dropped += 1;
      continue;
    }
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
    // 空的 `{}` 不算坏数据：删任务时可能留下空壳，清洗掉就好，不必吓用户一跳。
  }
  return { days: out, dropped };
}

function normalizePlanEdit(raw: unknown): Record<string, PlanEdit> {
  const out: Record<string, PlanEdit> = {};
  if (!isObj(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    if (!isObj(value)) continue;
    const edit: PlanEdit = {};
    if (value.del === 1) edit.del = 1;
    if (typeof value.s === 'string') {
      const clock = asClock(value.s);
      if (clock) edit.s = clock;
    }
    if (typeof value.e === 'string') {
      const clock = asClock(value.e);
      if (clock) edit.e = clock;
    }
    if (typeof value.t === 'string') edit.t = value.t;
    if (value.k !== undefined) edit.k = asKind(value.k);
    if (typeof value.m === 'string') edit.m = value.m;
    const remind = asRemind(value.remind);
    if (remind !== undefined) edit.remind = remind;
    if (Array.isArray(value.only)) {
      const days = [...new Set(value.only.map(asWeekday).filter((d): d is Weekday => d !== null))];
      if (days.length) edit.only = days;
    }
    if (Object.keys(edit).length) out[id] = edit;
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
    // 只认 0-6 这七个星期键，别的键写进去也永远不会被读到，只会让存储越存越大。
    if (!/^[0-6]$/.test(key) || !isObj(value)) continue;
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
    s: asClock(raw.s) ?? '00:00',
    e: asClock(raw.e) ?? '00:00',
  };
  if (raw.k !== undefined) task.k = asKind(raw.k);
  if (typeof raw.m === 'string') task.m = raw.m;
  if (typeof raw.min === 'string') task.min = raw.min;
  if (Array.isArray(raw.days)) {
    const days = [
      ...new Set(raw.days.map(asWeekday).filter((d): d is Weekday => d !== null)),
    ];
    if (days.length) task.days = days;
  }
  if (typeof raw.on === 'boolean') task.on = raw.on;
  const remind = asRemind(raw.remind);
  if (remind !== undefined) task.remind = remind;
  return task;
}

function normalizeNotes(raw: unknown): Record<DateKey, Note[]> {
  const out: Record<DateKey, Note[]> = {};
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!asDateKey(key)) continue;
    const notes = asArr(value).map((n): Note | null => {
      if (!isObj(n)) return null;
      const id = asStr(n.id);
      const text = asStr(n.text);
      if (!id || !text) return null;
      return { id, hm: asClock(n.hm) ?? '', tag: asStr(n.tag), text };
    }).filter((n): n is Note => n !== null);
    if (notes.length) out[key] = notes;
  }
  return out;
}

function normalizeAnniversary(raw: unknown): Anniversary | null {
  if (!isObj(raw)) return null;
  const id = asStr(raw.id);
  const title = asStr(raw.title);
  const date = asDateKey(raw.date);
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
      if (!asDateKey(key)) continue;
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

const asNum = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/** 身体数据：缺一项就整体作废，宁可回到定性建议，也不要拿半套数据算配额。 */
function normalizeBody(raw: unknown): BodyProfile | null {
  if (!isObj(raw)) return null;
  const sex = raw.sex === 'm' || raw.sex === 'f' ? raw.sex : null;
  if (!sex) return null;
  const age = asNum(raw.age, 12, 90);
  const h = asNum(raw.h, 120, 230);
  const w = asNum(raw.w, 25, 250);
  const tw = asNum(raw.tw, 25, 250);
  if (age === null || h === null || w === null || tw === null) return null;
  const act = asNum(raw.act, 1, 4);
  return {
    sex,
    age: Math.round(age),
    h: Math.round(h * 10) / 10,
    w: Math.round(w * 10) / 10,
    tw: Math.round(tw * 10) / 10,
    act: (act ? Math.round(act) : 2) as 1 | 2 | 3 | 4,
  };
}

function normalizeWeigh(raw: unknown): Record<DateKey, number> {
  const out: Record<DateKey, number> = {};
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!asDateKey(key)) continue;
    const kg = asNum(value, 25, 250);
    if (kg !== null) out[key] = Math.round(kg * 10) / 10;
  }
  return out;
}

/** 图片引用：只存 id，真图在原生目录或 IndexedDB 里，备份 JSON 不会因此变大。 */
function normalizePhoto(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!/^[0-9]+-[0-9]+$|^n:[a-zA-Z0-9_-]+$/.test(key)) continue;
    const ids = asArr(value)
      .filter((id): id is string => typeof id === 'string' && /^p[a-zA-Z0-9_-]{4,40}$/.test(id))
      .slice(0, 4);
    if (ids.length) out[key] = ids;
  }
  return out;
}

function normalizeRestDays(raw: unknown): Weekday[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const days = [...new Set(raw.map(asWeekday).filter((d): d is Weekday => d !== null))];
  return days.length ? days : undefined;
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

  const days = normalizeDays(source.days);
  const state: LifeState = {
    days: days.days,
    min: asStringRecord(source.min),
    diet: normalizeDiet(source.diet),
    planEdit: normalizePlanEditTable(source.planEdit),
    tasks,
    notes,
    anni,
    quit,
  };

  const restDays = normalizeRestDays(source.restDays);
  if (restDays) state.restDays = restDays;
  const body = normalizeBody(source.body);
  if (body) state.body = body;
  const weigh = normalizeWeigh(source.weigh);
  if (Object.keys(weigh).length) state.weigh = weigh;
  const photo = normalizePhoto(source.photo);
  if (Object.keys(photo).length) state.photo = photo;

  if (days.dropped > 0) {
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


// 读进来的数据一律当不可信：能修的修，修不了的丢掉，不抛错。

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
const STATE_KEYS = ['days', 'min', 'diet', 'planEdit', 'tasks', 'notes', 'anni', 'quit'] as const;
const PHOTO_ID_RE = /^p[a-zA-Z0-9_-]{4,40}$/;

export const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const isValidPhotoId = (id: unknown): id is string =>
  typeof id === 'string' && PHOTO_ID_RE.test(id);

const asStr = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);

const asBool = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback);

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
export function isValidDateKey(v: unknown): v is DateKey {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

const asDateKey = (v: unknown): DateKey | null => (isValidDateKey(v) ? v : null);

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

/** 清洗过程中发现的问题计数，用来在导入/恢复时给具体提示。 */
export interface NormalizeStats {
  badStatuses: number;
  badTaskTimes: number;
  badNotes: number;
  badPlanEdits: number;
  badPhotoIds: number;
  badDiet: number;
  badBody: number;
}

export interface NormalizeResult {
  state: LifeState;
  warnings: string[];
  stats: NormalizeStats;
}

const emptyStats = (): NormalizeStats => ({
  badStatuses: 0,
  badTaskTimes: 0,
  badNotes: 0,
  badPlanEdits: 0,
  badPhotoIds: 0,
  badDiet: 0,
  badBody: 0,
});

function normalizeDays(
  raw: unknown,
  stats: NormalizeStats,
): { days: Record<DateKey, DayRecord>; dropped: number } {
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
        else stats.badStatuses += 1;
      }
    }
    const day: DayRecord = {};
    if (Object.keys(st).length) day.st = st;
    const nt = asStringRecord(value.nt);
    if (Object.keys(nt).length) day.nt = nt;
    if (value.freeze === 1 || value.freeze === 0) day.freeze = value.freeze;
    if (Object.keys(day).length) out[key] = day;
    // 空的 {} 不算坏数据。
  }
  return { days: out, dropped };
}

function normalizePlanEdit(raw: unknown, stats: NormalizeStats): Record<string, PlanEdit> {
  const out: Record<string, PlanEdit> = {};
  if (!isObj(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    if (!isObj(value)) {
      stats.badPlanEdits += 1;
      continue;
    }
    const edit: PlanEdit = {};
    if (value.del === 1) edit.del = 1;
    if (typeof value.s === 'string') {
      const clock = asClock(value.s);
      if (clock) edit.s = clock;
      else stats.badPlanEdits += 1;
    }
    if (typeof value.e === 'string') {
      const clock = asClock(value.e);
      if (clock) edit.e = clock;
      else stats.badPlanEdits += 1;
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

function normalizePlanEditTable(
  raw: unknown,
  stats: NormalizeStats,
): Record<PlanTable, Record<string, PlanEdit>> {
  const o = isObj(raw) ? raw : {};
  return {
    wk: normalizePlanEdit(o.wk, stats),
    rest: normalizePlanEdit(o.rest, stats),
  };
}

function normalizeDiet(raw: unknown, stats: NormalizeStats): Record<string, DietDay> {
  const out: Record<string, DietDay> = {};
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    // 只认 0-6 这七个键。
    if (!/^[0-6]$/.test(key) || !isObj(value)) {
      stats.badDiet += 1;
      continue;
    }
    out[key] = {
      b: asStr(value.b),
      l: asStr(value.l),
      d: asStr(value.d),
      s: asStr(value.s),
    };
  }
  return out;
}

function normalizeTask(raw: unknown, stats: NormalizeStats): Task | null {
  if (!isObj(raw)) return null;
  const id = asStr(raw.id);
  const t = asStr(raw.t);
  if (!id || !t) return null;
  // 时间不合法就丢掉这条任务，不再悄悄当成 00:00。
  const s = asClock(raw.s);
  const e = asClock(raw.e);
  if (!s || !e) {
    stats.badTaskTimes += 1;
    return null;
  }
  const task: Task = { id, t, s, e };
  if (raw.k !== undefined) task.k = asKind(raw.k);
  if (typeof raw.m === 'string') task.m = raw.m;
  if (typeof raw.min === 'string') task.min = raw.min;
  if (Array.isArray(raw.days)) {
    const days = [...new Set(raw.days.map(asWeekday).filter((d): d is Weekday => d !== null))];
    if (days.length) task.days = days;
  }
  if (typeof raw.on === 'boolean') task.on = raw.on;
  const remind = asRemind(raw.remind);
  if (remind !== undefined) task.remind = remind;
  return task;
}

function normalizeNotes(raw: unknown, stats: NormalizeStats): Record<DateKey, Note[]> {
  const out: Record<DateKey, Note[]> = {};
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!asDateKey(key)) continue;
    if (!Array.isArray(value)) {
      stats.badNotes += 1;
      continue;
    }
    const notes = value
      .map((n): Note | null => {
        if (!isObj(n)) {
          stats.badNotes += 1;
          return null;
        }
        const id = asStr(n.id);
        const text = asStr(n.text);
        if (!id || !text) {
          stats.badNotes += 1;
          return null;
        }
        const pic = asStr(n.pic);
        if (pic && !isValidPhotoId(pic)) stats.badPhotoIds += 1;
        const rawPics = Array.isArray(n.pics) ? n.pics : [];
        const pics: string[] = [];
        for (const item of rawPics) {
          const id = asStr(item);
          if (!id) continue;
          if (!isValidPhotoId(id)) {
            stats.badPhotoIds += 1;
            continue;
          }
          if (!pics.includes(id)) pics.push(id);
        }
        if (pic && isValidPhotoId(pic) && !pics.includes(pic)) pics.unshift(pic);
        const mood = asStr(n.mood).slice(0, 12);
        return {
          id,
          hm: asClock(n.hm) ?? '',
          tag: asStr(n.tag),
          text,
          ...(pic && isValidPhotoId(pic) ? { pic } : {}),
          ...(pics.length ? { pics: pics.slice(0, 9) } : {}),
          ...(mood ? { mood } : {}),
        };
      })
      .filter((n): n is Note => n !== null);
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
function normalizePhoto(raw: unknown, stats: NormalizeStats): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!isObj(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!/^[0-9]+-[0-9]+$|^n:[a-zA-Z0-9_-]+$/.test(key)) {
      stats.badPhotoIds += 1;
      continue;
    }
    const ids = asArr(value)
      .filter((id): id is string => {
        if (isValidPhotoId(id)) return true;
        stats.badPhotoIds += 1;
        return false;
      })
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

/** 按 id 去重（保留第一条）；非对象/无 id 的原样交给后续校验。 */
function dedupeByIdRaw(items: unknown[], label: string, warnings: string[]): unknown[] {
  const seen = new Set<string>();
  const out: unknown[] = [];
  let dup = 0;
  for (const item of items) {
    const id = isObj(item) && typeof item.id === 'string' && item.id ? item.id : null;
    if (id !== null) {
      if (seen.has(id)) {
        dup += 1;
        continue;
      }
      seen.add(id);
    }
    out.push(item);
  }
  if (dup > 0) warnings.push(`有 ${dup} 条${label} id 重复，已保留第一条。`);
  return out;
}

/** 记录按 id 去重（按天一组），同上。 */
function dedupeNotesRaw(notes: unknown, warnings: string[]): unknown {
  if (!isObj(notes)) return notes;
  const out: Record<string, unknown> = {};
  let dup = 0;
  for (const [day, list] of Object.entries(notes)) {
    if (!Array.isArray(list)) {
      out[day] = list;
      continue;
    }
    const seen = new Set<string>();
    const kept: unknown[] = [];
    for (const item of list) {
      const id = isObj(item) && typeof item.id === 'string' && item.id ? item.id : null;
      if (id !== null) {
        if (seen.has(id)) {
          dup += 1;
          continue;
        }
        seen.add(id);
      }
      kept.push(item);
    }
    out[day] = kept;
  }
  if (dup > 0) warnings.push(`有 ${dup} 条记录 id 重复，已保留第一条。`);
  return out;
}

/** 把任意数据洗成合法状态，不抛错。 */
export function normalizeState(raw: unknown): NormalizeResult {
  const warnings: string[] = [];
  const stats = emptyStats();
  let source: Obj = {};
  if (isObj(raw)) {
    source = raw;
  } else if (raw !== null && raw !== undefined) {
    warnings.push('数据格式不对，已从空数据开始。');
  }

  const taskInput = dedupeByIdRaw(asArr(source.tasks), '任务', warnings);
  const tasks = asArr(taskInput)
    .map((item) => normalizeTask(item, stats))
    .filter((t): t is Task => t !== null);

  const notes = normalizeNotes(dedupeNotesRaw(source.notes, warnings), stats);
  const anniInput = dedupeByIdRaw(asArr(source.anni), '纪念日', warnings);
  const anni = asArr(anniInput)
    .map(normalizeAnniversary)
    .filter((a): a is Anniversary => a !== null);
  const quitInput = dedupeByIdRaw(asArr(source.quit), '习惯', warnings);
  const quit = asArr(quitInput)
    .map(normalizeQuit)
    .filter((q): q is QuitHabit => q !== null);

  const days = normalizeDays(source.days, stats);
  const state: LifeState = {
    days: days.days,
    min: asStringRecord(source.min),
    diet: normalizeDiet(source.diet, stats),
    planEdit: normalizePlanEditTable(source.planEdit, stats),
    tasks,
    notes,
    anni,
    quit,
  };

  const restDays = normalizeRestDays(source.restDays);
  if (restDays) state.restDays = restDays;
  const body = normalizeBody(source.body);
  if (body) state.body = body;
  else if (source.body !== undefined && source.body !== null) stats.badBody = 1;
  const weigh = normalizeWeigh(source.weigh);
  if (Object.keys(weigh).length) state.weigh = weigh;
  const photo = normalizePhoto(source.photo, stats);
  if (Object.keys(photo).length) state.photo = photo;

  const invertedTasks = tasks.filter((t) => t.s >= t.e).length;
  if (invertedTasks > 0) {
    warnings.push(
      `有 ${invertedTasks} 块任务开始时间不早于结束时间（含 0 时长），排程/打卡可能异常。`,
    );
  }
  const invertedEdits = Object.values(state.planEdit)
    .flatMap((table) => Object.entries(table).map(([, edit]) => edit))
    .filter((edit) => !!edit.s && !!edit.e && edit.s >= edit.e).length;
  if (invertedEdits > 0) {
    warnings.push(`有 ${invertedEdits} 处计划修改开始时间不早于结束时间。`);
  }

  const badTasks = taskInput.length - tasks.length;
  if (stats.badTaskTimes > 0) {
    warnings.push(`有 ${stats.badTaskTimes} 条任务的时间格式不对，已跳过。`);
  }
  if (badTasks - stats.badTaskTimes > 0) {
    warnings.push(`有 ${badTasks - stats.badTaskTimes} 条任务格式不对，已跳过。`);
  }
  if (days.dropped > 0) {
    warnings.push(`有 ${days.dropped} 条打卡记录格式不对，已跳过。`);
  }
  if (stats.badStatuses > 0) {
    warnings.push(`有 ${stats.badStatuses} 个打卡状态无法识别，已去掉。`);
  }
  if (stats.badNotes > 0) {
    warnings.push(`有 ${stats.badNotes} 条记录格式不对，已跳过。`);
  }
  if (stats.badPlanEdits > 0) {
    warnings.push(`有 ${stats.badPlanEdits} 处计划修改的时间格式不对，已忽略。`);
  }
  if (stats.badPhotoIds > 0) {
    warnings.push(`有 ${stats.badPhotoIds} 个照片编号格式不对，已忽略。`);
  }
  if (stats.badDiet > 0) {
    warnings.push(`有 ${stats.badDiet} 条饮食记录格式不对，已跳过。`);
  }
  if (stats.badBody > 0) {
    warnings.push('身体数据不完整或超出范围，已忽略。');
  }
  if (anniInput.length !== anni.length) {
    warnings.push('有部分纪念日格式不对，已跳过。');
  }
  if (quitInput.length !== quit.length) {
    warnings.push('有部分习惯记录格式不对，已跳过。');
  }

  return { state, warnings, stats };
}

/** 解析存下来的整份状态；不是对象或没有任何手帐字段就算坏数据。 */
export function parseStateText(
  raw: string,
): { ok: true; state: LifeState; warnings: string[] } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: '内容不是合法的 JSON' };
  }
  if (!isObj(parsed)) return { ok: false, error: '数据不是对象' };
  if (!STATE_KEYS.some((key) => key in parsed)) return { ok: false, error: '内容里没有手帐字段' };
  // 核心三块必须存在且类型正确，避免把半截或错类型的 JSON 当成有效数据。
  if (!isObj(parsed.days) || !Array.isArray(parsed.tasks) || !isObj(parsed.notes)) {
    return { ok: false, error: '核心字段缺失或类型不对' };
  }
  const { state, warnings } = normalizeState(parsed);
  return { ok: true, state, warnings };
}

export function emptyState(): LifeState {
  return normalizeState({}).state;
}

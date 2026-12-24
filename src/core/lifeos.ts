// 生活 OS 的独立数据：任务收件箱、日历、目标、项目、习惯、生活日志、复盘与界面布局。
// 和 lc_life_v1 分开存；关掉模块或回退版本都不影响原来的打卡、时间表、饮食和记录。
import { newId } from './ids';
import { isValidDateKey } from './schema';
import { addDays, keyOf, parseKey } from './time';
import type { DateKey, Weekday } from './types';

export const LIFEOS_KEY = 'lc_lifeos_v1';
export const LIFEOS_VERSION = 1;

export type OptionalModuleId =
  'diet' | 'exercise' | 'sleep' | 'mood' | 'spend' | 'study' | 'focus' | 'projects';
export const OPTIONAL_MODULES: {
  id: OptionalModuleId;
  title: string;
  desc: string;
  privacy?: boolean;
}[] = [
  { id: 'diet', title: '饮食与健康', desc: '一周餐食安排、身体数据、每餐照片和营养建议。' },
  { id: 'mood', title: '心情与精力', desc: '每天 10 秒记一下状态，不做评判。', privacy: true },
  { id: 'sleep', title: '睡眠', desc: '记录入睡时长和睡后感受。', privacy: true },
  { id: 'exercise', title: '运动', desc: '走路、跑步、力量训练都算。' },
  { id: 'study', title: '学习与阅读', desc: '记学习时长、阅读页数。' },
  { id: 'spend', title: '消费记录', desc: '只记想起来的几笔，不做完整账本。', privacy: true },
  { id: 'focus', title: '专注计时', desc: '25 分钟起步，结束后留下一段记录。' },
  { id: 'projects', title: '项目管理', desc: '把多步任务放进项目里推进。' },
];

export type TaskStatusOs = 'inbox' | 'planned' | 'done';
export type OsPriority = 'high' | 'normal' | 'low';
export type RepeatRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface OsTask {
  id: string;
  title: string;
  notes?: string;
  status: TaskStatusOs;
  priority: OsPriority;
  dueDate?: DateKey;
  scheduledDate?: DateKey;
  start?: string;
  end?: string;
  estimateMin?: number;
  projectId?: string;
  goalId?: string;
  repeat?: RepeatRule;
  createdAt: number;
  updatedAt: number;
}

export interface OsEvent {
  id: string;
  title: string;
  date: DateKey;
  start?: string;
  end?: string;
  allDay?: boolean;
  note?: string;
  createdAt: number;
}

export interface OsMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface OsGoal {
  id: string;
  title: string;
  why?: string;
  status: 'active' | 'paused' | 'done';
  startDate: DateKey;
  targetDate?: DateKey;
  milestones: OsMilestone[];
  createdAt: number;
  updatedAt: number;
}

export interface OsProject {
  id: string;
  title: string;
  description?: string;
  status: 'active' | 'paused' | 'done';
  dueDate?: DateKey;
  goalId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface OsHabit {
  id: string;
  title: string;
  kind: 'build' | 'reduce';
  freq: 'daily' | 'weekly';
  target: number;
  minimum: string;
  log: Record<DateKey, 1>;
  createdAt: number;
}

export interface SpendEntry {
  id: string;
  amount: number;
  category: string;
  note?: string;
}

export interface LifeLog {
  mood?: number;
  energy?: number;
  stress?: number;
  sleepHours?: number;
  sleepQuality?: number;
  exerciseMin?: number;
  exerciseType?: string;
  waterMl?: number;
  studyMin?: number;
  readingPages?: number;
  spend?: SpendEntry[];
}

export interface ReviewEntry {
  type: 'day' | 'week' | 'month' | 'year';
  period: string;
  answers: [string, string, string];
  updatedAt: number;
}

export interface FocusState {
  startAt: number;
  plannedMin: number;
  title: string;
  taskId?: string;
}

export interface FocusSession {
  id: string;
  title: string;
  minutes: number;
  completed: boolean;
  endedAt: number;
  taskId?: string;
}

export interface UserTemplate {
  id: string;
  title: string;
  scene: string;
  body: string;
  createdAt: number;
}

export type WidgetId = 'focus' | 'timeline' | 'goals' | 'habits' | 'life' | 'review';

export interface WidgetConfig {
  id: WidgetId;
  visible: boolean;
}

export const WIDGET_LABELS: Record<WidgetId, string> = {
  focus: '今日重点',
  timeline: '今日时间线',
  goals: '目标进展',
  habits: '今日习惯',
  life: '生活状态',
  review: '今日收尾',
};

export const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: 'focus', visible: true },
  { id: 'goals', visible: true },
  { id: 'habits', visible: true },
  { id: 'life', visible: true },
  { id: 'review', visible: true },
  { id: 'timeline', visible: true },
];

const OLD_DEFAULT_WIDGET_ORDER: WidgetId[] = [
  'focus',
  'timeline',
  'goals',
  'habits',
  'life',
  'review',
];

export const DEFAULT_MODULES: Record<OptionalModuleId, boolean> = {
  diet: false,
  mood: false,
  sleep: false,
  exercise: false,
  study: false,
  spend: false,
  focus: false,
  projects: false,
};

export type RoleId = 'student' | 'office' | 'freelance' | 'family' | 'irregular';

export interface RolePreset {
  id: RoleId;
  title: string;
  desc: string;
  modules: OptionalModuleId[];
}

/** 选一个最接近的生活状态，自动配好推荐模块和首页顺序；之后随时能改。 */
export const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'student',
    title: '学生',
    desc: '学习、专注和状态记录',
    modules: ['study', 'focus', 'mood', 'exercise'],
  },
  {
    id: 'office',
    title: '上班族',
    desc: '睡眠、运动、状态和饮食',
    modules: ['sleep', 'exercise', 'mood', 'diet'],
  },
  {
    id: 'freelance',
    title: '自由职业',
    desc: '专注、学习、消费和状态',
    modules: ['focus', 'study', 'spend', 'mood'],
  },
  {
    id: 'family',
    title: '家庭用户',
    desc: '饮食、消费、状态和运动',
    modules: ['diet', 'spend', 'mood', 'exercise'],
  },
  {
    id: 'irregular',
    title: '不规律作息',
    desc: '睡眠、状态、运动和饮食',
    modules: ['sleep', 'mood', 'exercise', 'diet'],
  },
];

export interface LifeOs {
  version: number;
  role?: RoleId;
  modules: Record<OptionalModuleId, boolean>;
  layout: { widgets: WidgetConfig[] };
  tasks: OsTask[];
  events: OsEvent[];
  goals: OsGoal[];
  projects: OsProject[];
  habits: OsHabit[];
  logs: Record<DateKey, LifeLog>;
  reviews: Record<string, ReviewEntry>;
  templates: UserTemplate[];
  focus: FocusState | null;
  focusSessions: FocusSession[];
  favNotes: string[];
}

export function emptyLifeOs(): LifeOs {
  return {
    version: LIFEOS_VERSION,
    modules: { ...DEFAULT_MODULES },
    layout: { widgets: DEFAULT_WIDGETS.map((w) => ({ ...w })) },
    tasks: [],
    events: [],
    goals: [],
    projects: [],
    habits: [],
    logs: {},
    reviews: {},
    templates: [],
    focus: null,
    focusSessions: [],
    favNotes: [],
  };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 4000): string => (typeof v === 'string' ? v.slice(0, max) : '');
const dateOk = isValidDateKey;
const clockOk = (v: unknown): string | undefined =>
  typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : undefined;
const num = (v: unknown, lo: number, hi: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const TS = (): number => Date.now();

/** 读进来的数据可能来自旧版、手改或坏文件；逐项兜底，不让一条坏数据拖垮整页。 */
export function normalizeLifeOs(raw: unknown): LifeOs {
  const base = emptyLifeOs();
  if (!isObj(raw)) return base;

  const modules = { ...DEFAULT_MODULES };
  if (isObj(raw.modules)) {
    for (const id of Object.keys(modules) as OptionalModuleId[]) {
      if (typeof raw.modules[id] === 'boolean') modules[id] = raw.modules[id] as boolean;
    }
  }

  const widgets: WidgetConfig[] = [];
  if (isObj(raw.layout) && Array.isArray(raw.layout.widgets)) {
    for (const item of raw.layout.widgets) {
      if (!isObj(item) || typeof item.id !== 'string') continue;
      if (!(item.id in WIDGET_LABELS) || widgets.some((w) => w.id === item.id)) continue;
      widgets.push({ id: item.id as WidgetId, visible: item.visible !== false });
    }
  }
  for (const fallback of DEFAULT_WIDGETS)
    if (!widgets.some((w) => w.id === fallback.id)) widgets.push({ ...fallback });

  // 旧版的默认顺序把时间线放第二位，新默认把目标与习惯提前；只迁移原封不动的默认布局。
  const isOldDefault =
    widgets.length === OLD_DEFAULT_WIDGET_ORDER.length &&
    widgets.every((w, i) => w.id === OLD_DEFAULT_WIDGET_ORDER[i] && w.visible);
  if (isOldDefault) {
    widgets.length = 0;
    for (const w of DEFAULT_WIDGETS) widgets.push({ ...w });
  }

  const tasks: OsTask[] = [];
  for (const t of arr(raw.tasks)) {
    if (!isObj(t)) continue;
    const title = str(t.title, 160).trim();
    if (!title) continue;
    const status: TaskStatusOs = t.status === 'planned' || t.status === 'done' ? t.status : 'inbox';
    const priority: OsPriority =
      t.priority === 'high' || t.priority === 'low' ? t.priority : 'normal';
    tasks.push({
      id: str(t.id, 64) || newId('t'),
      title,
      notes: str(t.notes, 2000) || undefined,
      status,
      priority,
      dueDate: dateOk(t.dueDate) ? t.dueDate : undefined,
      scheduledDate: dateOk(t.scheduledDate) ? t.scheduledDate : undefined,
      start: clockOk(t.start),
      end: clockOk(t.end),
      estimateMin: num(t.estimateMin, 1, 1440),
      projectId: typeof t.projectId === 'string' ? t.projectId : undefined,
      goalId: typeof t.goalId === 'string' ? t.goalId : undefined,
      repeat: ['none', 'daily', 'weekdays', 'weekly', 'monthly'].includes(String(t.repeat))
        ? (t.repeat as RepeatRule)
        : 'none',
      createdAt: typeof t.createdAt === 'number' ? t.createdAt : TS(),
      updatedAt: typeof t.updatedAt === 'number' ? t.updatedAt : TS(),
    });
  }

  const events: OsEvent[] = [];
  for (const e of arr(raw.events)) {
    if (!isObj(e) || !dateOk(e.date)) continue;
    const title = str(e.title, 160).trim();
    if (!title) continue;
    events.push({
      id: str(e.id, 64) || newId('e'),
      title,
      date: e.date,
      start: clockOk(e.start),
      end: clockOk(e.end),
      allDay: e.allDay === true,
      note: str(e.note, 1000) || undefined,
      createdAt: typeof e.createdAt === 'number' ? e.createdAt : TS(),
    });
  }

  const goals: OsGoal[] = [];
  for (const g of arr(raw.goals)) {
    if (!isObj(g)) continue;
    const title = str(g.title, 160).trim();
    if (!title) continue;
    const ms: OsMilestone[] = [];
    for (const m of arr(g.milestones)) {
      if (!isObj(m)) continue;
      const mt = str(m.title, 160).trim();
      if (mt) ms.push({ id: str(m.id, 64) || newId('m'), title: mt, done: m.done === true });
    }
    goals.push({
      id: str(g.id, 64) || newId('g'),
      title,
      why: str(g.why, 1000) || undefined,
      status: g.status === 'paused' || g.status === 'done' ? g.status : 'active',
      startDate: dateOk(g.startDate) ? g.startDate : keyOf(new Date()),
      targetDate: dateOk(g.targetDate) ? g.targetDate : undefined,
      milestones: ms,
      createdAt: typeof g.createdAt === 'number' ? g.createdAt : TS(),
      updatedAt: typeof g.updatedAt === 'number' ? g.updatedAt : TS(),
    });
  }

  const projects: OsProject[] = [];
  for (const p of arr(raw.projects)) {
    if (!isObj(p)) continue;
    const title = str(p.title, 160).trim();
    if (!title) continue;
    projects.push({
      id: str(p.id, 64) || newId('p'),
      title,
      description: str(p.description, 1000) || undefined,
      status: p.status === 'paused' || p.status === 'done' ? p.status : 'active',
      dueDate: dateOk(p.dueDate) ? p.dueDate : undefined,
      goalId: typeof p.goalId === 'string' ? p.goalId : undefined,
      createdAt: typeof p.createdAt === 'number' ? p.createdAt : TS(),
      updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : TS(),
    });
  }

  const habits: OsHabit[] = [];
  for (const h of arr(raw.habits)) {
    if (!isObj(h)) continue;
    const title = str(h.title, 160).trim();
    if (!title) continue;
    const log: Record<DateKey, 1> = {};
    if (isObj(h.log))
      for (const [k, v] of Object.entries(h.log)) if (dateOk(k) && v === 1) log[k] = 1;
    habits.push({
      id: str(h.id, 64) || newId('h'),
      title,
      kind: h.kind === 'reduce' ? 'reduce' : 'build',
      freq: h.freq === 'weekly' ? 'weekly' : 'daily',
      target: num(h.target, 1, 7) ?? 1,
      minimum: str(h.minimum, 200) || '做了就算',
      log,
      createdAt: typeof h.createdAt === 'number' ? h.createdAt : TS(),
    });
  }

  const logs: Record<DateKey, LifeLog> = {};
  if (isObj(raw.logs)) {
    for (const [day, value] of Object.entries(raw.logs)) {
      if (!dateOk(day) || !isObj(value)) continue;
      const spend: SpendEntry[] = [];
      for (const s of arr(value.spend)) {
        if (!isObj(s)) continue;
        const amount = num(s.amount, 0, 1_000_000_000);
        if (amount === undefined || amount <= 0) continue;
        spend.push({
          id: str(s.id, 64) || newId('s'),
          amount,
          category: str(s.category, 40) || '其他',
          note: str(s.note, 200) || undefined,
        });
      }
      const entry: LifeLog = {
        mood: num(value.mood, 1, 5),
        energy: num(value.energy, 1, 5),
        stress: num(value.stress, 1, 5),
        sleepHours: num(value.sleepHours, 0, 24),
        sleepQuality: num(value.sleepQuality, 1, 5),
        exerciseMin: num(value.exerciseMin, 0, 1440),
        exerciseType: str(value.exerciseType, 60) || undefined,
        waterMl: num(value.waterMl, 0, 20000),
        studyMin: num(value.studyMin, 0, 1440),
        readingPages: num(value.readingPages, 0, 5000),
        spend: spend.length ? spend : undefined,
      };
      if (Object.values(entry).some((v) => v !== undefined)) logs[day] = entry;
    }
  }

  const reviews: Record<string, ReviewEntry> = {};
  if (isObj(raw.reviews)) {
    for (const [k, v] of Object.entries(raw.reviews)) {
      if (!isObj(v)) continue;
      const type = ['day', 'week', 'month', 'year'].includes(String(v.type))
        ? (v.type as ReviewEntry['type'])
        : 'day';
      const answers = arr(v.answers);
      reviews[k] = {
        type,
        period: str(v.period, 20),
        answers: [str(answers[0], 1000), str(answers[1], 1000), str(answers[2], 1000)],
        updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : TS(),
      };
    }
  }

  const templates: UserTemplate[] = [];
  for (const t of arr(raw.templates)) {
    if (!isObj(t)) continue;
    const title = str(t.title, 80).trim();
    const body = str(t.body, 4000).trim();
    if (!title || !body) continue;
    templates.push({
      id: str(t.id, 64) || newId('tp'),
      title,
      scene: str(t.scene, 40) || '自定义',
      body,
      createdAt: typeof t.createdAt === 'number' ? t.createdAt : TS(),
    });
  }

  const focusSessions: FocusSession[] = [];
  for (const s of arr(raw.focusSessions)) {
    if (!isObj(s)) continue;
    const minutes = num(s.minutes, 1, 600);
    if (minutes === undefined) continue;
    focusSessions.push({
      id: str(s.id, 64) || newId('f'),
      title: str(s.title, 120) || '专注',
      minutes: Math.round(minutes),
      completed: s.completed === true,
      endedAt: typeof s.endedAt === 'number' ? s.endedAt : TS(),
      taskId: typeof s.taskId === 'string' ? s.taskId : undefined,
    });
  }

  let focus: FocusState | null = null;
  if (
    isObj(raw.focus) &&
    typeof raw.focus.startAt === 'number' &&
    Number.isFinite(raw.focus.startAt)
  ) {
    focus = {
      startAt: raw.focus.startAt,
      plannedMin: num(raw.focus.plannedMin, 1, 240) ?? 25,
      title: str(raw.focus.title, 120) || '专注',
      taskId: typeof raw.focus.taskId === 'string' ? raw.focus.taskId : undefined,
    };
  }

  const role = ROLE_PRESETS.some((r) => r.id === raw.role) ? (raw.role as RoleId) : undefined;

  return {
    version: LIFEOS_VERSION,
    role,
    modules,
    layout: { widgets },
    tasks,
    events,
    goals,
    projects,
    habits,
    logs,
    reviews,
    templates,
    focus,
    focusSessions: focusSessions.slice(-500),
    favNotes: arr(raw.favNotes)
      .filter((x): x is string => typeof x === 'string')
      .slice(0, 500),
  };
}

let cache: LifeOs | null = null;
let cacheRaw: string | null = null;

function storageOrNull(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadLifeOs(): LifeOs {
  const store = storageOrNull();
  if (!store) return emptyLifeOs();
  try {
    const raw = store.getItem(LIFEOS_KEY);
    if (raw === cacheRaw && cache) return cache;
    const next = raw ? normalizeLifeOs(JSON.parse(raw)) : emptyLifeOs();
    cache = next;
    cacheRaw = raw;
    return next;
  } catch {
    return emptyLifeOs();
  }
}

export function saveLifeOs(next: LifeOs): boolean {
  const normalized = normalizeLifeOs(next);
  cache = normalized;
  const store = storageOrNull();
  if (!store) return false;
  try {
    const raw = JSON.stringify(normalized);
    store.setItem(LIFEOS_KEY, raw);
    cacheRaw = raw;
    window.dispatchEvent(new Event('lc-lifeos'));
    return true;
  } catch {
    cacheRaw = null;
    return false;
  }
}

export function replaceLifeOs(next: LifeOs): void {
  saveLifeOs(next);
}

export function importLifeOs(raw: unknown): LifeOs {
  return normalizeLifeOs(raw);
}

const stamp = (o: { createdAt: number; updatedAt: number }): void => {
  o.updatedAt = TS();
};

// ── 模块开关与首页布局 ─────────────────────────────────────

export function setModuleEnabled(os: LifeOs, id: OptionalModuleId, enabled: boolean): LifeOs {
  return { ...os, modules: { ...os.modules, [id]: enabled } };
}

export function applyRolePreset(os: LifeOs, id: RoleId): LifeOs {
  const preset = ROLE_PRESETS.find((r) => r.id === id);
  if (!preset) return os;
  const modules = { ...DEFAULT_MODULES };
  for (const key of preset.modules) modules[key] = true;
  return {
    ...os,
    role: id,
    modules,
    layout: { widgets: DEFAULT_WIDGETS.map((w) => ({ ...w })) },
  };
}

export function setWidgetVisible(os: LifeOs, id: WidgetId, visible: boolean): LifeOs {
  return {
    ...os,
    layout: { widgets: os.layout.widgets.map((w) => (w.id === id ? { ...w, visible } : w)) },
  };
}

export function moveWidget(os: LifeOs, id: WidgetId, dir: -1 | 1): LifeOs {
  const list = [...os.layout.widgets];
  const i = list.findIndex((w) => w.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return os;
  [list[i], list[j]] = [list[j], list[i]];
  return { ...os, layout: { widgets: list } };
}

export function resetWidgets(os: LifeOs): LifeOs {
  return { ...os, layout: { widgets: DEFAULT_WIDGETS.map((w) => ({ ...w })) } };
}

// ── 任务 ───────────────────────────────────────────────────

export function addOsTask(
  os: LifeOs,
  input: {
    title: string;
    notes?: string;
    priority?: OsPriority;
    dueDate?: DateKey;
    scheduledDate?: DateKey;
    start?: string;
    end?: string;
    estimateMin?: number;
    projectId?: string;
    goalId?: string;
    repeat?: RepeatRule;
    status?: TaskStatusOs;
  },
): LifeOs {
  const title = input.title.trim();
  if (!title) return os;
  const now = TS();
  const task: OsTask = {
    id: newId('t'),
    title: title.slice(0, 160),
    notes: input.notes?.trim().slice(0, 2000) || undefined,
    status: input.status ?? (input.scheduledDate || input.dueDate ? 'planned' : 'inbox'),
    priority: input.priority ?? 'normal',
    dueDate: input.dueDate,
    scheduledDate: input.scheduledDate,
    start: input.start,
    end: input.end,
    estimateMin: input.estimateMin,
    projectId: input.projectId,
    goalId: input.goalId,
    repeat: input.repeat ?? 'none',
    createdAt: now,
    updatedAt: now,
  };
  return { ...os, tasks: [task, ...os.tasks] };
}

export function updateOsTask(os: LifeOs, id: string, patch: Partial<OsTask>): LifeOs {
  return {
    ...os,
    tasks: os.tasks.map((t) => {
      if (t.id !== id) return t;
      const next = {
        ...t,
        ...patch,
        id: t.id,
        title: patch.title !== undefined ? patch.title.trim().slice(0, 160) : t.title,
      };
      if (!next.title) next.title = t.title;
      stamp(next);
      return next;
    }),
  };
}

export function toggleOsTask(os: LifeOs, id: string): LifeOs {
  return {
    ...os,
    tasks: os.tasks.map((t) => {
      if (t.id !== id) return t;
      const next: OsTask = {
        ...t,
        status: t.status === 'done' ? (t.scheduledDate ? 'planned' : 'inbox') : 'done',
      };
      stamp(next);
      return next;
    }),
  };
}

export function deleteOsTask(os: LifeOs, id: string): LifeOs {
  return { ...os, tasks: os.tasks.filter((t) => t.id !== id) };
}

/** 计划日期已过但还没做的事，在收件箱里单独提示。 */
export const overdueTasks = (os: LifeOs, today: DateKey): OsTask[] =>
  os.tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < today);

// ── 日历事件 ───────────────────────────────────────────────

export function addOsEvent(
  os: LifeOs,
  input: {
    title: string;
    date: DateKey;
    start?: string;
    end?: string;
    allDay?: boolean;
    note?: string;
  },
): LifeOs {
  const title = input.title.trim();
  if (!title || !dateOk(input.date)) return os;
  const event: OsEvent = {
    id: newId('e'),
    title: title.slice(0, 160),
    date: input.date,
    start: input.allDay ? undefined : input.start,
    end: input.allDay ? undefined : input.end,
    allDay: input.allDay === true,
    note: input.note?.trim().slice(0, 1000) || undefined,
    createdAt: TS(),
  };
  return { ...os, events: [...os.events, event] };
}

export function deleteOsEvent(os: LifeOs, id: string): LifeOs {
  return { ...os, events: os.events.filter((e) => e.id !== id) };
}

// ── 目标 ───────────────────────────────────────────────────

export function addOsGoal(
  os: LifeOs,
  input: {
    title: string;
    why?: string;
    startDate: DateKey;
    targetDate?: DateKey;
    milestones?: string[];
  },
): LifeOs {
  const title = input.title.trim();
  if (!title) return os;
  const now = TS();
  const goal: OsGoal = {
    id: newId('g'),
    title: title.slice(0, 160),
    why: input.why?.trim().slice(0, 1000) || undefined,
    status: 'active',
    startDate: input.startDate,
    targetDate: input.targetDate,
    milestones: (input.milestones ?? [])
      .map((m) => m.trim())
      .filter(Boolean)
      .slice(0, 12)
      .map((m) => ({ id: newId('m'), title: m.slice(0, 160), done: false })),
    createdAt: now,
    updatedAt: now,
  };
  return { ...os, goals: [goal, ...os.goals] };
}

export function updateOsGoal(os: LifeOs, id: string, patch: Partial<OsGoal>): LifeOs {
  return {
    ...os,
    goals: os.goals.map((g) => {
      if (g.id !== id) return g;
      const next = { ...g, ...patch, id: g.id };
      stamp(next);
      return next;
    }),
  };
}

export function addGoalMilestone(os: LifeOs, goalId: string, title: string): LifeOs {
  const text = title.trim();
  if (!text) return os;
  return updateOsGoal(os, goalId, {
    milestones: [
      ...(os.goals.find((g) => g.id === goalId)?.milestones ?? []),
      { id: newId('m'), title: text.slice(0, 160), done: false },
    ],
  });
}

export function toggleGoalMilestone(os: LifeOs, goalId: string, milestoneId: string): LifeOs {
  const goal = os.goals.find((g) => g.id === goalId);
  if (!goal) return os;
  return updateOsGoal(os, goalId, {
    milestones: goal.milestones.map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m)),
  });
}

export function deleteOsGoal(os: LifeOs, id: string): LifeOs {
  return {
    ...os,
    goals: os.goals.filter((g) => g.id !== id),
    tasks: os.tasks.map((t) => (t.goalId === id ? { ...t, goalId: undefined } : t)),
  };
}

export function goalProgress(
  os: LifeOs,
  goal: OsGoal,
): { done: number; total: number; pct: number } {
  const linked = os.tasks.filter((t) => t.goalId === goal.id && t.status !== 'done');
  const linkedDone = os.tasks.filter((t) => t.goalId === goal.id && t.status === 'done').length;
  const total = goal.milestones.length + linked.length + linkedDone;
  const done = goal.milestones.filter((m) => m.done).length + linkedDone;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

// ── 项目 ───────────────────────────────────────────────────

export function addOsProject(
  os: LifeOs,
  input: { title: string; description?: string; dueDate?: DateKey; goalId?: string },
): LifeOs {
  const title = input.title.trim();
  if (!title) return os;
  const now = TS();
  const project: OsProject = {
    id: newId('p'),
    title: title.slice(0, 160),
    description: input.description?.trim().slice(0, 1000) || undefined,
    status: 'active',
    dueDate: input.dueDate,
    goalId: input.goalId,
    createdAt: now,
    updatedAt: now,
  };
  return { ...os, projects: [project, ...os.projects] };
}

export function updateOsProject(os: LifeOs, id: string, patch: Partial<OsProject>): LifeOs {
  return {
    ...os,
    projects: os.projects.map((p) => {
      if (p.id !== id) return p;
      const next = { ...p, ...patch, id: p.id };
      stamp(next);
      return next;
    }),
  };
}

export function deleteOsProject(os: LifeOs, id: string): LifeOs {
  return {
    ...os,
    projects: os.projects.filter((p) => p.id !== id),
    tasks: os.tasks.map((t) => (t.projectId === id ? { ...t, projectId: undefined } : t)),
  };
}

export function projectProgress(
  os: LifeOs,
  project: OsProject,
): { done: number; total: number; pct: number } {
  const tasks = os.tasks.filter((t) => t.projectId === project.id);
  const done = tasks.filter((t) => t.status === 'done').length;
  return {
    done,
    total: tasks.length,
    pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
  };
}

// ── 习惯 ───────────────────────────────────────────────────

export function addOsHabit(
  os: LifeOs,
  input: {
    title: string;
    kind?: 'build' | 'reduce';
    freq?: 'daily' | 'weekly';
    target?: number;
    minimum?: string;
  },
): LifeOs {
  const title = input.title.trim();
  if (!title) return os;
  const habit: OsHabit = {
    id: newId('h'),
    title: title.slice(0, 160),
    kind: input.kind === 'reduce' ? 'reduce' : 'build',
    freq: input.freq === 'weekly' ? 'weekly' : 'daily',
    target: Math.min(7, Math.max(1, input.target ?? 1)),
    minimum: input.minimum?.trim().slice(0, 200) || '做了就算',
    log: {},
    createdAt: TS(),
  };
  return { ...os, habits: [...os.habits, habit] };
}

export function deleteOsHabit(os: LifeOs, id: string): LifeOs {
  return { ...os, habits: os.habits.filter((h) => h.id !== id) };
}

export function toggleHabitDay(os: LifeOs, id: string, date: DateKey): LifeOs {
  return {
    ...os,
    habits: os.habits.map((h) => {
      if (h.id !== id) return h;
      const log = { ...h.log };
      if (log[date]) delete log[date];
      else log[date] = 1;
      return { ...h, log };
    }),
  };
}

/** 周频习惯看本周同一天到上周末的累计；日频只看当天。 */
export function habitCountInWeek(habit: OsHabit, dateKey: string): number {
  const date = parseKey(dateKey);
  const dow = (date.getDay() + 6) % 7;
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const key = keyOf(addDays(date, i - dow));
    if (habit.log[key]) count += 1;
  }
  return count;
}

export function habitDone(habit: OsHabit, dateKey: string): boolean {
  if (habit.freq === 'weekly') return habitCountInWeek(habit, dateKey) >= habit.target;
  return Boolean(habit.log[dateKey]);
}

// ── 生活日志 ───────────────────────────────────────────────

export function updateLog(os: LifeOs, date: DateKey, patch: Partial<LifeLog>): LifeOs {
  const merged = { ...(os.logs[date] ?? {}), ...patch };
  const next: LifeLog = {};
  for (const [k, v] of Object.entries(merged)) {
    if (v !== undefined && v !== null && v !== ('' as unknown))
      (next as unknown as Record<string, unknown>)[k] = v;
  }
  const logs = { ...os.logs };
  if (Object.keys(next).length) logs[date] = next;
  else delete logs[date];
  return { ...os, logs };
}

export function addSpend(
  os: LifeOs,
  date: DateKey,
  input: { amount: number; category: string; note?: string },
): LifeOs {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return os;
  const entry: SpendEntry = {
    id: newId('s'),
    amount: Math.round(amount * 100) / 100,
    category: input.category.trim().slice(0, 40) || '其他',
    note: input.note?.trim().slice(0, 200) || undefined,
  };
  const day = os.logs[date] ?? {};
  return updateLog(os, date, { spend: [...(day.spend ?? []), entry] });
}

export function removeSpend(os: LifeOs, date: DateKey, id: string): LifeOs {
  const list = (os.logs[date]?.spend ?? []).filter((s) => s.id !== id);
  return updateLog(os, date, { spend: list.length ? list : undefined });
}

// ── 复盘 ───────────────────────────────────────────────────

export function saveReview(
  os: LifeOs,
  type: ReviewEntry['type'],
  period: string,
  answers: [string, string, string],
): LifeOs {
  const key = `${type}:${period}`;
  return {
    ...os,
    reviews: {
      ...os.reviews,
      [key]: {
        type,
        period,
        answers: [answers[0].slice(0, 1000), answers[1].slice(0, 1000), answers[2].slice(0, 1000)],
        updatedAt: TS(),
      },
    },
  };
}

// ── 专注 ───────────────────────────────────────────────────

export function startFocus(os: LifeOs, title: string, plannedMin: number, taskId?: string): LifeOs {
  if (os.focus) return os;
  return {
    ...os,
    focus: {
      startAt: TS(),
      plannedMin: Math.min(240, Math.max(1, Math.round(plannedMin))),
      title: title.trim().slice(0, 120) || '专注',
      taskId,
    },
  };
}

export function stopFocus(os: LifeOs, completed: boolean): LifeOs {
  if (!os.focus) return os;
  const spent = Math.max(1, Math.round((TS() - os.focus.startAt) / 60_000));
  const session: FocusSession = {
    id: newId('f'),
    title: os.focus.title,
    minutes: spent,
    completed,
    endedAt: TS(),
    taskId: os.focus.taskId,
  };
  return { ...os, focus: null, focusSessions: [...os.focusSessions.slice(-499), session] };
}

export function focusMinutesOn(os: LifeOs, date: DateKey): number {
  return os.focusSessions
    .filter((s) => keyOf(new Date(s.endedAt)) === date)
    .reduce((sum, s) => sum + s.minutes, 0);
}

// ── 模板与记录收藏 ─────────────────────────────────────────

export function addUserTemplate(
  os: LifeOs,
  input: { title: string; scene?: string; body: string },
): LifeOs {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || !body) return os;
  return {
    ...os,
    templates: [
      {
        id: newId('tp'),
        title: title.slice(0, 80),
        scene: input.scene?.trim().slice(0, 40) || '自定义',
        body: body.slice(0, 4000),
        createdAt: TS(),
      },
      ...os.templates,
    ],
  };
}

export function deleteUserTemplate(os: LifeOs, id: string): LifeOs {
  return { ...os, templates: os.templates.filter((t) => t.id !== id) };
}

export function toggleFavNote(os: LifeOs, id: string): LifeOs {
  const has = os.favNotes.includes(id);
  return { ...os, favNotes: has ? os.favNotes.filter((x) => x !== id) : [...os.favNotes, id] };
}

// ── 查询辅助 ───────────────────────────────────────────────

export function tasksOnDay(os: LifeOs, day: DateKey): OsTask[] {
  return os.tasks.filter(
    (t) => t.status !== 'done' && (t.scheduledDate === day || t.dueDate === day),
  );
}

export const WEEKDAY_NAMES: Record<Weekday, string> = {
  0: '周日',
  1: '周一',
  2: '周二',
  3: '周三',
  4: '周四',
  5: '周五',
  6: '周六',
};

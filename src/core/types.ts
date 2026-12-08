// Data model for the life handbook.
// This mirrors the object stored under localStorage key "lc_life_v1" in the
// original app. Keep the field names identical so old backups keep working.

/** Calendar day in `YYYY-MM-DD` form. */
export type DateKey = string;

/** Time of day in `HH:mm` form. */
export type Clock = string;

/** How strict a plan item is. */
export type TaskKind = 'core' | 'flex' | 'hard' | 'soft';

/** Check-in state for a single plan item on a single day. */
export type TaskStatus = 'done' | 'min' | 'skip' | 'auto';

/** 0 = Sunday ... 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** The two built-in plan tables. */
export type PlanTable = 'wk' | 'rest';

/** A repeating item in the built-in weekday / rest-day template. */
export interface ScheduleItem {
  id: string;
  s: Clock;
  e: Clock;
  /** Title shown to the user. */
  t: string;
  k: TaskKind;
  /** Module this item belongs to, e.g. 睡眠 / 工作 / 家庭. */
  m: string;
  /** The minimum acceptable line for a hard day. */
  min: string;
  /** Restrict to specific weekdays. Absent means every day. */
  only?: Weekday[];
  /** 1 = 到点响铃，0 = 不响。缺省按性质判断：必做响，弹性不响。 */
  remind?: 0 | 1;
}

/** A user edit applied on top of a built-in template item. */
export interface PlanEdit {
  /** 1 marks the template item as deleted. */
  del?: 1;
  s?: Clock;
  e?: Clock;
  t?: string;
  k?: TaskKind;
  m?: string;
  remind?: 0 | 1;
  /** 改这块只在哪几天出现；缺省沿用模板的。 */
  only?: Weekday[];
}

/** A template item after user edits have been applied. */
export interface PlanItem extends ScheduleItem {
  /** 1 when this item was edited from its default. */
  ed?: 1;
  /** 1 when this item comes from a user task rather than the template. */
  cu?: 1;
}

/** A one-off task the user added themselves. */
export interface Task {
  id: string;
  /** Title. */
  t: string;
  s: Clock;
  e: Clock;
  k?: TaskKind;
  m?: string;
  min?: string;
  /** Weekdays this task repeats on. Absent means every day. */
  days?: Weekday[];
  /** false marks a task as not yet placed on the schedule. */
  on?: boolean;
  /** 1 = 到点响铃，0 = 不响。缺省按性质判断。 */
  remind?: 0 | 1;
}

/** Everything recorded for one day. */
export interface DayRecord {
  /** Plan item id -> check-in state. */
  st?: Record<string, TaskStatus>;
  /** Plan item id -> short note. */
  nt?: Record<string, string>;
  /** 1 when the day is marked as a "crash day". */
  freeze?: 0 | 1;
}

/** Breakfast / lunch / dinner / snack. */
export interface DietDay {
  b: string;
  l: string;
  d: string;
  s: string;
}

export interface Note {
  id: string;
  /** Time written, `HH:mm`. */
  hm: string;
  tag: string;
  text: string;
}

export interface Anniversary {
  id: string;
  title: string;
  date: DateKey;
  /** true = repeats every year, false = one-off. */
  repeat: boolean;
  note: string;
}

export type QuitGroup = 'tip' | 'abi' | 'mot';

/** A habit the user is trying to quit, using the three-ring model. */
export interface QuitHabit {
  id: string;
  name: string;
  /** 消除提示 */
  tip: [string, string];
  /** 加难度 */
  abi: [string, string];
  /** 削动机 */
  mot: [string, string];
  best: { g: QuitGroup; i: 0 | 1 } | null;
  /** DateKey -> 1 for every day kept. */
  log: Record<DateKey, 1>;
}

/** 身体数据，只在本机使用；用来算每日配额，不做医疗建议。 */
export interface BodyProfile {
  /** m = 男，f = 女。 */
  sex: 'm' | 'f';
  age: number;
  /** 身高 cm。 */
  h: number;
  /** 当前体重 kg。 */
  w: number;
  /** 期望体重 kg。 */
  tw: number;
  /** 活动量 1 久坐 / 2 轻度 / 3 中等 / 4 大。 */
  act: 1 | 2 | 3 | 4;
}

/** Root object persisted under `lc_life_v1`. */
export interface LifeState {
  days: Record<DateKey, DayRecord>;
  /** Item id -> custom minimum line. */
  min: Record<string, string>;
  /** Weekday (as string "0".."6") -> that day's diet. */
  diet: Record<string, DietDay>;
  planEdit: Record<PlanTable, Record<string, PlanEdit>>;
  tasks: Task[];
  notes: Record<DateKey, Note[]>;
  anni: Anniversary[];
  quit: QuitHabit[];
  /** 哪几天算休息日；缺省周六周日。单休就只留周日。 */
  restDays?: Weekday[];
  /** 身体数据；没填就用定性建议。 */
  body?: BodyProfile;
  /** 日期 -> 体重 kg，用来算趋势。 */
  weigh?: Record<DateKey, number>;
  /** 图片分组键（如 "2-0" 表示周二早餐）-> 图片 id 列表。图片本身不在这里。 */
  photo?: Record<string, string[]>;
}

/** Weather cache persisted under `lc_wx_v1`. */
export interface WeatherCache {
  ts: number;
  city: string;
  desc: string;
  t: number;
  max: number;
  min: number;
}

export const STORAGE_KEYS = {
  life: 'lc_life_v1',
  knowledge: 'lc_kn_v2',
  health: 'lc_hkb_v1',
  weather: 'lc_wx_v1',
} as const;

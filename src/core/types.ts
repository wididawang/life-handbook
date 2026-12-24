// 数据模型。字段名和 lc_life_v1 的老数据保持一致。

/** 日期，YYYY-MM-DD。 */
export type DateKey = string;

/** 时刻，HH:mm。 */
export type Clock = string;

/** 这一块的要求：必做 / 弹性。 */
export type TaskKind = 'core' | 'flex' | 'hard' | 'soft';

/** 某天某一块的打卡状态。 */
export type TaskStatus = 'done' | 'min' | 'skip' | 'auto';

/** 0 = 周日 … 6 = 周六。 */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** 内置两张表：工作日、休息日。 */
export type PlanTable = 'wk' | 'rest';

/** 模板里的一块，按天重复。 */
export interface ScheduleItem {
  id: string;
  s: Clock;
  e: Clock;
  /** 显示的名字。 */
  t: string;
  k: TaskKind;
  /** 属于哪个模块：睡眠、工作、家庭… */
  m: string;
  /** 状态差时的最低线。 */
  min: string;
  /** 只在某几天出现；不填是每天。 */
  only?: Weekday[];
  /** 1 = 到点响铃，不填按性质定。 */
  remind?: 0 | 1;
}

/** 用户在模板块上的改动。 */
export interface PlanEdit {
  /** 1 = 这块被删了。 */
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

/** 套上改动之后的模板块。 */
export interface PlanItem extends ScheduleItem {
  /** 1 = 改过默认值。 */
  ed?: 1;
  /** 1 = 自己加的，不是模板。 */
  cu?: 1;
}

/** 自己加的一块。 */
export interface Task {
  id: string;
  /** 名字。 */
  t: string;
  s: Clock;
  e: Clock;
  k?: TaskKind;
  m?: string;
  min?: string;
  /** 哪几天重复；不填是每天。 */
  days?: Weekday[];
  /** false = 还没排进时间表。 */
  on?: boolean;
  /** 1 = 到点响铃。 */
  remind?: 0 | 1;
}

/** 一天记下的所有东西。 */
export interface DayRecord {
  /** 块 id → 打卡状态。 */
  st?: Record<string, TaskStatus>;
  /** 块 id → 备注。 */
  nt?: Record<string, string>;
  /** 1 = 这天标了「崩了」。 */
  freeze?: 0 | 1;
}

/** 早 / 午 / 晚 / 加餐。 */
export interface DietDay {
  b: string;
  l: string;
  d: string;
  s: string;
}

export interface Note {
  id: string;
  /** 记录时刻，HH:mm。 */
  hm: string;
  tag: string;
  text: string;
  /** 旧版单图配图 id；兼容旧数据，图片本体在 photos 里，不跟着记录进 localStorage。 */
  pic?: string;
  /** V2 多图配图 id 列表（最多 9 张）；旧数据会自动把 pic 合并进来。 */
  pics?: string[];
  /** V2 心情：开心 / 平静 / 充实 / 疲惫 / 低落 / 焦虑。 */
  mood?: string;
}

export interface Anniversary {
  id: string;
  title: string;
  date: DateKey;
  /** true = 每年重复；false = 只一次。 */
  repeat: boolean;
  note: string;
}

export type QuitGroup = 'tip' | 'abi' | 'mot';

/** 正在戒的习惯，按三环拆。 */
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
  /** 日期 → 1，表示这天守住了。 */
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

/** 存进 lc_life_v1 的根对象。 */
export interface LifeState {
  days: Record<DateKey, DayRecord>;
  /** 块 id → 自定义最低线。 */
  min: Record<string, string>;
  /** 星期（0..6）→ 那天的饮食。 */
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

/** 天气缓存，存在 lc_wx_v1。 */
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
  /** 另一个标签的完整数据（只在冲突时写，供选择/导出）。 */
  conflict: 'lc_conflict_v1',
} as const;

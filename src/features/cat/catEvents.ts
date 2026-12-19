// 猫咪状态事件：页面只发事件名，CatCompanion 负责映射动作、冷却与合并。
import type { CatSoundId } from './catAudio';
import type { CatInteractionLevel } from './catSettings';

export type CatState = 'idle' | 'greet' | 'pet' | 'happy' | 'celebrate' | 'focus' | 'sleep' | 'empty';

export type CatEventName =
  // 页面在用户操作后发的事件
  | 'task-done'
  | 'all-done'
  | 'note-saved'
  | 'diet-saved'
  | 'review-saved'
  | 'focus-start'
  | 'focus-end'
  | 'focus-cancel'
  | 'empty'
  // 猫咪入口自己的事件
  | 'pet'
  | 'greet';

export interface CatReaction {
  state: CatState;
  /** 播放多久后回到 idle；null 表示保持到下一个事件（专注、休息）。 */
  holdMs: number | null;
  sound: CatSoundId | null;
  /** 同一个事件在这个窗口内重复触发只算一次。 */
  mergeMs: number;
}

export const CAT_REACTIONS: Record<CatEventName, CatReaction> = {
  'task-done': { state: 'happy', holdMs: 3200, sound: 'chime', mergeMs: 3500 },
  'note-saved': { state: 'happy', holdMs: 3000, sound: 'chime', mergeMs: 5000 },
  'diet-saved': { state: 'happy', holdMs: 3000, sound: 'chime', mergeMs: 5000 },
  'review-saved': { state: 'happy', holdMs: 3200, sound: 'chime', mergeMs: 5000 },
  'all-done': { state: 'celebrate', holdMs: 5000, sound: 'chime', mergeMs: 6000 },
  'focus-start': { state: 'focus', holdMs: null, sound: null, mergeMs: 0 },
  'focus-end': { state: 'celebrate', holdMs: 5000, sound: 'chime', mergeMs: 6000 },
  'focus-cancel': { state: 'idle', holdMs: null, sound: null, mergeMs: 0 },
  empty: { state: 'empty', holdMs: 3000, sound: null, mergeMs: 300_000 },
  pet: { state: 'pet', holdMs: 4000, sound: 'purr', mergeMs: 1200 },
  greet: { state: 'greet', holdMs: 7000, sound: null, mergeMs: 60_000 },
};

/** 低频模式下不打扰的「小完成」事件。 */
const SOFT_EVENTS: ReadonlySet<CatEventName> = new Set(['task-done', 'note-saved', 'diet-saved', 'review-saved']);
/** 受「完成反馈」开关控制的事件：关闭后只保留状态与记录，不演完成动作。 */
export const CELEBRATION_EVENTS: ReadonlySet<CatEventName> = new Set([
  'task-done',
  'all-done',
  'note-saved',
  'diet-saved',
  'review-saved',
  'focus-end',
]);
/** 专注期间只有这些事件能打断（专注中保持安静）。 */
const FOCUS_LOCK_EVENTS: ReadonlySet<CatEventName> = new Set(['focus-end', 'focus-cancel', 'pet']);

export interface CatGate {
  lastAt: Partial<Record<CatEventName, number>>;
}

export function createCatGate(): CatGate {
  return { lastAt: {} };
}

/**
 * 纯决策：这个事件现在该不该触发动作。
 * 规则：低频模式忽略小完成；专注中只放行结束/取消/摸猫；打招呼不打断别的动作；
 * 同一事件在 mergeMs 内只算一次（连续完成多个任务合并成一次反馈）。
 */
export function acceptCatEvent(
  name: string,
  now: number,
  current: CatState,
  level: CatInteractionLevel,
  gate: CatGate,
): CatReaction | null {
  if (!(name in CAT_REACTIONS)) return null;
  const key = name as CatEventName;
  const reaction = CAT_REACTIONS[key];
  if (level === 'low' && SOFT_EVENTS.has(key)) return null;
  if (current === 'focus' && !FOCUS_LOCK_EVENTS.has(key)) return null;
  if (key === 'focus-start' && current === 'focus') return null;
  if (key === 'greet' && current !== 'idle' && current !== 'empty' && current !== 'sleep') return null;
  const prev = gate.lastAt[key];
  if (prev !== undefined && reaction.mergeMs > 0 && now - prev < reaction.mergeMs) return null;
  gate.lastAt[key] = now;
  return reaction;
}

/** 每日问候：开了开关，且今天还没问候过。 */
export function shouldDailyGreet(dailyGreeting: boolean, today: string, lastGreetDay: string | null): boolean {
  return dailyGreeting && lastGreetDay !== today;
}

/** 休息时段（与到点提醒的夜间静音规则同一套 HH:MM，跨零点也算）。 */
export function isRestMinute(nowMin: number, from: string, to: string): boolean {
  const parse = (clock: string): number => {
    const [h, m] = clock.split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };
  const start = parse(from);
  const end = parse(to);
  if (start === end) return false;
  return start < end ? nowMin >= start && nowMin < end : nowMin >= start || nowMin < end;
}

export const CAT_EVENT_BRIDGE = 'lc-cat-event';
export const LAST_GREET_KEY = 'lc_cat_greeted_v1';

/** 页面业务代码只调用这一个入口；没有 window（单测/首屏前）就安静跳过。 */
export function dispatchCatEvent(name: CatEventName): void {
  try {
    window.dispatchEvent(new CustomEvent(CAT_EVENT_BRIDGE, { detail: name }));
  } catch {
    // 不要因为猫咪事件影响业务页面。
  }
}

export function onCatEvent(fn: (name: string) => void): () => void {
  const handler = (event: Event): void => {
    const detail = (event as CustomEvent<string>).detail;
    if (typeof detail === 'string') fn(detail);
  };
  window.addEventListener(CAT_EVENT_BRIDGE, handler);
  return () => window.removeEventListener(CAT_EVENT_BRIDGE, handler);
}
// 到点提醒。
//
// 网页版：只在页面开着时用一分钟一次的定时器弹通知，关掉就没有了。
// App 版：改成把未来的提醒排进系统闹钟（ReminderPlugin），时间到了由系统发广播，
// 应用没开、屏幕黑着也会响；清单同时存一份在原生侧，重启后由 BootReceiver 补排。

import { registerPlugin } from '@capacitor/core';
import { logDiag } from './diag';
import { IS_NATIVE } from './native';
import { planFor, minOf } from './plan';
import { keyOf, nowMinutes, toMin } from './time';
import type { Clock, LifeState } from './types';

const ENABLED_KEY = 'lc_remind_v1';
const SENT_KEY = 'lc_reminded_v1';
const QUIET_KEY = 'lc_remind_quiet_v1';

/** 什么时候不响：周末两天、夜里一段；缺省周末静音、22:00–06:30 静音。 */
export interface QuietRule {
  sat: boolean;
  sun: boolean;
  night: boolean;
  from: Clock;
  to: Clock;
}

const QUIET_DEFAULT: QuietRule = { sat: true, sun: true, night: true, from: '22:00', to: '06:30' };

export function quietRule(): QuietRule {
  try {
    const raw = window.localStorage.getItem(QUIET_KEY);
    if (!raw) return { ...QUIET_DEFAULT };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...QUIET_DEFAULT };
    const value = parsed as Partial<QuietRule>;
    return {
      sat: typeof value.sat === 'boolean' ? value.sat : QUIET_DEFAULT.sat,
      sun: typeof value.sun === 'boolean' ? value.sun : QUIET_DEFAULT.sun,
      night: typeof value.night === 'boolean' ? value.night : QUIET_DEFAULT.night,
      from: /^\d{2}:\d{2}$/.test(String(value.from)) ? String(value.from) : QUIET_DEFAULT.from,
      to: /^\d{2}:\d{2}$/.test(String(value.to)) ? String(value.to) : QUIET_DEFAULT.to,
    };
  } catch {
    return { ...QUIET_DEFAULT };
  }
}

export function setQuietRule(patch: Partial<QuietRule>): QuietRule {
  const next = { ...quietRule(), ...patch };
  try {
    window.localStorage.setItem(QUIET_KEY, JSON.stringify(next));
  } catch {
    // 存不下就只在这次生效，提醒照默认规则走。
  }
  lastSignature = '';
  return next;
}

/** 这一时刻是否落在静音时段；跨零点（22:00→06:30）也算。 */
function inQuiet(atMin: number, rule: QuietRule): boolean {
  if (!rule.night) return false;
  const from = toMin(rule.from);
  const to = toMin(rule.to);
  if (from === to) return false;
  return from < to ? atMin >= from && atMin < to : atMin >= from || atMin < to;
}

/** 这一块要不要响：用户显式设过就听他的，没设过按性质——必做响，弹性不响。 */
export function remindOn(item: { remind?: 0 | 1; k?: string }): boolean {
  if (item.remind !== undefined) return item.remind === 1;
  return item.k === 'core' || item.k === 'hard';
}

/** 某一天的某一分钟该不该响（周末静音 + 夜间静音）。 */
export function quietAt(day: Date, atMin: number): boolean {
  const rule = quietRule();
  const wd = day.getDay();
  if (wd === 6 && rule.sat) return true;
  if (wd === 0 && rule.sun) return true;
  return inQuiet(atMin, rule);
}

/** 静音只挡「没说要不要响」的块；用户在块上亲手开的闹钟，静音也让路。 */
export function shouldRing(item: { remind?: 0 | 1; k?: string }, day: Date, atMin: number): boolean {
  if (!remindOn(item)) return false;
  if (item.remind === 1) return true;
  return !quietAt(day, atMin);
}

interface NativeReminder {
  id: string;
  at: number;
  title: string;
  body: string;
}

interface ReminderPlugin {
  ensurePermission(): Promise<{ granted: boolean }>;
  sync(options: { items: NativeReminder[] }): Promise<{ count: number; exact: boolean }>;
  clear(): Promise<void>;
}

const Reminder = registerPlugin<ReminderPlugin>('Reminder');

function readFlag(): string | null {
  try {
    return window.localStorage.getItem(ENABLED_KEY);
  } catch {
    return null;
  }
}

function writeFlag(on: boolean): boolean {
  try {
    window.localStorage.setItem(ENABLED_KEY, on ? '1' : '0');
    return true;
  } catch {
    return false;
  }
}

export function reminderSupported(): boolean {
  if (IS_NATIVE) return true;
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function reminderEnabled(): boolean {
  return readFlag() === '1';
}

/** 打开时顺便申请权限；用户拒绝就返回 false，不改开关。 */
export async function setReminderEnabled(on: boolean): Promise<boolean> {
  if (!on) {
    writeFlag(false);
    if (IS_NATIVE) await clearNativeReminders();
    return true;
  }
  if (!reminderSupported()) return false;

  if (IS_NATIVE) {
    // App 里通知权限是系统弹窗，交给原生插件去要；WebView 的 Notification 在这里不可靠
    try {
      const { granted } = await Reminder.ensurePermission();
      if (!granted) return false;
    } catch (error) {
      logDiag('warn', '通知权限申请失败', String(error));
      return false;
    }
    return writeFlag(true);
  }

  if (Notification.permission === 'denied') return false;
  if (Notification.permission === 'default') {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return false;
  }
  return writeFlag(true);
}

type SentMap = Record<string, string[]>;

function readSent(): SentMap {
  try {
    const raw = window.localStorage.getItem(SENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as SentMap) : {};
  } catch {
    return {};
  }
}

function writeSent(map: SentMap): void {
  try {
    window.localStorage.setItem(SENT_KEY, JSON.stringify(map));
  } catch {
    // 记不住就会重复提醒一次，不影响数据本身。
  }
}

/** 每个任务每天只提醒一次，并顺手清掉三天前的记录。 */
function markSent(dayKey: string, id: string): void {
  const map = readSent();
  const ids = map[dayKey] ?? [];
  if (!ids.includes(id)) ids.push(id);
  map[dayKey] = ids;

  const keep = new Date();
  keep.setDate(keep.getDate() - 3);
  const floor = keyOf(keep);
  for (const key of Object.keys(map)) {
    if (key < floor) delete map[key];
  }
  writeSent(map);
}

function hasSent(dayKey: string, id: string): boolean {
  return (readSent()[dayKey] ?? []).includes(id);
}

/** '09:00' 落到某一天的具体时刻。 */
function atOf(day: Date, hm: string): number {
  const [h, m] = hm.split(':').map((part) => Number.parseInt(part, 10));
  const when = new Date(day);
  when.setHours(Number.isFinite(h) ? h : 0, Number.isFinite(m) ? m : 0, 0, 0);
  return when.getTime();
}

/**
 * 未来 24 小时内、还没定状态的时间块，整理成系统闹钟能用的清单。
 *
 * 只排一天多：排太远，用户改了计划还得等一天才生效；排太少，第二天早上起不来就没提醒了。
 */
export function nativeReminders(state: LifeState): NativeReminder[] {
  const now = Date.now();
  const list: NativeReminder[] = [];
  const days = [new Date(), new Date(now + 86_400_000)];

  for (const day of days) {
    const dayKey = keyOf(day);
    const statuses = state.days[dayKey]?.st ?? {};
    let items: ReturnType<typeof planFor> = [];
    try {
      items = planFor(state, day);
    } catch {
      continue;
    }
    for (const item of items) {
      const at = atOf(day, item.s);
      // 半分钟以内排不进去，系统闹钟本身也有延迟
      if (at <= now + 30_000) continue;
      if (statuses[item.id]) continue;
      if (!shouldRing(item, day, toMin(item.s))) continue;
      list.push({
        id: `${dayKey}-${item.id}`,
        at,
        title: `该做：${item.t}`,
        body: `${item.s}${item.e !== item.s ? `–${item.e}` : ''} · 最低：${minOf(state, item)}`,
      });
      if (list.length >= 60) return list;
    }
  }
  return list;
}

let lastSignature = '';

/** 把提醒排进系统闹钟。内容没变就不重复调用，免得每次 tick 都重建一遍。 */
export async function refreshNativeReminders(state: LifeState): Promise<void> {
  if (!IS_NATIVE) return;

  const on = reminderEnabled();
  const items = on ? nativeReminders(state) : [];
  const signature = JSON.stringify(items);
  if (signature === lastSignature) return;
  lastSignature = signature;

  try {
    if (!on) {
      await Reminder.clear();
      return;
    }
    const result = await Reminder.sync({ items });
    logDiag('info', `已排 ${result.count} 个提醒${result.exact ? '' : '（非精确）'}`);
  } catch (error) {
    // 排失败下次 tick 还会再试，清掉签名让它不跳过
    lastSignature = '';
    logDiag('warn', '排提醒失败', String(error));
  }
}

async function clearNativeReminders(): Promise<void> {
  if (!IS_NATIVE) return;
  lastSignature = '';
  try {
    await Reminder.clear();
  } catch (error) {
    logDiag('warn', '取消提醒失败', String(error));
  }
}

/** 每 60 秒看一次：网页版到点弹通知，App 版顺带刷新系统闹钟。 */
export function startReminderLoop(getState: () => LifeState): () => void {
  const tick = (): void => {
    const state = getState();

    // App 版：不管前台后台，只要有变化就把系统闹钟对齐
    if (IS_NATIVE) void refreshNativeReminders(state);

    if (!reminderEnabled()) return;
    if (document.visibilityState !== 'visible') return;
    if (!reminderSupported() || Notification.permission !== 'granted') return;

    const now = new Date();
    const dayKey = keyOf(now);
    const minutes = nowMinutes(now);
    const statuses = state.days[dayKey]?.st ?? {};

    for (const item of planFor(state, now)) {
      const start = toMin(item.s);
      // 只补「刚过点」的：打开应用时 09:00 的块不该在 23:00 还弹一次。
      if (minutes < start || minutes - start > 5) continue;
      if (statuses[item.id] || hasSent(dayKey, item.id)) continue;
      if (!shouldRing(item, now, start)) continue;
      try {
        const notification = new Notification(`该做：${item.t}`, {
          body: `${item.s}${item.e !== item.s ? `–${item.e}` : ''} · 最低：${minOf(state, item)}`,
          tag: `${dayKey}-${item.id}`,
          icon: `${import.meta.env.BASE_URL}icon-192.png`,
        });
        notification.onclick = () => {
          window.focus();
          notification.close();
        };
      } catch {
        // 某些浏览器在页面可见时不允许直接弹通知，忽略即可。
      }
      markSent(dayKey, item.id);
    }
  };

  // 从后台切回来时立刻补一次，不用等下一分钟的定时器。
  const onVisible = (): void => {
    if (document.visibilityState === 'visible') tick();
  };

  tick();
  const timer = window.setInterval(tick, 60_000);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

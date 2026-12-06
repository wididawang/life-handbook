// 到点提醒：只在本页开着、并且用户授权通知时生效。
// 纯前端的 PWA 没有后台推送，所以这里不承诺「关掉应用也能提醒」，
// 只在应用在前台、正好走到某块的开始时间时弹一条系统通知。

import { planFor, minOf } from './plan';
import type { LifeState } from './types';
import { keyOf, nowMinutes, toMin } from './time';

const ENABLED_KEY = 'lc_remind_v1';
const SENT_KEY = 'lc_reminded_v1';

function readFlag(): string | null {
  try {
    return window.localStorage.getItem(ENABLED_KEY);
  } catch {
    return null;
  }
}

export function reminderSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function reminderEnabled(): boolean {
  return readFlag() === '1';
}

/** 打开时顺便申请权限；用户拒绝就返回 false，不改开关。 */
export async function setReminderEnabled(on: boolean): Promise<boolean> {
  if (!on) {
    try {
      window.localStorage.setItem(ENABLED_KEY, '0');
    } catch {
      // 存不下就算了，本次会话仍按关闭处理。
    }
    return true;
  }
  if (!reminderSupported()) return false;
  if (Notification.permission === 'denied') return false;
  if (Notification.permission === 'default') {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return false;
  }
  try {
    window.localStorage.setItem(ENABLED_KEY, '1');
  } catch {
    return false;
  }
  return true;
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

/** 每分钟看一次：到点后 5 分钟内、还没定状态的那一块，弹一条通知。 */
export function startReminderLoop(getState: () => LifeState): () => void {
  const tick = (): void => {
    if (!reminderEnabled()) return;
    if (document.visibilityState !== 'visible') return;
    if (!reminderSupported() || Notification.permission !== 'granted') return;

    const now = new Date();
    const dayKey = keyOf(now);
    const minutes = nowMinutes(now);
    const state = getState();
    const statuses = state.days[dayKey]?.st ?? {};

    for (const item of planFor(state, now)) {
      const start = toMin(item.s);
      // 只补「刚过点」的：打开应用时 09:00 的块不该在 23:00 还弹一次。
      if (minutes < start || minutes - start > 5) continue;
      if (statuses[item.id] || hasSent(dayKey, item.id)) continue;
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

import type { Clock, DateKey, Weekday } from './types';

export const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** `YYYY-MM-DD` for a Date in local time. */
export const keyOf = (d: Date): DateKey =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** Parse a `YYYY-MM-DD` key into a local Date at midnight. */
export const parseKey = (k: DateKey): Date => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const todayKey = (): DateKey => keyOf(new Date());

/** `HH:mm` -> minutes since midnight. */
export const toMin = (clock: Clock): number => {
  const [h, m] = String(clock || '0:0').split(':');
  return Number(h) * 60 + Number(m);
};

/** Minutes since midnight -> `HH:mm` (wrapped into a day). */
export const hm = (minutes: number): Clock => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
};

export const nowMinutes = (d: Date = new Date()): number => d.getHours() * 60 + d.getMinutes();

/** Current local time as `HH:mm`. */
export const nowClock = (): Clock => {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

/** 0–100 的整数百分比；分母为 0 时算 0，省得每处都写一遍同样的除法。 */
export const pct = (done: number, total: number): number =>
  total > 0 ? Math.round((done / total) * 100) : 0;

export const weekdayOf = (d: Date): Weekday => d.getDay() as Weekday;

/** Saturday or Sunday. */
export const isRestDay = (d: Date): boolean => d.getDay() === 0 || d.getDay() === 6;

/** 周一开头的星期顺序：选日子、排七天概览都用它。 */
export const WEEK_ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const addDays = (d: Date, days: number): Date => {
  const next = new Date(d.getTime());
  next.setDate(next.getDate() + days);
  return next;
};

/** 当天零点；比较「哪天早于哪天」时先把时间抹平，避开时分秒的干扰。 */
export const startOfDay = (d: Date): Date => {
  const next = new Date(d.getTime());
  next.setHours(0, 0, 0, 0);
  return next;
};

/** Monday of the week containing `d`. */
export const startOfWeek = (d: Date): Date => {
  const next = new Date(d.getTime());
  next.setDate(next.getDate() + (next.getDay() === 0 ? -6 : 1 - next.getDay()));
  next.setHours(0, 0, 0, 0);
  return next;
};

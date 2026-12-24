// 日历与日程纯函数：日期网格、时间校验与排序。所有日期用本地日历键 YYYY-MM-DD，时间用本地 HH:mm。
import {
  WEEKDAY_LABELS,
  addDays,
  daysBetween,
  isValidDateKey,
  keyOf,
  pad2,
  parseKey,
  startOfWeek,
} from '../time';
import type { CalendarEvent, DateKey } from './types';

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isValidTime = (value: unknown): value is string =>
  typeof value === 'string' && TIME_RE.test(value);

export const timeToMinutes = (time: string | null | undefined): number => {
  if (!isValidTime(time)) return Number.POSITIVE_INFINITY;
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** 时间范围文案：全天 / 09:00–10:30 / 14:00。 */
export function formatTimeRange(
  startTime: string | null,
  endTime: string | null,
  allDay = false,
): string {
  if (allDay) return '全天';
  if (!startTime) return '时间待定';
  if (endTime) return `${startTime}–${endTime}`;
  return startTime;
}

export function eventTimeLabel(event: CalendarEvent): string {
  return formatTimeRange(event.startTime, event.endTime, event.allDay);
}

/** 同一天内：全天日程在前，其余按开始时间升序，再按结束时间、创建时间稳定排序。 */
export function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  const am = timeToMinutes(a.startTime);
  const bm = timeToMinutes(b.startTime);
  if (am !== bm) return am - bm;
  const ae = timeToMinutes(a.endTime);
  const be = timeToMinutes(b.endTime);
  if (ae !== be) return ae - be;
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

export function sortEvents(events: CalendarEvent[]): CalendarEvent[] {
  return [...events].sort(compareEvents);
}

export function eventsOnDate(events: CalendarEvent[], dateKey: DateKey): CalendarEvent[] {
  return sortEvents(events.filter((event) => event.date === dateKey));
}

/** 日期键加减天数（按本地日历，跨月/跨年/夏令时都安全）。 */
export function shiftDateKey(dateKey: DateKey, delta: number): DateKey {
  const safe = isValidDateKey(dateKey) ? dateKey : keyOf(new Date());
  return keyOf(addDays(parseKey(safe), delta));
}

export interface CalendarCell {
  dateKey: DateKey;
  day: number;
  /** 是否属于当前月（周视图/月视图用来淡化非本月日期）。 */
  inMonth: boolean;
  /** 0=周日 … 6=周六 */
  weekday: number;
}

export function monthKeyOf(year: number, monthIndex: number): string {
  return `${year}-${pad2(monthIndex + 1)}`;
}

/** 月视图 6×7 网格，周一开头，与开始日期无关地保持固定 42 格高度。 */
export function monthMatrix(year: number, monthIndex: number): CalendarCell[][] {
  const first = new Date(year, monthIndex, 1);
  let cursor = startOfWeek(first);
  const weeks: CalendarCell[][] = [];
  for (let w = 0; w < 6; w += 1) {
    const row: CalendarCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      row.push({
        dateKey: keyOf(cursor),
        day: cursor.getDate(),
        inMonth: cursor.getFullYear() === year && cursor.getMonth() === monthIndex,
        weekday: cursor.getDay(),
      });
      cursor = addDays(cursor, 1);
    }
    weeks.push(row);
  }
  return weeks;
}

/** 某天所在自然周（周一→周日）的 7 个日期键。 */
export function weekDates(dateKey: DateKey): DateKey[] {
  const start = startOfWeek(parseKey(isValidDateKey(dateKey) ? dateKey : keyOf(new Date())));
  return Array.from({ length: 7 }, (_, index) => keyOf(addDays(start, index)));
}

export function shiftMonth(
  year: number,
  monthIndex: number,
  delta: number,
): { year: number; monthIndex: number } {
  const next = new Date(year, monthIndex + delta, 1);
  return { year: next.getFullYear(), monthIndex: next.getMonth() };
}

export function weekdayShortOf(dateKey: DateKey): string {
  return WEEKDAY_LABELS[parseKey(dateKey).getDay()];
}

/** 12月24日 */
export function shortDateLabel(dateKey: DateKey): string {
  const d = parseKey(dateKey);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 今天 / 明天 / 昨天 / 12月24日 周四 */
export function relativeDateLabel(dateKey: DateKey, today: DateKey): string {
  const diff = daysBetween(today, dateKey);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === -1) return '昨天';
  const d = parseKey(dateKey);
  return `${d.getFullYear() === parseKey(today).getFullYear() ? '' : `${d.getFullYear()}年`}${d.getMonth() + 1}月${d.getDate()}日 ${weekdayShortOf(dateKey)}`;
}

/** 从今天之后开始、withinDays 天内的近期日程（默认不含今天，按日期时间排序）。 */
export function upcomingEvents(
  events: CalendarEvent[],
  today: DateKey,
  withinDays = 7,
): CalendarEvent[] {
  return sortEvents(
    events.filter((event) => {
      const diff = daysBetween(today, event.date);
      return diff > 0 && diff <= withinDays;
    }),
  );
}

/** 待办按日期 + 手动排序号排序。 */
export function compareTodos(
  a: { date: DateKey; order: number; createdAt: string; id: string },
  b: { date: DateKey; order: number; createdAt: string; id: string },
): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  if (a.order !== b.order) return a.order - b.order;
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}
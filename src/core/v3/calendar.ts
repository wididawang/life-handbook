// 日历与日程纯函数：日期网格、时间校验、单条跨天事件覆盖与排序。
// 所有日期用本地日历键 YYYY-MM-DD，时间用本地 HH:mm；日期比较使用标准化日期键，日期加减使用本地日历算法。
import {
  WEEKDAY_LABELS,
  addDays,
  addDaysToKey,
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

/** 日程结束日期（含当天）；旧单日日程缺少 endDate 或值非法时按 date 处理。 */
export function eventEndDate(event: CalendarEvent): DateKey {
  const end = event.endDate;
  return end && isValidDateKey(end) && end >= event.date ? end : event.date;
}

export function isMultiDayEvent(event: CalendarEvent): boolean {
  return eventEndDate(event) > event.date;
}

/** 单条事件是否覆盖某一天（含开始日与结束日）。 */
export function eventCoversDate(event: CalendarEvent, dateKey: DateKey): boolean {
  if (!isValidDateKey(dateKey) || !isValidDateKey(event.date)) return false;
  return event.date <= dateKey && dateKey <= eventEndDate(event);
}

/** 事件总天数（至少 1 天，按日历日计算）。 */
export function eventDurationDays(event: CalendarEvent): number {
  const days = daysBetween(event.date, eventEndDate(event));
  return Number.isFinite(days) && days >= 0 ? days + 1 : 1;
}

/** 指定日期是事件的第几天（1-based）。 */
export function eventDayNumber(event: CalendarEvent, dateKey: DateKey): number {
  const days = daysBetween(event.date, dateKey);
  if (!Number.isFinite(days)) return 1;
  return Math.min(eventDurationDays(event), Math.max(1, days + 1));
}

/** 完整日期时间比较：先比 YYYY-MM-DD 日期键，再比当天分钟数；不依赖毫秒时间戳或时区转换。 */
export function compareEventDateTime(
  dateA: DateKey,
  timeA: string | null,
  dateB: DateKey,
  timeB: string | null,
): number {
  if (dateA !== dateB) return dateA < dateB ? -1 : 1;
  const a = timeToMinutes(timeA);
  const b = timeToMinutes(timeB);
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** 同一天内：全天日程在前，其余按开始时间升序，再按结束时间、开始日期、创建时间稳定排序。 */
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

/** 覆盖某一天的全部事件：跨天事件在涉及的每一天都返回，但同一条记录只返回一次。 */
export function eventsOnDate(events: CalendarEvent[], dateKey: DateKey): CalendarEvent[] {
  return sortEvents(events.filter((event) => eventCoversDate(event, dateKey)));
}

export type EventTimingStatus = 'ongoing' | 'upcoming';

export interface NextTimedEvent {
  event: CalendarEvent;
  status: EventTimingStatus;
}

/**
 * 当天下一项有时间的日程，带明确状态：
 * - ongoing：已经开始的单日/跨天事件，或跨天持续到今天且尚未结束的事件；
 * - upcoming：今天尚未开始的事件。
 * 全天日程不算“下一项时间”，但今日日程列表仍会按覆盖日期显示。
 */
export function nextTimedEventOnDate(events: CalendarEvent[], now: Date): NextTimedEvent | null {
  const dateKey = keyOf(now);
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const candidates: NextTimedEvent[] = [];

  for (const event of eventsOnDate(events, dateKey)) {
    if (event.allDay || !isValidTime(event.startTime)) continue;
    const endDate = eventEndDate(event);
    const endTime = event.endTime && isValidTime(event.endTime) ? event.endTime : null;
    let status: EventTimingStatus | null = null;

    if (event.date < dateKey) {
      // 昨天或更早开始、今天仍在覆盖范围内的跨天事件。
      if (endDate > dateKey) status = 'ongoing';
      else if (endDate === dateKey) {
        if (!endTime || timeToMinutes(endTime) > minutesNow) status = 'ongoing';
      }
    } else {
      // 今天开始的事件：先看是否未开始，再看是否正在进行。
      const start = timeToMinutes(event.startTime);
      if (start >= minutesNow) status = 'upcoming';
      else if (endDate > dateKey) status = 'ongoing';
      else if (endTime && timeToMinutes(endTime) > minutesNow) status = 'ongoing';
      // 没有结束时间且开始时间已过去：保持旧行为，不算下一项。
    }

    if (status) candidates.push({ event, status });
  }

  candidates.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'ongoing' ? -1 : 1;
    return (
      compareEventDateTime(a.event.date, a.event.startTime, b.event.date, b.event.startTime) ||
      a.event.id.localeCompare(b.event.id)
    );
  });
  return candidates[0] ?? null;
}

/** 日程行在指定日期上的上下文文案：区分开始日、持续中、结束日，不把昨天的开始时间当成今天开始。 */
export function formatEventDayLabel(event: CalendarEvent, dateKey: DateKey): string {
  const end = eventEndDate(event);
  if (end === event.date) return eventTimeLabel(event);
  const total = eventDurationDays(event);
  const day = eventDayNumber(event, dateKey);
  if (event.allDay) {
    return day === 1 || day === total
      ? `全天 · 第 ${day}/${total} 天`
      : `持续中 · 第 ${day}/${total} 天`;
  }
  if (day === 1) return `${event.startTime ?? ''} 起 · 共 ${total} 天`;
  if (day === total) {
    return event.endTime ? `至 ${event.endTime} 止 · 第 ${day}/${total} 天` : `持续中 · 第 ${day}/${total} 天`;
  }
  return `持续中 · 第 ${day}/${total} 天`;
}

/** 日期键加减天数（按本地日历，跨月/跨年/夏令时都安全）。 */
export function shiftDateKey(dateKey: DateKey, delta: number): DateKey {
  const safe = isValidDateKey(dateKey) ? dateKey : keyOf(new Date());
  return addDaysToKey(safe, delta);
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

/**
 * 首页“未来 7 天”日程列表：
 * - 查询窗口为今天至第 7 天（包含首尾）；
 * - 展示未来 7 天内开始的事件，以及今天已经进行且结束日期晚于今天的跨天事件；
 * - 今天结束的单日/普通日程不再出现在未来列表；每条事件按原始 id 去重。
 */
export function upcomingEvents(
  events: CalendarEvent[],
  today: DateKey,
  withinDays = 7,
): CalendarEvent[] {
  if (!isValidDateKey(today) || !Number.isFinite(withinDays) || withinDays <= 0) return [];
  const lastDay = addDaysToKey(today, Math.floor(withinDays));
  const unique = new Map<string, CalendarEvent>();
  for (const event of events) {
    if (!isValidDateKey(event.date)) continue;
    const end = eventEndDate(event);
    const startsInWindow = event.date > today && event.date <= lastDay;
    const ongoingAcrossToday = event.date <= today && end > today;
    if (startsInWindow || ongoingAcrossToday) unique.set(event.id, event);
  }
  return sortEvents([...unique.values()]);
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
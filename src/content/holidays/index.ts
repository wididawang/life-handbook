// 节日/假日数据统一出口：按类别与地区查询，不把法定节假日、调休休息日、调休工作日、传统节日、国际纪念日混在一起。
import type { DateKey, HolidayRegion } from '../../core/v3/types';
import { parseKey } from '../../core/time';
import { CN_HOLIDAYS } from './cn';
import { INTERNATIONAL_DAYS } from './international';
import { JP_HOLIDAYS, JP_TRADITIONAL_FESTIVALS } from './jp';
import type { DayFact, HolidayRange, HolidayYear, JapanHolidayCategory, JapanHolidayYear } from './types';

export type {
  DayFact,
  DayFactKind,
  HolidayRange,
  HolidayYear,
  JapanHolidayCategory,
  JapanHolidayEntry,
  JapanHolidayYear,
  WorkdayOverride,
} from './types';
export { CN_HOLIDAYS } from './cn';
export { JP_HOLIDAYS, JP_TRADITIONAL_FESTIVALS } from './jp';
export { INTERNATIONAL_DAYS } from './international';

/** 某地区某年是否有可用的官方年度数据（缺失年份不编造）。 */
export function hasOfficialHolidayData(region: HolidayRegion, year: number): boolean {
  return region === 'CN' ? Boolean(CN_HOLIDAYS[year]) : Boolean(JP_HOLIDAYS[year]);
}

/** 中国官方放假区间覆盖判断：返回命中的假日名称。 */
export function cnHolidayNameOn(dateKey: DateKey): string | null {
  const year = Number(dateKey.slice(0, 4));
  const data: HolidayYear | undefined = CN_HOLIDAYS[year];
  if (!data) return null;
  const hit = data.ranges.find((range) => range.start <= dateKey && dateKey <= range.end);
  return hit ? hit.name : null;
}

export type CnHolidayDayKind = 'statutory' | 'adjusted-rest';

/**
 * 中国放假区间内的逐日分类：
 * - 法定日期清单内 → statutory（法定节假日）
 * - 区间内非法定且为周一至周五 → adjusted-rest（调休休息日）
 * - 区间内原本的周六/周日 → null（普通周末，不生成假期事实）
 */
export function cnHolidayKindOn(dateKey: DateKey): { name: string; kind: CnHolidayDayKind } | null {
  const year = Number(dateKey.slice(0, 4));
  const data: HolidayYear | undefined = CN_HOLIDAYS[year];
  if (!data) return null;
  const hit = data.ranges.find((range) => range.start <= dateKey && dateKey <= range.end);
  if (!hit) return null;
  if (hit.statutoryDates.includes(dateKey)) return { name: hit.name, kind: 'statutory' };
  const weekday = parseKey(dateKey).getDay();
  if (weekday === 0 || weekday === 6) return null;
  return { name: hit.name, kind: 'adjusted-rest' };
}

export function cnWorkdayOn(dateKey: DateKey): { name: string } | null {
  const year = Number(dateKey.slice(0, 4));
  const data = CN_HOLIDAYS[year];
  if (!data) return null;
  const hit = data.workdays.find((workday) => workday.date === dateKey);
  return hit ? { name: hit.name } : null;
}

export function cnHolidayRangesForYear(year: number): HolidayRange[] {
  return CN_HOLIDAYS[year]?.ranges ?? [];
}

/** 日本国民祝日/法定休日查询（保留原始类别，供展示统一归入日本法定休息日大类）。 */
export function jpHolidayOn(
  dateKey: DateKey,
): { name: string; zh: string; category: JapanHolidayCategory; note?: string } | null {
  const year = Number(dateKey.slice(0, 4));
  const data: JapanHolidayYear | undefined = JP_HOLIDAYS[year];
  if (!data) return null;
  const hit = data.days.find((day) => day.date === dateKey);
  return hit
    ? { name: hit.name, zh: hit.zh, category: hit.category, note: hit.note }
    : null;
}

export function jpTraditionalFestivalsOn(month: number, day: number): string[] {
  return JP_TRADITIONAL_FESTIVALS.filter((item) => item.month === month && item.day === day).map(
    (item) => item.name,
  );
}

export function internationalDaysOn(month: number, day: number): string[] {
  return INTERNATIONAL_DAYS.filter((item) => item.month === month && item.day === day).map((item) => item.name);
}

export type { DayFact as PublicDayFact };
export type { HolidayRegion };
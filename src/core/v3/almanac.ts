// 日期事实聚合：公历/农历/传统节日/法定假日/调休/国际纪念日。
// 所有判断为纯函数：不请求网络、不依赖设备时区数据库；农历转换使用 solarlunar 1900–2100 数据。
import solarLunar, { type SolarLunarResult } from 'solarlunar';
import { addDays, isValidDateKey, keyOf, pad2, parseKey } from '../time';
import {
  cnHolidayKindOn,
  cnWorkdayOn,
  internationalDaysOn,
  jpHolidayOn,
  jpTraditionalFestivalsOn,
  type DayFact,
  type DayFactKind,
} from '../../content/holidays';
import type { DateKey, HolidayRegion, ObservanceRegion } from './types';

export interface LunarInfo {
  year: number;
  month: number;
  day: number;
  isLeap: boolean;
  monthCn: string;
  dayCn: string;
  /** 干支年，例如「丙午」。 */
  yearGanZhi: string;
  /** 当天交节的二十四节气名；不是节气日则为 null。 */
  solarTerm: string | null;
  /** 中文展示，例如「正月初一」「闰六月初一」。 */
  display: string;
}

export const HOLIDAY_REGION_OPTIONS: { id: HolidayRegion; label: string; desc: string }[] = [
  { id: 'CN', label: '中国节日与假期', desc: '中国法定节假日、调休上班与农历传统节日' },
  { id: 'JP', label: '日本节日与假日', desc: '日本国民祝日、法定休日与民间传统节日' },
];

/** 设备语言 → 默认节日地区：日文优先日本，其余（中文及其他）默认中国。 */
export function detectHolidayRegions(language?: string): HolidayRegion[] {
  const lang =
    language ?? (typeof navigator !== 'undefined' && typeof navigator.language === 'string' ? navigator.language : '');
  return /^ja(?:-|_|$)/i.test(lang) ? ['JP'] : ['CN'];
}

/** 过滤非法值、去重，保持 CN 在 JP 前的固定顺序；不做空值兜底。 */
export function sanitizeHolidayRegions(value: unknown): HolidayRegion[] {
  if (!Array.isArray(value)) return [];
  const set = new Set<HolidayRegion>();
  for (const item of value) {
    if (item === 'CN' || item === 'JP') set.add(item);
  }
  return (['CN', 'JP'] as HolidayRegion[]).filter((region) => set.has(region));
}

/** 旧数据缺失/非法时按设备语言补默认值；已有合法选择完全保留。 */
export function normalizeHolidayRegions(value: unknown, language?: string): HolidayRegion[] {
  const clean = sanitizeHolidayRegions(value);
  return clean.length ? clean : detectHolidayRegions(language);
}

export function holidayRegionLabel(region: ObservanceRegion): string {
  if (region === 'CN') return '中国';
  if (region === 'JP') return '日本';
  if (region === 'CALENDAR') return '历法';
  return '国际';
}

export function dayFactKindLabel(kind: DayFactKind): string {
  switch (kind) {
    case 'statutory-holiday':
      return '法定节假日';
    case 'adjusted-rest-day':
      return '调休休息日';
    case 'adjusted-workday':
      return '调休工作日';
    case 'traditional-festival':
      return '传统节日';
    case 'public-holiday':
      return '日本法定休息日';
    case 'international-day':
      return '国际纪念日';
    case 'solar-term':
      return '节气';
  }
}

const SOLAR_LUNAR_MIN_YEAR = 1900;
const SOLAR_LUNAR_MAX_YEAR = 2100;

function rawLunarOf(dateKey: DateKey): SolarLunarResult | null {
  if (!isValidDateKey(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  if (y < SOLAR_LUNAR_MIN_YEAR || y > SOLAR_LUNAR_MAX_YEAR) return null;
  const result = solarLunar.solar2lunar(y, m, d);
  return result === -1 ? null : result;
}

/** 公历日期 → 农历信息；超出 solarlunar 支持的 1900–2100 范围时返回 null。 */
export function lunarDateOf(dateKey: DateKey): LunarInfo | null {
  const raw = rawLunarOf(dateKey);
  if (!raw) return null;
  return {
    year: raw.lYear,
    month: raw.lMonth,
    day: raw.lDay,
    isLeap: raw.isLeap,
    monthCn: raw.monthCn,
    dayCn: raw.dayCn,
    yearGanZhi: raw.gzYear,
    solarTerm: raw.isTerm && raw.term ? raw.term : null,
    display: `${raw.monthCn}${raw.dayCn}`,
  };
}

/** 中国传统农历节日（非闰月；除夕单独按次日是否正月初一判断）。 */
const CN_LUNAR_FESTIVALS: { month: number; day: number; name: string }[] = [
  { month: 1, day: 1, name: '春节' },
  { month: 1, day: 15, name: '元宵节' },
  { month: 2, day: 2, name: '龙抬头' },
  { month: 3, day: 3, name: '上巳节' },
  { month: 5, day: 5, name: '端午节' },
  { month: 7, day: 7, name: '七夕节' },
  { month: 7, day: 15, name: '中元节' },
  { month: 8, day: 15, name: '中秋节' },
  { month: 9, day: 9, name: '重阳节' },
  { month: 10, day: 1, name: '寒衣节' },
  { month: 10, day: 15, name: '下元节' },
  { month: 12, day: 8, name: '腊八节' },
  { month: 12, day: 23, name: '小年' },
];

function cnTraditionalFestivalsOf(dateKey: DateKey): string[] {
  const raw = rawLunarOf(dateKey);
  if (!raw) return [];
  const out: string[] = [];
  if (!raw.isLeap) {
    for (const item of CN_LUNAR_FESTIVALS) {
      if (raw.lMonth === item.month && raw.lDay === item.day) out.push(item.name);
    }
  }
  // 除夕：次日是农历正月初一（含腊月只有二十九的年份）。
  const nextKey = keyOf(addDays(parseKey(dateKey), 1));
  const next = rawLunarOf(nextKey);
  if (next && next.lMonth === 1 && next.lDay === 1) out.push('除夕');
  // 清明、冬至属于节气型传统节日，由 solarlunar 的节气数据判断，不用固定公历日期猜。
  if (raw.isTerm && (raw.term === '清明' || raw.term === '冬至')) out.push(raw.term);
  return out;
}

const KIND_ORDER: Record<DayFactKind, number> = {
  'statutory-holiday': 0,
  'public-holiday': 0,
  'adjusted-rest-day': 1,
  'adjusted-workday': 2,
  'traditional-festival': 3,
  'solar-term': 4,
  'international-day': 5,
};

const REGION_ORDER: Record<ObservanceRegion, number> = { CN: 0, JP: 1, CALENDAR: 2, INTL: 3 };

function sortFacts(facts: DayFact[]): DayFact[] {
  return facts.sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      REGION_ORDER[a.region] - REGION_ORDER[b.region] ||
      a.name.localeCompare(b.name, 'zh-Hans-CN'),
  );
}

/**
 * 某一天的全部日期事实。
 * - regions 只控制中国/日本地区资料；国际纪念日始终返回，但始终标记为非假日。
 * - 年度官方数据缺失时，不返回任何猜测的法定假期或调休上班。
 */
export function getDayFacts(dateKey: DateKey, regions: HolidayRegion[]): DayFact[] {
  if (!isValidDateKey(dateKey)) return [];
  const [, month, day] = dateKey.split('-').map(Number);
  const active = new Set(sanitizeHolidayRegions(regions));
  const facts: DayFact[] = [];

  if (active.has('CN')) {
    const holiday = cnHolidayKindOn(dateKey);
    if (holiday?.kind === 'statutory') {
      facts.push({
        id: `cn-holiday:${dateKey}:${holiday.name}`,
        date: dateKey,
        name: holiday.name,
        kind: 'statutory-holiday',
        region: 'CN',
        isPublicHoliday: true,
        isWorkday: false,
        note: '按国办年度放假安排（法定节假日）',
      });
    } else if (holiday?.kind === 'adjusted-rest') {
      facts.push({
        id: `cn-rest:${dateKey}:${holiday.name}`,
        date: dateKey,
        name: `${holiday.name}调休休息日`,
        kind: 'adjusted-rest-day',
        region: 'CN',
        isPublicHoliday: false,
        isWorkday: false,
        note: '按国办年度放假安排调休形成的休息日，不是法定节假日',
      });
    } else {
      const workday = cnWorkdayOn(dateKey);
      if (workday) {
        facts.push({
          id: `cn-workday:${dateKey}:${workday.name}`,
          date: dateKey,
          name: workday.name,
          kind: 'adjusted-workday',
          region: 'CN',
          isPublicHoliday: false,
          isWorkday: true,
          note: '按国办年度调休安排',
        });
      }
    }
    for (const name of cnTraditionalFestivalsOf(dateKey)) {
      facts.push({
        id: `cn-traditional:${dateKey}:${name}`,
        date: dateKey,
        name,
        kind: 'traditional-festival',
        region: 'CN',
        isPublicHoliday: false,
        isWorkday: false,
        note: '农历/节气推算，不一定是法定假日',
      });
    }
  }

  if (active.has('JP')) {
    const jp = jpHolidayOn(dateKey);
    if (jp) {
      const displayName = jp.category === 'national-holiday' ? `${jp.name}（${jp.zh}）` : jp.zh;
      const categoryLabel =
        jp.category === 'national-holiday'
          ? '国民祝日'
          : jp.category === 'substitute-holiday'
            ? '振替休日'
            : '国民休日';
      facts.push({
        id: `jp-holiday:${dateKey}:${jp.category}:${jp.name}`,
        date: dateKey,
        name: displayName,
        kind: 'public-holiday',
        region: 'JP',
        isPublicHoliday: true,
        isWorkday: false,
        note: jp.note ? `${categoryLabel} · ${jp.note}` : categoryLabel,
      });
    }
    for (const name of jpTraditionalFestivalsOn(month, day)) {
      facts.push({
        id: `jp-traditional:${dateKey}:${name}`,
        date: dateKey,
        name,
        kind: 'traditional-festival',
        region: 'JP',
        isPublicHoliday: false,
        isWorkday: false,
        note: '日本民间传统节日，不放假',
      });
    }
  }

  const lunar = lunarDateOf(dateKey);
  if (lunar?.solarTerm) {
    facts.push({
      id: `solar-term:${dateKey}:${lunar.solarTerm}`,
      date: dateKey,
      name: lunar.solarTerm,
      kind: 'solar-term',
      region: 'CALENDAR',
      isPublicHoliday: false,
      isWorkday: false,
      note: '二十四节气，不属于法定假日',
    });
  }

  for (const name of internationalDaysOn(month, day)) {
    facts.push({
      id: `intl:${dateKey}:${name}`,
      date: dateKey,
      name,
      kind: 'international-day',
      region: 'INTL',
      isPublicHoliday: false,
      isWorkday: false,
      note: '国际纪念日，不是法定假日',
    });
  }

  return sortFacts(facts);
}

/** 接下来 days 天内（不含今天，含第 days 天）的日期事实，按日期升序。 */
export function getUpcomingFacts(dateKey: DateKey, regions: HolidayRegion[], days: number): DayFact[] {
  if (!isValidDateKey(dateKey) || !Number.isFinite(days) || days <= 0) return [];
  const safeDays = Math.min(366, Math.floor(days));
  const start = parseKey(dateKey);
  const out: DayFact[] = [];
  for (let offset = 1; offset <= safeDays; offset += 1) {
    const next = keyOf(addDays(start, offset));
    out.push(...getDayFacts(next, regions));
  }
  return out;
}

/** 下一个非「调休工作日」、非「节气」的节日/假日事实（用于首页倒计时）；找不到返回 null。 */
export function nextFestivalFact(
  dateKey: DateKey,
  regions: HolidayRegion[],
  withinDays = 60,
): DayFact | null {
  const upcoming = getUpcomingFacts(dateKey, regions, withinDays);
  return (
    upcoming.find((fact) => fact.kind !== 'adjusted-workday' && fact.kind !== 'solar-term') ??
    null
  );
}

export function formatMonthDay(dateKey: DateKey): string {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${m}月${d}日`;
}

export function formatYmdDot(dateKey: DateKey): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return `${y}.${pad2(m)}.${pad2(d)}`;
}
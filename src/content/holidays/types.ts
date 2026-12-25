// 节日与纪念日数据模型：法定节假日、调休休息日、调休工作日、传统节日、日本法定休息日、国际纪念日、节气严格分类型存储。
import type { DateKey, ObservanceRegion } from '../../core/v3/types';

export type DayFactKind =
  | 'statutory-holiday'
  | 'adjusted-rest-day'
  | 'adjusted-workday'
  | 'traditional-festival'
  | 'public-holiday'
  | 'international-day'
  | 'solar-term';

/** 某一天的一条日期事实：同一日期可以同时有多条（例如春节 + 法定节假日 + 国际纪念日）。 */
export interface DayFact {
  id: string;
  date: DateKey;
  name: string;
  kind: DayFactKind;
  region: ObservanceRegion;
  isPublicHoliday: boolean;
  isWorkday: boolean;
  note?: string;
}

export interface HolidayRange {
  name: string;
  /** 放假起始日期（含） */
  start: DateKey;
  /** 放假结束日期（含） */
  end: DateKey;
  /** 法律规定的法定节假日日期（含）；区间内其余工作日由官方调休安排形成休息日。 */
  statutoryDates: DateKey[];
}

export interface WorkdayOverride {
  date: DateKey;
  name: string;
}

export interface HolidayYear {
  year: number;
  source: string;
  /** 官方通知链接。 */
  sourceUrl: string;
  /** 官方通知发布日期。 */
  publishedAt: DateKey;
  /** 本数据核验日期。 */
  verifiedAt: DateKey;
  ranges: HolidayRange[];
  workdays: WorkdayOverride[];
}

/** 日本法定休息日原始类别：国民祝日 / 振替休日（祝日法第3条第2项） / 国民休日（第3条第3项）。 */
export type JapanHolidayCategory = 'national-holiday' | 'substitute-holiday' | 'citizens-holiday';

export interface JapanHolidayEntry {
  date: DateKey;
  /** 日本内阁府年度表上的原始名称（休日类保持官方「休日」）。 */
  name: string;
  /** 中文准确名称（振替休日 / 国民休日等）。 */
  zh: string;
  category: JapanHolidayCategory;
  note?: string;
}

export interface JapanHolidayYear {
  source: string;
  sourceUrl: string;
  /** 内阁府年度页面未单列发布日期时留空，不编造。 */
  publishedAt: DateKey | null;
  verifiedAt: DateKey;
  days: JapanHolidayEntry[];
}
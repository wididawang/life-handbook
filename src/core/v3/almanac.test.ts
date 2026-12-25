import { describe, expect, it } from 'vitest';
import { addDaysToKey } from '../time';
import { CN_HOLIDAYS, JP_HOLIDAYS } from '../../content/holidays';
import {
  dayFactKindLabel,
  detectHolidayRegions,
  getDayFacts,
  getUpcomingFacts,
  holidayRegionLabel,
  lunarDateOf,
  nextFestivalFact,
  normalizeHolidayRegions,
  sanitizeHolidayRegions,
} from './almanac';

describe('节日地区偏好', () => {
  it('设备语言：中文默认中国、日文默认日本、其他默认中国', () => {
    expect(detectHolidayRegions('zh-CN')).toEqual(['CN']);
    expect(detectHolidayRegions('zh-Hans')).toEqual(['CN']);
    expect(detectHolidayRegions('ja-JP')).toEqual(['JP']);
    expect(detectHolidayRegions('ja')).toEqual(['JP']);
    expect(detectHolidayRegions('en-US')).toEqual(['CN']);
  });

  it('已有合法选择完全保留；缺失或非法时才按设备语言补默认', () => {
    expect(normalizeHolidayRegions(['JP'], 'zh-CN')).toEqual(['JP']);
    expect(normalizeHolidayRegions(['JP', 'CN'], 'zh-CN')).toEqual(['CN', 'JP']);
    expect(normalizeHolidayRegions(undefined, 'ja-JP')).toEqual(['JP']);
    expect(normalizeHolidayRegions(undefined, 'zh-CN')).toEqual(['CN']);
    expect(normalizeHolidayRegions([], 'ja-JP')).toEqual(['JP']);
    expect(normalizeHolidayRegions(['US', 'JP'], 'zh-CN')).toEqual(['JP']);
  });

  it('sanitizeHolidayRegions 过滤未知值、去重并固定顺序', () => {
    expect(sanitizeHolidayRegions(['JP', 'JP', 'CN', 'US'])).toEqual(['CN', 'JP']);
    expect(sanitizeHolidayRegions('CN')).toEqual([]);
  });
});

describe('农历日期（solarlunar 1900–2100）', () => {
  it('已知春节与除夕：2026 春节 2 月 17 日，除夕 2 月 16 日（腊月廿九）', () => {
    expect(lunarDateOf('2026-02-17')).toMatchObject({
      year: 2026,
      month: 1,
      day: 1,
      isLeap: false,
      display: '正月初一',
    });
    expect(lunarDateOf('2026-02-16')).toMatchObject({
      year: 2025,
      month: 12,
      day: 29,
      display: '腊月廿九',
    });
    const facts = getDayFacts('2026-02-16', ['CN']);
    expect(facts.some((f) => f.name === '除夕' && f.kind === 'traditional-festival')).toBe(true);
    const spring = getDayFacts('2026-02-17', ['CN']);
    expect(spring.some((f) => f.name === '春节' && f.kind === 'traditional-festival')).toBe(true);
  });

  it('2024 年除夕为腊月三十，2024 春节为 2 月 10 日', () => {
    expect(lunarDateOf('2024-02-09')).toMatchObject({ month: 12, day: 30 });
    expect(lunarDateOf('2024-02-10')).toMatchObject({ year: 2024, month: 1, day: 1 });
    expect(getDayFacts('2024-02-09', ['CN']).some((f) => f.name === '除夕')).toBe(true);
    expect(getDayFacts('2024-02-10', ['CN']).some((f) => f.name === '春节')).toBe(true);
  });

  it('闰月：2025-07-25 为闰六月初一，闰月不误判成普通六月节日', () => {
    expect(lunarDateOf('2025-07-25')).toMatchObject({
      month: 6,
      day: 1,
      isLeap: true,
      display: '闰六月初一',
    });
  });

  it('端午节、中秋节按农历计算', () => {
    expect(lunarDateOf('2026-06-19')).toMatchObject({ month: 5, day: 5 });
    expect(getDayFacts('2026-06-19', ['CN']).some((f) => f.name === '端午节')).toBe(true);
    expect(lunarDateOf('2026-09-25')).toMatchObject({ month: 8, day: 15 });
    expect(getDayFacts('2026-09-25', ['CN']).some((f) => f.name === '中秋节')).toBe(true);
  });

  it('清明节与冬至按节气识别', () => {
    expect(getDayFacts('2026-04-05', ['CN']).some((f) => f.name === '清明节')).toBe(true);
    expect(getDayFacts('2026-12-22', ['CN']).some((f) => f.name === '冬至')).toBe(true);
  });

  it('超出 1900–2100 范围返回 null，不崩溃也不乱算', () => {
    expect(lunarDateOf('1899-12-31')).toBeNull();
    expect(lunarDateOf('2101-01-01')).toBeNull();
    expect(lunarDateOf('')).toBeNull();
  });
});

describe('中国法定节假日与调休上班（与农历传统节日分开）', () => {
  it('2026 元旦假期与 1 月 4 日调休上班属于不同类别', () => {
    const holiday = getDayFacts('2026-01-01', ['CN']);
    expect(holiday.some((f) => f.kind === 'statutory-holiday' && f.name === '元旦' && f.isPublicHoliday)).toBe(true);
    const workday = getDayFacts('2026-01-04', ['CN']);
    expect(workday.some((f) => f.kind === 'adjusted-workday' && f.isWorkday)).toBe(true);
    expect(workday.some((f) => f.isPublicHoliday)).toBe(false);
  });

  it('2026 春节：法定节假日 / 调休休息日 / 调休工作日 / 普通周末分开', () => {
    const statutory = getDayFacts('2026-02-16', ['CN']);
    expect(statutory.some((f) => f.kind === 'statutory-holiday' && f.name === '春节' && f.isPublicHoliday)).toBe(true);
    expect(getDayFacts('2026-02-18', ['CN']).some((f) => f.kind === 'statutory-holiday' && f.name === '春节')).toBe(true);
    // 2/20（周五）与 2/23（周一）是假期区间内非法定的工作日调休休息日。
    for (const date of ['2026-02-20', '2026-02-23']) {
      const rest = getDayFacts(date, ['CN']);
      const fact = rest.find((f) => f.kind === 'adjusted-rest-day');
      expect(fact?.name).toContain('春节');
      expect(fact?.isPublicHoliday).toBe(false);
      expect(rest.some((f) => f.kind === 'statutory-holiday')).toBe(false);
    }
    // 2/15（周日）与 2/21（周六）是普通周末，不额外生成假期事实。
    for (const date of ['2026-02-15', '2026-02-21']) {
      const facts = getDayFacts(date, ['CN']);
      expect(facts.some((f) => f.kind === 'statutory-holiday' || f.kind === 'adjusted-rest-day')).toBe(false);
    }
    expect(
      getDayFacts('2026-02-14', ['CN']).some((f) => f.kind === 'adjusted-workday' && f.name.includes('春节')),
    ).toBe(true);
  });

  it('2026 元旦/劳动节/国庆节区分法定节假日与调休休息日', () => {
    expect(getDayFacts('2026-01-01', ['CN']).some((f) => f.kind === 'statutory-holiday')).toBe(true);
    expect(getDayFacts('2026-01-02', ['CN']).some((f) => f.kind === 'adjusted-rest-day')).toBe(true);
    expect(getDayFacts('2026-01-03', ['CN']).some((f) => f.kind === 'statutory-holiday' || f.kind === 'adjusted-rest-day')).toBe(false);
    expect(getDayFacts('2026-05-02', ['CN']).some((f) => f.kind === 'statutory-holiday' && f.name === '劳动节')).toBe(true);
    expect(getDayFacts('2026-05-04', ['CN']).some((f) => f.kind === 'adjusted-rest-day')).toBe(true);
    expect(getDayFacts('2026-10-07', ['CN']).some((f) => f.kind === 'adjusted-rest-day')).toBe(true);
  });

  it('2027 官方安排同样有数据', () => {
    expect(getDayFacts('2027-02-05', ['CN']).some((f) => f.kind === 'statutory-holiday')).toBe(true);
    expect(getDayFacts('2027-01-31', ['CN']).some((f) => f.kind === 'adjusted-workday')).toBe(true);
  });

  it('没有官方年度数据的年份不编造法定假期或调休', () => {
    const facts = getDayFacts('2028-01-01', ['CN']);
    expect(facts.some((f) => f.kind === 'statutory-holiday' || f.kind === 'adjusted-workday')).toBe(false);
  });

  it('关闭中国地区后不返回中国假日与调休', () => {
    expect(getDayFacts('2026-01-01', ['JP']).some((f) => f.region === 'CN')).toBe(false);
  });
});

describe('日本国民祝日与法定休日', () => {
  it('2026 黄金周与振替休日、9 月国民休日按官方表返回，并保留原始类别', () => {
    const may = getDayFacts('2026-05-03', ['JP']);
    expect(may.some((f) => f.kind === 'public-holiday' && f.name.includes('憲法記念日'))).toBe(true);
    const substitute = getDayFacts('2026-05-06', ['JP']);
    const subFact = substitute.find((f) => f.kind === 'public-holiday');
    expect(subFact?.name).toBe('振替休日');
    expect(subFact?.note).toContain('振替休日');
    expect(subFact?.note).toContain('祝日法第3条第2項');
    const citizens = getDayFacts('2026-09-22', ['JP']);
    const citizenFact = citizens.find((f) => f.kind === 'public-holiday');
    expect(citizenFact?.name).toBe('国民休日');
    expect(citizenFact?.note).toContain('国民休日');
    expect(JP_HOLIDAYS[2027].days.find((d) => d.date === '2027-03-22')?.category).toBe('substitute-holiday');
    expect(JP_HOLIDAYS[2027].days.find((d) => d.date === '2027-03-21')?.category).toBe('national-holiday');
    expect(JP_HOLIDAYS[2026].days.find((d) => d.date === '2026-09-22')?.category).toBe('citizens-holiday');
  });

  it('2027 春分振替休日 3 月 22 日', () => {
    const facts = getDayFacts('2027-03-22', ['JP']);
    expect(facts.some((f) => f.kind === 'public-holiday' && f.name.includes('振替休日'))).toBe(true);
  });

  it('日本民间传统节日明确不放假', () => {
    const tanabata = getDayFacts('2026-07-07', ['JP']);
    const fact = tanabata.find((f) => f.name === '日本七夕');
    expect(fact?.kind).toBe('traditional-festival');
    expect(fact?.isPublicHoliday).toBe(false);
  });

  it('没有官方年度数据的年份不编造日本法定假日', () => {
    const facts = getDayFacts('2028-01-01', ['JP']);
    expect(facts.some((f) => f.kind === 'public-holiday')).toBe(false);
  });
});

describe('国际纪念日与分类展示', () => {
  it('国际纪念日始终是非假日，和同日中国法定假日分条存在', () => {
    const facts = getDayFacts('2026-05-01', ['CN']);
    expect(facts.some((f) => f.kind === 'statutory-holiday' && f.region === 'CN' && f.isPublicHoliday)).toBe(true);
    const intl = facts.find((f) => f.kind === 'international-day' && f.name === '国际劳动节');
    expect(intl).toBeTruthy();
    expect(intl?.region).toBe('INTL');
    expect(intl?.isPublicHoliday).toBe(false);
  });

  it('分类和地区有明确中文标签', () => {
    expect(holidayRegionLabel('CN')).toBe('中国');
    expect(holidayRegionLabel('JP')).toBe('日本');
    expect(holidayRegionLabel('CALENDAR')).toBe('历法');
    expect(holidayRegionLabel('INTL')).toBe('国际');
    expect(dayFactKindLabel('statutory-holiday')).toBe('法定节假日');
    expect(dayFactKindLabel('adjusted-rest-day')).toBe('调休休息日');
    expect(dayFactKindLabel('adjusted-workday')).toBe('调休工作日');
    expect(dayFactKindLabel('traditional-festival')).toBe('传统节日');
    expect(dayFactKindLabel('public-holiday')).toBe('日本法定休息日');
    expect(dayFactKindLabel('international-day')).toBe('国际纪念日');
    expect(dayFactKindLabel('solar-term')).toBe('节气');
  });

  it('中日同时开启时跨年查询可以同时得到两国 2027 元旦假日', () => {
    const upcoming = getUpcomingFacts('2026-12-25', ['CN', 'JP'], 10);
    const jan1 = upcoming.filter((f) => f.date === '2027-01-01');
    expect(jan1.some((f) => f.region === 'CN' && f.kind === 'statutory-holiday')).toBe(true);
    expect(jan1.some((f) => f.region === 'JP' && f.kind === 'public-holiday')).toBe(true);
    const next = nextFestivalFact('2026-12-25', ['CN', 'JP'], 30);
    expect(next?.date).toBe('2027-01-01');
  });
});

describe('二十四节气', () => {
  const ALL_24 = [
    '立春', '雨水', '惊蛰', '春分', '清明', '谷雨',
    '立夏', '小满', '芒种', '夏至', '小暑', '大暑',
    '立秋', '处暑', '白露', '秋分', '寒露', '霜降',
    '立冬', '小雪', '大雪', '冬至', '小寒', '大寒',
  ];

  it('2026 与 2027 全年 24 个节气完整出现', () => {
    for (const year of [2026, 2027]) {
      const terms: string[] = [];
      let key = `${year}-01-01`;
      while (key.startsWith(`${year}-`)) {
        const term = lunarDateOf(key)?.solarTerm;
        if (term) terms.push(term);
        key = addDaysToKey(key, 1);
      }
      expect(terms).toHaveLength(24);
      expect(new Set(terms)).toEqual(new Set(ALL_24));
    }
  });

  it('节气作为独立 DayFact，不为法定假日，且不随节日地区开关隐藏', () => {
    expect(lunarDateOf('2026-03-20')?.solarTerm).toBe('春分');
    const jp = getDayFacts('2026-03-20', ['JP']);
    expect(jp.some((f) => f.kind === 'solar-term' && f.name === '春分' && f.region === 'CALENDAR' && !f.isPublicHoliday)).toBe(true);
    expect(jp.some((f) => f.kind === 'public-holiday' && f.name.includes('春分日'))).toBe(true);
    const none = getDayFacts('2026-03-20', []);
    expect(none.some((f) => f.kind === 'solar-term' && f.name === '春分')).toBe(true);
    // 清明同日存在节气、传统、法定三分类，互不冒充。
    const qingming = getDayFacts('2026-04-05', ['CN']);
    expect(qingming.some((f) => f.kind === 'solar-term' && f.name === '清明' && !f.isPublicHoliday)).toBe(true);
    expect(qingming.some((f) => f.kind === 'statutory-holiday' && f.name === '清明节' && f.isPublicHoliday)).toBe(true);
    expect(qingming.some((f) => f.kind === 'traditional-festival' && f.name === '清明')).toBe(true);
    // 节气不抢首页下一个节日倒计时。
    expect(nextFestivalFact('2026-12-30', ['CN'], 30)?.date).toBe('2027-01-01');
  });

  it('中国与日本年度数据都带来源、核验日期；中国通知带发布日期和法定日期', () => {
    for (const year of [2026, 2027]) {
      const cn = CN_HOLIDAYS[year];
      expect(cn.sourceUrl.startsWith('https://www.gov.cn/')).toBe(true);
      expect(cn.publishedAt).toMatch(/^20\d\d-\d\d-\d\d$/);
      expect(cn.verifiedAt).toBe('2026-12-25');
      for (const range of cn.ranges) {
        expect(range.statutoryDates.length).toBeGreaterThan(0);
        for (const date of range.statutoryDates) {
          expect(date >= range.start && date <= range.end).toBe(true);
        }
      }
      const jp = JP_HOLIDAYS[year];
      expect(jp.sourceUrl).toBe('https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html');
      expect(jp.verifiedAt).toBe('2026-12-25');
    }
  });
});
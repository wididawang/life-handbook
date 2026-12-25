// 日本国民祝日与法定休日（年度官方数据）。
// 来源：日本内阁府「国民の祝日について」，详见 docs/holiday-data-sources.md。
// 保留原始类别：national-holiday=国民祝日；substitute-holiday=振替休日（第3条第2项）；citizens-holiday=国民休日（第3条第3项）。
import type { JapanHolidayYear } from './types';

export const JP_HOLIDAYS: Record<number, JapanHolidayYear> = {
  2026: {
    source: '日本内阁府「国民の祝日について」令和8年（2026年）の国民の祝日・休日',
    sourceUrl: 'https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html',
    publishedAt: null,
    verifiedAt: '2026-12-25',
    days: [
      { date: '2026-01-01', name: '元日', zh: '元旦', category: 'national-holiday' },
      { date: '2026-01-12', name: '成人の日', zh: '成人节', category: 'national-holiday' },
      { date: '2026-02-11', name: '建国記念の日', zh: '建国纪念日', category: 'national-holiday' },
      { date: '2026-02-23', name: '天皇誕生日', zh: '天皇诞生日', category: 'national-holiday' },
      { date: '2026-03-20', name: '春分の日', zh: '春分日', category: 'national-holiday' },
      { date: '2026-04-29', name: '昭和の日', zh: '昭和日', category: 'national-holiday' },
      { date: '2026-05-03', name: '憲法記念日', zh: '宪法纪念日', category: 'national-holiday' },
      { date: '2026-05-04', name: 'みどりの日', zh: '绿之日', category: 'national-holiday' },
      { date: '2026-05-05', name: 'こどもの日', zh: '儿童节', category: 'national-holiday' },
      {
        date: '2026-05-06',
        name: '休日',
        zh: '振替休日',
        category: 'substitute-holiday',
        note: '祝日法第3条第2項',
      },
      { date: '2026-07-20', name: '海の日', zh: '海之日', category: 'national-holiday' },
      { date: '2026-08-11', name: '山の日', zh: '山之日', category: 'national-holiday' },
      { date: '2026-09-21', name: '敬老の日', zh: '敬老日', category: 'national-holiday' },
      {
        date: '2026-09-22',
        name: '休日',
        zh: '国民休日',
        category: 'citizens-holiday',
        note: '祝日法第3条第3項',
      },
      { date: '2026-09-23', name: '秋分の日', zh: '秋分日', category: 'national-holiday' },
      { date: '2026-10-12', name: 'スポーツの日', zh: '体育日', category: 'national-holiday' },
      { date: '2026-11-03', name: '文化の日', zh: '文化日', category: 'national-holiday' },
      { date: '2026-11-23', name: '勤労感謝の日', zh: '勤劳感谢日', category: 'national-holiday' },
    ],
  },
  2027: {
    source: '日本内阁府「国民の祝日について」令和9年（2027年）の国民の祝日・休日',
    sourceUrl: 'https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html',
    publishedAt: null,
    verifiedAt: '2026-12-25',
    days: [
      { date: '2027-01-01', name: '元日', zh: '元旦', category: 'national-holiday' },
      { date: '2027-01-11', name: '成人の日', zh: '成人节', category: 'national-holiday' },
      { date: '2027-02-11', name: '建国記念の日', zh: '建国纪念日', category: 'national-holiday' },
      { date: '2027-02-23', name: '天皇誕生日', zh: '天皇诞生日', category: 'national-holiday' },
      { date: '2027-03-21', name: '春分の日', zh: '春分日', category: 'national-holiday' },
      {
        date: '2027-03-22',
        name: '休日',
        zh: '振替休日',
        category: 'substitute-holiday',
        note: '祝日法第3条第2項',
      },
      { date: '2027-04-29', name: '昭和の日', zh: '昭和日', category: 'national-holiday' },
      { date: '2027-05-03', name: '憲法記念日', zh: '宪法纪念日', category: 'national-holiday' },
      { date: '2027-05-04', name: 'みどりの日', zh: '绿之日', category: 'national-holiday' },
      { date: '2027-05-05', name: 'こどもの日', zh: '儿童节', category: 'national-holiday' },
      { date: '2027-07-19', name: '海の日', zh: '海之日', category: 'national-holiday' },
      { date: '2027-08-11', name: '山の日', zh: '山之日', category: 'national-holiday' },
      { date: '2027-09-20', name: '敬老の日', zh: '敬老日', category: 'national-holiday' },
      { date: '2027-09-23', name: '秋分の日', zh: '秋分日', category: 'national-holiday' },
      { date: '2027-10-11', name: 'スポーツの日', zh: '体育日', category: 'national-holiday' },
      { date: '2027-11-03', name: '文化の日', zh: '文化日', category: 'national-holiday' },
      { date: '2027-11-23', name: '勤労感謝の日', zh: '勤劳感谢日', category: 'national-holiday' },
    ],
  },
};

/** 日本民间传统节日（非国民祝日，不放假），单独类型展示。 */
export const JP_TRADITIONAL_FESTIVALS: { month: number; day: number; name: string }[] = [
  { month: 7, day: 7, name: '日本七夕' },
  { month: 11, day: 15, name: '七五三' },
];
// 中国法定节假日与调休上班安排（年度官方数据）。
// 来源：中国政府网 / 国务院办公厅通知，详见 docs/holiday-data-sources.md。
// 原则：只收录已查到官方通知的年份；没有官方数据的年份不编造。
// 区分：statutoryDates=法定节假日；假期区间内非法定且为周一至周五的休息日=调休休息日；workdays=调休工作日。
import type { HolidayYear } from './types';

export const CN_HOLIDAYS: Record<number, HolidayYear> = {
  2026: {
    year: 2026,
    source: '国务院办公厅关于2026年部分节假日安排的通知（国办发明电〔2025〕7号）',
    sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm',
    publishedAt: '2025-11-04',
    verifiedAt: '2026-12-25',
    ranges: [
      { name: '元旦', start: '2026-01-01', end: '2026-01-03', statutoryDates: ['2026-01-01'] },
      {
        name: '春节',
        start: '2026-02-15',
        end: '2026-02-23',
        statutoryDates: ['2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19'],
      },
      { name: '清明节', start: '2026-04-04', end: '2026-04-06', statutoryDates: ['2026-04-05'] },
      {
        name: '劳动节',
        start: '2026-05-01',
        end: '2026-05-05',
        statutoryDates: ['2026-05-01', '2026-05-02'],
      },
      { name: '端午节', start: '2026-06-19', end: '2026-06-21', statutoryDates: ['2026-06-19'] },
      { name: '中秋节', start: '2026-09-25', end: '2026-09-27', statutoryDates: ['2026-09-25'] },
      {
        name: '国庆节',
        start: '2026-10-01',
        end: '2026-10-07',
        statutoryDates: ['2026-10-01', '2026-10-02', '2026-10-03'],
      },
    ],
    workdays: [
      { date: '2026-01-04', name: '元旦调休上班' },
      { date: '2026-02-14', name: '春节调休上班' },
      { date: '2026-02-28', name: '春节调休上班' },
      { date: '2026-05-09', name: '劳动节调休上班' },
      { date: '2026-09-20', name: '国庆节调休上班' },
      { date: '2026-10-10', name: '国庆节调休上班' },
    ],
  },
  2027: {
    year: 2027,
    source: '国务院办公厅关于2027年部分节假日安排的通知（国办发明电〔2026〕10号）',
    sourceUrl: 'https://www.gov.cn/zhengce/content/202611/content_7085101.htm',
    publishedAt: '2026-11-05',
    verifiedAt: '2026-12-25',
    ranges: [
      { name: '元旦', start: '2027-01-01', end: '2027-01-03', statutoryDates: ['2027-01-01'] },
      {
        name: '春节',
        start: '2027-02-05',
        end: '2027-02-13',
        statutoryDates: ['2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08'],
      },
      { name: '清明节', start: '2027-04-03', end: '2027-04-05', statutoryDates: ['2027-04-05'] },
      {
        name: '劳动节',
        start: '2027-05-01',
        end: '2027-05-05',
        statutoryDates: ['2027-05-01', '2027-05-02'],
      },
      { name: '端午节', start: '2027-06-09', end: '2027-06-09', statutoryDates: ['2027-06-09'] },
      { name: '中秋节', start: '2027-09-15', end: '2027-09-15', statutoryDates: ['2027-09-15'] },
      {
        name: '国庆节',
        start: '2027-10-01',
        end: '2027-10-07',
        statutoryDates: ['2027-10-01', '2027-10-02', '2027-10-03'],
      },
    ],
    workdays: [
      { date: '2027-01-31', name: '春节调休上班' },
      { date: '2027-02-14', name: '春节调休上班' },
      { date: '2027-05-08', name: '劳动节调休上班' },
      { date: '2027-09-26', name: '国庆节调休上班' },
      { date: '2027-10-09', name: '国庆节调休上班' },
    ],
  },
};
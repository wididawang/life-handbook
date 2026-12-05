// Monthly CSV export. CSV opens directly in Excel / WPS / Numbers, and keeps
// the app free of a heavy spreadsheet dependency.

import { KIND, ST } from '../../data/builtin';
import type { LifeState } from '../../core/types';
import { calc, isLive, planFor, recordOf } from '../../core/plan';
import { pad2, WEEKDAY_LABELS } from '../../core/time';

type Cell = string | number;

const escapeCell = (value: Cell): string => {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
};

export const toCsv = (rows: Cell[][]): string =>
  rows.map((row) => row.map(escapeCell).join(',')).join('\r\n');

export interface MonthExport {
  /** `2026-12` style key. */
  key: string;
  /** Human label for the file name. */
  label: string;
  fileName: string;
  csv: string;
}

const monthParts = (date: Date): { y: number; m: number; total: number } => {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  return { y, m, total: new Date(y, m, 0).getDate() };
};

/** 这个月的每一天：日期 key + 本地 Date。 */
const monthDays = (date: Date): { key: string; day: Date }[] => {
  const { y, m, total } = monthParts(date);
  return Array.from({ length: total }, (_, i) => ({
    key: `${y}-${pad2(m)}-${pad2(i + 1)}`,
    day: new Date(y, m - 1, i + 1),
  }));
};

export function buildMonthSummaryCsv(state: LifeState, date: Date): MonthExport {
  const { y, m } = monthParts(date);
  const rows: Cell[][] = [
    ['日期', '星期', '表', '核心完成', '核心应做', '完成度', '弹性达标', '弹性应做', '崩溃日'],
  ];

  for (const { key, day } of monthDays(date)) {
    const progress = calc(state, key, day);
    const record = recordOf(state, key);
    rows.push([
      key,
      WEEKDAY_LABELS[day.getDay()],
      day.getDay() === 0 || day.getDay() === 6 ? '休息日' : '工作日',
      progress.mustDone,
      progress.mustTotal,
      `${progress.mustTotal ? Math.round((progress.mustDone / progress.mustTotal) * 100) : 0}%`,
      progress.flexDone,
      progress.flexTotal,
      record.freeze === 1 ? '是' : '',
    ]);
  }

  return {
    key: `${y}-${pad2(m)}`,
    label: `${y} 年 ${m} 月汇总`,
    fileName: `生活规划-${y}-${pad2(m)}-汇总.csv`,
    csv: toCsv(rows),
  };
}

export function buildMonthDetailCsv(state: LifeState, date: Date): MonthExport {
  const { y, m } = monthParts(date);
  const rows: Cell[][] = [['日期', '时间段', '内容', '性质', '模块', '状态']];

  for (const { key, day } of monthDays(date)) {
    const st = recordOf(state, key).st ?? {};
    for (const item of planFor(state, day)) {
      if (!isLive(item, day)) continue;
      rows.push([
        key,
        `${item.s}–${item.e}`,
        item.t,
        KIND[item.k] ?? '',
        item.m,
        st[item.id] ? ST[st[item.id]] : '未记录',
      ]);
    }
  }

  return {
    key: `${y}-${pad2(m)}`,
    label: `${y} 年 ${m} 月明细`,
    fileName: `生活规划-${y}-${pad2(m)}-明细.csv`,
    csv: toCsv(rows),
  };
}

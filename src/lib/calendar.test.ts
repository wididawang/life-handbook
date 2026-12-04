import { describe, expect, it } from 'vitest';
import { monthCells, monthLabel, shiftMonth } from './calendar';

describe('日历格', () => {
  it('周一开头，1 号落在正确格子里', () => {
    const cells = monthCells(2026, 12);
    expect(cells.length).toBe(42);
    expect(cells[0].inMonth).toBe(false);
    expect(cells[1].day).toBe(1);
    expect(cells[1].key).toBe('2026-12-01');
    expect(cells.filter((c) => c.inMonth).length).toBe(31);
  });

  it('二月只有 28 天', () => {
    const cells = monthCells(2026, 2);
    expect(cells.filter((c) => c.inMonth).length).toBe(28);
  });

  it('翻月可以跨年', () => {
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
  });

  it('月份标题补零', () => {
    expect(monthLabel(2026, 2)).toBe('2026 年 02 月');
  });
});

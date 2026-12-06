import { describe, expect, it } from 'vitest';
import { monthCells, monthLabel, shiftMonth, arrowStep, stepKey } from './calendar';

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

describe('日期方向键', () => {
  it('左右一天、上下各一周', () => {
    expect(arrowStep('ArrowLeft')).toBe(-1);
    expect(arrowStep('ArrowRight')).toBe(1);
    expect(arrowStep('ArrowUp')).toBe(-7);
    expect(arrowStep('ArrowDown')).toBe(7);
  });

  it('别的键不接管，月份按钮上的方向键还能用', () => {
    expect(arrowStep('Enter')).toBeNull();
    expect(arrowStep('PageUp')).toBeNull();
    expect(arrowStep('ArrowUpLeft')).toBeNull();
  });

  it('从某一格挪动，跨月跨年自动进位', () => {
    expect(stepKey('2026-12-06', 1)).toBe('2026-12-07');
    expect(stepKey('2026-12-06', -1)).toBe('2026-12-05');
    expect(stepKey('2026-12-06', 7)).toBe('2026-12-13');
    expect(stepKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(stepKey('2026-01-01', -1)).toBe('2025-12-31');
    expect(stepKey('2026-03-01', -1)).toBe('2026-02-28');
    expect(stepKey('2024-03-01', -1)).toBe('2024-02-29');
  });

  it('从月历边缘一路按下去不会卡住', () => {
    // 12 月 31 日连按四次右箭头，正好落到下个月 4 号。
    let key = '2026-12-31';
    for (let i = 0; i < 4; i += 1) key = stepKey(key, arrowStep('ArrowRight') ?? 0);
    expect(key).toBe('2027-01-04');
  });
});

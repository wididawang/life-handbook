import { addDays, keyOf, pad2, parseKey } from '../core/time';

export interface DayCell {
  /** 空白天数用 0 表示。 */
  day: number;
  key: string;
  inMonth: boolean;
}

/** 某个月的日历格：周一开头，固定 6 行 × 7 列。 */
export function monthCells(year: number, month: number): DayCell[] {
  const first = new Date(year, month - 1, 1);
  const lead = (first.getDay() + 6) % 7; // 周一 = 0
  const cells: DayCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const offset = i - lead;
    const d = new Date(year, month - 1, 1 + offset);
    cells.push({ day: d.getDate(), key: keyOf(d), inMonth: d.getMonth() === month - 1 });
  }
  return cells;
}

/** 前后翻月，跨年自动进位。 */
export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export function monthLabel(year: number, month: number): string {
  return `${year} 年 ${pad2(month)} 月`;
}

/** 方向键在月历上的位移：左右一天，上下各一周。不是方向键返回 null。 */
export function arrowStep(key: string): number | null {
  switch (key) {
    case 'ArrowLeft':
      return -1;
    case 'ArrowRight':
      return 1;
    case 'ArrowUp':
      return -7;
    case 'ArrowDown':
      return 7;
    default:
      return null;
  }
}

/** 从某一格挪 n 天，跨月跨年自动进位。 */
export function stepKey(key: string, days: number): string {
  return keyOf(addDays(parseKey(key), days));
}

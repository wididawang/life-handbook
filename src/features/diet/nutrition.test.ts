import { describe, expect, it } from 'vitest';
import { parseText } from './nutrition';

describe('parseText', () => {
  it('reads quantities in front of a food', () => {
    expect(parseText('两个馒头').p).toBeCloseTo(14, 1);
    expect(parseText('半碗米饭').p).toBeCloseTo(2, 1);
    expect(parseText('250ml 牛奶').p).toBeCloseTo(8, 1);
    expect(parseText('一勺油').kcal).toBeCloseTo(90, 0);
  });

  it('prefers the longer alias so 鸡蛋白 is not counted as 鸡蛋', () => {
    const r = parseText('6个鸡蛋白');
    expect(r.p).toBeCloseTo(21.8, 1);
    expect(r.hits[0].name).toBe('鸡蛋白');
  });

  it('counts each mention once and keeps neighbouring text apart', () => {
    const r = parseText('1 杯牛奶 + 1 杯酸奶');
    expect(r.hits.map((h) => h.name)).toEqual(['牛奶', '酸奶']);
    expect(r.da).toBe(2);
  });

  it('ignores food words it does not know instead of guessing', () => {
    const r = parseText('麻辣烫');
    expect(r.p).toBe(0);
    expect(r.kcal).toBe(0);
  });
});

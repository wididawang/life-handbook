import { describe, expect, it } from 'vitest';
import { emptyState } from '../../core/schema';
import { analyzeDiet, applyDietTips, dietOf, isDietBalanced, parseMeal } from './diet';

describe('parseMeal', () => {
  it('estimates protein, dairy and fruit from a breakfast', () => {
    const n = parseMeal('2 鸡蛋 + 250ml 牛奶 + 50g 燕麦 + 1 苹果');
    expect(n.p).toBeCloseTo(26.5, 1);
    expect(n.da).toBe(1);
    expect(n.f).toBe(1);
  });

  it('estimates a lunch with rice, chicken and vegetables', () => {
    const n = parseMeal('150g 米饭 + 150g 鸡胸 + 200g 西兰花');
    expect(n.p).toBeCloseTo(50.4, 1);
    expect(n.st).toBe(150);
    expect(n.veg).toBe(200);
  });

  it('understands household units: 杯 / 碗 / 块 / 盘 / 小把', () => {
    const n = parseMeal('2 个鸡蛋 + 1 杯牛奶 + 1 碗燕麦 + 1 个苹果');
    expect(n.p).toBeCloseTo(26.5, 1);
    expect(n.da).toBe(1);
    expect(n.f).toBe(1);

    const lunch = parseMeal('1 碗米饭 + 1 块鸡胸 + 1 盘西兰花');
    expect(lunch.p).toBeCloseTo(50.4, 1);
    expect(lunch.st).toBe(150);
    expect(lunch.veg).toBe(200);

    const snack = parseMeal('1 杯酸奶 + 1 小把坚果');
    expect(snack.p).toBeCloseTo(7, 1);
    expect(snack.da).toBe(1);
    expect(snack.nu).toBe(1);
  });
});

describe('analyzeDiet', () => {
  it('flags an empty day with actionable tips', () => {
    const { total, tips } = analyzeDiet({ b: '', l: '', d: '', s: '' });
    expect(total.p).toBe(0);
    expect(tips.length).toBeGreaterThan(0);
    expect(tips.every((tip) => tip.f >= -1)).toBe(true);
  });

  it('reports a balanced structure when targets are met', () => {
    const { tips } = analyzeDiet({
      b: '2 鸡蛋 + 250ml 牛奶 + 50g 燕麦 + 1 苹果',
      l: '150g 米饭 + 150g 鸡胸 + 200g 西兰花',
      d: '150g 米饭 + 150g 鱼 + 200g 青菜 + 100g 豆腐',
      s: '150g 酸奶 + 10g 坚果',
    });
    expect(tips[0].f).toBe(-1);
  });
});

describe('applyDietTips', () => {
  it('merges suggestions into meals and is idempotent', () => {
    const base = { b: '', l: '', d: '', s: '' };
    const { tips } = analyzeDiet(base);
    const once = applyDietTips(base, tips);
    expect(once.added).toBeGreaterThan(0);
    expect(once.diet.s.length).toBeGreaterThan(0);

    const twice = applyDietTips(once.diet, tips);
    expect(twice.added).toBe(0);
  });
});

describe('isDietBalanced', () => {
  const balanced = { p: 110, veg: 400, st: 300, f: 1, da: 1, so: 1, nu: 1 };

  it('accepts a day with macros and all four side groups', () => {
    expect(isDietBalanced(balanced)).toBe(true);
  });

  it('does not call a day balanced when nuts are missing', () => {
    expect(isDietBalanced({ ...balanced, nu: 0 })).toBe(false);
  });

  it('does not call a day balanced when protein is over the ceiling', () => {
    expect(isDietBalanced({ ...balanced, p: 160 })).toBe(false);
  });
});

describe('dietOf', () => {
  it('falls back to the built-in template for an untouched weekday', () => {
    const diet = dietOf(emptyState(), 1);
    expect(diet.b.length).toBeGreaterThan(0);
  });
});

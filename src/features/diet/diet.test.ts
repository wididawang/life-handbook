import { describe, expect, it } from 'vitest';
import { emptyState } from '../../core/schema';
import { analyzeDiet, applyDietTips, dietOf, isDietBalanced, parseMeal } from './diet';

describe('parseMeal', () => {
  it('estimates protein, dairy and fruit from a breakfast', () => {
    const n = parseMeal('2 鸡蛋 + 250ml 牛奶 + 50g 燕麦 + 1 苹果');
    // 鸡蛋 100g → 12.6；牛奶 250ml → 8.0；燕麦 50g → 6.5；苹果 180g → 0.7
    expect(n.p).toBeCloseTo(27.8, 1);
    expect(n.da).toBe(1);
    expect(n.f).toBe(1);
  });

  it('estimates a lunch with rice, chicken and vegetables by weight', () => {
    const n = parseMeal('150g 米饭 + 150g 鸡胸 + 200g 西兰花');
    expect(n.p).toBeCloseTo(58.6, 1);
    expect(n.st).toBeCloseTo(47.4, 1);
    expect(n.veg).toBe(200);
  });

  it('understands household units: 杯 / 碗 / 块 / 盘 / 小把', () => {
    const n = parseMeal('2 个鸡蛋 + 1 杯牛奶 + 1 碗燕麦 + 1 个苹果');
    expect(n.p).toBeCloseTo(27.5, 1);
    expect(n.da).toBe(1);
    expect(n.f).toBe(1);

    const lunch = parseMeal('1 碗米饭 + 1 块鸡胸 + 1 盘西兰花');
    expect(lunch.p).toBeCloseTo(58.6, 1);
    expect(lunch.st).toBeCloseTo(47.4, 1);
    expect(lunch.veg).toBe(200);

    const snack = parseMeal('1 杯酸奶 + 1 小把坚果');
    expect(snack.p).toBeCloseTo(7, 0);
    expect(snack.da).toBe(1);
    expect(snack.nu).toBe(1);
  });

  it('counts repeats of the same food instead of treating it as one', () => {
    const one = parseMeal('1 杯牛奶');
    const three = parseMeal('1 杯咖啡，两杯牛奶，1 个番茄 + 1 杯牛奶');
    expect(three.p).toBeGreaterThan(one.p * 2);
  });

  it('reads the messy half-units from a real dinner', () => {
    const n = parseMeal('6个鸡蛋白，50克红薯，1/4个玉米');
    // 蛋白 6×33g → 21.8；红薯 50g → 0.8；玉米 1/4 个 50g → 1.8
    expect(n.p).toBeCloseTo(24.3, 1);

    const lunch = parseMeal('半个馒头，两个酱鸭腿，西蓝花炒肉片，炒油麦菜 + 半碗米饭');
    expect(lunch.p).toBeGreaterThan(45);
    expect(lunch.veg).toBeGreaterThan(0);
    expect(lunch.st).toBeGreaterThan(20);
  });
});

describe('analyzeDiet', () => {
  it('flags an empty day with actionable tips', () => {
    const { total, tips } = analyzeDiet({ b: '', l: '', d: '', s: '' });
    expect(total.p).toBe(0);
    expect(tips.length).toBeGreaterThan(0);
    expect(tips.every((tip) => tip.f >= -1)).toBe(true);
  });

  it('turns a parsed day into gram-level gaps once the body profile is known', () => {
    const body = { sex: 'm' as const, age: 32, h: 176, w: 80, tw: 72, act: 2 as const };
    const { total, tips, targets } = analyzeDiet(
      {
        b: '2 个鸡蛋 + 1 杯牛奶 + 1 碗燕麦',
        l: '1 碗米饭 + 1 块鸡胸 + 1 盘西兰花',
        d: '1 碗米饭 + 1 块鱼 + 1 盘青菜',
        s: '',
      },
      body,
    );
    expect(targets).toBeDefined();
    expect(total.p).toBeGreaterThan(100);
    expect(tips.some((tip) => tip.x.includes('g'))).toBe(true);
  });

  it('keeps the old qualitative wording when no body profile is set', () => {
    const { targets, tips } = analyzeDiet({ b: '1 杯牛奶', l: '', d: '', s: '' });
    expect(targets).toBeUndefined();
    expect(tips[0].x).toContain('偏少');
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
  const balanced = { p: 110, veg: 400, st: 300, kcal: 2200, f: 1, da: 1, so: 1, nu: 1 };

  it('accepts a day with macros and all four side groups', () => {
    expect(isDietBalanced(balanced)).toBe(true);
  });

  it('does not call a day balanced when nuts are missing', () => {
    expect(isDietBalanced({ ...balanced, nu: 0 })).toBe(false);
  });

  it('does not call a day balanced when protein is over the ceiling', () => {
    expect(isDietBalanced({ ...balanced, p: 160 })).toBe(false);
  });

  it('switches to the personal targets when a body profile is given', () => {
    const body = { sex: 'f' as const, age: 30, h: 160, w: 55, tw: 52, act: 2 as const };
    const t = { p: 70, veg: 400, st: 150, kcal: 1600, f: 1, da: 1, so: 1, nu: 1 };
    const tooLittle = { ...t, p: 20 };
    expect(isDietBalanced(tooLittle, body)).toBe(false);
    expect(isDietBalanced(t, body)).toBe(false); // 热量/蛋白都要落在自己的区间
  });
});

describe('dietOf', () => {
  it('falls back to the built-in template for an untouched weekday', () => {
    const diet = dietOf(emptyState(), 1);
    expect(diet.b.length).toBeGreaterThan(0);
  });
});

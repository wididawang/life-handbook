// 饮食分析：把每餐文字交给 nutrition.ts 按份量算，再对照目标给出差值。
// 没填身体数据就沿用原来的定性阈值，提示里会说明「填了才能算差多少」。

import { DIET } from '../../data/builtin';
import type { BodyProfile, DietDay, LifeState } from '../../core/types';
import { targetsOf } from './body';
import { parseText } from './nutrition';

export interface Nutrition {
  /** Protein, grams. */
  p: number;
  /** Vegetables, grams. */
  veg: number;
  /** Carbs / staples, grams. */
  st: number;
  /** Fruit present. */
  f: number;
  /** Dairy present. */
  da: number;
  /** Soy present. */
  so: number;
  /** Nuts present. */
  nu: number;
  /** kcal. */
  kcal: number;
}

export interface DietTip {
  x: string;
  /** Meal index 0..3, or -1 when no change is needed. */
  f: number;
  /** Suggested addition, when available. */
  a?: string;
}

const EMPTY: Nutrition = { p: 0, veg: 0, st: 0, f: 0, da: 0, so: 0, nu: 0, kcal: 0 };

export const MEAL_KEYS = ['b', 'l', 'd', 's'] as const;
export const MEAL_LABELS = ['早餐', '午餐', '晚餐', '加餐'];

/** 没填身体数据时的参考线（和旧版一致，老用户不会突然全变红）。 */
export const DIET_LIMITS = {
  proteinLow: 95,
  proteinHigh: 135,
  veg: 350,
  staple: 250,
} as const;

export function mealsOf(diet: DietDay): [string, string, string, string] {
  return [diet.b, diet.l, diet.d, diet.s];
}

/** 单餐解析：返回蛋白、碳水、蔬菜、热量和七类是否出现。 */
export function parseMeal(input: string): Nutrition {
  const r = parseText(input);
  return {
    p: r.p,
    veg: r.veg,
    st: r.carb,
    f: r.f ? 1 : 0,
    da: r.da ? 1 : 0,
    so: r.so ? 1 : 0,
    nu: r.nu ? 1 : 0,
    kcal: r.kcal,
  };
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

export function analyzeDiet(
  meals: DietDay,
  body?: BodyProfile,
): { total: Nutrition; tips: DietTip[]; targets?: ReturnType<typeof targetsOf> } {
  const total: Nutrition = { ...EMPTY };
  for (const meal of mealsOf(meals)) {
    const parsed = parseMeal(meal);
    (Object.keys(total) as (keyof Nutrition)[]).forEach((key) => {
      total[key] += parsed[key];
    });
  }
  total.p = round1(total.p);
  total.st = round1(total.st);
  total.kcal = Math.round(total.kcal);

  const tips: DietTip[] = [];
  const targets = body ? targetsOf(body) : undefined;

  if (targets) {
    const gapP = targets.p - total.p;
    if (gapP > 10) {
      const eggs = Math.max(1, Math.ceil(gapP / 6));
      tips.push({
        x: `蛋白还差约 ${Math.round(gapP)} g，差不多 ${eggs} 个鸡蛋或 ${Math.round(gapP / 0.31)} g 鸡胸`,
        f: 3,
        a: `${eggs} 个鸡蛋`,
      });
    } else if (gapP < -25) {
      tips.push({ x: `蛋白超了约 ${Math.round(-gapP)} g，下一餐的肉减半`, f: -1 });
    }

    const gapVeg = targets.veg - total.veg;
    if (gapVeg > 30) {
      const plates = Math.max(1, Math.ceil(gapVeg / 200));
      tips.push({ x: `蔬菜还差约 ${Math.round(gapVeg)} g，约 ${plates} 盘青菜`, f: 3, a: `${plates} 盘青菜` });
    }

    const gapCarb = targets.carb - total.st;
    if (gapCarb > 40) {
      const bowls = Math.max(1, Math.ceil(gapCarb / 39));
      tips.push({ x: `碳水还差约 ${Math.round(gapCarb)} g，约 ${bowls} 碗米饭`, f: 1, a: `${bowls} 碗米饭` });
    } else if (gapCarb < -50) {
      tips.push({ x: `碳水超了约 ${Math.round(-gapCarb)} g，晚上主食少半碗`, f: -1 });
    }

    if (total.kcal > targets.kcal + 200) {
      tips.push({ x: `今天热量约 ${total.kcal} kcal，比目标高 ${total.kcal - targets.kcal}`, f: -1 });
    }

    if (!total.da) tips.push({ x: '没有奶制品，补一杯牛奶或酸奶', f: 0, a: '1 杯牛奶' });
    if (!total.so) tips.push({ x: '没有豆制品，加一块豆腐', f: 2, a: '1 块豆腐' });
    if (!total.f) tips.push({ x: '没有水果，加一个苹果或橙子', f: 3, a: '1 个苹果' });
    if (!total.nu) tips.push({ x: '坚果缺了，加一小把', f: 3, a: '1 小把坚果' });
  } else {
    if (total.p < DIET_LIMITS.proteinLow)
      tips.push({ x: '蛋白偏少，加一杯牛奶或一个鸡蛋', f: 3, a: '1 杯牛奶' });
    else if (total.p > DIET_LIMITS.proteinHigh)
      tips.push({ x: '蛋白偏多，晚餐的肉减半块就够了', f: -1 });
    if (total.veg < DIET_LIMITS.veg) tips.push({ x: '蔬菜偏少，加一盘青菜', f: 3, a: '1 盘青菜' });
    if (!total.da) tips.push({ x: '没有奶制品，补一杯牛奶或酸奶', f: 0, a: '1 杯牛奶' });
    if (!total.so) tips.push({ x: '没有豆制品，加一块豆腐', f: 2, a: '1 块豆腐' });
    if (!total.f) tips.push({ x: '没有水果，加一个苹果或橙子', f: 3, a: '1 个苹果' });
    if (!total.nu) tips.push({ x: '坚果缺了，加一小把', f: 3, a: '1 小把坚果' });
    if (total.st < DIET_LIMITS.staple) tips.push({ x: '主食偏少，加半碗米饭', f: 1, a: '半碗米饭' });
  }

  if (!tips.length) tips.push({ x: '结构齐了：蛋白、蔬菜、主食都够', f: -1 });

  return targets ? { total, tips, targets } : { total, tips };
}

/** Merge suggestion texts into the matching meals. */
export function applyDietTips(
  diet: DietDay,
  tips: DietTip[],
): { diet: DietDay; added: number } {
  const next: DietDay = { ...diet };
  let added = 0;
  for (const tip of tips) {
    if (tip.f < 0 || !tip.a) continue;
    const key = MEAL_KEYS[tip.f];
    if (!key) continue;
    const current = next[key];
    if (current.includes(tip.a)) continue;
    next[key] = current ? `${current} + ${tip.a}` : tip.a;
    added++;
  }
  return { diet: next, added };
}

export function dietOf(state: LifeState, weekday: number): DietDay {
  const key = String(weekday);
  return state.diet[key] ?? DIET[key] ?? { b: '', l: '', d: '', s: '' };
}

export function isDietBalanced(total: Nutrition, body?: BodyProfile): boolean {
  if (!body) {
    return (
      total.p >= DIET_LIMITS.proteinLow &&
      total.p <= DIET_LIMITS.proteinHigh &&
      total.veg >= DIET_LIMITS.veg &&
      total.st >= DIET_LIMITS.staple &&
      total.da > 0 &&
      total.so > 0 &&
      total.f > 0 &&
      total.nu > 0
    );
  }
  const t = targetsOf(body);
  const pOk = total.p >= t.p * 0.85 && total.p <= t.p * 1.25;
  const carbOk = total.st >= t.carb * 0.7 && total.st <= t.carb * 1.2;
  const kcalOk = total.kcal >= t.kcal * 0.85 && total.kcal <= t.kcal * 1.1;
  return pOk && carbOk && kcalOk && total.veg >= 300 && total.da > 0 && total.so > 0 && total.f > 0;
}

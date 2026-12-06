// Diet scoring: a deliberately rough parser that reads quantities out of
// Chinese meal descriptions and estimates protein, vegetables and staples.
// It is a heuristic, not a nutrition database. Keep it pure and testable.

import { DIET } from '../../data/builtin';
import type { DietDay, LifeState } from '../../core/types';

export interface Nutrition {
  /** Protein, grams. */
  p: number;
  /** Vegetables, grams. */
  veg: number;
  /** Staples / carbs, grams. */
  st: number;
  /** Fruit present. */
  f: number;
  /** Dairy present. */
  da: number;
  /** Soy present. */
  so: number;
  /** Nuts present. */
  nu: number;
}

export interface DietTip {
  x: string;
  /** Meal index 0..3, or -1 when no change is needed. */
  f: number;
  /** Suggested addition, when available. */
  a?: string;
}

const EMPTY: Nutrition = { p: 0, veg: 0, st: 0, f: 0, da: 0, so: 0, nu: 0 };

export const MEAL_KEYS = ['b', 'l', 'd', 's'] as const;
export const MEAL_LABELS = ['早餐', '午餐', '晚餐', '加餐'];

/** 一天的营养参考线；提示语和「达标」判定都从这里取值，别各写一份。 */
export const DIET_LIMITS = {
  proteinLow: 95,
  proteinHigh: 135,
  veg: 350,
  staple: 250,
} as const;

export function mealsOf(diet: DietDay): [string, string, string, string] {
  return [diet.b, diet.l, diet.d, diet.s];
}

export function parseMeal(input: string): Nutrition {
  const s = ` ${String(input || '').replace(/（/g, '(').replace(/）/g, ')')} `;
  const r: Nutrition = { ...EMPTY };

  const n = (re: RegExp): number => {
    const m = s.match(re);
    return m ? parseFloat(m[1]) : 0;
  };
  // 杯 / 碗 / 个 / 块 / 盘 这类家用单位，支持「半」。
  const q = (re: RegExp): number => {
    const m = s.match(re);
    if (!m) return 0;
    return m[1] === '半' ? 0.5 : parseFloat(m[1]);
  };

  const eggs = n(/(\d+)\s*(?:个)?\s*鸡蛋/) || n(/(\d+)\s*蛋/);
  r.p += eggs * 6;

  const milk = n(/(\d+)\s*ml\s*牛奶/);
  r.p += milk * 0.032;
  if (milk) r.da++;

  const yogurt = n(/(\d+)\s*g\s*(?:无糖)?酸奶/);
  r.p += yogurt * 0.033;
  if (yogurt) r.da++;

  const soy = n(/(\d+)\s*ml\s*(?:无糖)?豆浆/);
  r.p += soy * 0.03;
  if (soy) r.so++;

  r.p += n(/(\d+)\s*g\s*燕麦/) * 0.13;

  const rice = n(/(\d+)\s*g\s*米饭/);
  r.p += rice * 0.026;
  r.st += rice;

  const bread = n(/(\d+)\s*片\s*全麦/);
  r.p += bread * 3.5;
  r.st += bread * 35;

  r.p +=
    n(/(\d+)\s*g\s*鸡胸/) * 0.31 +
    n(/(\d+)\s*g\s*(?:去皮)?鸡腿/) * 0.26 +
    n(/(\d+)\s*g\s*鸡末/) * 0.2 +
    n(/(\d+)\s*g\s*(?:瘦)?牛肉/) * 0.21 +
    n(/(\d+)\s*g\s*猪里脊/) * 0.2 +
    n(/(\d+)\s*g\s*(?:清蒸)?鱼/) * 0.18 +
    n(/(\d+)\s*g\s*虾仁/) * 0.18;

  const firmTofu = n(/(\d+)\s*g\s*北豆腐/);
  const tofu = n(/(\d+)\s*g\s*豆腐/);
  r.p += firmTofu * 0.12 + tofu * 0.08;
  if (firmTofu || tofu) r.so++;

  const nuts = n(/(\d+)\s*g\s*坚果/);
  r.p += nuts * 0.2;
  if (nuts) r.nu++;

  const vegRe =
    /(\d+)\s*g\s*(?:西兰花|青菜|菠菜|生菜|西葫芦|芹菜|彩椒|混合蔬菜|蔬菜|番茄|黄瓜|胡萝卜|白菜)/g;
  let vegMatch: RegExpExecArray | null = vegRe.exec(s);
  while (vegMatch) {
    r.veg += parseFloat(vegMatch[1]);
    vegMatch = vegRe.exec(s);
  }

  if (/苹果|水果|橙子|香蕉|猕猴桃|梨/.test(s)) r.f++;

  // ---- 家用单位：一杯 / 一碗 / 一个 / 一块 / 一盘 / 一小把 ----
  const milkCup = q(/(\d+(?:\.\d+)?|半)\s*杯\s*牛奶/);
  r.p += milkCup * 8;
  if (milkCup) r.da++;

  const yogurtCup = q(/(\d+(?:\.\d+)?|半)\s*杯\s*(?:无糖)?酸奶/);
  r.p += yogurtCup * 5;
  if (yogurtCup) r.da++;

  const soyCup = q(/(\d+(?:\.\d+)?|半)\s*杯\s*(?:无糖)?豆浆/);
  r.p += soyCup * 7.5;
  if (soyCup) r.so++;

  r.p += q(/(\d+(?:\.\d+)?|半)\s*碗\s*燕麦/) * 6.5;

  const riceBowl = q(/(\d+(?:\.\d+)?|半)\s*碗\s*米饭/);
  r.p += riceBowl * 3.9;
  r.st += riceBowl * 150;

  const chickenBlock = q(/(\d+(?:\.\d+)?|半)\s*块\s*鸡胸/);
  r.p += chickenBlock * 46.5;
  r.p += q(/(\d+(?:\.\d+)?|半)\s*块\s*鸡腿/) * 39;
  r.p += q(/(\d+(?:\.\d+)?|半)\s*块\s*牛肉/) * 25;
  r.p += q(/(\d+(?:\.\d+)?|半)\s*块\s*猪里脊/) * 24;
  r.p += q(/(\d+(?:\.\d+)?|半)\s*块\s*鱼/) * 27;
  r.p += q(/(\d+(?:\.\d+)?|半)\s*块\s*虾仁/) * 18;
  r.p += q(/(\d+(?:\.\d+)?|半)\s*(?:小)?块\s*鸡末/) * 10;

  const tofuBlock = q(/(\d+(?:\.\d+)?|半)\s*块\s*豆腐/);
  r.p += tofuBlock * 8;
  if (tofuBlock) r.so++;

  const vegPlate =
    /(\d+(?:\.\d+)?|半)\s*盘\s*(?:西兰花|青菜|菠菜|生菜|西葫芦|芹菜|彩椒|混合蔬菜|蔬菜|番茄|黄瓜|胡萝卜|白菜)/g;
  let plateMatch: RegExpExecArray | null = vegPlate.exec(s);
  while (plateMatch) {
    const count = plateMatch[1] === '半' ? 0.5 : parseFloat(plateMatch[1]);
    r.veg += count * 200;
    plateMatch = vegPlate.exec(s);
  }

  const nutsHandful = q(/(\d+(?:\.\d+)?|半)\s*小把\s*坚果/);
  r.p += nutsHandful * 2;
  if (nutsHandful) r.nu++;

  return r;
}

export function analyzeDiet(meals: DietDay): { total: Nutrition; tips: DietTip[] } {
  const total: Nutrition = { ...EMPTY };
  for (const meal of mealsOf(meals)) {
    const parsed = parseMeal(meal);
    (Object.keys(total) as (keyof Nutrition)[]).forEach((key) => {
      total[key] += parsed[key];
    });
  }
  total.p = Math.round(total.p * 10) / 10;

  const tips: DietTip[] = [];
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
  if (!tips.length) {
    tips.push({ x: '结构齐了：蛋白、蔬菜、主食都够', f: -1 });
  }

  return { total, tips };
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

export function isDietBalanced(total: Nutrition): boolean {
  // 和「结构齐了」那句提示用同一套标准：三大项够量，奶/豆/果/坚果也都有着落，
  // 否则概览里写「达标」、当天提示却说「没有奶制品」，自己打自己。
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

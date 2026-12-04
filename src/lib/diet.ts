// Diet scoring: a deliberately rough parser that reads quantities out of
// Chinese meal descriptions and estimates protein, vegetables and staples.
// It is a heuristic, not a nutrition database. Keep it pure and testable.

import { DIET } from '../data/builtin';
import type { DietDay, LifeState } from '../data/types';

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
  if (total.p < 95) tips.push({ x: `蛋白约 ${total.p}g，偏低（目标 100–120g）`, f: 3, a: '250ml 牛奶' });
  else if (total.p > 135) tips.push({ x: `蛋白约 ${total.p}g，偏高，晚餐肉减 50g`, f: 2, a: '100g 豆腐' });
  if (total.veg < 350) tips.push({ x: `蔬菜 ${total.veg}g，偏少（目标 400g）`, f: 3, a: '200g 番茄' });
  if (!total.da) tips.push({ x: '没有奶制品，补一份', f: 0, a: '250ml 牛奶' });
  if (!total.so) tips.push({ x: '没有豆制品，晚餐加块豆腐', f: 2, a: '100g 豆腐' });
  if (!total.f) tips.push({ x: '没有水果，加餐补一个', f: 3, a: '1 苹果' });
  if (!total.nu) tips.push({ x: '坚果缺了，一天 10g', f: 3, a: '10g 坚果' });
  if (total.st < 250) tips.push({ x: `主食偏少（${total.st}g）`, f: 1, a: '50g 米饭' });
  if (!tips.length) {
    tips.push({
      x: `结构齐了：蛋白 ${total.p}g、蔬菜 ${total.veg}g、主食 ${total.st}g`,
      f: -1,
    });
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
  return total.p >= 95 && total.p <= 135 && total.veg >= 350 && total.st >= 250;
}

// 身体数据 -> 每日吃多少。按 Mifflin-St Jeor 算基础代谢，再乘活动系数；
// 目标是参考值，不是医嘱。

import type { BodyProfile } from '../../core/types';

export interface Targets {
  /** 每日热量 kcal。 */
  kcal: number;
  /** 蛋白 g。 */
  p: number;
  /** 蔬菜 g。 */
  veg: number;
  /** 碳水 g。 */
  carb: number;
  /** 脂肪 g。 */
  fat: number;
  /** 基础代谢。 */
  bmr: number;
}

const ACT: Record<BodyProfile['act'], number> = { 1: 1.2, 2: 1.375, 3: 1.55, 4: 1.725 };

export function bmrOf(b: BodyProfile): number {
  return 10 * b.w + 6.25 * b.h - 5 * b.age + (b.sex === 'm' ? 5 : -161);
}

export const bmiOf = (b: BodyProfile): number => b.w / (b.h / 100) ** 2;

/** 每天该吃多少：减脂按每周 0.5–0.8 kg 的幅度留缺口，增重反过来补。 */
export function targetsOf(b: BodyProfile): Targets {
  const bmr = bmrOf(b);
  const tdee = bmr * ACT[b.act];
  const diff = b.w - b.tw;
  // 每周掉 0.6 kg ≈ 每天 660 kcal；上下限掐在 250–500，免得饿到掉肌肉。
  const lose = Math.min(500, Math.max(250, (diff * 7700) / 84));
  const kcal = Math.round(
    diff > 1 ? tdee - lose : diff < -1 ? tdee + Math.min(400, lose * 0.6) : tdee,
  );
  const p = Math.round(b.tw * (diff > 1 ? 1.6 : diff < -1 ? 1.8 : 1.2));
  const fat = Math.round((kcal * 0.28) / 9);
  const carb = Math.max(80, Math.round((kcal - p * 4 - fat * 9) / 4));
  return { kcal, p, veg: 400, carb, fat, bmr: Math.round(bmr) };
}

/** 体重趋势：最近 30 天里首尾两点，折成每周变化 kg。 */
export function weeklyDelta(points: { key: string; kg: number }[]): number | null {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => a.key.localeCompare(b.key));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const days = (new Date(last.key).getTime() - new Date(first.key).getTime()) / 86_400_000;
  if (days < 3) return null;
  return ((last.kg - first.kg) / days) * 7;
}

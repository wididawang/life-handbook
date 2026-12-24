// 「饮食分析师」：把身体数据、体重记录和当天吃法放在一起，给出可执行的差值。
// 全部本地算，不联网，也不给医疗建议。

import type { BodyProfile, DietDay, LifeState } from '../../core/types';
import { analyzeDiet, type Nutrition } from './diet';
import { targetsOf, weeklyDelta, bmiOf, type Targets } from './body';

export interface CoachGap {
  label: string;
  now: number;
  target: number;
  unit: string;
}

export interface CoachReport {
  body: BodyProfile;
  targets: Targets;
  intake: Nutrition;
  gaps: CoachGap[];
  bmi: number;
  /** 最近一次体重 kg。 */
  weight: number;
  /** 每周变化 kg；记录不足两点时为 null。 */
  trend: number | null;
  /** 距离目标还差多少 kg（正数=要减）。 */
  toGoal: number;
  lines: string[];
  /** 体重样本数，少于 2 时提示多记几次。 */
  samples: number;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

export function coachReport(state: LifeState, diet: DietDay): CoachReport | null {
  const body = state.body;
  if (!body) return null;

  const targets = targetsOf(body);
  const { total } = analyzeDiet(diet, body);
  const points = Object.entries(state.weigh ?? {})
    .filter(([key]) => {
      const days = (Date.now() - new Date(`${key}T00:00:00`).getTime()) / 86_400_000;
      return days <= 45;
    })
    .map(([key, kg]) => ({ key, kg }));

  const latest = points.sort((a, b) => b.key.localeCompare(a.key))[0];
  const weight = latest ? latest.kg : body.w;
  const trend = weeklyDelta(points);
  const toGoal = round1(weight - body.tw);
  const bmi = round1(bmiOf({ ...body, w: weight }));

  const gaps: CoachGap[] = [
    { label: '热量', now: total.kcal, target: targets.kcal, unit: 'kcal' },
    { label: '蛋白', now: total.p, target: targets.p, unit: 'g' },
    { label: '蔬菜', now: total.veg, target: targets.veg, unit: 'g' },
    { label: '碳水', now: total.st, target: targets.carb, unit: 'g' },
  ];

  const lines: string[] = [];
  if (toGoal > 1)
    lines.push(
      `离目标还差 ${toGoal} kg，按每天 ${targets.kcal} kcal 吃，大约 ${Math.max(1, Math.round(toGoal / 0.6))} 周能到。`,
    );
  else if (toGoal < -1)
    lines.push(
      `离目标还差 ${round1(-toGoal)} kg 要增，按每天 ${targets.kcal} kcal 吃，大约 ${Math.max(1, Math.round(-toGoal / 0.4))} 周能到。`,
    );
  else lines.push('体重已经在目标附近，接下来以稳住为主，别继续减。');

  if (trend === null) {
    lines.push(
      points.length
        ? '再记两天体重，就能看出每周的变化。'
        : '每天起床记一次体重，两周后能看出趋势。',
    );
  } else if (toGoal > 1 && trend > -0.15) {
    lines.push(
      `最近每周 ${trend > 0 ? '+' : ''}${round1(trend)} kg，掉得偏慢：每天主食减半碗、快走 20 分钟，或把蛋白补到 ${targets.p} g。`,
    );
  } else if (toGoal > 1 && trend < -1) {
    lines.push(
      `最近每周掉 ${round1(-trend)} kg，太快了，容易掉肌肉：每天加 200 kcal（一杯奶 + 一个鸡蛋）。`,
    );
  } else if (toGoal < -1 && trend < 0.15) {
    lines.push(
      `最近每周 ${trend > 0 ? '+' : ''}${round1(trend)} kg，涨得偏慢：每天加一碗主食或一杯牛奶。`,
    );
  } else if (Math.abs(trend) < 0.2) {
    lines.push('体重很稳，保持现在的吃法就好。');
  } else {
    lines.push(
      `最近每周 ${trend > 0 ? '+' : ''}${round1(trend)} kg，趋势符合预期，继续照这个节奏。`,
    );
  }

  const kcalGap = total.kcal - targets.kcal;
  if (kcalGap > 200) lines.push(`今天已经比目标多 ${kcalGap} kcal，晚上别再加油炸和甜的了。`);
  else if (kcalGap < -300) lines.push(`今天还差 ${-kcalGap} kcal，加餐补一份水果 + 一杯奶。`);

  lines.push('这些是参考值，不代替医生或营养师的建议。');

  return {
    body,
    targets,
    intake: total,
    gaps,
    bmi,
    weight,
    trend,
    toGoal,
    lines,
    samples: points.length,
  };
}

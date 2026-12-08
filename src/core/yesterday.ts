// 「昨天那张表」：每天第一次打开时问一句要不要沿用。
//
// 计划表本身就是一份模板，昨天排好的今天照旧生效；这里记的是「哪天确认过表」，
// 好在第二天头一次打开时明确问一句，而不是让用户自己回忆昨天排了什么。

import { keyOf } from './time';

const KEY = 'lc_plan_day_v1';

export interface PlanMade {
  /** 哪天确认的。 */
  day: string;
  /** 那天表上有多少块。 */
  blocks: number;
}

export function readPlanMade(): PlanMade | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const value = parsed as Partial<PlanMade>;
    if (typeof value.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.day)) return null;
    return { day: value.day, blocks: typeof value.blocks === 'number' ? value.blocks : 0 };
  } catch {
    return null;
  }
}

/** 确认过今天这张表：记下来，明天就知道它是「昨天的表」。 */
export function markPlanMade(blocks: number): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ day: keyOf(new Date()), blocks }));
  } catch {
    // 记不住只会少一次提示，不影响计划本身
  }
}

/** 昨天确认过、今天还没确认 → 返回昨天那张表的块数。 */
export function yesterdayMade(): PlanMade | null {
  const made = readPlanMade();
  if (!made) return null;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return made.day === keyOf(yesterday) ? made : null;
}

/** 今天已经确认过表（照昨天的来、改过或重排过）→ 当天不再弹。 */
export function planMadeToday(): boolean {
  const made = readPlanMade();
  return !!made && made.day === keyOf(new Date());
}

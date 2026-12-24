// 建表向导的换算：把「几点起、几点出门、想留哪些习惯」变成一张自己的计划表。
// 纯函数，不碰存储，方便单测。

import type { Clock, PlanEdit, PlanTable, TaskKind, Weekday } from './types';
import { hm, toMin } from './time';

export type HabitId = 'walk' | 'exercise' | 'english' | 'read' | 'writing' | 'side' | 'family';

export const HABITS: { id: HabitId; label: string; note: string }[] = [
  { id: 'walk', label: '散步', note: '每天 30 分钟' },
  { id: 'exercise', label: '运动', note: '一三五，30 分钟' },
  { id: 'english', label: '英语', note: '每天 20 分钟' },
  { id: 'read', label: '读书', note: '每天 20 分钟' },
  { id: 'writing', label: '练字', note: '每天 15 分钟' },
  { id: 'side', label: '副业', note: '二四，1 小时' },
  { id: 'family', label: '家人时间', note: '睡前一小时' },
];

export interface PlanAnswers {
  wake: Clock;
  sleep: Clock;
  /** 出门上班的时间。 */
  leave: Clock;
  /** 到家的时间。 */
  home: Clock;
  lunch: 0 | 1;
  /** 双休 / 单休。 */
  rest: 'double' | 'single';
  habits: HabitId[];
}

export interface GeneratedPlan {
  planEdit: Record<PlanTable, Record<string, PlanEdit>>;
  restDays: Weekday[];
}

const DAY = 1440;

/** 分钟落成 HH:mm；跨天就贴着 23:59，不让一块排到第二天。 */
const at = (min: number): Clock => hm(Math.max(0, Math.min(min, DAY - 1)));

const range = (s: number, e: number, t?: string, k?: TaskKind): PlanEdit => {
  const start = s;
  const end = e > s ? e : s + 20;
  return { s: at(start), e: at(end), ...(t ? { t } : {}), ...(k ? { k } : {}) };
};

const deleted: PlanEdit = { del: 1 };

/** 按答案重排工作日表。没提到的块保留模板原样。 */
function weekdayEdits(a: PlanAnswers): Record<string, PlanEdit> {
  const wake = toMin(a.wake);
  const sleep = toMin(a.sleep) <= wake ? toMin(a.sleep) + DAY : toMin(a.sleep);
  const leave = toMin(a.leave);
  const home = toMin(a.home);

  // 一条从起床推到出门的时间线，后一步至少比前一步晚 10 分钟。
  const breakfastEnd = wake + 30;
  const bagEnd = breakfastEnd + 15;
  const commuteStart = Math.max(bagEnd, leave - 30);
  const lunchStart = 12 * 60;
  const lunchEnd = lunchStart + 40;
  const workEnd = Math.max(lunchEnd + 30, home - 40);

  const edits: Record<string, PlanEdit> = {
    w1: range(wake, wake),
    b1: range(wake, breakfastEnd, '洗漱 + 早餐', 'core'),
    b2: range(breakfastEnd, bagEnd, '装包 / 备餐', 'flex'),
    c1: range(commuteStart, leave, '通勤', 'core'),
    j1: range(leave, a.lunch ? lunchStart : leave + 100, '工作', 'core'),
    j2: deleted,
    j4: deleted,
    j3: range(lunchEnd, workEnd, '工作', 'core'),
    c2: range(home - 30, home, '通勤回家', 'core'),
    h1: range(home, home + 30, '晚饭', 'hard'),
    n1: range(sleep - 60, sleep - 20, '洗漱 + 准备睡眠', 'core'),
    n2: range(sleep - 20, sleep, '放松 / 关灯', 'core'),
    n3: range(sleep, wake + DAY, '睡眠', 'hard'),
  };

  if (a.lunch) {
    edits.f1 = range(lunchStart, lunchEnd, '午餐', 'core');
  } else {
    edits.f1 = range(lunchStart, lunchStart + 20, '午间走动', 'flex');
  }
  // 原来的两段英语、久坐打断、缓冲都并进新的时间线，删掉免得撞车。
  edits.e1 = deleted;
  edits.e2 = deleted;
  edits.b3 = deleted;
  edits.b4 = deleted;

  return { ...edits, ...habitEdits(a, home, sleep, arriveEnd(edits)) };
}

function arriveEnd(edits: Record<string, PlanEdit>): number {
  const afterDinner = edits.h1?.e;
  return afterDinner ? toMin(afterDinner) + 30 : 19 * 60;
}

/** 晚上的习惯按顺序往下排；排到睡觉前一小时还放不下的就不排。 */
function habitEdits(
  a: PlanAnswers,
  home: number,
  sleep: number,
  fallback: number,
): Record<string, PlanEdit> {
  const limit = sleep - 40;
  let cursor = Math.max(fallback, home + 60);
  const out: Record<string, PlanEdit> = {
    h2: deleted,
    g1: deleted,
    g2: deleted,
    e1: deleted,
    e2: deleted,
    r1: deleted,
    x1: deleted,
    s1: deleted,
    h3: deleted,
  };
  const has = (id: HabitId): boolean => a.habits.includes(id);
  const take = (id: string, minutes: number, title: string, kind: TaskKind): boolean => {
    if (cursor + minutes > limit) return false;
    out[id] = range(cursor, cursor + minutes, title, kind);
    cursor += minutes;
    return true;
  };

  if (has('walk')) take('h2', 30, '散步 / 专注陪伴', 'soft');
  if (has('exercise') && cursor + 40 <= limit) {
    out.g1 = { ...range(cursor, cursor + 30, '运动', 'flex'), only: [1, 3, 5] as Weekday[] };
    out.g2 = range(cursor + 30, cursor + 40, '拉伸', 'flex');
    cursor += 40;
  }
  if (has('english')) take('e1', 20, '英语 20min', 'flex');
  if (has('read')) take('r1', 20, '读书 20min', 'flex');
  if (has('writing')) take('x1', 15, '练字 15min', 'flex');
  if (has('side') && cursor + 60 <= limit) {
    out.s1 = { ...range(cursor, cursor + 60, '副业验证', 'flex'), only: [2, 4] as Weekday[] };
    cursor += 60;
  }
  if (has('family')) {
    out.h3 = range(cursor, Math.max(cursor + 20, limit), '家人时间 / 放松', 'flex');
  }
  return out;
}

/** 休息日也按起床/睡觉时间挪，习惯只留散步、读书、运动。 */
function restEdits(a: PlanAnswers): Record<string, PlanEdit> {
  const wake = toMin(a.wake) + 40;
  const sleepRaw = toMin(a.sleep);
  const sleep = sleepRaw <= wake ? sleepRaw + DAY : sleepRaw;
  const edits: Record<string, PlanEdit> = {
    rw1: range(wake, wake, '起床', 'core'),
    rb1: range(wake, wake + 30, '洗漱 / 喝水', 'core'),
    rb2: range(wake + 30, wake + 60, '早餐', 'core'),
    rh4: range(17 * 60 + 30, 18 * 60, '晚饭', 'hard'),
    rh5: range(18 * 60, 18 * 60 + 40, '散步', 'soft'),
    rn1: range(sleep - 50, sleep - 10, '洗漱', 'core'),
    rn2: range(sleep - 10, sleep, '睡觉', 'hard'),
  };
  edits.rg1 = a.habits.includes('exercise')
    ? range(10 * 60 + 30, 11 * 60, '运动', 'flex')
    : deleted;
  edits.re1 = a.habits.includes('english')
    ? range(15 * 60, 15 * 60 + 30, '英语 30min', 'flex')
    : deleted;
  edits.rx1 = a.habits.includes('writing')
    ? range(15 * 60 + 30, 15 * 60 + 40, '练字 10min', 'flex')
    : deleted;
  edits.rr1 = a.habits.includes('read') ? range(19 * 60, 20 * 60, '阅读', 'flex') : deleted;
  return edits;
}

export function generatePlan(a: PlanAnswers): GeneratedPlan {
  return {
    planEdit: { wk: weekdayEdits(a), rest: restEdits(a) },
    restDays: a.rest === 'single' ? [0] : [0, 6],
  };
}

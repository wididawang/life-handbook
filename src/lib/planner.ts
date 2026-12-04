// AI 生活规划师的推理内核：不调用任何远端模型，纯本地规则 + 知识包，
// 所以断网也能给出建议。输入是真实的近 7 天打卡数据，输出是可执行的调整。
//
// 设计原则：
// 1. 每条建议都必须带“为什么”——引用具体数字，而不是空泛鼓励。
// 2. 每条建议都尽量挂一条健康作息知识（kbId），避免拍脑袋。
// 3. 能落地的建议才给“应用”按钮，其余只提示不动用户的表。

import { OFFLINE_KB } from '../data/planKnowledge';
import type { KnowledgePack } from '../data/planKnowledge';
import type { DateKey, LifeState, PlanItem, Task } from '../data/types';
import { addTask, setMin } from './mutations';
import { findFree, isLive, isMust, minOf, planFor } from './plan';
import { addDays, keyOf, parseKey, toMin, todayKey } from './time';

export interface ItemStat {
  id: string;
  title: string;
  module: string;
  total: number;
  done: number;
  min: number;
  skip: number;
  must: boolean;
}

export interface WeekStats {
  from: DateKey;
  to: DateKey;
  /** 有打卡记录的天数。 */
  recordedDays: number;
  mustTotal: number;
  mustDone: number;
  flexTotal: number;
  flexDone: number;
  skipCount: number;
  minCount: number;
  crashDays: number;
  sleepTotal: number;
  sleepDone: number;
  workoutDays: number;
  /** 本周必做完成率，0–100。 */
  mustPct: number;
  /** 相对上一周的百分点变化；没有上一周数据时为 null。 */
  trendPct: number | null;
  items: ItemStat[];
}

export type AdviceAction =
  | { type: 'setMin'; itemId: string; min: string }
  | { type: 'addTask'; task: Task };

export interface Advice {
  id: string;
  title: string;
  /** 为什么这么建议，必须含具体数字。 */
  reason: string;
  /** 做了会带来什么变化。 */
  effect: string;
  /** 引用的知识条目 id。 */
  kbId: string;
  /** 可一键应用的调整；没有就只提示。 */
  action?: AdviceAction;
  tone: 'good' | 'warn' | 'info';
}

const MODULE_SLEEP = '睡眠';
const MODULE_WORKOUT = '健身';

function emptyStats(from: DateKey, to: DateKey): WeekStats {
  return {
    from,
    to,
    recordedDays: 0,
    mustTotal: 0,
    mustDone: 0,
    flexTotal: 0,
    flexDone: 0,
    skipCount: 0,
    minCount: 0,
    crashDays: 0,
    sleepTotal: 0,
    sleepDone: 0,
    workoutDays: 0,
    mustPct: 0,
    trendPct: null,
    items: [],
  };
}

interface Tally {
  item: PlanItem;
  total: number;
  done: number;
  min: number;
  skip: number;
}

/** 统计某一天的排表完成情况，累加进 tally。 */
function tallyDay(state: LifeState, dayKey: DateKey, tally: Map<string, Tally>): void {
  const date = parseKey(dayKey);
  const record = state.days[dayKey];
  for (const item of planFor(state, date)) {
    if (!isLive(item, date)) continue;
    const entry = tally.get(item.id) ?? { item, total: 0, done: 0, min: 0, skip: 0 };
    entry.total += 1;
    const status = record?.st?.[item.id];
    if (status === 'done') entry.done += 1;
    else if (status === 'min') entry.min += 1;
    else if (status === 'skip') entry.skip += 1;
    tally.set(item.id, entry);
  }
}

/** 某一天是否动过（健身模块有 done/min 即算）。 */
function dayHasWorkout(state: LifeState, dayKey: DateKey): boolean {
  const date = parseKey(dayKey);
  const record = state.days[dayKey];
  if (!record?.st) return false;
  return planFor(state, date).some((item) => {
    if (item.m !== MODULE_WORKOUT) return false;
    const status = record.st?.[item.id];
    return status === 'done' || status === 'min';
  });
}

/** 近 span 天的真实数据 + 上一个 span 天的对照。 */
export function analyzeWeek(state: LifeState, endKey: DateKey = todayKey(), span = 7): WeekStats {
  const end = parseKey(endKey);
  const stats = emptyStats(keyOf(addDays(end, -(span - 1))), endKey);

  const tally = new Map<string, Tally>();
  for (let i = 0; i < span; i += 1) {
    const key = keyOf(addDays(end, -i));
    const record = state.days[key];
    if (record && ((record.st && Object.keys(record.st).length > 0) || record.freeze)) {
      stats.recordedDays += 1;
    }
    tallyDay(state, key, tally);
    if (record?.freeze) stats.crashDays += 1;
    if (dayHasWorkout(state, key)) stats.workoutDays += 1;
  }

  const items: ItemStat[] = [];
  for (const entry of tally.values()) {
    const must = isMust(entry.item);
    if (must) {
      stats.mustTotal += entry.total;
      stats.mustDone += entry.done + entry.min;
    } else {
      stats.flexTotal += entry.total;
      stats.flexDone += entry.done + entry.min;
    }
    stats.skipCount += entry.skip;
    stats.minCount += entry.min;
    if (entry.item.m === MODULE_SLEEP) {
      stats.sleepTotal += entry.total;
      stats.sleepDone += entry.done + entry.min;
    }
    items.push({
      id: entry.item.id,
      title: entry.item.t,
      module: entry.item.m,
      total: entry.total,
      done: entry.done,
      min: entry.min,
      skip: entry.skip,
      must,
    });
  }
  stats.items = items;

  stats.mustPct = stats.mustTotal ? Math.round((stats.mustDone / stats.mustTotal) * 100) : 0;

  // 上一周：只用来算趋势，不参与其他指标。
  let prevDone = 0;
  let prevTotal = 0;
  const prevStart = addDays(end, -(span * 2 - 1));
  for (let i = 0; i < span; i += 1) {
    const key = keyOf(addDays(prevStart, i));
    const record = state.days[key];
    if (!record?.st) continue;
    const date = parseKey(key);
    for (const item of planFor(state, date)) {
      if (!isLive(item, date) || !isMust(item)) continue;
      prevTotal += 1;
      const status = record.st[item.id];
      if (status === 'done' || status === 'min') prevDone += 1;
    }
  }
  if (prevTotal > 0) {
    stats.trendPct = stats.mustPct - Math.round((prevDone / prevTotal) * 100);
  }

  return stats;
}

const kbRule = (pack: KnowledgePack, id: string): string => {
  const entry = pack.entries.find((item) => item.id === id);
  return entry ? entry.rule : '';
};

/** 规则引擎：把统计结果翻译成 3–5 条可执行建议。 */
export function buildAdvice(stats: WeekStats, pack: KnowledgePack = OFFLINE_KB): Advice[] {
  const advice: Advice[] = [];
  const worst = [...stats.items]
    .filter((item) => item.must)
    .sort((a, b) => b.skip - a.skip || a.done - b.done)[0];

  if (stats.recordedDays < 2) {
    advice.push({
      id: 'need-data',
      title: '先记两天，我再给判断',
      reason: `近 7 天只有 ${stats.recordedDays} 天有打卡记录，样本太少，现在调表容易调错方向。`,
      effect: '连续记 2 天后，这里会自动给出针对你本人的作息调整。',
      kbId: 'minimum-line',
      tone: 'info',
    });
    return advice;
  }

  if (stats.mustTotal > 0 && stats.mustPct < 55) {
    advice.push({
      id: 'lower-min',
      title: worst ? `把「${worst.title}」的最低线降到 5 分钟` : '先保住必做的最低版本',
      reason: `近 7 天必做完成率 ${stats.mustPct}%（${stats.mustDone}/${stats.mustTotal}）${
        worst ? `，「${worst.title}」被跳过 ${worst.skip} 次` : ''
      }，说明当前底线定得高于真实精力。`,
      effect: '最低线降到“打开就算完成”，先保住连续性，再谈加量。',
      kbId: 'minimum-line',
      tone: 'warn',
      action: worst ? { type: 'setMin', itemId: worst.id, min: '只做 5 分钟' } : undefined,
    });
  }

  if (stats.sleepTotal > 0 && stats.sleepDone / stats.sleepTotal < 0.7) {
    const bedItem = stats.items.find((item) => item.module === MODULE_SLEEP && /关灯|睡/.test(item.title));
    advice.push({
      id: 'sleep-first',
      title: '睡眠这块先别加任务，往前挪 15 分钟',
      reason: `睡眠模块近 7 天只完成 ${stats.sleepDone}/${stats.sleepTotal}；睡眠不足会直接把第二天的必做完成率拉低。`,
      effect: `按知识包：${kbRule(pack, 'sleep-duration')}`,
      kbId: 'sleep-duration',
      tone: 'warn',
      action: bedItem ? { type: 'setMin', itemId: bedItem.id, min: '22:15 上床' } : undefined,
    });
  }

  if (stats.workoutDays < 2) {
    advice.push({
      id: 'walk-10',
      title: '加一条「午饭后快走 10 分钟」',
      reason: `近 7 天只有 ${stats.workoutDays} 天动过，离每周 150 分钟差得远；拆成 10 分钟比一次练 1 小时更容易做到。`,
      effect: `按知识包：${kbRule(pack, 'move-week')}`,
      kbId: 'move-week',
      tone: 'warn',
      action: {
        type: 'addTask',
        task: {
          id: 'a-walk10',
          t: '午饭后快走 10 分钟',
          s: '12:10',
          e: '',
          k: 'flex',
          m: '健身',
          min: '走到楼下即可',
          days: [1, 2, 3, 4, 5, 6, 0],
          on: true,
        },
      },
    });
  }

  const flexSkip = stats.items
    .filter((item) => !item.must && item.skip >= 3)
    .sort((a, b) => b.skip - a.skip)[0];
  if (flexSkip) {
    advice.push({
      id: 'split-flex',
      title: `「${flexSkip.title}」跳了 ${flexSkip.skip} 次，改成隔天做`,
      reason: `弹性项连续被跳过说明频率不合理，不是意志力问题。`,
      effect: '隔天做一次，比每天排着但一直跳更容易坚持。',
      kbId: 'plan-buffer',
      tone: 'info',
    });
  }

  if (stats.crashDays >= 2) {
    advice.push({
      id: 'recovery',
      title: `这周有 ${stats.crashDays} 天崩溃日，别补账`,
      reason: '崩溃日说明负荷已经超过承受线，补昨天的任务只会让下周继续崩。',
      effect: `按知识包：${kbRule(pack, 'recovery-day')}`,
      kbId: 'recovery-day',
      tone: 'good',
    });
  }

  if (stats.trendPct !== null && stats.trendPct <= -15) {
    advice.push({
      id: 'trend-down',
      title: `完成率比上周掉了 ${Math.abs(stats.trendPct)} 个百分点`,
      reason: `本周必做完成率 ${stats.mustPct}%，上周是 ${stats.mustPct - stats.trendPct}%。`,
      effect: '先减一块必做、保留三块核心，比硬扛着追进度更稳。',
      kbId: 'plan-buffer',
      tone: 'warn',
    });
  }

  if (advice.length === 0) {
    advice.push({
      id: 'steady',
      title: '这周节奏是稳的，别急着加量',
      reason: `必做完成率 ${stats.mustPct}%，跳过 ${stats.skipCount} 次，没有明显卡点。`,
      effect: '维持现在的排法，等连续两周都稳了再加新任务。',
      kbId: 'plan-buffer',
      tone: 'good',
    });
  }

  return advice.slice(0, 5);
}

/** 把建议应用到计划上，返回新状态和一句反馈。 */
export function applyAdvice(
  state: LifeState,
  advice: Advice,
  d: Date = new Date(),
): { state: LifeState; message: string } {
  const action = advice.action;
  if (!action) {
    return { state, message: '这条只是提醒，不用改表。' };
  }

  if (action.type === 'setMin') {
    const next = setMin(state, action.itemId, action.min);
    return { state: next, message: `已把最低线改成「${action.min}」` };
  }

  const task = action.task;
  if (state.tasks.some((item) => item.id === task.id)) {
    return { state, message: '这条已经加过了，去计划表里找找。' };
  }
  let duration = toMin(task.e || '00:00') - toMin(task.s);
  if (duration <= 0) duration = 10;

  const start = findFree(state, d, toMin(task.s), duration);
  if (start === null) {
    const pending = addTask(state, { ...task, e: '', on: false });
    return { state: pending, message: '今天排满，已存为待排任务。' };
  }

  const startClock = `${String(Math.floor(start / 60)).padStart(2, '0')}:${String(start % 60).padStart(2, '0')}`;
  const endClock = `${String(Math.floor((start + duration) / 60)).padStart(2, '0')}:${String(
    (start + duration) % 60,
  ).padStart(2, '0')}`;

  const next = addTask(state, { ...task, s: startClock, e: endClock, on: true });
  return { state: next, message: `已排到 ${startClock}–${endClock}` };
}

/** 首页/计划页用的一句摘要。 */
export function summaryOf(stats: WeekStats): string {
  if (stats.recordedDays === 0) return '还没有打卡数据，先从今天开始记。';
  const trend =
    stats.trendPct === null
      ? ''
      : stats.trendPct >= 0
        ? `，比上周高 ${stats.trendPct} 个百分点`
        : `，比上周低 ${Math.abs(stats.trendPct)} 个百分点`;
  return `近 7 天记了 ${stats.recordedDays} 天，必做完成 ${stats.mustDone}/${stats.mustTotal}（${stats.mustPct}%）${trend}。`;
}

/** 计划页展示“最低线是否会挡住一键应用”时用。 */
export const currentMin = (state: LifeState, item: PlanItem): string => minOf(state, item);

// 最近 7 天和前 7 天的变化，一句话说清，不堆图表。
import type { LifeLog, OptionalModuleId } from './lifeos';
import { addDays, keyOf, parseKey } from './time';
import type { DateKey } from './types';

type Modules = Partial<Record<OptionalModuleId, boolean>>;

interface Period {
  sleep: number[];
  mood: number[];
  exercise: number;
  study: number;
  spend: number;
}

const empty = (): Period => ({ sleep: [], mood: [], exercise: 0, study: 0, spend: 0 });

function collect(logs: Record<string, LifeLog>, keys: DateKey[]): Period {
  const out = empty();
  for (const key of keys) {
    const log = logs[key];
    if (!log) continue;
    if (typeof log.sleepHours === 'number' && log.sleepHours > 0) out.sleep.push(log.sleepHours);
    if (typeof log.mood === 'number' && log.mood > 0) out.mood.push(log.mood);
    if (typeof log.exerciseMin === 'number' && log.exerciseMin > 0) out.exercise += log.exerciseMin;
    if (typeof log.studyMin === 'number' && log.studyMin > 0) out.study += log.studyMin;
    if (Array.isArray(log.spend))
      out.spend += log.spend.reduce((sum, item) => sum + (item.amount || 0), 0);
  }
  return out;
}

const avg = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
const one = (n: number): string => (Math.round(n * 10) / 10).toString();
const diffText = (diff: number, unit: string, more = '多', less = '少'): string => {
  const abs = Math.abs(diff);
  if (abs < 0.05) return '和之前差不多';
  return `比前 7 天${diff > 0 ? more : less} ${one(abs)} ${unit}`.replace(/\s+/g, ' ');
};

/** 返回一两句白话总结；没有足够数据时返回空字符串。 */
export function summarizeRecentChanges(
  logs: Record<string, LifeLog>,
  modules: Modules,
  today: DateKey,
  days = 7,
): string {
  const base = parseKey(today);
  const keys = (end: number): DateKey[] =>
    Array.from({ length: days }, (_, i) => keyOf(addDays(base, -(end + i))));
  const cur = collect(logs, keys(0));
  const prev = collect(logs, keys(days));
  const parts: string[] = [];

  if (modules.sleep && cur.sleep.length) {
    const now = avg(cur.sleep);
    const before = prev.sleep.length ? avg(prev.sleep) : now;
    parts.push(
      `平均睡眠 ${one(now)} 小时，${prev.sleep.length ? diffText(now - before, '小时') : '开始有记录了'}`,
    );
  }
  if (modules.exercise && (cur.exercise || prev.exercise)) {
    const d = cur.exercise - prev.exercise;
    parts.push(
      `运动 ${cur.exercise} 分钟，${prev.exercise ? diffText(d, '分钟') : cur.exercise ? '这周动起来了' : '比之前少了'}`,
    );
  }
  if (modules.mood && cur.mood.length) {
    const now = avg(cur.mood);
    const before = prev.mood.length ? avg(prev.mood) : now;
    parts.push(
      `平均心情 ${one(now)} 分，${prev.mood.length ? diffText(now - before, '分', '高', '低') : '开始有记录了'}`,
    );
  }
  if (modules.study && (cur.study || prev.study)) {
    const d = cur.study - prev.study;
    parts.push(
      `学习 ${cur.study} 分钟，${prev.study ? diffText(d, '分钟') : cur.study ? '这周学起来了' : '比之前少了'}`,
    );
  }
  if (modules.spend && (cur.spend || prev.spend)) {
    const d = cur.spend - prev.spend;
    parts.push(
      `记录支出 ${Math.round(cur.spend)} 元，${prev.spend ? diffText(d, '元') : cur.spend ? '开始记账了' : '比之前少了'}`,
    );
  }

  return parts.slice(0, 2).join('；');
}

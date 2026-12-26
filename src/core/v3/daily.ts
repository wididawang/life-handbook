// 3.2 每日一问 / 记忆回放 / 连续性：纯逻辑聚合，只读真实记录，无数据返回空状态信号，不编造。
import { addDaysToKey, isValidDateKey } from '../time';
import type { DailyAnswer, DailyMood, DateKey, LifeMoment, MoodId, Wishlist } from './types';

export type MemoryReplayKind = 'last-year' | 'last-month' | 'recent';

export interface MemoryReplay {
  kind: MemoryReplayKind;
  /** 展示标签，如「去年今日」「上月今日」「最近一条记录」。 */
  label: string;
  moment: LifeMoment;
}

/** 上月同日：月末钳制（如 3 月 31 日 → 2 月 28/29 日）。 */
export function lastMonthSameDayKey(dateKey: DateKey): DateKey {
  const [y, m, d] = dateKey.split('-').map(Number);
  const prevMonth = m === 1 ? 12 : m - 1;
  const prevYear = m === 1 ? y - 1 : y;
  const lastDay = new Date(prevYear, prevMonth, 0).getDate();
  const day = Math.min(d, lastDay);
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${prevYear}-${pad(prevMonth)}-${pad(day)}`;
}

const byNewest = (a: LifeMoment, b: LifeMoment): number =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

/**
 * 记忆回放优先级：去年今日（往年同月同日，取最近一年）→ 上月今日 → 最近一条（今天之前）。
 * 今天的记录不回放；没有任何往日记录时返回 null（UI 显示空状态引导）。
 */
export function memoryReplayOf(moments: LifeMoment[], today: DateKey): MemoryReplay | null {
  if (!isValidDateKey(today)) return null;
  const past = moments.filter((m) => isValidDateKey(m.date) && m.date < today);
  if (!past.length) return null;
  const monthDay = today.slice(5);
  const lastYear = past
    .filter((m) => m.date.slice(5) === monthDay && m.date.slice(0, 4) < today.slice(0, 4))
    .sort(byNewest)[0];
  if (lastYear) return { kind: 'last-year', label: '去年今日', moment: lastYear };
  const lastMonthKey = lastMonthSameDayKey(today);
  const lastMonth = past.filter((m) => m.date === lastMonthKey).sort(byNewest)[0];
  if (lastMonth) return { kind: 'last-month', label: '上月今日', moment: lastMonth };
  const recent = [...past].sort(byNewest)[0];
  return { kind: 'recent', label: '最近一条记录', moment: recent };
}

export interface ContinuityStats {
  /** 有记录（生活片段或每日一问答案）的总天数。 */
  totalDays: number;
  /** 当前连续天数：今天已记录则算到今天，未记录则算到昨天（今天还没结束，不清零）。 */
  currentStreak: number;
  longestStreak: number;
  recordedToday: boolean;
  /** 最近一次记录日期；无记录为 null。 */
  lastRecordedDate: DateKey | null;
}

export function recordedDateKeys(moments: LifeMoment[], answers: DailyAnswer[]): Set<DateKey> {
  const keys = new Set<DateKey>();
  for (const m of moments) if (isValidDateKey(m.date)) keys.add(m.date);
  for (const a of answers) if (isValidDateKey(a.date) && a.answer.trim()) keys.add(a.date);
  return keys;
}

export function continuityOf(
  moments: LifeMoment[],
  answers: DailyAnswer[],
  today: DateKey,
): ContinuityStats {
  const keys = recordedDateKeys(moments, answers);
  const sorted = [...keys].sort();
  let longest = 0;
  let run = 0;
  let prev: DateKey | null = null;
  for (const key of sorted) {
    run = prev !== null && addDaysToKey(prev, 1) === key ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = key;
  }
  const recordedToday = keys.has(today);
  let current = 0;
  let cursor = recordedToday ? today : addDaysToKey(today, -1);
  while (keys.has(cursor)) {
    current += 1;
    cursor = addDaysToKey(cursor, -1);
  }
  return {
    totalDays: keys.size,
    currentStreak: current,
    longestStreak: longest,
    recordedToday,
    lastRecordedDate: sorted.length ? sorted[sorted.length - 1] : null,
  };
}

export interface YearReview {
  year: number;
  momentCount: number;
  answerCount: number;
  recordedDays: number;
  /** 心情分布：生活片段心情 + 每日心情，按次数降序；无数据为空数组。 */
  moods: { mood: MoodId; count: number }[];
  wishesDoneInYear: number;
  wishesTotal: number;
}

export function yearReviewOf(
  input: {
    moments: LifeMoment[];
    answers: DailyAnswer[];
    dailyMoods: DailyMood[];
    wishes: Wishlist[];
  },
  year: number,
): YearReview {
  const prefix = `${year}-`;
  const moments = input.moments.filter((m) => m.date.startsWith(prefix));
  const answers = input.answers.filter((a) => a.date.startsWith(prefix) && a.answer.trim());
  const moodCounts = new Map<MoodId, number>();
  const bump = (mood: MoodId | null) => {
    if (mood) moodCounts.set(mood, (moodCounts.get(mood) ?? 0) + 1);
  };
  for (const m of moments) bump(m.mood);
  for (const d of input.dailyMoods) if (d.date.startsWith(prefix)) bump(d.mood);
  const days = new Set<DateKey>();
  for (const m of moments) days.add(m.date);
  for (const a of answers) days.add(a.date);
  return {
    year,
    momentCount: moments.length,
    answerCount: answers.length,
    recordedDays: days.size,
    moods: [...moodCounts.entries()]
      .map(([mood, count]) => ({ mood, count }))
      .sort((a, b) => b.count - a.count),
    wishesDoneInYear: input.wishes.filter(
      (w) => w.done && w.completedAt !== null && w.completedAt.startsWith(String(year)),
    ).length,
    wishesTotal: input.wishes.length,
  };
}

/** 同一题的历史答案（不含今天），按日期降序——「往年今天答过同一题」的回看入口。 */
export function pastAnswersForQuestion(
  answers: DailyAnswer[],
  questionId: string,
  today: DateKey,
): DailyAnswer[] {
  return answers
    .filter((a) => a.questionId === questionId && a.date < today && a.answer.trim())
    .sort((a, b) => b.date.localeCompare(a.date));
}

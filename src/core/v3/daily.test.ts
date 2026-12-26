import { describe, expect, it } from 'vitest';
import {
  continuityOf,
  lastMonthSameDayKey,
  memoryReplayOf,
  pastAnswersForQuestion,
  yearReviewOf,
} from './daily';
import type { DailyAnswer, LifeMoment, Wishlist } from './types';

const moment = (date: string, text = date): LifeMoment => ({
  id: `mo-${date}-${text}`,
  text,
  imageIds: [],
  mood: null,
  tags: [],
  date,
  createdAt: `${date}T08:00:00.000Z`,
  updatedAt: `${date}T08:00:00.000Z`,
});

const answer = (date: string, questionId = 'dq-01', text = '答'): DailyAnswer => ({
  id: date,
  date,
  questionId,
  questionText: '问题',
  answer: text,
  createdAt: `${date}T08:00:00.000Z`,
  updatedAt: `${date}T08:00:00.000Z`,
});

describe('记忆回放', () => {
  it('优先去年今日（往年同月同日取最近一年）', () => {
    const replay = memoryReplayOf(
      [moment('2024-12-26', '前年'), moment('2025-12-26', '去年'), moment('2026-11-26', '上月')],
      '2026-12-26',
    );
    expect(replay?.kind).toBe('last-year');
    expect(replay?.moment.text).toBe('去年');
  });

  it('没有去年今日时推上月今日，月末钳制', () => {
    expect(lastMonthSameDayKey('2026-03-31')).toBe('2026-02-28');
    expect(lastMonthSameDayKey('2024-03-31')).toBe('2024-02-29');
    expect(lastMonthSameDayKey('2026-01-15')).toBe('2025-12-15');
    const replay = memoryReplayOf(
      [moment('2026-02-28', '上月末'), moment('2026-03-30', '昨天')],
      '2026-03-31',
    );
    expect(replay?.kind).toBe('last-month');
    expect(replay?.moment.text).toBe('上月末');
  });

  it('都没有时推最近一条；只有今天或无记录返回 null（空状态）', () => {
    expect(
      memoryReplayOf([moment('2026-12-20'), moment('2026-12-25')], '2026-12-26')?.moment.date,
    ).toBe('2026-12-25');
    expect(memoryReplayOf([moment('2026-12-26')], '2026-12-26')).toBeNull();
    expect(memoryReplayOf([], '2026-12-26')).toBeNull();
  });
});

describe('连续性', () => {
  it('累计天数合并片段与答案，同日只算一天', () => {
    const stats = continuityOf(
      [moment('2026-12-25'), moment('2026-12-25', 'b')],
      [answer('2026-12-25'), answer('2026-12-26')],
      '2026-12-26',
    );
    expect(stats.totalDays).toBe(2);
    expect(stats.currentStreak).toBe(2);
    expect(stats.recordedToday).toBe(true);
  });

  it('今天未记录时连续天数算到昨天，不清零；断一天后为 0', () => {
    const moments = [moment('2026-12-23'), moment('2026-12-24'), moment('2026-12-25')];
    expect(continuityOf(moments, [], '2026-12-26').currentStreak).toBe(3);
    expect(continuityOf(moments, [], '2026-12-27').currentStreak).toBe(0);
    expect(continuityOf(moments, [], '2026-12-26').longestStreak).toBe(3);
  });

  it('跨月跨年连续与最长连续', () => {
    const moments = [
      moment('2025-12-31'),
      moment('2026-01-01'),
      moment('2026-01-03'),
      moment('2026-01-04'),
      moment('2026-01-05'),
    ];
    const stats = continuityOf(moments, [], '2026-01-05');
    expect(stats.longestStreak).toBe(3);
    expect(stats.currentStreak).toBe(3);
    expect(stats.lastRecordedDate).toBe('2026-01-05');
    expect(continuityOf([], [], '2026-01-05')).toEqual({
      totalDays: 0,
      currentStreak: 0,
      longestStreak: 0,
      recordedToday: false,
      lastRecordedDate: null,
    });
  });
});

describe('年度回顾与同题历史', () => {
  it('统计今年记录、心情分布与心愿完成（真实数据）', () => {
    const wish = (done: boolean, completedAt: string | null): Wishlist => ({
      id: `wi-${completedAt}`,
      title: '心愿',
      category: 'other',
      imageId: null,
      note: '',
      targetDate: null,
      done,
      completedAt,
      linkedFavoriteId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const review = yearReviewOf(
      {
        moments: [{ ...moment('2026-05-01'), mood: 'happy' }, moment('2025-05-01')],
        answers: [answer('2026-05-01'), answer('2026-05-02')],
        dailyMoods: [{ date: '2026-05-03', mood: 'happy', updatedAt: '2026-05-03T00:00:00.000Z' }],
        wishes: [
          wish(true, '2026-06-01T00:00:00.000Z'),
          wish(true, '2025-06-01T00:00:00.000Z'),
          wish(false, null),
        ],
      },
      2026,
    );
    expect(review.momentCount).toBe(1);
    expect(review.answerCount).toBe(2);
    expect(review.recordedDays).toBe(2);
    expect(review.moods).toEqual([{ mood: 'happy', count: 2 }]);
    expect(review.wishesDoneInYear).toBe(1);
    expect(review.wishesTotal).toBe(3);
  });

  it('同题历史只含往日同题答案，降序', () => {
    const answers = [
      answer('2026-12-26', 'dq-01', '今天'),
      answer('2025-01-01', 'dq-01', '旧'),
      answer('2026-01-01', 'dq-02', '别题'),
      answer('2026-06-01', 'dq-01', '中'),
    ];
    expect(pastAnswersForQuestion(answers, 'dq-01', '2026-12-26').map((a) => a.answer)).toEqual([
      '中',
      '旧',
    ]);
  });
});

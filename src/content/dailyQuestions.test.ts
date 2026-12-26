import { describe, expect, it } from 'vitest';
import { DAILY_QUESTIONS, dailyQuestionById, dailyQuestionForDate } from './dailyQuestions';
import { addDaysToKey } from '../core/time';

describe('每日一问题库', () => {
  it('题库至少 60 题，id 唯一、文本非空', () => {
    expect(DAILY_QUESTIONS.length).toBeGreaterThanOrEqual(60);
    expect(new Set(DAILY_QUESTIONS.map((q) => q.id)).size).toBe(DAILY_QUESTIONS.length);
    for (const q of DAILY_QUESTIONS) {
      expect(q.text.trim().length).toBeGreaterThan(4);
      expect(q.theme.trim()).not.toBe('');
    }
  });

  it('按日期确定性选题：同日不变、相邻两天不同', () => {
    expect(dailyQuestionForDate('2026-12-26')).toEqual(dailyQuestionForDate('2026-12-26'));
    let cursor = '2026-01-01';
    for (let i = 0; i < 120; i += 1) {
      const next = addDaysToKey(cursor, 1);
      expect(dailyQuestionForDate(next).id).not.toBe(dailyQuestionForDate(cursor).id);
      cursor = next;
    }
  });

  it('一个题库周期内每题恰好出现一次', () => {
    const seen = new Set<string>();
    let cursor = '2026-03-01';
    for (let i = 0; i < DAILY_QUESTIONS.length; i += 1) {
      seen.add(dailyQuestionForDate(cursor).id);
      cursor = addDaysToKey(cursor, 1);
    }
    expect(seen.size).toBe(DAILY_QUESTIONS.length);
  });

  it('按 id 查题、非法日期兜底不抛错', () => {
    expect(dailyQuestionById(DAILY_QUESTIONS[0].id)).toEqual(DAILY_QUESTIONS[0]);
    expect(dailyQuestionById('nope')).toBeUndefined();
    expect(dailyQuestionForDate('bad').id).toBe(DAILY_QUESTIONS[0].id);
  });
});

import { describe, expect, it } from 'vitest';
import { emptyState } from '../../core/schema';
import { OFFLINE_KB } from '../../data/planKnowledge';
import type { DateKey, LifeState } from '../../core/types';
import { applyAdvice, analyzeWeek, buildAdvice, summaryOf } from './planner';
import { planFor } from '../../core/plan';
import { addDays, keyOf, parseKey } from '../../core/time';

const END: DateKey = '2026-12-04';

/** 给某一天的全部必做项打 done，返回新状态。 */
function markDay(
  state: LifeState,
  key: DateKey,
  status: 'done' | 'min' | 'skip',
  onlyMust = false,
): LifeState {
  const date = parseKey(key);
  const st: Record<string, 'done' | 'min' | 'skip'> = {};
  for (const item of planFor(state, date)) {
    if (onlyMust && !(item.k === 'core' || item.k === 'hard')) continue;
    st[item.id] = status;
  }
  return { ...state, days: { ...state.days, [key]: { st } } };
}

describe('analyzeWeek', () => {
  it('没有数据时统计为零', () => {
    const stats = analyzeWeek(emptyState(), END);
    expect(stats.recordedDays).toBe(0);
    expect(stats.mustTotal).toBeGreaterThan(0);
    expect(stats.mustPct).toBe(0);
    expect(summaryOf(stats)).toContain('还没有打卡');
  });

  it('统计有记录的天数与必做完成率', () => {
    let state = emptyState();
    for (let i = 0; i < 3; i += 1) {
      state = markDay(state, keyOf(addDays(parseKey(END), -i)), 'done');
    }
    const stats = analyzeWeek(state, END);
    expect(stats.recordedDays).toBe(3);
    expect(stats.mustDone).toBeGreaterThan(0);
    expect(stats.mustPct).toBeGreaterThan(30);
    expect(stats.mustPct).toBeLessThan(60);
    expect(stats.skipCount).toBe(0);
    expect(stats.trendPct).toBeNull();
  });

  it('跳过会影响完成率', () => {
    let state = emptyState();
    for (let i = 0; i < 4; i += 1) {
      state = markDay(state, keyOf(addDays(parseKey(END), -i)), 'skip', true);
    }
    const stats = analyzeWeek(state, END);
    expect(stats.mustDone).toBe(0);
    expect(stats.skipCount).toBeGreaterThan(0);
    expect(stats.mustPct).toBeLessThan(30);
  });
});

describe('buildAdvice', () => {
  it('数据不足时只提示先记录', () => {
    const advice = buildAdvice(analyzeWeek(emptyState(), END), OFFLINE_KB);
    expect(advice).toHaveLength(1);
    expect(advice[0].id).toBe('need-data');
    expect(advice[0].action).toBeUndefined();
  });

  it('完成率低时给出降低最低线的建议且可应用', () => {
    let state = emptyState();
    for (let i = 0; i < 5; i += 1) {
      state = markDay(state, keyOf(addDays(parseKey(END), -i)), 'skip', true);
    }
    const stats = analyzeWeek(state, END);
    const advice = buildAdvice(stats, OFFLINE_KB);
    const lower = advice.find((item) => item.id === 'lower-min');
    expect(lower).toBeDefined();
    expect(lower?.action?.type).toBe('setMin');
    expect(lower?.reason).toContain('%');
    expect(lower?.effect).toContain('最低线');
  });

  it('全部做到时不乱加任务，只给稳定提示', () => {
    let state = emptyState();
    for (let i = 0; i < 7; i += 1) {
      state = markDay(state, keyOf(addDays(parseKey(END), -i)), 'done');
    }
    const stats = analyzeWeek(state, END);
    const advice = buildAdvice(stats, OFFLINE_KB);
    expect(advice.some((item) => item.id === 'steady' || item.id === 'walk-10')).toBe(true);
    expect(advice.every((item) => item.reason.length > 0)).toBe(true);
  });
});

describe('applyAdvice', () => {
  it('setMin 写入最低线', () => {
    let state = emptyState();
    for (let i = 0; i < 5; i += 1) {
      state = markDay(state, keyOf(addDays(parseKey(END), -i)), 'skip', true);
    }
    const stats = analyzeWeek(state, END);
    const advice = buildAdvice(stats, OFFLINE_KB).find((item) => item.id === 'lower-min');
    expect(advice).toBeDefined();
    if (!advice) return;

    const result = applyAdvice(state, advice, parseKey(END));
    const id = advice.action?.type === 'setMin' ? advice.action.itemId : '';
    expect(result.state.min[id]).toBe('只做 5 分钟');
    expect(result.message).toContain('最低线');
    // 原状态不被修改
    expect(state.min[id]).toBeUndefined();
  });

  it('addTask 建议落成一条新任务', () => {
    let state = emptyState();
    for (let i = 0; i < 7; i += 1) {
      state = markDay(state, keyOf(addDays(parseKey(END), -i)), 'done', true);
    }
    const advice = buildAdvice(analyzeWeek(state, END), OFFLINE_KB).find(
      (item) => item.action?.type === 'addTask',
    );
    expect(advice).toBeDefined();
    if (!advice || advice.action?.type !== 'addTask') return;

    const before = state.tasks.length;
    const result = applyAdvice(state, advice, parseKey(END));
    expect(result.state.tasks.length).toBe(before + 1);
    expect(result.message).toMatch(/已排到|待排/);
  });
});

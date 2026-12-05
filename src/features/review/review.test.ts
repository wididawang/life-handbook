import { describe, expect, it } from 'vitest';
import { normalizeState } from '../../core/schema';
import type { LifeState } from '../../core/types';
import { buildLast30, buildWeeklyReview } from './review';

const now = new Date(2026, 11, 4);

const state: LifeState = normalizeState({
  days: {
    '2026-12-01': { st: { w1: 'done', b1: 'done' } },
  },
}).state;

describe('buildWeeklyReview', () => {
  it('covers Monday to Sunday and marks future days', () => {
    const review = buildWeeklyReview(state, now, now);
    expect(review.days).toHaveLength(7);
    expect(review.days[0].key).toBe('2026-11-30');
    expect(review.days[6].key).toBe('2026-12-06');
    expect(review.days[0].future).toBe(false);
    expect(review.days[5].future).toBe(true);
    expect(review.days[6].future).toBe(true);
  });

  it('aggregates core completion and module stats', () => {
    const review = buildWeeklyReview(state, now, now);
    expect(review.totalMust).toBeGreaterThan(0);
    expect(review.doneMust).toBeGreaterThanOrEqual(2);
    expect(review.ratio).toBeGreaterThan(0);
    const sleep = review.modules.find((m) => m.m === '睡眠');
    expect(sleep?.o).toBeGreaterThanOrEqual(1);
    expect(review.modules[0].p).toBeGreaterThanOrEqual(
      review.modules[review.modules.length - 1].p,
    );
  });
});

describe('buildLast30', () => {
  it('returns 30 days ending on the given date', () => {
    const heat = buildLast30(state, now);
    expect(heat).toHaveLength(30);
    expect(heat[29].key).toBe('2026-12-04');
    expect(heat[0].key).toBe('2026-11-05');
  });

  it('reflects recorded days and leaves others blank', () => {
    const heat = buildLast30(state, now);
    const recorded = heat.find((d) => d.key === '2026-12-01');
    expect(recorded?.has).toBe(true);
    expect(recorded?.level).toBeGreaterThanOrEqual(1);

    const empty = heat.find((d) => d.key === '2026-11-20');
    expect(empty?.has).toBe(false);
    expect(empty?.level).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { generatePlan } from './planGen';
import { toMin } from './time';

const base = {
  wake: '05:30',
  sleep: '22:30',
  leave: '07:30',
  home: '18:30',
  lunch: 1 as const,
  rest: 'double' as const,
  habits: ['walk', 'read'] as const,
};

describe('generatePlan', () => {
  it('puts the wake-up time and commuting on the weekday table', () => {
    const { planEdit, restDays } = generatePlan({ ...base, habits: [...base.habits] });
    expect(planEdit.wk.w1.s!).toBe('05:30');
    expect(planEdit.wk.j1.s!).toBe('07:30');
    expect(planEdit.wk.c2.e!).toBe('18:30');
    expect(toMin(planEdit.wk.n3.s!)).toBe(toMin('22:30'));
    expect(restDays).toEqual([0, 6]);
  });

  it('drops the blocks the answers cannot fill', () => {
    const { planEdit } = generatePlan({ ...base, habits: [] });
    expect(planEdit.wk.j2.del).toBe(1);
    expect(planEdit.wk.j4.del).toBe(1);
    expect(planEdit.wk.g1.del).toBe(1);
    expect(planEdit.wk.h2.del).toBe(1);
  });

  it('lays habits out in order without crossing bedtime', () => {
    const { planEdit } = generatePlan({ ...base, habits: ['walk', 'english', 'read'] });
    const walk = planEdit.wk.h2;
    const english = planEdit.wk.e1;
    const read = planEdit.wk.r1;
    expect(toMin(english.s!)).toBeGreaterThanOrEqual(toMin(walk.e!));
    expect(toMin(read.s!)).toBeGreaterThanOrEqual(toMin(english.e!));
    expect(toMin(read.e!)).toBeLessThanOrEqual(toMin('22:30') - 40);
  });

  it('marks a single-day weekend as Sunday only', () => {
    const { restDays } = generatePlan({ ...base, habits: [...base.habits], rest: 'single' });
    expect(restDays).toEqual([0]);
  });

  it('keeps the weekend table inside the same day window', () => {
    const { planEdit } = generatePlan({ ...base, habits: [...base.habits] });
    for (const edit of Object.values(planEdit.rest)) {
      if (edit.del) continue;
      expect(toMin(edit.e!)).toBeGreaterThan(toMin(edit.s!));
    }
  });
});

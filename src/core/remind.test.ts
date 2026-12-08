import { describe, expect, it } from 'vitest';
import { quietAt, shouldRing } from './remind';

// 2026-01-03 周六，2026-01-04 周日，2026-01-05 周一
const at = (day: number, hm: string): Date =>
  new Date(2026, 0, day, Number(hm.slice(0, 2)), Number(hm.slice(3)));

describe('remindOn', () => {
  it('defaults to must-do blocks only', () => {
    expect(shouldRing({ k: 'core' }, at(5, '09:00'), 540)).toBe(true);
    expect(shouldRing({ k: 'soft' }, at(5, '09:00'), 540)).toBe(false);
  });

  it('turns a block off when the switch says no', () => {
    expect(shouldRing({ remind: 0, k: 'core' }, at(5, '09:00'), 540)).toBe(false);
  });
});

describe('quietAt', () => {
  it('silences weekends and the night window by default', () => {
    expect(quietAt(at(3, '09:00'), 540)).toBe(true);
    expect(quietAt(at(4, '09:00'), 540)).toBe(true);
    expect(quietAt(at(5, '09:00'), 540)).toBe(false);
    expect(quietAt(at(5, '23:00'), 1380)).toBe(true);
    expect(quietAt(at(5, '05:00'), 300)).toBe(true);
    expect(quietAt(at(5, '07:00'), 420)).toBe(false);
  });
});

describe('shouldRing', () => {
  it('lets an explicitly enabled block ring through the quiet window', () => {
    // 周末早上五点开着的闹钟，是用户自己要的，不该被「夜间静音」吞掉
    expect(shouldRing({ remind: 1, k: 'core' }, at(3, '05:30'), 330)).toBe(true);
    expect(shouldRing({ remind: 1, k: 'core' }, at(5, '23:10'), 1390)).toBe(true);
  });

  it('keeps the default blocks quiet on weekends and at night', () => {
    expect(shouldRing({ k: 'core' }, at(3, '09:00'), 540)).toBe(false);
    expect(shouldRing({ k: 'core' }, at(5, '23:10'), 1390)).toBe(false);
  });
});

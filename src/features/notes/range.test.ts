import { describe, expect, it } from 'vitest';
import { NOTE_SPANS, spanStart } from './range';

describe('spanStart', () => {
  it('returns null for the unfiltered span', () => {
    expect(spanStart('2026-12-06', 'all')).toBeNull();
  });

  it('counts the current day inside the last 7 days', () => {
    expect(spanStart('2026-12-06', 'week')).toBe('2026-11-30');
  });

  it('counts the current day inside the last 30 days', () => {
    expect(spanStart('2026-12-06', 'month')).toBe('2026-11-07');
  });

  it('crosses a month boundary without drifting', () => {
    expect(spanStart('2026-03-02', 'week')).toBe('2026-02-24');
  });

  it('crosses a year boundary without drifting', () => {
    expect(spanStart('2027-01-03', 'week')).toBe('2026-12-28');
  });

  it('crosses a leap day without drifting', () => {
    expect(spanStart('2028-03-01', 'week')).toBe('2028-02-24');
  });

  it('keeps every span reachable from the exported list', () => {
    expect(NOTE_SPANS.map((item) => item.id)).toEqual(['all', 'week', 'month']);
  });
});

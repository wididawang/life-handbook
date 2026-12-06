import { describe, expect, it } from 'vitest';
import { stepTab, swipeDir } from './swipe';

describe('swipeDir', () => {
  it('reads a left flick as next', () => {
    expect(swipeDir(-120, 10, 220)).toBe('next');
  });

  it('reads a right flick as prev', () => {
    expect(swipeDir(120, -10, 220)).toBe('prev');
  });

  it('ignores a flick that is too short', () => {
    expect(swipeDir(-40, 0, 200)).toBeNull();
    expect(swipeDir(60, 0, 200)).toBeNull();
  });

  it('ignores a mostly vertical drag', () => {
    expect(swipeDir(-80, -90, 300)).toBeNull();
    expect(swipeDir(90, 120, 300)).toBeNull();
  });

  it('ignores a slow drag', () => {
    expect(swipeDir(-150, 5, 1200)).toBeNull();
  });

  it('accepts a diagonal flick that still leans horizontal', () => {
    expect(swipeDir(-90, 40, 300)).toBe('next');
    expect(swipeDir(90, 40, 300)).toBe('prev');
  });

  it('stays quiet when the numbers are unusable', () => {
    expect(swipeDir(Number.NaN, 0, 200)).toBeNull();
    expect(swipeDir(-120, 0, -1)).toBeNull();
  });
});

describe('stepTab', () => {
  const tabs = ['today', 'plan', 'note', 'diet', 'review', 'more'] as const;

  it('walks forward and back inside the list', () => {
    expect(stepTab(tabs, 'plan', 'next')).toBe('note');
    expect(stepTab(tabs, 'plan', 'prev')).toBe('today');
  });

  it('stops at both ends instead of wrapping around', () => {
    expect(stepTab(tabs, 'today', 'prev')).toBeNull();
    expect(stepTab(tabs, 'more', 'next')).toBeNull();
  });

  it('returns null for a page it does not know', () => {
    expect(stepTab(tabs, 'unknown' as never, 'next')).toBeNull();
  });
});

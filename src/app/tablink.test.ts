import { describe, expect, it } from 'vitest';
import { pickTab } from './tablink';

const IDS = ['today', 'plan', 'note', 'diet', 'review', 'more'];

describe('pickTab', () => {
  it('认 ?tab=note', () => {
    expect(pickTab('?tab=note', '', IDS)).toBe('note');
  });

  it('认 #plan', () => {
    expect(pickTab('', '#plan', IDS)).toBe('plan');
  });

  it('两个都写时按 ?tab 优先', () => {
    expect(pickTab('?tab=review', '#diet', IDS)).toBe('review');
  });

  it('不认识的页面名当没写', () => {
    expect(pickTab('?tab=settings', '', IDS)).toBeNull();
  });

  it('没带参数就是空', () => {
    expect(pickTab('', '', IDS)).toBeNull();
  });

  it('带别的参数不影响', () => {
    expect(pickTab('?cb=1&tab=plan', '', IDS)).toBe('plan');
  });
});

import { describe, expect, it } from 'vitest';
import { firstPending, isPending, isSettled, resolveIndex } from './deck';

describe('卡片牌堆索引', () => {
  it('第一张没定的是当前卡', () => {
    expect(firstPending(['done', 'min', undefined, undefined])).toBe(2);
  });

  it('到点自动的那张仍算待办，等着人确认', () => {
    expect(firstPending(['done', 'auto', undefined])).toBe(1);
    expect(isPending('auto')).toBe(true);
    expect(isSettled('auto')).toBe(false);
  });

  it('全定完返回 -1', () => {
    expect(firstPending(['done', 'skip'])).toBe(-1);
  });

  it('默认停在第一张待办', () => {
    expect(resolveIndex(['done', undefined, undefined], null)).toBe(1);
  });

  it('全定完停在最后一张', () => {
    expect(resolveIndex(['done', 'min'], null)).toBe(1);
  });

  it('回看越界会被夹住', () => {
    expect(resolveIndex(['done', undefined], 9)).toBe(1);
    expect(resolveIndex(['done', undefined], -3)).toBe(0);
  });

  it('空牌堆返回 -1', () => {
    expect(resolveIndex([], null)).toBe(-1);
  });
});

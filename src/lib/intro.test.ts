import { describe, expect, it } from 'vitest';
import { introDue } from './intro';

describe('开场页显示规则', () => {
  it('当天没看过要出现', () => {
    expect(introDue(null, '2026-12-04')).toBe(true);
  });

  it('当天看过了就不再出现', () => {
    expect(introDue('2026-12-04', '2026-12-04')).toBe(false);
  });

  it('跨天会重新出现', () => {
    expect(introDue('2026-12-04', '2026-12-05')).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { summarizeRecentChanges } from './lifeChange';
import type { LifeLog } from './lifeos';

describe('summarizeRecentChanges', () => {
  it('returns empty when no module is enabled or no data exists', () => {
    expect(summarizeRecentChanges({}, {}, '2026-12-18')).toBe('');
    expect(
      summarizeRecentChanges({ '2026-12-18': { sleepHours: 7 } }, { sleep: false }, '2026-12-18'),
    ).toBe('');
  });

  it('compares the latest 7 days with the 7 days before', () => {
    const logs: Record<string, LifeLog> = {
      '2026-12-18': { sleepHours: 8, exerciseMin: 30 },
      '2026-12-17': { sleepHours: 7.5, exerciseMin: 20 },
      '2026-12-10': { sleepHours: 7, exerciseMin: 50 },
    };
    const text = summarizeRecentChanges(logs, { sleep: true, exercise: true }, '2026-12-18');
    expect(text).toContain('平均睡眠 7.8 小时');
    expect(text).toContain('多 0.8 小时');
    expect(text).toContain('运动 50 分钟');
    expect(text).toContain('和之前差不多');
  });

  it('formats money and mood deltas', () => {
    const logs: Record<string, LifeLog> = {
      '2026-12-18': { mood: 4, spend: [{ id: '1', amount: 20, category: '吃饭' }] },
      '2026-12-10': { mood: 3, spend: [{ id: '2', amount: 50, category: '吃饭' }] },
    };
    const text = summarizeRecentChanges(logs, { mood: true, spend: true }, '2026-12-18');
    expect(text).toContain('平均心情 4 分');
    expect(text).toContain('支出 20 元');
    expect(text).toContain('少 30 元');
  });
});

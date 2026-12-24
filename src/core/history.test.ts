import { describe, expect, it } from 'vitest';
import { historyOnThisDay, yearsAgoOn } from './history';
import { emptyState } from './schema';

describe('history on this day', () => {
  it('computes years ago only for same month/day earlier years', () => {
    expect(yearsAgoOn('2024-12-24', '2026-12-24')).toBe(2);
    expect(yearsAgoOn('2026-12-24', '2026-12-24')).toBeNull();
    expect(yearsAgoOn('2024-12-23', '2026-12-24')).toBeNull();
    expect(yearsAgoOn('bad', '2026-12-24')).toBeNull();
  });

  it('returns real past notes and repeated anniversaries only', () => {
    const state = emptyState();
    state.notes = {
      '2024-12-24': [{ id: 'n1', hm: '09:00', tag: '生活', text: '两年前今天吃了面', mood: '开心' }],
      '2025-12-24': [{ id: 'n2', hm: '20:00', tag: '', text: '去年今天下班很晚' }],
      '2024-12-23': [{ id: 'n3', hm: '09:00', tag: '', text: '不是今天' }],
    };
    state.anni = [
      { id: 'a1', title: '和朋友认识', date: '2023-12-24', repeat: true, note: '' },
      { id: 'a2', title: '一次性事件', date: '2023-12-24', repeat: false, note: '' },
    ];
    const result = historyOnThisDay(state, '2026-12-24');
    expect(result.notes.map((n) => n.note.id)).toEqual(['n1', 'n2']);
    expect(result.notes.map((n) => n.yearsAgo)).toEqual([2, 1]);
    expect(result.anniversaries).toHaveLength(1);
    expect(result.anniversaries[0]).toMatchObject({ yearsAgo: 3 });
  });

  it('returns empty lists when there is no history', () => {
    expect(historyOnThisDay(emptyState(), '2026-12-24')).toEqual({ notes: [], anniversaries: [] });
  });
});
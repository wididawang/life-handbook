import { describe, expect, it } from 'vitest';
import { normalizeState } from './schema';

const task = (id: string, s = '09:00', e = '10:00') => ({ id, t: id, s, e, k: 'core' });

describe('normalizeState: id dedupe and time warnings', () => {
  it('keeps the first duplicate task id and warns', () => {
    const { state, warnings } = normalizeState({
      days: {},
      tasks: [task('a'), task('a'), task('b')],
      notes: {},
    });
    expect(state.tasks.map((t) => t.id)).toEqual(['a', 'b']);
    expect(warnings.some((w) => w.includes('任务 id 重复'))).toBe(true);
  });

  it('warns when a task end is not after start', () => {
    const { warnings } = normalizeState({
      days: {},
      tasks: [task('x', '10:00', '09:00'), task('y', '11:00', '11:00')],
      notes: {},
    });
    expect(warnings.some((w) => w.includes('不早于结束时间'))).toBe(true);
  });

  it('dedupes duplicate note ids per day', () => {
    const { state, warnings } = normalizeState({
      days: {},
      tasks: [],
      notes: {
        '2026-12-21': [
          { id: 'n1', hm: '09:00', tag: '记录', text: '1' },
          { id: 'n1', hm: '10:00', tag: '记录', text: '2' },
        ],
      },
    });
    expect(state.notes['2026-12-21']).toHaveLength(1);
    expect(warnings.some((w) => w.includes('记录 id 重复'))).toBe(true);
  });
});

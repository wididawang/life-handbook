import { describe, expect, it } from 'vitest';
import { MAX_REMINDERS, nativeReminders, planNativeReminders, quietAt, shouldRing } from './remind';
import { emptyState } from './schema';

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

describe('nativeReminders', () => {
  const baseState = (count: number) => {
    const state = emptyState();
    for (let i = 0; i < count; i += 1) {
      const hour = 8 + Math.floor(i / 4);
      const minute = (i % 4) * 10;
      const clock = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      state.tasks.push({ id: `t${i}`, t: `任务 ${i}`, s: clock, e: clock, k: 'core' });
    }
    return state;
  };

  it('walks seven local calendar days and starts from the local midnight', () => {
    const state = emptyState();
    state.tasks.push({ id: 't1', t: '晨跑', s: '09:00', e: '09:30', k: 'core' });
    // 周一 08:00，未来七天里的工作日都应排上。
    const list = nativeReminders(state, new Date(2026, 0, 5, 8, 0));
    expect(list.length).toBeGreaterThan(0);
    const days = new Set(list.map((item) => item.id.slice(0, 10)));
    expect(days.has('2026-01-05')).toBe(true);
    expect(days.has('2026-01-09')).toBe(true);
    const own = list.filter((item) => item.id.endsWith('-t1'));
    expect(own.length).toBeGreaterThan(0);
    for (const item of own) {
      const day = item.id.slice(0, 10);
      const expected = new Date(
        Number(day.slice(0, 4)),
        Number(day.slice(5, 7)) - 1,
        Number(day.slice(8, 10)),
        9,
        0,
      ).getTime();
      expect(item.at).toBe(expected);
    }
  });

  it('caps the list at MAX_REMINDERS instead of overflowing silently', () => {
    const list = nativeReminders(baseState(30), new Date(2026, 0, 5, 0, 0));
    expect(list).toHaveLength(MAX_REMINDERS);
  });

  it('reports total and omitted counts so the UI can explain truncation', () => {
    const plan = planNativeReminders(baseState(30), new Date(2026, 0, 5, 0, 0));
    // 每天 30 条自定义任务 + 内置默认任务，5 个工作日合计 165 条可响，超过 120 条上限，45 条被截断。
    expect(plan.total).toBe(165);
    expect(plan.items).toHaveLength(MAX_REMINDERS);
    expect(plan.omitted).toBe(45);
  });

  it('reports zero omitted when everything fits', () => {
    const plan = planNativeReminders(baseState(3), new Date(2026, 0, 5, 0, 0));
    expect(plan.total).toBeLessThanOrEqual(MAX_REMINDERS);
    expect(plan.omitted).toBe(0);
    expect(plan.items).toHaveLength(plan.total);
  });
});

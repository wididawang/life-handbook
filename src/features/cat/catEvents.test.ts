import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CAT_REACTIONS,
  CELEBRATION_EVENTS,
  acceptCatEvent,
  createCatGate,
  dispatchCatEvent,
  isRestMinute,
  onCatEvent,
  shouldDailyGreet,
  type CatEventName,
  type CatState,
} from './catEvents';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('catEvents mapping', () => {
  it('maps every business event to the agreed cat state', () => {
    const expected: Record<CatEventName, CatState> = {
      'task-done': 'happy',
      'all-done': 'celebrate',
      'note-saved': 'happy',
      'diet-saved': 'happy',
      'review-saved': 'happy',
      'focus-start': 'focus',
      'focus-end': 'celebrate',
      'focus-cancel': 'idle',
      empty: 'empty',
      pet: 'pet',
      greet: 'greet',
    };
    for (const [name, state] of Object.entries(expected)) {
      expect(CAT_REACTIONS[name as CatEventName].state).toBe(state);
    }
  });

  it('keeps focus reactions silent and holds focus until told otherwise', () => {
    expect(CAT_REACTIONS['focus-start'].sound).toBeNull();
    expect(CAT_REACTIONS['focus-start'].holdMs).toBeNull();
    expect(CAT_REACTIONS.greet.sound).toBeNull();
  });

  it('sounds come from the three short clips only', () => {
    for (const reaction of Object.values(CAT_REACTIONS)) {
      expect([null, 'meow', 'purr', 'chime']).toContain(reaction.sound);
    }
  });

  it('celebration toggle only covers completion-style events', () => {
    for (const name of ['task-done', 'all-done', 'note-saved', 'diet-saved', 'review-saved', 'focus-end'] as CatEventName[]) {
      expect(CELEBRATION_EVENTS.has(name)).toBe(true);
    }
    for (const name of ['pet', 'greet', 'focus-start', 'focus-cancel', 'empty'] as CatEventName[]) {
      expect(CELEBRATION_EVENTS.has(name)).toBe(false);
    }
  });
});

describe('acceptCatEvent gating', () => {
  it('ignores unknown events', () => {
    expect(acceptCatEvent('dance', 0, 'idle', 'normal', createCatGate())).toBeNull();
  });

  it('merges rapid repeats of the same event into one reaction', () => {
    const gate = createCatGate();
    expect(acceptCatEvent('task-done', 1000, 'idle', 'normal', gate)).not.toBeNull();
    expect(acceptCatEvent('task-done', 2000, 'happy', 'normal', gate)).toBeNull();
    expect(acceptCatEvent('task-done', 3000, 'happy', 'normal', gate)).toBeNull();
    expect(acceptCatEvent('task-done', 1000 + CAT_REACTIONS['task-done'].mergeMs, 'happy', 'normal', gate)).not.toBeNull();
  });

  it('low-frequency mode skips small completions but keeps big moments and petting', () => {
    for (const soft of ['task-done', 'note-saved', 'diet-saved', 'review-saved'] as CatEventName[]) {
      expect(acceptCatEvent(soft, 0, 'idle', 'low', createCatGate())).toBeNull();
      expect(acceptCatEvent(soft, 0, 'idle', 'normal', createCatGate())).not.toBeNull();
    }
    for (const big of ['all-done', 'focus-end', 'pet', 'greet', 'focus-start'] as CatEventName[]) {
      expect(acceptCatEvent(big, 0, 'idle', 'low', createCatGate())).not.toBeNull();
    }
  });

  it('stays quiet during focus except for ending focus or being petted', () => {
    for (const quiet of ['task-done', 'all-done', 'note-saved', 'diet-saved', 'review-saved', 'empty', 'focus-start', 'greet'] as CatEventName[]) {
      expect(acceptCatEvent(quiet, 0, 'focus', 'normal', createCatGate())).toBeNull();
    }
    expect(acceptCatEvent('focus-end', 0, 'focus', 'normal', createCatGate())).toMatchObject({ state: 'celebrate' });
    expect(acceptCatEvent('focus-cancel', 0, 'focus', 'normal', createCatGate())).toMatchObject({ state: 'idle' });
    expect(acceptCatEvent('pet', 0, 'focus', 'normal', createCatGate())).toMatchObject({ state: 'pet' });
  });

  it('greeting never interrupts another action', () => {
    expect(acceptCatEvent('greet', 0, 'idle', 'normal', createCatGate())).not.toBeNull();
    expect(acceptCatEvent('greet', 0, 'empty', 'normal', createCatGate())).not.toBeNull();
    expect(acceptCatEvent('greet', 0, 'sleep', 'normal', createCatGate())).not.toBeNull();
    for (const busy of ['pet', 'happy', 'celebrate', 'focus', 'greet'] as CatState[]) {
      expect(acceptCatEvent('greet', 0, busy, 'normal', createCatGate())).toBeNull();
    }
  });

  it('a rejected event does not burn the cooldown window', () => {
    const gate = createCatGate();
    expect(acceptCatEvent('task-done', 100, 'focus', 'normal', gate)).toBeNull();
    expect(acceptCatEvent('task-done', 200, 'idle', 'normal', gate)).not.toBeNull();
  });
});

describe('daily greet and rest window', () => {
  it('greets at most once per day and only when enabled', () => {
    expect(shouldDailyGreet(true, '2026-12-19', null)).toBe(true);
    expect(shouldDailyGreet(true, '2026-12-19', '2026-12-18')).toBe(true);
    expect(shouldDailyGreet(true, '2026-12-19', '2026-12-19')).toBe(false);
    expect(shouldDailyGreet(false, '2026-12-19', null)).toBe(false);
  });

  it('rest window handles midnight crossing and boundaries', () => {
    expect(isRestMinute(23 * 60, '22:00', '06:30')).toBe(true);
    expect(isRestMinute(2 * 60, '22:00', '06:30')).toBe(true);
    expect(isRestMinute(22 * 60, '22:00', '06:30')).toBe(true);
    expect(isRestMinute(6 * 60 + 30, '22:00', '06:30')).toBe(false);
    expect(isRestMinute(12 * 60, '22:00', '06:30')).toBe(false);
    expect(isRestMinute(13 * 60, '12:00', '14:00')).toBe(true);
    expect(isRestMinute(15 * 60, '12:00', '14:00')).toBe(false);
    expect(isRestMinute(13 * 60, '12:00', '12:00')).toBe(false);
  });
});

describe('DOM event bridge', () => {
  it('dispatches and receives named events, ignoring junk detail', () => {
    vi.stubGlobal('window', new EventTarget());
    const seen: string[] = [];
    const off = onCatEvent((name) => seen.push(name));
    dispatchCatEvent('focus-start');
    dispatchCatEvent('task-done');
    window.dispatchEvent(new CustomEvent('lc-cat-event', { detail: 42 }));
    off();
    dispatchCatEvent('pet');
    expect(seen).toEqual(['focus-start', 'task-done']);
  });

  it('never throws when there is no window', () => {
    vi.stubGlobal('window', undefined);
    expect(() => dispatchCatEvent('task-done')).not.toThrow();
  });
});
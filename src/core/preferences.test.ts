import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAT_DEFAULT_SETTINGS } from '../features/cat/catSettings';
import { applyPreferences, collectPreferences, parsePreferences } from './preferences';

function stubStorage(initial: Record<string, string> = {}): Map<string, string> {
  const data = new Map(Object.entries(initial));
  const storage = {
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value);
    }),
  };
  vi.stubGlobal('window', { localStorage: storage });
  vi.stubGlobal('localStorage', storage);
  return data;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('preferences backup', () => {
  it('collects theme, reminder and quiet settings', () => {
    stubStorage({
      lc_theme_v1: 'dark',
      lc_theme_preset_v1: 'nebula',
      lc_remind_v1: '1',
      lc_remind_quiet_v1: JSON.stringify({ sat: false, sun: true, night: false, from: '23:00', to: '07:00' }),
    });
    const prefs = collectPreferences();
    expect(prefs).toEqual({
      theme: 'dark',
      themePreset: 'nebula',
      remindOn: true,
      quiet: { sat: false, sun: true, night: false, from: '23:00', to: '07:00' },
      catDensity: 'max',
      // 0.12.0 起新装默认静音（与「猫咪陪伴」共用 lc_cat_settings_v1）。
      catSound: false,
      catAnim: true,
      catCompanion: CAT_DEFAULT_SETTINGS,
    });
  });

  it('round-trips the cat companion settings and last greet day', () => {
    const cat = {
      version: 1 as const,
      enabled: false,
      soundEnabled: true,
      volume: 80,
      size: 'small' as const,
      interactionLevel: 'low' as const,
      dailyGreeting: false,
      celebrationEnabled: false,
      density: 'light' as const,
      animEnabled: false,
      updatedAt: 1700000000000,
    };
    const from = stubStorage();
    // 先把本机设置成和备份不同的状态，确认恢复后以备份为准。
    from.set('lc_cat_settings_v1', JSON.stringify({ ...CAT_DEFAULT_SETTINGS, volume: 10, enabled: true }));
    from.set('lc_cat_greeted_v1', '2026-12-01');
    const collected = collectPreferences();
    expect(collected.catCompanion).toEqual({ ...CAT_DEFAULT_SETTINGS, volume: 10 });
    expect(collected.catLastGreetDay).toBe('2026-12-01');

    const backup = JSON.parse(JSON.stringify({ ...collected, catCompanion: cat, catLastGreetDay: '2026-12-19' }));
    const parsed = parsePreferences(backup);
    expect(parsed?.catCompanion).toEqual(cat);
    expect(parsed?.catLastGreetDay).toBe('2026-12-19');

    const to = stubStorage();
    const warnings = applyPreferences(parsed);
    expect(warnings).toEqual([]);
    expect(JSON.parse(to.get('lc_cat_settings_v1') ?? '{}')).toMatchObject({ ...cat, updatedAt: expect.any(Number) });
    expect(to.get('lc_cat_greeted_v1')).toBe('2026-12-19');
    expect(JSON.parse(to.get('lc_cat_settings_v1') ?? '{}').volume).toBe(80);
  });

  it('keeps defaults when an old backup has no cat companion field', () => {
    const parsed = parsePreferences({ theme: 'dark' });
    expect(parsed?.catCompanion).toBeUndefined();
    const data = stubStorage({ lc_cat_settings_v1: JSON.stringify({ ...CAT_DEFAULT_SETTINGS, volume: 60 }) });
    expect(applyPreferences(parsed)).toEqual([]);
    expect(JSON.parse(data.get('lc_cat_settings_v1') ?? '{}').volume).toBe(60);
  });

  it('rejects a malformed cat last greet day', () => {
    expect(parsePreferences({ catLastGreetDay: 'yesterday' })).toBeUndefined();
    expect(parsePreferences({ catLastGreetDay: '2026-12-19' })).toEqual({ catLastGreetDay: '2026-12-19' });
  });

  it('round-trips through applyPreferences', () => {
    const data = stubStorage();
    const warnings = applyPreferences({
      theme: 'light',
      themePreset: 'daylight',
      remindOn: true,
      quiet: { sat: false, sun: true, night: true, from: '22:00', to: '06:30' },
    });
    expect(warnings).toEqual([]);
    expect(data.get('lc_theme_v1')).toBe('light');
    expect(data.get('lc_theme_preset_v1')).toBe('daylight');
    expect(data.get('lc_remind_v1')).toBe('1');
    expect(JSON.parse(data.get('lc_remind_quiet_v1') ?? '{}')).toEqual({
      sat: false,
      sun: true,
      night: true,
      from: '22:00',
      to: '06:30',
    });
  });

  it('drops missing or wrong-typed fields from old or bad backups', () => {
    expect(parsePreferences(undefined)).toBeUndefined();
    expect(parsePreferences({ theme: 'neon', remindOn: 'yes', quiet: { sat: 'no' } })).toBeUndefined();
    expect(parsePreferences({ theme: 'dark', quiet: { night: false, from: 'bad' } })).toEqual({
      theme: 'dark',
      quiet: { sat: true, sun: true, night: false, from: '22:00', to: '06:30' },
    });
  });

  it('reports a warning when localStorage refuses writes', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('quota');
        },
      },
    });
    const warnings = applyPreferences({ theme: 'dark', remindOn: true });
    expect(warnings.length).toBe(2);
  });
});
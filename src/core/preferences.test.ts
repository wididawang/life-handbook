import { afterEach, describe, expect, it, vi } from 'vitest';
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
    });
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
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseDensity, readCatDensity, readCatSound, writeCatDensity, writeCatSound } from './catStyle';

function stubStorage(initial: Record<string, string> = {}): Map<string, string> {
  const data = new Map(Object.entries(initial));
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
  vi.stubGlobal('window', { localStorage: storage, dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal('localStorage', storage);
  return data;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('cat style preferences', () => {
  it('defaults to the fullest density and silent sound', () => {
    stubStorage();
    expect(readCatDensity()).toBe('max');
    // 0.12.0 起音效默认静音（与猫咪陪伴共用 lc_cat_settings_v1）。
    expect(readCatSound()).toBe(false);
  });

  it('keeps an explicit old-style sound opt-in', () => {
    stubStorage({ lc_cat_sound_v1: '1' });
    expect(readCatSound()).toBe(true);
  });

  it('keeps what the user picked', () => {
    const data = stubStorage();
    writeCatDensity('light');
    writeCatSound(false);
    expect(readCatDensity()).toBe('light');
    expect(readCatSound()).toBe(false);
    expect(data.get('lc_cat_sound_v1')).toBe('0');
  });

  it('falls back when the stored value is nonsense', () => {
    stubStorage({ lc_cat_density_v1: 'gigantic' });
    expect(readCatDensity()).toBe('max');
    expect(parseDensity('standard')).toBe('standard');
    expect(parseDensity(3)).toBeUndefined();
  });

  it('survives a storage that refuses to write', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('quota');
        },
      },
      dispatchEvent: () => true,
    });
    expect(() => writeCatDensity('standard')).not.toThrow();
    expect(readCatDensity()).toBe('max');
  });
});
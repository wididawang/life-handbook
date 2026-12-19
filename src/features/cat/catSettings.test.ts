import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CAT_DEFAULT_SETTINGS,
  CAT_SETTINGS_EVENT,
  CAT_SETTINGS_KEY,
  LEGACY_CAT_ANIM_KEY,
  LEGACY_CAT_DENSITY_KEY,
  LEGACY_CAT_SOUND_KEY,
  clampCatVolume,
  onCatSettingsChange,
  readCatSettings,
  resetCatSettings,
  sanitizeCatSettings,
  writeCatSettings,
} from './catSettings';

function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => data.clear(),
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
  } as Storage;
  const bus = new EventTarget();
  let events = 0;
  bus.addEventListener(CAT_SETTINGS_EVENT, () => {
    events += 1;
  });
  vi.stubGlobal('window', {
    localStorage: storage,
    dispatchEvent: (event: Event) => bus.dispatchEvent(event),
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus),
  });
  return { data, storage, countEvents: () => events };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('catSettings', () => {
  it('fresh install is default: enabled, silent, volume 30, standard, normal', () => {
    const { storage } = stubStorage();
    const s = readCatSettings(storage);
    expect(s).toEqual({
      version: 1,
      enabled: true,
      soundEnabled: false,
      volume: 30,
      size: 'standard',
      interactionLevel: 'normal',
      dailyGreeting: true,
      celebrationEnabled: true,
      density: 'max',
      animEnabled: true,
      updatedAt: 0,
    });
    expect(s.soundEnabled).toBe(CAT_DEFAULT_SETTINGS.soundEnabled);
  });

  it('migrates legacy density and anim keys, and the new fields win once written', () => {
    const legacy = stubStorage({ [LEGACY_CAT_DENSITY_KEY]: 'light', [LEGACY_CAT_ANIM_KEY]: '0' });
    expect(readCatSettings(legacy.storage)).toMatchObject({ density: 'light', animEnabled: false });
    // 新键里已写明 density / animEnabled 后，旧键不再影响。
    legacy.data.set(CAT_SETTINGS_KEY, JSON.stringify({ version: 1, density: 'standard', animEnabled: true }));
    expect(readCatSettings(legacy.storage)).toMatchObject({ density: 'standard', animEnabled: true });
    // 非法旧密度值不生效，动画旧键默认仍为开。
    const junk = stubStorage({ [LEGACY_CAT_DENSITY_KEY]: 'gigantic', [LEGACY_CAT_ANIM_KEY]: '1' });
    expect(readCatSettings(junk.storage)).toMatchObject({ density: 'max', animEnabled: true });
    // 写一次就把旧值固化进新键。
    writeCatSettings({ volume: 50 }, legacy.storage);
    expect(JSON.parse(legacy.data.get(CAT_SETTINGS_KEY) ?? '{}')).toMatchObject({ density: 'standard', animEnabled: true });
  });

  it('falls back to defaults on broken JSON', () => {
    const { storage } = stubStorage({ [CAT_SETTINGS_KEY]: '{not json' });
    expect(readCatSettings(storage)).toEqual({ ...CAT_DEFAULT_SETTINGS });
  });

  it('validates field by field: only the bad field falls back', () => {
    const raw = {
      version: 1,
      enabled: 'yes',
      soundEnabled: true,
      volume: 'loud',
      size: 'huge',
      interactionLevel: 'crazy',
      dailyGreeting: 0,
      celebrationEnabled: null,
      updatedAt: -5,
    };
    expect(sanitizeCatSettings(raw)).toEqual({
      version: 1,
      enabled: true,
      soundEnabled: true,
      volume: 30,
      size: 'standard',
      interactionLevel: 'normal',
      dailyGreeting: true,
      celebrationEnabled: true,
      density: 'max',
      animEnabled: true,
      updatedAt: 0,
    });
  });

  it('a future version does not guess, whole thing back to defaults', () => {
    const s = sanitizeCatSettings({ version: 2, enabled: false, soundEnabled: true, volume: 90 });
    expect(s.enabled).toBe(true);
    expect(s.soundEnabled).toBe(false);
    expect(s.volume).toBe(30);
  });

  it('clamps volume into 0–100 integers', () => {
    expect(clampCatVolume(140)).toBe(100);
    expect(clampCatVolume(-20)).toBe(0);
    expect(clampCatVolume(33.6)).toBe(34);
    expect(clampCatVolume(Number.NaN)).toBe(30);
    expect(clampCatVolume(0)).toBe(0);
    expect(clampCatVolume(100)).toBe(100);
  });

  it('migrates an explicit old opt-in, but the new key always wins', () => {
    const legacyOn = stubStorage({ [LEGACY_CAT_SOUND_KEY]: '1' });
    expect(readCatSettings(legacyOn.storage).soundEnabled).toBe(true);

    const legacyOff = stubStorage({ [LEGACY_CAT_SOUND_KEY]: '0' });
    expect(readCatSettings(legacyOff.storage).soundEnabled).toBe(false);

    const both = stubStorage({
      [CAT_SETTINGS_KEY]: JSON.stringify({ version: 1, soundEnabled: false }),
      [LEGACY_CAT_SOUND_KEY]: '1',
    });
    expect(readCatSettings(both.storage).soundEnabled).toBe(false);
  });

  it('writes merge with current values, stamp updatedAt, sync legacy key and notify', () => {
    const { data, storage, countEvents } = stubStorage();
    const next = writeCatSettings({ soundEnabled: true, volume: 200 }, storage);
    expect(next.soundEnabled).toBe(true);
    expect(next.volume).toBe(100);
    expect(next.enabled).toBe(true);
    expect(next.updatedAt).toBeGreaterThan(0);
    expect(JSON.parse(data.get(CAT_SETTINGS_KEY) ?? '{}').volume).toBe(100);
    expect(data.get(LEGACY_CAT_SOUND_KEY)).toBe('1');
    expect(readCatSettings(storage)).toEqual(next);
    expect(countEvents()).toBe(1);

    const heard: string[] = [];
    const off = onCatSettingsChange(() => heard.push('changed'));
    writeCatSettings({ size: 'small' }, storage);
    off();
    writeCatSettings({ size: 'standard' }, storage);
    expect(heard).toEqual(['changed']);
  });

  it('reset returns to defaults (silent) and notifies', () => {
    const { data, storage, countEvents } = stubStorage();
    writeCatSettings({ enabled: false, soundEnabled: true, volume: 80, size: 'small' }, storage);
    const back = resetCatSettings(storage);
    expect(back.enabled).toBe(true);
    expect(back.soundEnabled).toBe(false);
    expect(back.volume).toBe(30);
    expect(back.updatedAt).toBeGreaterThan(0);
    expect(data.get(LEGACY_CAT_SOUND_KEY)).toBe('0');
    expect(countEvents()).toBe(2);
  });

  it('survives a storage that refuses to write', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    } as unknown as Storage;
    expect(() => writeCatSettings({ soundEnabled: true }, storage)).not.toThrow();
    expect(writeCatSettings({ soundEnabled: true }, storage).soundEnabled).toBe(true);
  });
});
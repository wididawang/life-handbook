import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CAT_GLOBAL_COOLDOWN_MS,
  CAT_SAME_SOUND_COOLDOWN_MS,
  CAT_SOUND_DEFS,
  catAudioDiagnostic,
  playCatSound,
  previewCatSound,
  resetCatAudio,
} from './catAudio';
import { CAT_DEFAULT_SETTINGS, type CatSettings } from './catSettings';

class FakeAudio {
  static all: FakeAudio[] = [];
  static reject = false;
  src: string;
  preload = 'auto';
  volume = 1;
  currentTime = 9;
  playbackRate = 1;
  playCalls = 0;
  constructor(src: string) {
    this.src = src;
    FakeAudio.all.push(this);
  }
  addEventListener(): void {}
  pause(): void {}
  play(): Promise<void> {
    this.playCalls += 1;
    return FakeAudio.reject ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve();
  }
}

const loud: CatSettings = { ...CAT_DEFAULT_SETTINGS, soundEnabled: true, volume: 100 };

beforeEach(() => {
  resetCatAudio();
  FakeAudio.all = [];
  FakeAudio.reject = false;
  vi.stubGlobal('Audio', FakeAudio);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('catAudio', () => {
  it('default settings are silent and do not even build an audio element', () => {
    expect(CAT_DEFAULT_SETTINGS.soundEnabled).toBe(false);
    const result = playCatSound('meow', { now: 1000 });
    expect(result).toEqual({ played: false, reason: 'muted' });
    expect(FakeAudio.all).toHaveLength(0);
  });

  it('volume 0 means no sound, even for a forced preview', () => {
    const quiet: CatSettings = { ...loud, volume: 0 };
    expect(playCatSound('meow', { now: 1000, settings: quiet })).toEqual({ played: false, reason: 'zero-volume' });
    expect(previewCatSound('purr', quiet)).toEqual({ played: false, reason: 'zero-volume' });
    expect(FakeAudio.all).toHaveLength(0);
  });

  it('applies master volume × per-sound gain', () => {
    const half: CatSettings = { ...loud, volume: 50 };
    expect(playCatSound('meow', { now: 1000, settings: half }).played).toBe(true);
    expect(FakeAudio.all[0].volume).toBeCloseTo(CAT_SOUND_DEFS.meow.gain * 0.5, 5);
    expect(FakeAudio.all[0].src).toContain('cat/sounds/cat-meow-soft.mp3');
    expect(FakeAudio.all[0].playbackRate).toBe(1);
    expect(FakeAudio.all[0].currentTime).toBe(0);
    expect(FakeAudio.all[0].preload).toBe('none');
  });

  it('enforces a global cooldown between any two sounds', () => {
    expect(playCatSound('meow', { now: 10_000, settings: loud }).played).toBe(true);
    expect(playCatSound('purr', { now: 10_000 + CAT_GLOBAL_COOLDOWN_MS - 1, settings: loud })).toEqual({
      played: false,
      reason: 'cooldown',
    });
    expect(playCatSound('purr', { now: 10_000 + CAT_GLOBAL_COOLDOWN_MS, settings: loud }).played).toBe(true);
  });

  it('enforces a longer cooldown for the same sound', () => {
    expect(playCatSound('chime', { now: 0, settings: loud }).played).toBe(true);
    const later = CAT_GLOBAL_COOLDOWN_MS + 100;
    expect(playCatSound('chime', { now: later, settings: loud })).toEqual({ played: false, reason: 'same-cooldown' });
    // 换成另一种声音在这时候是允许的：说明拦住它的是「同音效」冷却。
    expect(playCatSound('meow', { now: later, settings: loud }).played).toBe(true);
    expect(playCatSound('chime', { now: CAT_SAME_SOUND_COOLDOWN_MS, settings: loud }).played).toBe(true);
  });

  it('forced preview ignores the mute switch and cooldowns, forwards rate', () => {
    const first = playCatSound('meow', { force: true, settings: CAT_DEFAULT_SETTINGS, now: 0 });
    expect(first.played).toBe(true);
    const second = playCatSound('meow', { force: true, settings: loud, now: 10, rate: 0.85 });
    expect(second.played).toBe(true);
    expect(FakeAudio.all[0].playCalls).toBe(2);
    expect(FakeAudio.all[0].playbackRate).toBe(0.85);
  });

  it('swallows a rejected play() and keeps a diagnostic line', async () => {
    FakeAudio.reject = true;
    let result: ReturnType<typeof playCatSound> | undefined;
    expect(() => {
      result = playCatSound('meow', { now: 0, settings: loud });
    }).not.toThrow();
    expect(result?.played).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(catAudioDiagnostic()).toContain('blocked:meow');
  });

  it('reports no-audio when the environment has no Audio', () => {
    vi.stubGlobal('Audio', undefined);
    expect(playCatSound('meow', { now: 0, settings: loud })).toEqual({ played: false, reason: 'no-audio' });
  });
});
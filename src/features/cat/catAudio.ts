// 猫咪音效：只播 3 个短音（轻喵 / 短呼噜 / 极轻短铃），默认静音，自带全局与单音冷却，play() 失败只记诊断不抛错。
import { readCatSettings, type CatSettings } from './catSettings';

export type CatSoundId = 'meow' | 'purr' | 'chime';

export interface CatSoundDef {
  /** 相对 BASE_URL 的同源路径。 */
  file: string;
  /** 叠在总音量上的单独增益。 */
  gain: number;
}

export const CAT_SOUND_DEFS: Record<CatSoundId, CatSoundDef> = {
  meow: { file: 'cat/sounds/cat-meow-soft.mp3', gain: 0.7 },
  purr: { file: 'cat/sounds/cat-purr-soft.mp3', gain: 0.5 },
  chime: { file: 'cat/sounds/cat-happy-chime.mp3', gain: 0.25 },
};

/** 任意两次猫咪音效之间至少隔这么久。 */
export const CAT_GLOBAL_COOLDOWN_MS = 2500;
/** 同一个音效至少隔这么久。 */
export const CAT_SAME_SOUND_COOLDOWN_MS = 7000;

export type CatPlayReason = 'muted' | 'zero-volume' | 'cooldown' | 'same-cooldown' | 'no-audio' | 'blocked' | 'error';

export interface CatPlayResult {
  played: boolean;
  reason?: CatPlayReason;
}

const BASE = import.meta.env.BASE_URL;

const elements = new Map<CatSoundId, HTMLAudioElement>();
let lastAnyAt = -Infinity;
const lastAt: Partial<Record<CatSoundId, number>> = {};
let lastError = '';

export interface PlayCatSoundOptions {
  now?: number;
  /** 用户主动点「试听」时绕过开关与冷却；仍然受音量 0 约束。 */
  force?: boolean;
  settings?: CatSettings;
  /** 微调速度/音高（各只猫的嗓音）。 */
  rate?: number;
}

function audioElement(id: CatSoundId, volumePct: number): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  try {
    let el = elements.get(id);
    if (!el) {
      el = new Audio(`${BASE}${CAT_SOUND_DEFS[id].file}`);
      el.preload = 'none';
      el.addEventListener('error', () => {
        lastError = `media:${id}`;
      });
      elements.set(id, el);
    }
    el.volume = Math.min(1, Math.max(0, CAT_SOUND_DEFS[id].gain * (volumePct / 100)));
    return el;
  } catch {
    return null;
  }
}

/** 播放一个猫咪音效；是否真的出声由开关、音量、冷却共同决定。 */
export function playCatSound(id: CatSoundId, opts: PlayCatSoundOptions = {}): CatPlayResult {
  if (!CAT_SOUND_DEFS[id]) return { played: false, reason: 'no-audio' };
  const settings = opts.settings ?? readCatSettings();
  if (settings.volume <= 0) return { played: false, reason: 'zero-volume' };
  if (!opts.force && !settings.soundEnabled) return { played: false, reason: 'muted' };

  const now = opts.now ?? Date.now();
  if (!opts.force) {
    if (now - lastAnyAt < CAT_GLOBAL_COOLDOWN_MS) return { played: false, reason: 'cooldown' };
    const prev = lastAt[id];
    if (prev !== undefined && now - prev < CAT_SAME_SOUND_COOLDOWN_MS) {
      return { played: false, reason: 'same-cooldown' };
    }
  }

  const el = audioElement(id, settings.volume);
  if (!el) return { played: false, reason: 'no-audio' };

  lastAnyAt = now;
  lastAt[id] = now;
  try {
    el.pause();
    el.currentTime = 0;
    el.playbackRate = opts.rate && opts.rate > 0 ? opts.rate : 1;
    const played = el.play() as Promise<void> | undefined;
    if (played && typeof played.then === 'function') {
      played.catch((error: unknown) => {
        lastError = `blocked:${id}:${String(error)}`;
      });
    }
    return { played: true };
  } catch (error) {
    lastError = `error:${id}:${String(error)}`;
    return { played: false, reason: 'error' };
  }
}

/** 设置页试听：不看开关也不看冷却，只受音量约束。 */
export function previewCatSound(id: CatSoundId, settings?: CatSettings): CatPlayResult {
  return playCatSound(id, { force: true, settings });
}

/** 诊断：最近一次音频失败原因，空串表示没出过错。 */
export function catAudioDiagnostic(): string {
  return lastError;
}

/** 仅供测试：清掉元素缓存与冷却计时。 */
export function resetCatAudio(): void {
  elements.clear();
  lastAnyAt = -Infinity;
  for (const key of Object.keys(lastAt) as CatSoundId[]) delete lastAt[key];
  lastError = '';
}
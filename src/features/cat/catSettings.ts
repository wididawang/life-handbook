// 猫咪陪伴设置：独立 key lc_cat_settings_v1，逐字段校验，不碰 LifeState / LifeOs。
export const CAT_SETTINGS_KEY = 'lc_cat_settings_v1';
export const CAT_SETTINGS_EVENT = 'lc-cat-settings-change';
/** 旧版「猫叫音效」开关，只用于首次迁移和同步，新逻辑以 lc_cat_settings_v1 为准。 */
export const LEGACY_CAT_SOUND_KEY = 'lc_cat_sound_v1';
/** 旧版「猫元素密度」「会动的猫」两个键：只在 lc_cat_settings_v1 里没有对应字段时兜底读取（一次性迁移）。 */
export const LEGACY_CAT_DENSITY_KEY = 'lc_cat_density_v1';
export const LEGACY_CAT_ANIM_KEY = 'lc_cat_anim_v1';

/** 与 core/catStyle 的 CatDensity 同值；这里只引类型，运行时互不依赖。 */
export type CatDensity = 'light' | 'standard' | 'max';

export type CatSize = 'small' | 'standard';
export type CatInteractionLevel = 'low' | 'normal';

export interface CatSettings {
  version: 1;
  enabled: boolean;
  soundEnabled: boolean;
  /** 0–100 的整数，默认 30。 */
  volume: number;
  size: CatSize;
  interactionLevel: CatInteractionLevel;
  dailyGreeting: boolean;
  celebrationEnabled: boolean;
  /** 猫元素密度，原 lc_cat_density_v1，默认「满」。 */
  density: CatDensity;
  /** 猫还会不会动（装饰猫动画与会动的猫），原 lc_cat_anim_v1，默认开。 */
  animEnabled: boolean;
  updatedAt: number;
}

export const CAT_DEFAULT_SETTINGS: Readonly<CatSettings> = Object.freeze({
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

const isObj = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function storeOrNull(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readRaw(key: string, store: Storage | null): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** 音量：合法数字收进 0–100 取整；不是数字就用默认 30。 */
export function clampCatVolume(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return CAT_DEFAULT_SETTINGS.volume;
  return Math.min(100, Math.max(0, Math.round(raw)));
}

function isDensity(value: unknown): value is CatDensity {
  return value === 'light' || value === 'standard' || value === 'max';
}

/**
 * 逐字段校验：哪个字段不合法就只回退那一个字段的默认值。
 * legacySoundOn 只在「从来没存过新设置」的首次迁移里为 true，让旧版明确开过音效的用户不突然变哑。
 * legacy 是旧键 lc_cat_density_v1 / lc_cat_anim_v1 的值：新设置里缺这个字段时拿它兜底，写回一次后就以新键为准。
 */
export function sanitizeCatSettings(
  raw: unknown,
  legacySoundOn = false,
  legacy: { density?: CatDensity; animEnabled?: boolean } = {},
): CatSettings {
  const fallback: CatSettings = {
    ...CAT_DEFAULT_SETTINGS,
    soundEnabled: legacySoundOn ? true : CAT_DEFAULT_SETTINGS.soundEnabled,
    density: legacy.density ?? CAT_DEFAULT_SETTINGS.density,
    animEnabled: legacy.animEnabled ?? CAT_DEFAULT_SETTINGS.animEnabled,
  };
  if (!isObj(raw)) return fallback;
  // 未来版本的结构不猜，整份回退默认。
  if (typeof raw.version === 'number' && raw.version > 1) return fallback;
  return {
    version: 1,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    soundEnabled: typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : fallback.soundEnabled,
    volume: clampCatVolume(raw.volume),
    size: raw.size === 'small' || raw.size === 'standard' ? raw.size : fallback.size,
    interactionLevel:
      raw.interactionLevel === 'low' || raw.interactionLevel === 'normal'
        ? raw.interactionLevel
        : fallback.interactionLevel,
    dailyGreeting:
      typeof raw.dailyGreeting === 'boolean' ? raw.dailyGreeting : fallback.dailyGreeting,
    celebrationEnabled:
      typeof raw.celebrationEnabled === 'boolean'
        ? raw.celebrationEnabled
        : fallback.celebrationEnabled,
    density: isDensity(raw.density) ? raw.density : fallback.density,
    animEnabled: typeof raw.animEnabled === 'boolean' ? raw.animEnabled : fallback.animEnabled,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt >= 0
        ? raw.updatedAt
        : 0,
  };
}

function readLegacyExtras(store: Storage | null): { density?: CatDensity; animEnabled?: boolean } {
  const density = readRaw(LEGACY_CAT_DENSITY_KEY, store);
  const anim = readRaw(LEGACY_CAT_ANIM_KEY, store);
  return {
    ...(isDensity(density) ? { density } : {}),
    ...(anim !== null ? { animEnabled: anim !== '0' } : {}),
  };
}

/** 读设置；没存过时看旧开关：存过 '1' 的迁移为开启，其余（新装用户）按方案默认静音。 */
export function readCatSettings(store: Storage | null = storeOrNull()): CatSettings {
  const legacy = readLegacyExtras(store);
  const text = readRaw(CAT_SETTINGS_KEY, store);
  if (text !== null) {
    try {
      return sanitizeCatSettings(JSON.parse(text), false, legacy);
    } catch {
      return sanitizeCatSettings(null, false, legacy);
    }
  }
  return sanitizeCatSettings(null, readRaw(LEGACY_CAT_SOUND_KEY, store) === '1', legacy);
}

function emit(): void {
  try {
    window.dispatchEvent(new Event(CAT_SETTINGS_EVENT));
  } catch {
    // 没有 window（测试或首屏前）就算了。
  }
}

export type CatSettingsPatch = Partial<Omit<CatSettings, 'version' | 'updatedAt'>>;

/** 合并写入并同步旧音效开关；存不下也返回校验后的新值，本次使用不受影响。 */
export function writeCatSettings(
  patch: CatSettingsPatch,
  store: Storage | null = storeOrNull(),
): CatSettings {
  const next = sanitizeCatSettings({ ...readCatSettings(store), ...patch, version: 1, updatedAt: Date.now() });
  try {
    store?.setItem(CAT_SETTINGS_KEY, JSON.stringify(next));
    store?.setItem(LEGACY_CAT_SOUND_KEY, next.soundEnabled ? '1' : '0');
  } catch {
    // 存不下只影响刷新后。
  }
  emit();
  return next;
}

/** 恢复默认（默认静音）。 */
export function resetCatSettings(store: Storage | null = storeOrNull()): CatSettings {
  const next: CatSettings = { ...CAT_DEFAULT_SETTINGS, updatedAt: Date.now() };
  try {
    store?.setItem(CAT_SETTINGS_KEY, JSON.stringify(next));
    store?.setItem(LEGACY_CAT_SOUND_KEY, '0');
  } catch {
    // 同上。
  }
  emit();
  return next;
}

export function onCatSettingsChange(fn: () => void): () => void {
  window.addEventListener(CAT_SETTINGS_EVENT, fn);
  return () => window.removeEventListener(CAT_SETTINGS_EVENT, fn);
}
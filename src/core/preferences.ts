// 用户设置类键的备份与恢复：主题 / 配色 / 提醒开关 / 静音规则。
// 不包含上次备份时间（本机记录）和天气等可再生缓存。
import { quietRule, QUIET_DEFAULT, type QuietRule } from './remind';
import { parseDensity, readCatAnim, readCatDensity, readCatSound, writeCatAnim, writeCatDensity, writeCatSound, type CatDensity } from './catStyle';
import { readTheme, readThemePreset, type ThemeMode, type ThemePreset } from './theme';
import { LAST_GREET_KEY } from '../features/cat/catEvents';
import { readCatSettings, sanitizeCatSettings, writeCatSettings, type CatSettings } from '../features/cat/catSettings';

export interface Preferences {
  theme: ThemeMode;
  themePreset: ThemePreset;
  remindOn: boolean;
  quiet: QuietRule;
  catDensity: CatDensity;
  catSound: boolean;
  catAnim: boolean;
  /** 猫咪陪伴设置（lc_cat_settings_v1）整份；旧备份没有这个字段时保持本机现状。 */
  catCompanion?: CatSettings;
  /** 上次每日问候的日期（YYYY-MM-DD），带着它导入后当天不会重复问候。 */
  catLastGreetDay?: string;
}

const THEME_KEY = 'lc_theme_v1';
const PRESET_KEY = 'lc_theme_preset_v1';
const REMIND_KEY = 'lc_remind_v1';
const QUIET_KEY = 'lc_remind_quiet_v1';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isClock = (v: unknown): v is string => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);

function storeOrNull(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function collectPreferences(): Preferences {
  const lastGreet = readLastGreetDay();
  return {
    theme: readTheme(),
    themePreset: readThemePreset(),
    remindOn: readReminderOn(),
    quiet: quietRule(),
    catDensity: readCatDensity(),
    catSound: readCatSound(),
    catAnim: readCatAnim(),
    catCompanion: readCatSettings(),
    ...(lastGreet ? { catLastGreetDay: lastGreet } : {}),
  };
}

function readLastGreetDay(): string | undefined {
  try {
    const raw = storeOrNull()?.getItem(LAST_GREET_KEY);
    return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : undefined;
  } catch {
    return undefined;
  }
}

function readReminderOn(): boolean {
  try {
    return storeOrNull()?.getItem(REMIND_KEY) === '1';
  } catch {
    return false;
  }
}

function validQuiet(raw: unknown): QuietRule | undefined {
  if (!isObj(raw)) return undefined;
  const quiet: QuietRule = { ...QUIET_DEFAULT };
  let valid = false;
  if (typeof raw.sat === 'boolean') {
    quiet.sat = raw.sat;
    valid = true;
  }
  if (typeof raw.sun === 'boolean') {
    quiet.sun = raw.sun;
    valid = true;
  }
  if (typeof raw.night === 'boolean') {
    quiet.night = raw.night;
    valid = true;
  }
  if (isClock(raw.from)) {
    quiet.from = raw.from;
    valid = true;
  }
  if (isClock(raw.to)) {
    quiet.to = raw.to;
    valid = true;
  }
  return valid ? quiet : undefined;
}

/** 从备份里宽容读取设置：字段缺失或类型不对就丢掉该项，不影响整份备份。 */
export function parsePreferences(raw: unknown): Partial<Preferences> | undefined {
  if (!isObj(raw)) return undefined;
  const out: Partial<Preferences> = {};
  if (raw.theme === 'auto' || raw.theme === 'light' || raw.theme === 'dark') out.theme = raw.theme;
  if (raw.themePreset === 'aurora' || raw.themePreset === 'nebula' || raw.themePreset === 'daylight') {
    out.themePreset = raw.themePreset;
  }
  if (typeof raw.remindOn === 'boolean') out.remindOn = raw.remindOn;
  const quiet = validQuiet(raw.quiet);
  if (quiet) out.quiet = quiet;
  const density = parseDensity(raw.catDensity);
  if (density) out.catDensity = density;
  if (typeof raw.catSound === 'boolean') out.catSound = raw.catSound;
  if (typeof raw.catAnim === 'boolean') out.catAnim = raw.catAnim;
  if (isObj(raw.catCompanion)) out.catCompanion = sanitizeCatSettings(raw.catCompanion);
  if (typeof raw.catLastGreetDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.catLastGreetDay)) {
    out.catLastGreetDay = raw.catLastGreetDay;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * 把备份里的设置写回 localStorage；只写键，不直接操作 DOM。
 * 调用方写完后再 applyTheme() / 重排提醒。返回失败提示，不回滚主数据。
 */
export function applyPreferences(prefs: Partial<Preferences> | undefined): string[] {
  if (!prefs) return [];
  const warnings: string[] = [];
  const store = storeOrNull();
  if (!store) return ['浏览器存储不可用，主题和提醒设置没恢复。'];

  const write = (key: string, value: string, label: string): void => {
    try {
      store.setItem(key, value);
    } catch {
      warnings.push(`${label}没恢复。`);
    }
  };

  if (prefs.theme) write(THEME_KEY, prefs.theme, '外观设置');
  if (prefs.themePreset) write(PRESET_KEY, prefs.themePreset, '配色预设');
  if (typeof prefs.remindOn === 'boolean') write(REMIND_KEY, prefs.remindOn ? '1' : '0', '提醒开关');
  if (prefs.quiet) write(QUIET_KEY, JSON.stringify(prefs.quiet), '静音规则');
  if (prefs.catDensity) writeCatDensity(prefs.catDensity);
  if (typeof prefs.catSound === 'boolean') writeCatSound(prefs.catSound);
  if (typeof prefs.catAnim === 'boolean') writeCatAnim(prefs.catAnim);
  // 整份猫咪陪伴设置排在单个旧开关之后：新备份以它为准，只有旧备份（没有 catCompanion）才走上面的 catSound / catAnim。
  if (prefs.catCompanion) writeCatSettings(prefs.catCompanion);
  if (prefs.catLastGreetDay) write(LAST_GREET_KEY, prefs.catLastGreetDay, '每日问候记录');
  return warnings;
}

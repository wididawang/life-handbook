// 外观主题：跟随系统 / 浅色 / 深色 + 配色预设。启动第一帧由 theme-boot.js 先落一次，
// 这里负责后续切换、监听系统变化，并把状态栏颜色一起改掉。
// 3.1 视觉沿用旧版：新安装默认星云深色（nebula / auto）；商务仅作为可选浅色配色，旧用户保存的偏好优先。

export type ThemeMode = 'auto' | 'light' | 'dark';
export type ThemePreset = 'aurora' | 'nebula' | 'daylight' | 'business';

export const DEFAULT_THEME_PRESET: ThemePreset = 'nebula';
export const DEFAULT_THEME_MODE: ThemeMode = 'auto';

export const THEME_MODES: { id: ThemeMode; label: string }[] = [
  { id: 'auto', label: '跟随系统' },
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
];

export const THEME_PRESETS: { id: ThemePreset; label: string; desc: string }[] = [
  { id: 'aurora', label: '极光', desc: '青蓝到紫，跟随浅色 / 深色。' },
  { id: 'nebula', label: '星云', desc: '深紫夜空，适合夜里看。' },
  { id: 'daylight', label: '晨雾', desc: '暖白底，白天看着更轻。' },
  { id: 'business', label: '商务', desc: '可选低饱和配色，沿用旧版点阵纸底与贴纸图标。' },
];

/** 与 base.css / business-theme.css 的纸色保持一致，供浏览器状态栏使用。 */
const PAPER = {
  businessLight: '#f4f6f9',
  businessDark: '#0b1220',
  light: '#f3f7fc',
  dark: '#08111f',
  nebula: '#0d0b1a',
  daylight: '#f7f4ee',
};

const THEME_KEY = 'lc_theme_v1';
const PRESET_KEY = 'lc_theme_preset_v1';

/** 主题预设是否已显式保存过（用于区分新安装与已有用户）。 */
export function hasStoredThemePreset(): boolean {
  try {
    return Boolean(localStorage.getItem(PRESET_KEY));
  } catch {
    return false;
  }
}

const darkQuery = (): MediaQueryList => window.matchMedia('(prefers-color-scheme: dark)');

export function readTheme(): ThemeMode {
  try {
    const value = localStorage.getItem(THEME_KEY);
    if (value === 'auto' || value === 'light' || value === 'dark') return value;
  } catch {
    // 隐私模式下读不到就用旧版默认（跟随系统）。
  }
  return DEFAULT_THEME_MODE;
}

export function readThemePreset(): ThemePreset {
  try {
    const value = localStorage.getItem(PRESET_KEY);
    if (
      value === 'aurora' ||
      value === 'nebula' ||
      value === 'daylight' ||
      value === 'business'
    ) {
      return value;
    }
  } catch {
    // 读不到就用旧版默认星云（科技感夜空）。
  }
  return DEFAULT_THEME_PRESET;
}

export function resolvedTheme(mode: ThemeMode = readTheme()): 'light' | 'dark' {
  const preset = readThemePreset();
  if (preset === 'nebula') return 'dark';
  if (preset === 'daylight') return 'light';
  if (mode === 'auto') return darkQuery().matches ? 'dark' : 'light';
  return mode;
}

export function applyTheme(mode: ThemeMode = readTheme()): void {
  const preset = readThemePreset();
  const dark = resolvedTheme(mode) === 'dark';
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.skin = preset;
  root.style.colorScheme = dark ? 'dark' : 'light';

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content =
    preset === 'business'
      ? dark
        ? PAPER.businessDark
        : PAPER.businessLight
      : preset === 'nebula'
        ? PAPER.nebula
        : preset === 'daylight'
          ? PAPER.daylight
          : dark
            ? PAPER.dark
            : PAPER.light;
}

export function setThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // 存不下也不影响这次切换，只是下次打开会回到跟随系统。
  }
  applyTheme(mode);
}

export function setThemePreset(preset: ThemePreset): void {
  try {
    localStorage.setItem(PRESET_KEY, preset);
  } catch {
    // 同上。
  }
  applyTheme();
}

/** 应用启动时调用一次：落主题、跟着系统深浅色变化走。 */
export function initTheme(): void {
  applyTheme();
  const query = darkQuery();
  const onChange = (): void => {
    if (readTheme() === 'auto') applyTheme('auto');
  };
  if (query.addEventListener) query.addEventListener('change', onChange);
  else query.addListener(onChange);
}
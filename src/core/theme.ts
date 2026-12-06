// 外观主题：跟随系统 / 浅色 / 深色。启动第一帧由 index.html 里的内联脚本先落一次，
// 这里负责后续切换、监听系统变化，并把状态栏颜色一起改掉。

export type ThemeMode = 'auto' | 'light' | 'dark';

export const THEME_MODES: { id: ThemeMode; label: string }[] = [
  { id: 'auto', label: '跟随系统' },
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
];

/** 与 base.css 的纸色保持一致，供浏览器状态栏使用。 */
const PAPER = { light: '#f6efe3', dark: '#15120e' };

const THEME_KEY = 'lc_theme_v1';

const darkQuery = (): MediaQueryList => window.matchMedia('(prefers-color-scheme: dark)');

export function readTheme(): ThemeMode {
  try {
    const value = localStorage.getItem(THEME_KEY);
    if (value === 'light' || value === 'dark') return value;
  } catch {
    // 隐私模式下读不到就按跟随系统走。
  }
  return 'auto';
}

export function resolvedTheme(mode: ThemeMode = readTheme()): 'light' | 'dark' {
  if (mode === 'auto') return darkQuery().matches ? 'dark' : 'light';
  return mode;
}

export function applyTheme(mode: ThemeMode = readTheme()): void {
  const dark = resolvedTheme(mode) === 'dark';
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.style.colorScheme = dark ? 'dark' : 'light';

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = dark ? PAPER.dark : PAPER.light;
}

export function setThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // 存不下也不影响这次切换，只是下次打开会回到跟随系统。
  }
  applyTheme(mode);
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

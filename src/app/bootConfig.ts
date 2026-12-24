// 启动动画配置（视频版）：只存本机 localStorage，配置损坏或数值非法时自动回退默认值。
// 旧线稿版配置 lc_boot_cfg_v1 不再读取，并在启动/保存时删除。

export const BOOT_CONFIG_KEY = 'lc_boot_cfg_v2';
export const LEGACY_BOOT_CONFIG_KEY = 'lc_boot_cfg_v1';
export const BOOT_TITLE_MAX = 20;
export const BOOT_SKIP_MAX = 24;

export interface BootConfig {
  /** 是否启用启动动画；关闭后启动直接进入业务界面 */
  enabled: boolean;
  /** 主标题（原片烧录文字位置） */
  title: string;
  /** 主标题字号缩放：0.7 ~ 1.3 */
  titleScale: number;
  /** 是否显示左下角跳过提示 */
  showSkipHint: boolean;
  /** 跳过提示文字 */
  skipHint: string;
  /** 播放速度：0.5 ~ 1.5 */
  playbackRate: number;
  /** 退出淡出时长（毫秒）：0 ~ 1000 */
  exitMs: number;
}

export const DEFAULT_BOOT_CONFIG: BootConfig = {
  enabled: true,
  title: '生活手账',
  titleScale: 1,
  showSkipHint: false,
  skipHint: 'ESC 跳过',
  playbackRate: 1,
  exitMs: 280,
};

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

function clipText(value: unknown, fallback: string, max: number): string {
  if (typeof value !== 'string') return fallback;
  return Array.from(value).slice(0, max).join('');
}

export function normalizeBootConfig(raw: unknown): BootConfig {
  const src = raw && typeof raw === 'object' ? (raw as Partial<BootConfig>) : {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_BOOT_CONFIG.enabled,
    title: clipText(src.title, DEFAULT_BOOT_CONFIG.title, BOOT_TITLE_MAX),
    titleScale: clamp(src.titleScale, 0.7, 1.3, DEFAULT_BOOT_CONFIG.titleScale),
    showSkipHint:
      typeof src.showSkipHint === 'boolean' ? src.showSkipHint : DEFAULT_BOOT_CONFIG.showSkipHint,
    skipHint: clipText(src.skipHint, DEFAULT_BOOT_CONFIG.skipHint, BOOT_SKIP_MAX),
    playbackRate: clamp(src.playbackRate, 0.5, 1.5, DEFAULT_BOOT_CONFIG.playbackRate),
    exitMs: clamp(src.exitMs, 0, 1000, DEFAULT_BOOT_CONFIG.exitMs),
  };
}

export function parseBootConfig(raw: string | null): BootConfig {
  if (!raw) return { ...DEFAULT_BOOT_CONFIG };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_BOOT_CONFIG };
    return normalizeBootConfig(parsed);
  } catch {
    return { ...DEFAULT_BOOT_CONFIG };
  }
}

export function deleteLegacyBootConfig(): void {
  try {
    window.localStorage.removeItem(LEGACY_BOOT_CONFIG_KEY);
  } catch {
    // 本机存储不可用时无需处理。
  }
}

export function loadBootConfig(): BootConfig {
  deleteLegacyBootConfig();
  try {
    return parseBootConfig(window.localStorage.getItem(BOOT_CONFIG_KEY));
  } catch {
    return { ...DEFAULT_BOOT_CONFIG };
  }
}

export function saveBootConfig(config: BootConfig): { ok: true } | { ok: false; error: string } {
  try {
    window.localStorage.setItem(BOOT_CONFIG_KEY, JSON.stringify(normalizeBootConfig(config)));
    window.localStorage.removeItem(LEGACY_BOOT_CONFIG_KEY);
    return { ok: true };
  } catch {
    return { ok: false, error: '保存失败：本机存储不可用' };
  }
}
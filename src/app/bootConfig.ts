// 启动动画配置：存在本机的图片与文字，不参与业务数据备份。
// 背景图按 3:2、头像按 1:1 居中裁切后压缩成 JPEG data URL，避免撑爆 localStorage。

export const BOOT_CONFIG_KEY = 'lc_boot_cfg_v1';
export const BOOT_TITLE_MAX = 16;
export const BOOT_CAPTION_MAX = 48;
export const BOOT_SUBTITLE_MAX = 60;

export interface BootConfig {
  background?: string;
  avatar?: string;
  title: string;
  caption: string;
  subtitle: string;
}

export const DEFAULT_BOOT_CONFIG: BootConfig = {
  title: '生活手帐',
  caption: 'LIFE HANDBOOK · AURORA',
  subtitle: '记录生活 · 珍藏时光',
};

export function defaultBootImage(): string {
  return `${import.meta.env.BASE_URL}boot/char-gpt.webp`;
}

function clipText(value: unknown, fallback: string, max: number): string {
  if (typeof value !== 'string') return fallback;
  return Array.from(value).slice(0, max).join('');
}

function validImage(value: unknown): string | undefined {
  return typeof value === 'string' && /^data:image\//.test(value) ? value : undefined;
}

export function parseBootConfig(raw: string | null): BootConfig {
  if (!raw) return { ...DEFAULT_BOOT_CONFIG };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_BOOT_CONFIG };
    const next: BootConfig = {
      title: clipText(parsed.title, DEFAULT_BOOT_CONFIG.title, BOOT_TITLE_MAX),
      caption: clipText(parsed.caption, DEFAULT_BOOT_CONFIG.caption, BOOT_CAPTION_MAX),
      subtitle: clipText(parsed.subtitle, DEFAULT_BOOT_CONFIG.subtitle, BOOT_SUBTITLE_MAX),
    };
    const background = validImage(parsed.background);
    const avatar = validImage(parsed.avatar);
    if (background) next.background = background;
    if (avatar) next.avatar = avatar;
    return next;
  } catch {
    return { ...DEFAULT_BOOT_CONFIG };
  }
}

export function loadBootConfig(): BootConfig {
  try {
    return parseBootConfig(window.localStorage.getItem(BOOT_CONFIG_KEY));
  } catch {
    return { ...DEFAULT_BOOT_CONFIG };
  }
}

export function saveBootConfig(config: BootConfig): { ok: true } | { ok: false; error: string } {
  const clean: BootConfig = {
    title: clipText(config.title, DEFAULT_BOOT_CONFIG.title, BOOT_TITLE_MAX),
    caption: clipText(config.caption, DEFAULT_BOOT_CONFIG.caption, BOOT_CAPTION_MAX),
    subtitle: clipText(config.subtitle, DEFAULT_BOOT_CONFIG.subtitle, BOOT_SUBTITLE_MAX),
  };
  if (config.background && /^data:image\//.test(config.background))
    clean.background = config.background;
  if (config.avatar && /^data:image\//.test(config.avatar)) clean.avatar = config.avatar;
  try {
    window.localStorage.setItem(BOOT_CONFIG_KEY, JSON.stringify(clean));
    return { ok: true };
  } catch {
    return { ok: false, error: '本机存储空间不足，图片没能保存。可以换一张更小的图。' };
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片读不出来，换一张试试。'));
    img.src = src;
  });
}

export async function processBootImage(file: File, kind: 'background' | 'avatar'): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('请选择 PNG、JPEG 或 WebP 图片。');
  if (file.size > 20 * 1024 * 1024) throw new Error('图片超过 20MB，压缩一下再试。');
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const width = kind === 'background' ? 1536 : 512;
    const height = kind === 'background' ? 1024 : 512;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('画布初始化失败。');
    ctx.fillStyle = '#070b09';
    ctx.fillRect(0, 0, width, height);
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
    return canvas.toDataURL('image/jpeg', kind === 'background' ? 0.84 : 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

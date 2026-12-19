// 猫元素的密度与音效偏好：存在本机，改完发一条 lc-cat-change，界面跟着换。
import { readCatSettings, writeCatSettings } from '../features/cat/catSettings';
export type CatDensity = 'light' | 'standard' | 'max';

export const CAT_EVENT = 'lc-cat-change';

export const CAT_DENSITIES: { id: CatDensity; label: string; desc: string }[] = [
  { id: 'light', label: '轻', desc: '只在品牌和空状态出现猫，正文保持安静。' },
  { id: 'standard', label: '标准', desc: '图标、进度碗和各状态都有猫，装饰不过界。' },
  { id: 'max', label: '满', desc: '猫爪、猫耳、猫脸铺满界面，随处可见。' },
];

const DENSITY_KEY = 'lc_cat_density_v1';
const ANIM_KEY = 'lc_cat_anim_v1';

export const parseDensity = (raw: unknown): CatDensity | undefined =>
  raw === 'light' || raw === 'standard' || raw === 'max' ? raw : undefined;

function storeOrNull(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function read(key: string): string | null {
  try {
    return storeOrNull()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function readCatDensity(): CatDensity {
  return parseDensity(read(DENSITY_KEY)) ?? 'max';
}

export function writeCatDensity(value: CatDensity): void {
  try {
    storeOrNull()?.setItem(DENSITY_KEY, value);
  } catch {
    // 存不下就只影响刷新后的样子。
  }
  announce();
}

/** 音效开关和「猫咪陪伴」共用一份设置（lc_cat_settings_v1）；新装默认静音，旧版明确开过的不受影响。 */
export function readCatSound(): boolean {
  return readCatSettings().soundEnabled;
}

export function writeCatSound(on: boolean): void {
  writeCatSettings({ soundEnabled: on });
  announce();
}

/** 会动的猫默认开着；关掉就只剩静态图标，省电也省流量。 */
export function readCatAnim(): boolean {
  return read(ANIM_KEY) !== '0';
}

export function writeCatAnim(on: boolean): void {
  try {
    storeOrNull()?.setItem(ANIM_KEY, on ? '1' : '0');
  } catch {
    // 同上。
  }
  announce();
}

export function announce(): void {
  try {
    window.dispatchEvent(new Event(CAT_EVENT));
  } catch {
    // 没有 window（测试或首屏前）就算了。
  }
}

export function onCatChange(fn: () => void): () => void {
  window.addEventListener(CAT_EVENT, fn);
  return () => window.removeEventListener(CAT_EVENT, fn);
}
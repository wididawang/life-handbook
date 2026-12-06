import { emptyState, isObj, normalizeState, type NormalizeResult } from './schema';
import { STORAGE_KEYS, type LifeState } from './types';

/** localStorage 在隐私模式 / 禁用 Cookie 时会直接抛错，所以每次访问都包一层。 */
export function safeStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** 备份文件体积上限：超过多半是选错了文件，也可能是恶意构造的超大 JSON。 */
export const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

export interface LoadResult extends NormalizeResult {
  existed: boolean;
}

export function loadState(): LoadResult {
  const store = safeStorage();
  if (!store) return { state: emptyState(), warnings: [], existed: false };

  let raw: string | null;
  try {
    raw = store.getItem(STORAGE_KEYS.life);
  } catch {
    return {
      state: emptyState(),
      warnings: ['浏览器不允许读取本地存储，这次的数据不会保存。'],
      existed: false,
    };
  }
  if (raw == null) return { state: emptyState(), warnings: [], existed: false };

  try {
    return { ...normalizeState(JSON.parse(raw)), existed: true };
  } catch {
    return {
      state: emptyState(),
      warnings: ['本地数据无法解析，已从空数据开始。原数据仍在浏览器里，先不要备份覆盖。'],
      existed: true,
    };
  }
}

export function saveState(state: LifeState): boolean {
  const store = safeStorage();
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEYS.life, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** 备份文件的内容，文件名由调用方决定。 */
export function exportBackup(state: LifeState): string {
  return JSON.stringify(state, null, 2);
}

export type ImportResult =
  | { ok: true; state: LifeState; warnings: string[] }
  | { ok: false; error: string };

export function importBackup(text: string): ImportResult {
  if (text.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: '这个文件超过 8 MB，多半不是手帐备份，先确认选对了文件。' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: '内容不是合法的 JSON。' };
  }
  if (!isObj(parsed)) {
    return { ok: false, error: '备份内容应该是一个对象。' };
  }
  const { state, warnings } = normalizeState(parsed);
  return { ok: true, state, warnings };
}
import { emptyState, isObj, normalizeState, type NormalizeResult } from '../data/schema';
import { STORAGE_KEYS, type LifeState } from '../data/types';

const hasStorage = (): boolean =>
  typeof window !== 'undefined' && !!window.localStorage;

export interface LoadResult extends NormalizeResult {
  existed: boolean;
}

export function loadState(): LoadResult {
  if (!hasStorage()) {
    return { state: emptyState(), warnings: [], existed: false };
  }
  const raw = window.localStorage.getItem(STORAGE_KEYS.life);
  if (raw == null) {
    return { state: emptyState(), warnings: [], existed: false };
  }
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
  if (!hasStorage()) return false;
  try {
    window.localStorage.setItem(STORAGE_KEYS.life, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function exportBackup(state: LifeState): string {
  return JSON.stringify(state, null, 2);
}

export type ImportResult =
  | { ok: true; state: LifeState; warnings: string[] }
  | { ok: false; error: string };

export function importBackup(text: string): ImportResult {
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

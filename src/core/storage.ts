import { readPhoto } from './photos';
import { mirrorState } from './native';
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

/**
 * 备份文件体积上限。带照片的备份会大一些，留到 64 MB；
 * 再大多半是选错了文件，也可能是恶意构造的超大 JSON。
 */
export const MAX_IMPORT_BYTES = 64 * 1024 * 1024;

/** `exportBackup` 会写出的字段；用来认出「这确实是一份手帐备份」。 */
const BACKUP_KEYS = ['days', 'min', 'diet', 'planEdit', 'tasks', 'notes', 'anni', 'quit'] as const;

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
    const json = JSON.stringify(state);
    store.setItem(STORAGE_KEYS.life, json);
    // 装成 App 后 localStorage 会被回收，另存到私有目录。
    mirrorState(json);
    return true;
  } catch {
    return false;
  }
}

/** 上次下载备份的时间（毫秒）。记不住就返回 null。 */
const BACKUP_KEY = 'lc_last_backup_v1';

export function markBackupDone(): void {
  try {
    safeStorage()?.setItem(BACKUP_KEY, String(Date.now()));
  } catch {
    // 只用来提示。
  }
}

export function lastBackupAt(): number | null {
  try {
    const raw = safeStorage()?.getItem(BACKUP_KEY);
    const value = raw ? Number(raw) : 0;
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** 当前手帐数据占了多少字节（localStorage 按 UTF-16 存，字符数 × 2 估算）。 */
export function storedBytes(): number {
  try {
    return (safeStorage()?.getItem(STORAGE_KEYS.life)?.length ?? 0) * 2;
  } catch {
    return 0;
  }
}

/** 备份文件的内容，文件名由调用方决定。 */
export function exportBackup(state: LifeState): string {
  return JSON.stringify(state, null, 2);
}

/** 备份里能带上的照片：三餐照片 + 记录配图。图片本体不在 state 里。 */
export function backupPhotoIds(state: LifeState): string[] {
  const ids = new Set<string>();
  for (const list of Object.values(state.photo ?? {})) {
    for (const id of list) ids.add(id);
  }
  for (const notes of Object.values(state.notes)) {
    for (const note of notes) if (note.pic) ids.add(note.pic);
  }
  return [...ids];
}

/** 带照片的备份：一个 JSON，图片按 dataURL 塞在 photos 里。照片多时文件会比较大。 */
export async function exportBackupWithPhotos(state: LifeState): Promise<string> {
  const photos: Record<string, string> = {};
  for (const id of backupPhotoIds(state)) {
    const src = await readPhoto(id);
    if (src) photos[id] = src;
  }
  return JSON.stringify({
    app: 'life-handbook',
    exportedAt: new Date().toISOString(),
    state,
    photos,
  });
}

export type ImportResult =
  | { ok: true; state: LifeState; warnings: string[]; photos: Record<string, string> }
  | { ok: false; error: string };

export function importBackup(text: string): ImportResult {
  if (text.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: '这个文件超过 64 MB，多半不是手帐备份，先确认选对了文件。' };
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
  // 带照片的新备份把数据放在 state 里，旧的直接把字段铺在最外层。
  const body = isObj(parsed.state) ? parsed.state : parsed;
  // 手帐备份至少有其中一个字段。
  // 别的 JSON 也能过校验，会把数据清空。
  if (!BACKUP_KEYS.some((key) => key in body)) {
    return { ok: false, error: '这份文件里没有手帐数据，先确认选对了文件。' };
  }
  const photos: Record<string, string> = {};
  if (isObj(parsed.photos)) {
    for (const [id, src] of Object.entries(parsed.photos)) {
      if (typeof src === 'string' && src.startsWith('data:image/')) photos[id] = src;
    }
  }
  const { state, warnings } = normalizeState(body);
  return { ok: true, state, warnings, photos };
}
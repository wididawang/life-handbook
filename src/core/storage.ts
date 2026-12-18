import { readPhoto } from './photos';
import { IS_NATIVE, mirrorState, mirrorStatus, restoredFallbackJson } from './native';
import { checksumText } from './checksum';
import { importLifeOs, loadLifeOs, type LifeOs } from './lifeos';
import type { StateMeta } from './restore';
import { emptyState, isObj, isValidPhotoId, normalizeState, parseStateText, type NormalizeResult } from './schema';
import { STORAGE_KEYS, type LifeState } from './types';

/** 上次成功保存的元数据：只用来判断两份副本哪份更新，不参与业务逻辑。 */
const META_KEY = 'lc_life_meta_v1';

export function readStateMeta(): StateMeta | null {
  try {
    const raw = safeStorage()?.getItem(META_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isObj(parsed)) return null;
    if (
      typeof parsed.version !== 'number' ||
      typeof parsed.revision !== 'number' ||
      typeof parsed.savedAt !== 'number' ||
      typeof parsed.checksum !== 'string'
    ) {
      return null;
    }
    return {
      version: parsed.version,
      revision: parsed.revision,
      savedAt: parsed.savedAt,
      checksum: parsed.checksum,
    };
  } catch {
    return null;
  }
}

function writeStateMeta(json: string): void {
  try {
    const prev = readStateMeta();
    const meta: StateMeta = {
      version: 1,
      revision: (prev?.revision ?? 0) + 1,
      savedAt: Date.now(),
      checksum: checksumText(json),
    };
    safeStorage()?.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // 元数据写不进去不影响主数据，下次按老规则恢复。
  }
}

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

/** 必需的核心字段；缺任何一个都不像正常备份。 */
const REQUIRED_FIELDS = ['days', 'tasks', 'notes'] as const;
const OPTIONAL_FIELDS = ['min', 'diet', 'planEdit', 'anni', 'quit'] as const;

export interface LoadResult extends NormalizeResult {
  existed: boolean;
}

/** 一次保存的结果：浏览器和原生镜像各报各的，不互相连坐。 */
export interface PersistenceResult {
  local: 'saved' | 'failed' | 'unavailable';
  native: 'saved' | 'pending' | 'failed' | 'not-applicable';
  error?: string;
}

export function loadState(): LoadResult {
  const store = safeStorage();
  let raw: string | null = null;
  if (store) {
    try {
      raw = store.getItem(STORAGE_KEYS.life);
    } catch {
      return {
        state: emptyState(),
        warnings: ['浏览器不允许读取本地存储，这次的数据不会保存。'],
        stats: normalizeState({}).stats,
        existed: false,
      };
    }
  }
  // 原生启动恢复从磁盘救回来的数据，localStorage 写不进去时用它顶上。
  if (raw == null) raw = restoredFallbackJson();
  if (raw == null) {
    return { state: emptyState(), warnings: [], stats: normalizeState({}).stats, existed: false };
  }

  const parsed = parseStateText(raw);
  if (parsed.ok) return { ...normalizeState(JSON.parse(raw)), warnings: parsed.warnings, existed: true };
  return {
    state: emptyState(),
    warnings: ['本地数据无法解析，已从空数据开始。原数据仍在浏览器里，先不要备份覆盖。'],
    stats: normalizeState({}).stats,
    existed: true,
  };
}

/** 写状态：localStorage 和原生镜像各试各的，一边失败不影响另一边。 */
export function saveState(state: LifeState): PersistenceResult {
  let json: string;
  try {
    json = JSON.stringify(state);
  } catch {
    return { local: 'failed', native: 'not-applicable', error: '数据序列化失败' };
  }

  let local: PersistenceResult['local'];
  const store = safeStorage();
  if (!store) {
    local = 'unavailable';
  } else {
    try {
      store.setItem(STORAGE_KEYS.life, json);
      local = 'saved';
    } catch {
      local = 'failed';
    }
  }

  let native: PersistenceResult['native'] = 'not-applicable';
  if (IS_NATIVE) {
    try {
      mirrorState(json);
      native = mirrorStatus().error ? 'failed' : 'pending';
    } catch {
      native = 'failed';
    }
  }
  if (local === 'saved' || native === 'pending') writeStateMeta(json);
  return { local, native };
}

/** Web 端启动前体检：localStorage 里有内容但坏了，要进恢复页并留快照，不能当空数据启动。 */
export function checkWebStateHealth(): { ok: boolean; existed: boolean } {
  if (IS_NATIVE) return { ok: true, existed: false };
  const store = safeStorage();
  if (!store) return { ok: true, existed: false };
  let raw: string | null = null;
  try {
    raw = store.getItem(STORAGE_KEYS.life);
  } catch {
    return { ok: true, existed: false };
  }
  if (raw == null) return { ok: true, existed: false };
  if (parseStateText(raw).ok) return { ok: true, existed: true };
  try {
    store.setItem('lc_corrupt_snapshot_v1', JSON.stringify({ at: new Date().toISOString(), local: raw }));
  } catch {
    // 快照存不下也得停下来，原 raw 仍在原键里。
  }
  return { ok: false, existed: true };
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

/** 备份文件的内容，文件名由调用方决定。附带生活 OS 数据，旧版读取时会忽略这个字段。 */
export function exportBackup(state: LifeState, lifeOs: LifeOs = loadLifeOs()): string {
  return JSON.stringify({ ...state, lifeOs }, null, 2);
}

/** 备份里能带上的照片：三餐照片 + 记录配图。 */
export function backupPhotoIds(state: LifeState): string[] {
  const ids = new Set<string>();
  for (const list of Object.values(state.photo ?? {})) {
    for (const id of list) if (isValidPhotoId(id)) ids.add(id);
  }
  for (const notes of Object.values(state.notes)) {
    for (const note of notes) if (note.pic && isValidPhotoId(note.pic)) ids.add(note.pic);
  }
  return [...ids];
}

/** 带照片的备份：一个 JSON，图片按 dataURL 塞在 photos 里。照片多时文件会比较大。 */
export async function exportBackupWithPhotos(state: LifeState, lifeOs: LifeOs = loadLifeOs()): Promise<string> {
  const photos: Record<string, string> = {};
  for (const id of backupPhotoIds(state)) {
    const src = await readPhoto(id);
    if (src && /^data:image\/(jpeg|png);base64,/.test(src)) photos[id] = src;
  }
  return JSON.stringify({
    app: 'life-handbook',
    exportedAt: new Date().toISOString(),
    state,
    lifeOs,
    photos,
  });
}

export interface BackupOverview {
  days: number;
  notes: number;
  tasks: number;
  diet: number;
  anni: number;
  photos: number;
  photosIncluded: number;
}

export type ImportResult =
  | {
      ok: true;
      state: LifeState;
      /** 备份里带有生活 OS 数据（任务、目标、习惯、日志等）时才有。 */
      lifeOs?: LifeOs;
      warnings: string[];
      photos: Record<string, string>;
      overview: BackupOverview;
    }
  | { ok: false; error: string };

/** 校验备份主体：旧备份直接铺字段，新备份包在 state 里。 */
function validateBackupBody(parsed: Record<string, unknown>): { body: Record<string, unknown> } | { error: string } {
  const wrapped = 'state' in parsed;
  const body = wrapped ? parsed.state : parsed;
  if (!isObj(body)) return { error: '备份内容应该是一个对象。' };
  for (const key of REQUIRED_FIELDS) {
    if (!(key in body)) return { error: '备份缺少必要内容（打卡、任务或记录），先确认文件对不对。' };
  }
  if (!isObj(body.days) || !Array.isArray(body.tasks) || !isObj(body.notes)) {
    return { error: '备份的核心字段类型不对，可能文件损坏了。' };
  }
  for (const key of OPTIONAL_FIELDS) {
    if (!(key in body) || body[key] === undefined) continue;
    const value = body[key];
    const ok = key === 'anni' || key === 'quit' ? Array.isArray(value) : isObj(value);
    if (!ok) return { error: `备份里的 ${key} 字段类型不对，可能文件损坏了。` };
  }
  return { body };
}

function countOverview(state: LifeState, photosIncluded: number): BackupOverview {
  return {
    days: Object.keys(state.days).length,
    notes: Object.values(state.notes).reduce((sum, list) => sum + list.length, 0),
    tasks: state.tasks.length,
    diet: Object.keys(state.diet).length,
    anni: state.anni.length,
    photos: backupPhotoIds(state).length,
    photosIncluded,
  };
}

export function importBackup(text: string): ImportResult {
  const bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(text).length : text.length;
  if (bytes > MAX_IMPORT_BYTES) {
    return { ok: false, error: '这个文件超过 64 MB，多半不是手帐备份，先确认选对了文件。' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: '内容不是合法的 JSON。' };
  }
  if (!isObj(parsed)) return { ok: false, error: '备份内容应该是一个对象。' };
  const checked = validateBackupBody(parsed);
  if ('error' in checked) return { ok: false, error: checked.error };

  const photos: Record<string, string> = {};
  const warnings: string[] = [];
  if (isObj(parsed.photos)) {
    let badPhotos = 0;
    for (const [id, src] of Object.entries(parsed.photos)) {
      if (!isValidPhotoId(id) || typeof src !== 'string' || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(src)) {
        badPhotos += 1;
        continue;
      }
      photos[id] = src;
    }
    if (badPhotos > 0) warnings.push(`有 ${badPhotos} 张照片格式不对，已跳过。`);
  }
  const normalized = normalizeState(checked.body);
  warnings.push(...normalized.warnings);
  const rawLifeOs = isObj(parsed.lifeOs) ? parsed.lifeOs : isObj(checked.body.lifeOs) ? checked.body.lifeOs : null;
  const lifeOs = rawLifeOs ? importLifeOs(rawLifeOs) : undefined;
  return {
    ok: true,
    state: normalized.state,
    ...(lifeOs ? { lifeOs } : {}),
    warnings,
    photos,
    overview: countOverview(normalized.state, Object.keys(photos).length),
  };
}
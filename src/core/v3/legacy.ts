// 3.0 首次启动的旧数据隔离：先把旧版业务数据完整备份并校验，再清理；失败时绝不删除旧数据。
import type { LegacyResetReport } from './types';
import type { LifestyleDB } from './db';
import { checksumText } from '../checksum';

export const LEGACY_BACKUP_META_KEY = 'legacyBackup';
export const LEGACY_RESET_META_KEY = 'legacyReset';

/** 保留：主题、安装提示、分包恢复等应用设置 / 运行环境键；旧线稿启动配置 lc_boot_cfg_v1 已废弃，按旧业务键归档后清理。 */
const PRESERVED_KEYS = new Set([
  'lc_theme_v1',
  'lc_theme_preset_v1',
  'lc_install_asked_v1',
  'lc_chunk_reload_v1',
]);

export function isLegacyBusinessKey(key: string): boolean {
  if (!key.startsWith('lc_')) return false;
  if (PRESERVED_KEYS.has(key)) return false;
  return true;
}

export interface LegacyPhotoEntry {
  key: string;
  value: unknown;
}

export interface LegacyEnvelope {
  kind: 'life-handbook-legacy-backup';
  schemaVersion: 1;
  exportedAt: string;
  note: string;
  localStorage: Record<string, string>;
  legacyPhotoDb: { name: 'lc-photos'; store: 'photos'; entries: LegacyPhotoEntry[] };
  nativeFiles: Record<string, string>;
}

export interface StoredLegacyBackup {
  savedAt: string;
  checksum: string;
  envelope: string;
}

export interface LegacyResetDeps {
  db: LifestyleDB;
  storage: Pick<Storage, 'length' | 'key' | 'getItem' | 'removeItem'> | null;
  readLegacyPhotos?: () => Promise<LegacyPhotoEntry[]>;
  cleanupLegacyPhotos?: () => Promise<void>;
  readNativeFiles?: () => Promise<Record<string, string>>;
  cleanupNativeFiles?: () => Promise<void>;
  clock?: () => Date;
}

export interface LegacyResetResult {
  ok: boolean;
  report: LegacyResetReport;
  error?: string;
}

function collectLegacyLocalStorage(storage: LegacyResetDeps['storage']): Record<string, string> {
  const out: Record<string, string> = {};
  if (!storage) return out;
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key && isLegacyBusinessKey(key)) keys.push(key);
  }
  keys.sort();
  for (const key of keys) {
    const value = storage.getItem(key);
    if (value !== null) out[key] = value;
  }
  return out;
}

/** 解析并确认备份内容完整，不依赖原对象引用。 */
export function verifyLegacyEnvelope(envelope: LegacyEnvelope): boolean {
  if (envelope.kind !== 'life-handbook-legacy-backup' || envelope.schemaVersion !== 1) return false;
  if (typeof envelope.exportedAt !== 'string') return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(JSON.stringify(envelope));
  } catch {
    return false;
  }
  if (typeof parsed !== 'object' || parsed === null) return false;
  const e = parsed as LegacyEnvelope;
  const lsKeys = Object.keys(e.localStorage ?? {});
  if (lsKeys.some((k) => typeof e.localStorage[k] !== 'string')) return false;
  if (!Array.isArray(e.legacyPhotoDb?.entries)) return false;
  if (!e.nativeFiles || typeof e.nativeFiles !== 'object') return false;
  // 逐条确认旧照片数据可读（至少是字符串或可序列化值）。
  for (const entry of e.legacyPhotoDb.entries) {
    if (!entry || typeof entry.key !== 'string') return false;
    if (entry.value !== null && entry.value !== undefined && typeof entry.value !== 'string') return false;
  }
  return true;
}

export function makeLegacyReport(
  now: Date,
  partial: Omit<LegacyResetReport, 'at'>,
): LegacyResetReport {
  return { at: now.toISOString(), ...partial };
}

/** 执行旧数据备份 → 回读校验 → 清理；任一步失败都不清理旧数据。 */
export async function runLegacyReset(deps: LegacyResetDeps): Promise<LegacyResetResult> {
  const now = deps.clock?.() ?? new Date();
  const storage = deps.storage;
  try {
    const localStorage = collectLegacyLocalStorage(storage);
    const photos = deps.readLegacyPhotos ? await deps.readLegacyPhotos() : [];
    const nativeFiles = deps.readNativeFiles ? await deps.readNativeFiles() : {};
    const lsCount = Object.keys(localStorage).length;
    const photoCount = photos.length;
    const nativeCount = Object.keys(nativeFiles).length;
    const hadLegacy = lsCount + photoCount + nativeCount > 0;

    if (!hadLegacy) {
      const report = makeLegacyReport(now, {
        hadLegacy: false,
        backedUpKeys: 0,
        backedUpPhotos: 0,
        backedUpNativeFiles: 0,
        backupChecksum: '',
        cleanupDone: false,
        message: '未检测到旧版业务数据；3.0 从空白个人空间开始。',
      });
      await deps.db.put('meta', { key: LEGACY_RESET_META_KEY, value: report });
      return { ok: true, report };
    }

    const envelope: LegacyEnvelope = {
      kind: 'life-handbook-legacy-backup',
      schemaVersion: 1,
      exportedAt: now.toISOString(),
      note: 'Life Handbook 0.16.x 旧版业务数据独立归档，仅用于历史留档，不接入 3.0 新产品。',
      localStorage,
      legacyPhotoDb: { name: 'lc-photos', store: 'photos', entries: photos },
      nativeFiles,
    };
    if (!verifyLegacyEnvelope(envelope)) {
      throw new Error('旧数据备份校验失败，已停止清理');
    }
    const serialized = JSON.stringify(envelope);
    // 序列化后再解析一次，确认内容完整、可恢复。
    const reparsed = JSON.parse(serialized) as LegacyEnvelope;
    if (!verifyLegacyEnvelope(reparsed)) throw new Error('旧数据备份回读失败，已停止清理');
    if (
      Object.keys(reparsed.localStorage).length !== lsCount ||
      reparsed.legacyPhotoDb.entries.length !== photoCount ||
      Object.keys(reparsed.nativeFiles).length !== nativeCount
    ) {
      throw new Error('旧数据备份条目数量不一致，已停止清理');
    }
    const checksum = checksumText(serialized);
    const stored: StoredLegacyBackup = {
      savedAt: now.toISOString(),
      checksum,
      envelope: serialized,
    };
    await deps.db.put('meta', { key: LEGACY_BACKUP_META_KEY, value: stored });
    // 回读确认归档已经写入独立存储。
    const readBack = await deps.db.get<{ key: string; value: StoredLegacyBackup }>('meta', LEGACY_BACKUP_META_KEY);
    if (!readBack || readBack.value.checksum !== checksum || readBack.value.envelope !== serialized) {
      throw new Error('旧数据备份写入后回读不一致，已停止清理');
    }

    // 归档确认无误后才清理旧版业务数据。
    const cleanupWarnings: string[] = [];
    if (storage) {
      for (const key of Object.keys(localStorage)) {
        try {
          storage.removeItem(key);
        } catch {
          cleanupWarnings.push(`旧键 ${key} 没清掉`);
        }
      }
    }
    if (photoCount > 0 && deps.cleanupLegacyPhotos) {
      try {
        await deps.cleanupLegacyPhotos();
      } catch {
        cleanupWarnings.push('旧照片库没清掉');
      }
    }
    if (nativeCount > 0 && deps.cleanupNativeFiles) {
      try {
        await deps.cleanupNativeFiles();
      } catch {
        cleanupWarnings.push('旧本机镜像文件没清掉');
      }
    }
    const cleanupDone = cleanupWarnings.length === 0;
    const report = makeLegacyReport(now, {
      hadLegacy: true,
      backedUpKeys: lsCount,
      backedUpPhotos: photoCount,
      backedUpNativeFiles: nativeCount,
      backupChecksum: checksum,
      cleanupDone,
      message: cleanupDone
        ? `已备份并清理旧版数据：${lsCount} 个本地键、${photoCount} 张旧照片${nativeCount ? `、${nativeCount} 个旧镜像文件` : ''}；3.0 从空白空间开始。`
        : `旧数据已完整备份，但部分旧数据未清理：${cleanupWarnings.join('、')}。`,
    });
    await deps.db.put('meta', { key: LEGACY_RESET_META_KEY, value: report });
    return { ok: true, report };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const report = makeLegacyReport(now, {
      hadLegacy: true,
      backedUpKeys: 0,
      backedUpPhotos: 0,
      backedUpNativeFiles: 0,
      backupChecksum: '',
      cleanupDone: false,
      message: `旧数据备份未完成，已保留原数据不动：${message}`,
    });
    try {
      await deps.db.put('meta', { key: LEGACY_RESET_META_KEY, value: report });
    } catch {
      // 连报告都写不下时也不影响旧数据保留。
    }
    return { ok: false, report, error: message };
  }
}

/** 读取已归档的旧版数据备份文本（供「我的」页下载）。 */
export async function loadStoredLegacyBackup(db: LifestyleDB): Promise<StoredLegacyBackup | null> {
  const record = await db.get<{ key: string; value: StoredLegacyBackup }>('meta', LEGACY_BACKUP_META_KEY);
  return record?.value ?? null;
}

/** 浏览器里读取旧版 IndexedDB `lc-photos` 中的照片。 */
export async function readLegacyPhotosFromBrowser(): Promise<LegacyPhotoEntry[]> {
  if (typeof indexedDB === 'undefined') return [];
  if (typeof indexedDB.databases === 'function') {
    const list = await indexedDB.databases();
    if (!list.some((d) => d.name === 'lc-photos')) return [];
  }
  return new Promise((resolve, reject) => {
    let created = false;
    const req = indexedDB.open('lc-photos');
    req.onupgradeneeded = () => {
      created = true;
    };
    req.onerror = () => reject(req.error ?? new Error('读取旧版照片库失败'));
    req.onsuccess = () => {
      const db = req.result;
      if (created || !db.objectStoreNames.contains('photos')) {
        db.close();
        if (created) indexedDB.deleteDatabase('lc-photos');
        resolve([]);
        return;
      }
      const tx = db.transaction('photos', 'readonly');
      const store = tx.objectStore('photos');
      const keysReq = store.getAllKeys();
      const valsReq = store.getAll();
      tx.oncomplete = () => {
        db.close();
        const entries: LegacyPhotoEntry[] = [];
        for (let i = 0; i < keysReq.result.length; i += 1) {
          entries.push({ key: String(keysReq.result[i]), value: valsReq.result[i] });
        }
        resolve(entries);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('读取旧版照片库失败'));
      };
    };
  });
}

export async function cleanupLegacyPhotosInBrowser(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('lc-photos');
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}
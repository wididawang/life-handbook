import { describe, expect, it } from 'vitest';
import { MemoryLifestyleDB } from './db';
import {
  LEGACY_BACKUP_META_KEY,
  LEGACY_RESET_META_KEY,
  loadStoredLegacyBackup,
  runLegacyReset,
  type LegacyEnvelope,
  type LegacyPhotoEntry,
} from './legacy';
import type { LegacyResetReport } from './types';

class FakeStorage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('3.0 旧版数据归档与清理', () => {
  it('先完整备份并回读校验旧数据，再清理旧业务键与旧线稿启动配置，保留主题', async () => {
    const storage = new FakeStorage();
    storage.setItem('lc_life_v1', '{"days":{"2026-12-01":{}}}');
    storage.setItem('lc_lifeos_v1', '{"tasks":[],"habits":[]}');
    storage.setItem('lc_theme_v1', 'dark');
    storage.setItem('lc_theme_preset_v1', 'nebula');
    storage.setItem('lc_boot_cfg_v1', '{"title":"生活手帐"}');
    storage.setItem('lc_install_asked_v1', '123');
    storage.setItem('unrelated_key', 'keep-me');
    const photos: LegacyPhotoEntry[] = [
      { key: 'p1', value: 'data:image/png;base64,AAAA' },
      { key: 'p2', value: 'data:image/png;base64,BBBB' },
    ];
    let photosCleaned = false;
    let nativeCleaned = false;
    const db = new MemoryLifestyleDB();
    const result = await runLegacyReset({
      db,
      storage,
      clock: () => new Date('2026-12-24T15:00:00.000Z'),
      readLegacyPhotos: async () => photos,
      cleanupLegacyPhotos: async () => {
        photosCleaned = true;
      },
      readNativeFiles: async () => ({ 'life-handbook.json': '{"days":{}}' }),
      cleanupNativeFiles: async () => {
        nativeCleaned = true;
      },
    });
    expect(result.ok).toBe(true);
    expect(result.report).toMatchObject({
      hadLegacy: true,
      backedUpKeys: 3,
      backedUpPhotos: 2,
      backedUpNativeFiles: 1,
      cleanupDone: true,
    });
    expect(result.report.backupChecksum).toMatch(/^[0-9a-f]{8}$/);
    expect(photosCleaned).toBe(true);
    expect(nativeCleaned).toBe(true);

    // 旧业务键清掉，应用设置和无关键保留。
    expect(storage.getItem('lc_life_v1')).toBeNull();
    expect(storage.getItem('lc_lifeos_v1')).toBeNull();
    expect(storage.getItem('lc_theme_v1')).toBe('dark');
    expect(storage.getItem('lc_theme_preset_v1')).toBe('nebula');
    expect(storage.getItem('lc_boot_cfg_v1')).toBeNull();
    expect(storage.getItem('lc_install_asked_v1')).toBe('123');
    expect(storage.getItem('unrelated_key')).toBe('keep-me');

    // 独立归档可回读，内容完整且带来源信息。
    const stored = await loadStoredLegacyBackup(db);
    expect(stored).not.toBeNull();
    expect(stored?.checksum).toBe(result.report.backupChecksum);
    const envelope = JSON.parse(stored!.envelope) as LegacyEnvelope;
    expect(envelope.kind).toBe('life-handbook-legacy-backup');
    expect(envelope.localStorage.lc_life_v1).toBe('{"days":{"2026-12-01":{}}}');
    expect(envelope.localStorage.lc_lifeos_v1).toBe('{"tasks":[],"habits":[]}');
    expect(envelope.localStorage.lc_boot_cfg_v1).toBe('{"title":"生活手帐"}');
    expect(envelope.legacyPhotoDb.entries).toHaveLength(2);
    expect(envelope.nativeFiles['life-handbook.json']).toBe('{"days":{}}');

    const reportRow = await db.get<{ key: string; value: LegacyResetReport }>('meta', LEGACY_RESET_META_KEY);
    expect(reportRow?.value.cleanupDone).toBe(true);
  });

  it('备份写入失败时不清理任何旧数据', async () => {
    const storage = new FakeStorage();
    storage.setItem('lc_life_v1', '{"old":true}');
    let photosCleaned = false;
    class FailingBackupDB extends MemoryLifestyleDB {
      override async put<T>(store: 'meta' | Parameters<MemoryLifestyleDB['put']>[0], value: T): Promise<void> {
        if (store === 'meta' && (value as { key?: string }).key === LEGACY_BACKUP_META_KEY) {
          throw new Error('存储空间不足');
        }
        return super.put(store, value);
      }
    }
    const db = new FailingBackupDB();
    const result = await runLegacyReset({
      db,
      storage,
      readLegacyPhotos: async () => [],
      cleanupLegacyPhotos: async () => {
        photosCleaned = true;
      },
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('存储空间不足');
    expect(result.report.cleanupDone).toBe(false);
    expect(result.report.message).toContain('保留原数据不动');
    expect(storage.getItem('lc_life_v1')).toBe('{"old":true}');
    expect(photosCleaned).toBe(false);
    expect(await db.get('meta', LEGACY_BACKUP_META_KEY)).toBeUndefined();
  });

  it('备份数据校验失败时停止清理，旧数据原样保留', async () => {
    const storage = new FakeStorage();
    storage.setItem('lc_lifeos_v1', '{"old":true}');
    let cleaned = false;
    const db = new MemoryLifestyleDB();
    const result = await runLegacyReset({
      db,
      storage,
      readLegacyPhotos: async () => [{ key: 'bad-photo', value: { nested: 'not-a-data-url' } }],
      cleanupLegacyPhotos: async () => {
        cleaned = true;
      },
    });
    expect(result.ok).toBe(false);
    expect(result.report.cleanupDone).toBe(false);
    expect(storage.getItem('lc_lifeos_v1')).toBe('{"old":true}');
    expect(cleaned).toBe(false);
    expect(await loadStoredLegacyBackup(db)).toBeNull();
  });

  it('没有旧数据时不创建备份、不清理，只记录报告', async () => {
    const storage = new FakeStorage();
    storage.setItem('lc_theme_v1', 'light');
    const db = new MemoryLifestyleDB();
    const result = await runLegacyReset({ db, storage });
    expect(result.ok).toBe(true);
    expect(result.report.hadLegacy).toBe(false);
    expect(result.report.backupChecksum).toBe('');
    expect(result.report.message).toContain('未检测到旧版业务数据');
    expect(storage.getItem('lc_theme_v1')).toBe('light');
    expect(await loadStoredLegacyBackup(db)).toBeNull();
    const report = await db.get<{ key: string; value: LegacyResetReport }>('meta', LEGACY_RESET_META_KEY);
    expect(report?.value.hadLegacy).toBe(false);
  });
});
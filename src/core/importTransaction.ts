// 备份导入事务：预校验已在 importBackup 完成；这里负责写照片 → 写状态 → 回读校验 → 失败全部回滚。
import { loadLifeOs, type LifeOs } from './lifeos';
import type { Preferences } from './preferences';
import { parseStateText, normalizeState } from './schema';
import { precheckMainStateCapacity, type PersistenceResult, type ImportResult } from './storage';
import type { LifeState } from './types';

export interface ImportTransactionDeps {
  /** 导入前的数据，失败时写回。 */
  beforeState: LifeState;
  saveState: (state: LifeState) => PersistenceResult;
  readPersistedState: () => string | null;
  readPhoto: (id: string) => Promise<string | null>;
  savePhoto: (id: string, dataUrl: string) => Promise<void>;
  removePhotoFile: (id: string) => Promise<void>;
  /** 不传则不处理生活 OS 数据（兼容旧调用）。 */
  saveLifeOs?: (os: LifeOs) => boolean;
  readLifeOs?: () => LifeOs;
  /** 不传则不恢复设置；设置写失败只给提示，不回滚主数据。 */
  applyPreferences?: (prefs: Partial<Preferences>) => string[];
}

export type ImportCommitResult =
  | { ok: true; warnings: string[] }
  | { ok: false; error: string };

async function restorePhotos(
  deps: ImportTransactionDeps,
  previous: Map<string, string | null>,
): Promise<void> {
  for (const [id, src] of previous) {
    try {
      if (src) await deps.savePhoto(id, src);
      else if (!src) await deps.removePhotoFile(id);
    } catch {
      // 回滚照片再失败也只能尽力，至少状态会回滚。
    }
  }
}

export async function commitImport(
  result: Extract<ImportResult, { ok: true }>,
  deps: ImportTransactionDeps,
): Promise<ImportCommitResult> {
  // 1. 预校验：状态能规范化、主状态体积本地放得下，否则不动任何东西。
  try {
    normalizeState(result.state);
  } catch {
    return { ok: false, error: '备份状态校验没通过，未写入。' };
  }
  const capacityError = precheckMainStateCapacity(result.state);
  if (capacityError) return { ok: false, error: capacityError };

  const previousPhotos = new Map<string, string | null>();
  const written: string[] = [];

  // 2. 先给即将覆盖的照片留底，再写附件。
  try {
    for (const id of Object.keys(result.photos)) {
      previousPhotos.set(id, await deps.readPhoto(id));
    }
    for (const [id, src] of Object.entries(result.photos)) {
      await deps.savePhoto(id, src);
      written.push(id);
    }
  } catch {
    await restorePhotos(deps, previousPhotos);
    return { ok: false, error: '照片写入失败，已回滚，没有改动当前记录。' };
  }

  // 3. 写主状态；localStorage 没写成也回滚。
  let saved: PersistenceResult;
  try {
    saved = deps.saveState(result.state);
  } catch {
    await restorePhotos(deps, previousPhotos);
    return { ok: false, error: '状态保存失败，已回滚。' };
  }
  if (saved.local !== 'saved') {
    await restorePhotos(deps, previousPhotos);
    return {
      ok: false,
      error:
        saved.local === 'unavailable'
          ? '浏览器不允许使用本地存储，导入已回滚。'
          : '写入本地存储失败（多半是空间不够），导入已回滚，当前记录没有改动。',
    };
  }

  // 4. 回读校验：确认落盘内容确实能解析、且和导入结果一致。
  try {
    const persisted = deps.readPersistedState();
    const parsed = persisted ? parseStateText(persisted) : null;
    if (!parsed?.ok) throw new Error('回读失败');
    const expected = JSON.stringify(normalizeState(result.state).state);
    const actual = JSON.stringify(parsed.state);
    if (expected !== actual) throw new Error('回读不一致');
  } catch {
    try {
      deps.saveState(deps.beforeState);
    } catch {
      // 尽力回滚状态。
    }
    await restorePhotos(deps, previousPhotos);
    return { ok: false, error: '写入后校验没通过，已回滚到导入前。' };
  }

  // 5. 生活 OS 独立存储：备份里有就一起替换，失败则连主状态一起回滚。
  if (result.lifeOs && deps.saveLifeOs) {
    const prevOs = deps.readLifeOs ? deps.readLifeOs() : loadLifeOs();
    let ok = false;
    try {
      ok = deps.saveLifeOs(result.lifeOs);
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        deps.saveState(deps.beforeState);
        deps.saveLifeOs(prevOs);
      } catch {
        // 尽力回滚。
      }
      await restorePhotos(deps, previousPhotos);
      return { ok: false, error: '扩展模块数据没写进去，已回滚。' };
    }
  }

  const warnings = [...result.warnings];
  if (result.preferences && deps.applyPreferences) {
    try {
      warnings.push(...deps.applyPreferences(result.preferences));
    } catch {
      warnings.push('主题或提醒设置没恢复。');
    }
  }
  if (written.length < Object.keys(result.photos).length) warnings.push('部分照片没有写进去。');
  return { ok: true, warnings };
}
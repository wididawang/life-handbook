// 双副本判定，纯函数，方便单测。
import { checksumText } from './checksum';
import { parseStateText } from './schema';
import type { LifeState } from './types';

export type RestoreStatus = 'restored' | 'empty' | 'failed';

export interface StateMeta {
  version: number;
  revision: number;
  savedAt: number;
  checksum: string;
}

export interface RestoreDecision {
  status: RestoreStatus;
  /** 最终采用哪份数据。 */
  use: 'local' | 'disk' | 'none';
  state?: LifeState;
  warnings: string[];
  /** 需要写回 localStorage 的内容（local 缺失/损坏、用磁盘恢复时）。 */
  writeLocal?: string;
  /** 需要补写磁盘镜像的内容（local 正常、磁盘缺失/损坏时）。 */
  mirrorLocal?: string;
  /** 损坏原数据的快照，给诊断和人工恢复用。 */
  snapshotLocal?: string;
  snapshotDisk?: string;
  error?: string;
}

const hasText = (raw: string | null | undefined): raw is string =>
  typeof raw === 'string' && raw.trim().length > 0;

/**
 * 两边都有效时，优先采用和上次保存校验值一致的那份；没有元数据或都对不上时
 * 才退回「以浏览器为准」的老规则。任一边有效就用那一边；两边都坏才报错，不覆盖任何一边。
 */
export function decideRestore(
  localRaw: string | null | undefined,
  diskRaw: string | null | undefined,
  meta?: StateMeta | null,
): RestoreDecision {
  const localText = hasText(localRaw) ? localRaw : null;
  const diskText = hasText(diskRaw) ? diskRaw : null;
  const local = localText ? parseStateText(localText) : null;
  const disk = diskText ? parseStateText(diskText) : null;
  const warnings: string[] = [];

  if (local?.ok && disk?.ok) {
    warnings.push(...local.warnings);
    const canonical = JSON.stringify(local.state);
    const localMatches = Boolean(meta && localText && checksumText(localText) === meta.checksum);
    const diskMatches = Boolean(meta && diskText && checksumText(diskText) === meta.checksum);
    if (diskMatches && !localMatches) {
      warnings.push('浏览器里的副本比上次保存的旧，已用本机磁盘上的记录恢复。');
      return {
        status: 'restored',
        use: 'disk',
        state: disk.state,
        warnings,
        writeLocal: JSON.stringify(disk.state),
        snapshotLocal: localText ?? undefined,
      };
    }
    if (localMatches && !diskMatches) {
      warnings.push('本机磁盘上的副本和上次保存的不一致，已用浏览器里的记录补齐。');
    }
    return {
      status: 'restored',
      use: 'local',
      state: local.state,
      warnings,
      mirrorLocal: canonical,
    };
  }

  if (local?.ok) {
    warnings.push(...local.warnings);
    const canonical = JSON.stringify(local.state);
    return {
      status: 'restored',
      use: 'local',
      state: local.state,
      warnings,
      mirrorLocal: canonical,
      ...(diskText ? { snapshotDisk: diskText } : {}),
    };
  }

  if (disk?.ok) {
    warnings.push(...disk.warnings);
    const canonical = JSON.stringify(disk.state);
    warnings.push('浏览器里的数据不完整，已用本机磁盘上的记录恢复。');
    return {
      status: 'restored',
      use: 'disk',
      state: disk.state,
      warnings,
      writeLocal: canonical,
      ...(localText ? { snapshotLocal: localText } : {}),
    };
  }

  if (!localText && !diskText) {
    return { status: 'empty', use: 'none', warnings };
  }

  return {
    status: 'failed',
    use: 'none',
    warnings,
    error: '本机和浏览器里的数据都读不出来，已停止启动以免覆盖原记录。',
    ...(localText ? { snapshotLocal: localText } : {}),
    ...(diskText ? { snapshotDisk: diskText } : {}),
  };
}

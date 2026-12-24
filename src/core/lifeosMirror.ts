// 生活 OS 数据在原生壳里的磁盘镜像与恢复判定；纯函数，方便单测。
import { normalizeLifeOs, type LifeOs } from './lifeos';

export interface OsMirror {
  lifeOs: LifeOs;
  savedAt: number;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const OS_KEYS = [
  'version',
  'modules',
  'layout',
  'tasks',
  'events',
  'goals',
  'projects',
  'habits',
  'logs',
  'reviews',
  'templates',
  'focus',
  'focusSessions',
  'favNotes',
] as const;

function looksLikeOs(v: Record<string, unknown>): boolean {
  return OS_KEYS.some((key) => key in v);
}

export function packOsMirror(os: LifeOs, savedAt: number = Date.now()): string {
  const mirror: OsMirror = { lifeOs: normalizeLifeOs(os), savedAt };
  return JSON.stringify(mirror);
}

/** 解析镜像文本；坏数据返回 null，不抛错。兼容旧版直接存的裸 LifeOs 对象。 */
export function unpackOsMirror(text: string | null | undefined): OsMirror | null {
  if (typeof text !== 'string' || text.trim().length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(parsed)) return null;

  if ('lifeOs' in parsed) {
    if (!isObj(parsed.lifeOs)) return null;
    const savedAt =
      typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0;
    return { lifeOs: normalizeLifeOs(parsed.lifeOs), savedAt };
  }

  // 旧版/localStorage 里的裸对象：至少得有一部分 LifeOs 字段，避免把任意 JSON 当空手帐。
  if (!looksLikeOs(parsed)) return null;
  return { lifeOs: normalizeLifeOs(parsed), savedAt: 0 };
}

export type OsRestoreStatus = 'restored' | 'empty' | 'failed';

export interface OsRestoreDecision {
  status: OsRestoreStatus;
  use: 'local' | 'disk' | 'none';
  os?: LifeOs;
  warnings: string[];
  /** 需要写回 localStorage 的裸 LifeOs JSON。 */
  writeLocal?: string;
  /** 本地有效而磁盘缺失或损坏时，需要补写磁盘镜像。 */
  mirrorLocal?: boolean;
  /** 损坏数据留底，不参与覆盖。 */
  snapshotLocal?: string;
  snapshotDisk?: string;
  error?: string;
}

type ParsedRaw = { raw: string; os: LifeOs } | { raw: string; corrupt: true };
type ParsedDisk = { os: LifeOs } | { raw: string; corrupt: true };

function parseRaw(text: string | null | undefined): ParsedRaw | null {
  if (typeof text !== 'string' || text.trim().length === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { raw: text, corrupt: true };
  }
  if (!isObj(parsed) || !looksLikeOs(parsed)) return { raw: text, corrupt: true };
  return { raw: text, os: normalizeLifeOs(parsed) };
}

function parseDisk(text: string | null | undefined): ParsedDisk | null {
  if (typeof text !== 'string' || text.trim().length === 0) return null;
  const mirror = unpackOsMirror(text);
  return mirror ? { os: mirror.lifeOs } : { raw: text, corrupt: true };
}

/**
 * 本地是裸 LifeOs，磁盘是 { lifeOs, savedAt } 镜像；两边都能读时优先本地。
 * 本地坏、磁盘好时用磁盘；两边都坏时失败并保留快照，不静默清空。
 */
export function decideOsRestore(
  localRaw: string | null | undefined,
  diskRaw: string | null | undefined,
): OsRestoreDecision {
  const local = parseRaw(localRaw);
  const disk = parseDisk(diskRaw);

  if (local && 'os' in local && disk && 'os' in disk) {
    return {
      status: 'restored',
      use: 'local',
      os: local.os,
      warnings: [],
    };
  }

  if (local && 'os' in local) {
    const warnings: string[] = [];
    if (disk) warnings.push('本机生活模块的磁盘镜像损坏了，已先用浏览器里的记录并补写镜像。');
    return {
      status: 'restored',
      use: 'local',
      os: local.os,
      warnings,
      mirrorLocal: true,
      ...(disk && 'corrupt' in disk ? { snapshotDisk: disk.raw } : {}),
    };
  }

  if (disk && 'os' in disk) {
    const warnings = ['浏览器里的生活模块数据不完整，已用本机磁盘镜像恢复。'];
    return {
      status: 'restored',
      use: 'disk',
      os: disk.os,
      warnings,
      writeLocal: JSON.stringify(disk.os),
      ...(local && 'raw' in local && 'corrupt' in local ? { snapshotLocal: local.raw } : {}),
    };
  }

  if (!local && !disk) {
    return { status: 'empty', use: 'none', warnings: [] };
  }

  return {
    status: 'failed',
    use: 'none',
    warnings: [],
    error: '本机和浏览器里的生活模块数据都读不出来，已停止启动以免覆盖原记录；可以导入备份恢复。',
    ...(local && 'corrupt' in local ? { snapshotLocal: local.raw } : {}),
    ...(disk && 'corrupt' in disk ? { snapshotDisk: disk.raw } : {}),
  };
}

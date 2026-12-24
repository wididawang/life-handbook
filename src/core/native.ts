/**
 * 原生壳（Android / iOS）适配。
 *
 * 浏览器里 localStorage 是主存储；装进 App 之后它可能被系统清掉，
 * 所以每次保存再往 App 私有目录写一份 JSON 镜像，启动时两边互相校验、坏的一边用另一边补。
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { logDiag } from './diag';
import {
  decideOsRestore,
  packOsMirror,
  unpackOsMirror,
  type OsRestoreDecision,
} from './lifeosMirror';
import { LIFEOS_KEY, replaceLifeOs } from './lifeos';
import { decideRestore, type RestoreDecision, type StateMeta } from './restore';
import { STORAGE_KEYS } from './types';

/** 磁盘读取失败时区分「文件不存在」和「读不了」：后者不能当没有文件处理。 */
export function classifyDiskReadError(error: unknown): 'missing' | 'read-error' {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (/not\s*exist|no such file|ENOENT|不存在/i.test(text)) return 'missing';
  return 'read-error';
}

function readMeta(): StateMeta | null {
  try {
    const raw = localStorageOrNull()?.getItem('lc_life_meta_v1');
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<StateMeta>;
    if (
      typeof v.version === 'number' &&
      typeof v.revision === 'number' &&
      typeof v.savedAt === 'number' &&
      typeof v.checksum === 'string'
    ) {
      return { version: v.version, revision: v.revision, savedAt: v.savedAt, checksum: v.checksum };
    }
  } catch {
    // 元数据坏了就退回老规则。
  }
  return null;
}

function localStorageOrNull(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export const IS_NATIVE: boolean = Capacitor.isNativePlatform();

export const KNOWLEDGE_URL = IS_NATIVE
  ? 'https://wididawang.github.io/life-handbook/plan-kb.json'
  : './plan-kb.json';

export const HEALTH_KB_URL = IS_NATIVE
  ? 'https://wididawang.github.io/life-handbook/health-kb.json'
  : './health-kb.json';

/** 放在 App 私有数据目录：卸载即清，不需要申请任何存储权限。 */
const FILE_NAME = 'life-handbook.json';
const OS_FILE_NAME = 'life-handbook-os.json';
const DIR = Directory.Data;
const SNAPSHOT_KEY = 'lc_corrupt_snapshot_v1';
const OS_SNAPSHOT_KEY = 'lc_corrupt_snapshot_os_v1';

const THEME_COLOR = {
  light: '#F3F7FC',
  dark: '#08111F',
  nebula: '#0D0B1A',
  daylight: '#F7F4EE',
} as const;

interface ChromeBridge {
  setBackground(options: { color: string }): Promise<void>;
}
const Chrome = registerPlugin<ChromeBridge>('Chrome');

/** 连打文字时不必每 300ms 都写一次文件，攒一下。 */
const MIRROR_DELAY = 800;
/** 写失败后的自动重试间隔；次数有上限，不会一直转。 */
const RETRY_DELAYS = [2000, 8000, 20000];
const MAX_AUTO_RETRIES = RETRY_DELAYS.length;

let timer: number | undefined;
let retryTimer: number | undefined;
/** 最近一次待写的内容；写盘期间来的新内容只覆盖它，不会被丢掉。 */
let pending: string | null = null;
let writing = false;
let active: Promise<void> | null = null;
let lastError = '';
let retryCount = 0;
let forceBackup = false;
let restoredFallback: string | null = null;
let bootWarnings: string[] = [];

/** 生活模块独立镜像队列：不改主状态写入链路，失败只重试自己的文件。 */
let osTimer: number | undefined;
let osRetryTimer: number | undefined;
let osPending: string | null = null;
let osActive: Promise<void> | null = null;
let osLastError = '';
let osRetryCount = 0;

export interface MirrorStatus {
  pending: boolean;
  writing: boolean;
  error: string;
}

const listeners = new Set<(status: MirrorStatus) => void>();

export function mirrorStatus(): MirrorStatus {
  return { pending: pending !== null, writing, error: lastError };
}

export function subscribeMirror(listener: (status: MirrorStatus) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyMirror(): void {
  const status = mirrorStatus();
  for (const listener of listeners) {
    try {
      listener(status);
    } catch {
      // 订阅方出错不影响写盘。
    }
  }
}

/** 最近一次镜像写入失败的原因，空串表示正常。 */
export function mirrorError(): string {
  return lastError;
}

/** 启动恢复时留下的提示，读完即清。 */
export function takeBootWarnings(): string[] {
  const copy = bootWarnings;
  bootWarnings = [];
  return copy;
}

/** 损坏数据的快照（localStorage 存不下时只保留在内存里）。 */
export function corruptSnapshot(): string {
  try {
    return localStorageOrNull()?.getItem(SNAPSHOT_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveSnapshot(snapshot: { at: string; local?: string; disk?: string }): void {
  const text = JSON.stringify(snapshot);
  logDiag(
    'error',
    '发现损坏数据，已留快照',
    `${snapshot.local?.length ?? 0}/${snapshot.disk?.length ?? 0} 字符`,
  );
  try {
    localStorageOrNull()?.setItem(SNAPSHOT_KEY, text);
  } catch {
    // 快照太大存不下就算了，至少诊断日志里有记录。
  }
}

function scheduleRetry(): void {
  if (!IS_NATIVE || retryCount >= MAX_AUTO_RETRIES) return;
  const delay = RETRY_DELAYS[Math.min(retryCount, RETRY_DELAYS.length - 1)];
  retryCount += 1;
  if (retryTimer !== undefined) window.clearTimeout(retryTimer);
  retryTimer = window.setTimeout(() => {
    retryTimer = undefined;
    if (pending !== null) void kick();
  }, delay);
}

/** 串行写盘：同一时间只有一个写入任务，写完如果还有更新的内容就再写一轮。 */
async function runLoop(): Promise<void> {
  writing = true;
  notifyMirror();
  try {
    while (pending !== null) {
      const json = pending;
      pending = null;
      try {
        await Filesystem.writeFile({
          path: FILE_NAME,
          directory: DIR,
          data: json,
          encoding: Encoding.UTF8,
        });
        lastError = '';
        retryCount = 0;
        const force = forceBackup;
        forceBackup = false;
        await backupOnce(json, force);
        notifyMirror();
      } catch (error) {
        // 写盘失败不打断操作；保留最新一份，稍后自动重试。
        pending = pending ?? json;
        lastError = String(error);
        logDiag('error', '镜像写入失败', lastError);
        scheduleRetry();
        break;
      }
    }
  } finally {
    writing = false;
    active = null;
    notifyMirror();
  }
}

function kick(): Promise<void> {
  if (!active) active = runLoop();
  return active;
}

export interface MirrorFlushResult {
  ok: boolean;
  error?: string;
}

/** 排队把这份数据镜像到磁盘；重复调用只保留最后一份。 */
export function mirrorState(json: string): void {
  if (!IS_NATIVE) return;
  pending = json;
  if (timer !== undefined) window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    timer = undefined;
    void kick();
  }, MIRROR_DELAY);
  notifyMirror();
}

/** 立刻写盘并等真正写完；有新内容会接着写，直到最新一份落盘或失败。 */
export async function flushMirror(): Promise<MirrorFlushResult> {
  if (!IS_NATIVE) return { ok: true };
  if (timer !== undefined) {
    window.clearTimeout(timer);
    timer = undefined;
  }
  if (retryTimer !== undefined) {
    window.clearTimeout(retryTimer);
    retryTimer = undefined;
  }
  if (pending === null && !active) {
    if (lastError) return { ok: false, error: lastError };
    return flushOsMirror();
  }
  retryCount = 0;
  forceBackup = true;
  while (pending !== null || active) {
    await kick();
    if (lastError) break;
  }
  if (lastError) return { ok: false, error: lastError };
  return flushOsMirror();
}

/** 用户点重试：清掉失败计数再写一遍。 */
export async function retryMirror(): Promise<MirrorFlushResult> {
  if (!IS_NATIVE) return { ok: true };
  retryCount = 0;
  lastError = pending === null && !active ? '' : lastError;
  return flushMirror();
}

function scheduleOsRetry(): void {
  if (!IS_NATIVE || osRetryCount >= MAX_AUTO_RETRIES) return;
  const delay = RETRY_DELAYS[Math.min(osRetryCount, RETRY_DELAYS.length - 1)];
  osRetryCount += 1;
  if (osRetryTimer !== undefined) window.clearTimeout(osRetryTimer);
  osRetryTimer = window.setTimeout(() => {
    osRetryTimer = undefined;
    if (osPending !== null) void kickOs();
  }, delay);
}

async function runOsLoop(): Promise<void> {
  try {
    while (osPending !== null) {
      const json = osPending;
      osPending = null;
      try {
        await Filesystem.writeFile({
          path: OS_FILE_NAME,
          directory: DIR,
          data: json,
          encoding: Encoding.UTF8,
        });
        osLastError = '';
        osRetryCount = 0;
        const stateRaw = localStorageOrNull()?.getItem(STORAGE_KEYS.life) ?? restoredFallback;
        if (stateRaw) await backupOnce(stateRaw, false);
      } catch (error) {
        osPending = osPending ?? json;
        osLastError = String(error);
        logDiag('error', '生活模块镜像写入失败', osLastError);
        scheduleOsRetry();
        break;
      }
    }
  } finally {
    osActive = null;
  }
}

function kickOs(): Promise<void> {
  if (!osActive) osActive = runOsLoop();
  return osActive;
}

/** 排队把生活模块镜像到独立文件；连续调用只保留最新一份。 */
export function mirrorOsState(json: string): void {
  if (!IS_NATIVE) return;
  osPending = json;
  if (osTimer !== undefined) window.clearTimeout(osTimer);
  osTimer = window.setTimeout(() => {
    osTimer = undefined;
    void kickOs();
  }, MIRROR_DELAY);
}

/** 把生活模块镜像也立刻写完；和主状态一起用于退出、更新前等待。 */
export async function flushOsMirror(): Promise<MirrorFlushResult> {
  if (!IS_NATIVE) return { ok: true };
  if (osTimer !== undefined) {
    window.clearTimeout(osTimer);
    osTimer = undefined;
  }
  if (osRetryTimer !== undefined) {
    window.clearTimeout(osRetryTimer);
    osRetryTimer = undefined;
  }
  if (osPending === null && !osActive) {
    return osLastError ? { ok: false, error: osLastError } : { ok: true };
  }
  osRetryCount = 0;
  while (osPending !== null || osActive) {
    await kickOs();
    if (osLastError) break;
  }
  return osLastError ? { ok: false, error: osLastError } : { ok: true };
}

/** 自动备份的目录与保留份数。 */
const BACKUP_DIR = 'backups';
const BACKUP_KEEP = 7;
/** 同一天里最多每 5 分钟刷新一次当天快照。 */
const BACKUP_INTERVAL = 5 * 60_000;
let backupDay = '';
let lastBackupAt = 0;
let backupBusy = false;

function dayStamp(date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

function currentOsRaw(): string | null {
  try {
    return localStorageOrNull()?.getItem(LIFEOS_KEY) ?? null;
  } catch {
    return null;
  }
}

/** 自动备份写成扁平 { ...LifeState, lifeOs }，现有 importBackup 能直接读，旧版忽略多余字段。 */
function composeBackupData(stateJson: string, osRaw: string | null): string {
  try {
    const state = JSON.parse(stateJson) as unknown;
    if (typeof state !== 'object' || state === null || Array.isArray(state)) return stateJson;
    const os = unpackOsMirror(osRaw)?.lifeOs;
    if (!os) return stateJson;
    return JSON.stringify({ ...(state as Record<string, unknown>), lifeOs: os });
  } catch {
    return stateJson;
  }
}

/**
 * 每天留一份带日期的备份，只保留最近 7 份。
 * 同一天可以更新，但不会每次输入都写；先写临时文件、读回校验，再替换正式文件。
 */
async function backupOnce(json: string, force = false): Promise<void> {
  if (!IS_NATIVE) return;
  const day = dayStamp();
  if (day === backupDay && !force && Date.now() - lastBackupAt < BACKUP_INTERVAL) return;
  if (day === backupDay && lastBackupAt > 0 && Date.now() - lastBackupAt < 60_000 && !force) return;
  if (backupBusy) return;
  backupBusy = true;
  const name = `life-handbook-${day}.json`;
  const tmp = `${name}.tmp`;
  const data = composeBackupData(json, currentOsRaw());
  try {
    await Filesystem.mkdir({ path: BACKUP_DIR, directory: DIR, recursive: true });
    await Filesystem.writeFile({
      path: `${BACKUP_DIR}/${tmp}`,
      directory: DIR,
      data,
      encoding: Encoding.UTF8,
    });
    const check = await Filesystem.readFile({
      path: `${BACKUP_DIR}/${tmp}`,
      directory: DIR,
      encoding: Encoding.UTF8,
    });
    if (typeof check.data !== 'string' || check.data !== data)
      throw new Error('自动备份校验不一致');
    await Filesystem.rename({
      from: `${BACKUP_DIR}/${tmp}`,
      to: `${BACKUP_DIR}/${name}`,
      directory: DIR,
      toDirectory: DIR,
    });
    backupDay = day;
    lastBackupAt = Date.now();

    const listing = await Filesystem.readdir({ path: BACKUP_DIR, directory: DIR });
    const names = listing.files
      .map((item) => item.name)
      .filter((n) => /^life-handbook-\d{8}\.json$/.test(n))
      .sort();
    for (const old of names.slice(0, Math.max(0, names.length - BACKUP_KEEP))) {
      await Filesystem.deleteFile({ path: `${BACKUP_DIR}/${old}`, directory: DIR }).catch(() => {});
    }
    logDiag('info', `自动备份 ${day}`);
  } catch (error) {
    // 失败不更新 backupDay，下次还会再试；旧备份保持原样。
    logDiag('warn', '自动备份失败', String(error));
  } finally {
    backupBusy = false;
  }
}

export interface BackupEntry {
  name: string;
  /** 20261208 这种八位日期，用来显示和排序。 */
  day: string;
}

export async function listBackups(): Promise<BackupEntry[]> {
  if (!IS_NATIVE) return [];
  try {
    const listing = await Filesystem.readdir({ path: BACKUP_DIR, directory: DIR });
    return listing.files
      .map((item) => item.name)
      .filter((name) => /^life-handbook-\d{8}\.json$/.test(name))
      .map((name) => ({ name, day: name.slice('life-handbook-'.length, -'.json'.length) }))
      .sort((a, b) => b.day.localeCompare(a.day));
  } catch {
    return [];
  }
}

export async function readBackup(name: string): Promise<string | null> {
  if (!IS_NATIVE) return null;
  if (!/^life-handbook-\d{8}\.json$/.test(name)) return null;
  try {
    const file = await Filesystem.readFile({
      path: `${BACKUP_DIR}/${name}`,
      directory: DIR,
      encoding: Encoding.UTF8,
    });
    return typeof file.data === 'string' && file.data.length > 1 ? file.data : null;
  } catch {
    return null;
  }
}

/** 启动时校验两边数据：坏的用好的补，都坏就停下并留快照，绝不静默覆盖。 */
export async function restoreFromDisk(): Promise<RestoreDecision> {
  if (!IS_NATIVE) return { status: 'empty', use: 'none', warnings: [] };

  let diskRaw: string | null = null;
  let diskReadError: 'missing' | 'read-error' = 'missing';
  try {
    const file = await Filesystem.readFile({
      path: FILE_NAME,
      directory: DIR,
      encoding: Encoding.UTF8,
    });
    if (typeof file.data === 'string' && file.data.trim().length > 0) {
      diskRaw = file.data;
      diskReadError = 'missing';
    }
  } catch (error) {
    diskRaw = null;
    diskReadError = classifyDiskReadError(error);
  }

  const store = localStorageOrNull();
  let localRaw: string | null;
  try {
    localRaw = store?.getItem(STORAGE_KEYS.life) ?? null;
  } catch {
    localRaw = null;
  }

  // 磁盘不是「没有文件」而是读不了：先看浏览器里有没有可用记录；
  // 有就用浏览器里的，但绝不能把空数据或旧数据写回磁盘盖掉它。
  if (diskReadError === 'read-error') {
    if (!localRaw) {
      const failed: RestoreDecision = {
        status: 'failed',
        use: 'none',
        warnings: [],
        error: '读不到本机文件，可能是存储权限或设备异常；浏览器里也没有可用记录，已停止启动。',
      };
      bootWarnings = [...failed.warnings];
      return failed;
    }
    const localOnly = decideRestore(localRaw, null, readMeta());
    if (localOnly.status === 'restored') {
      localOnly.mirrorLocal = undefined;
      localOnly.warnings.push('本机文件暂时读不到，先使用浏览器里的记录，没有覆盖磁盘副本。');
    }
    bootWarnings = [...localOnly.warnings];
    return localOnly;
  }

  const decision = decideRestore(localRaw, diskRaw, readMeta());
  bootWarnings = [...decision.warnings];

  if (decision.status === 'failed') {
    saveSnapshot({
      at: new Date().toISOString(),
      ...(decision.snapshotLocal ? { local: decision.snapshotLocal } : {}),
      ...(decision.snapshotDisk ? { disk: decision.snapshotDisk } : {}),
    });
    return decision;
  }

  if (decision.snapshotDisk) {
    saveSnapshot({ at: new Date().toISOString(), disk: decision.snapshotDisk });
  }

  if (decision.writeLocal) {
    restoredFallback = decision.writeLocal;
    try {
      store?.setItem(STORAGE_KEYS.life, decision.writeLocal);
    } catch {
      // 写不进 localStorage 也没关系，本次用内存里的恢复结果。
    }
  }
  if (decision.mirrorLocal) {
    mirrorState(decision.mirrorLocal);
  }
  return decision;
}

function saveOsSnapshot(snapshot: { at: string; local?: string; disk?: string }): void {
  logDiag(
    'warn',
    '生活模块发现损坏数据，已留快照',
    `${snapshot.local?.length ?? 0}/${snapshot.disk?.length ?? 0} 字符`,
  );
  try {
    localStorageOrNull()?.setItem(OS_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // 快照存不下也保留原数据，不覆盖。
  }
}

/** 启动时核对本地生活模块与独立磁盘镜像；本地好优先本地，坏的一边用另一边补。 */
export async function restoreOsFromDisk(): Promise<OsRestoreDecision> {
  if (!IS_NATIVE) return { status: 'empty', use: 'none', warnings: [] };

  let diskRaw: string | null = null;
  let diskReadError: 'missing' | 'read-error' = 'missing';
  try {
    const file = await Filesystem.readFile({
      path: OS_FILE_NAME,
      directory: DIR,
      encoding: Encoding.UTF8,
    });
    if (typeof file.data === 'string' && file.data.trim().length > 0) diskRaw = file.data;
  } catch (error) {
    diskReadError = classifyDiskReadError(error);
  }

  const store = localStorageOrNull();
  let localRaw: string | null;
  try {
    localRaw = store?.getItem(LIFEOS_KEY) ?? null;
  } catch {
    localRaw = null;
  }

  // 磁盘不是「没有文件」而是读不了：本地能用就先用，绝不拿旧数据覆盖磁盘。
  if (diskReadError === 'read-error') {
    const localOnly = decideOsRestore(localRaw, null);
    if (localOnly.status === 'restored' && localOnly.os) {
      localOnly.mirrorLocal = undefined;
      localOnly.warnings.push(
        '生活模块的本机文件暂时读不到，先使用浏览器里的记录，没有覆盖磁盘副本。',
      );
      replaceLifeOs(localOnly.os);
      bootWarnings = [...bootWarnings, ...localOnly.warnings];
      return localOnly;
    }
    const failed: OsRestoreDecision = {
      status: 'failed',
      use: 'none',
      warnings: [],
      error: '读不到生活模块的本机文件，浏览器里的记录也不可用，已停止启动以免覆盖原记录。',
    };
    if (localOnly.snapshotLocal) failed.snapshotLocal = localOnly.snapshotLocal;
    saveOsSnapshot({
      at: new Date().toISOString(),
      ...(failed.snapshotLocal ? { local: failed.snapshotLocal } : {}),
    });
    bootWarnings = [...failed.warnings];
    return failed;
  }

  const decision = decideOsRestore(localRaw, diskRaw);
  if (decision.status === 'failed') {
    saveOsSnapshot({
      at: new Date().toISOString(),
      ...(decision.snapshotLocal ? { local: decision.snapshotLocal } : {}),
      ...(decision.snapshotDisk ? { disk: decision.snapshotDisk } : {}),
    });
    bootWarnings = [...decision.warnings];
    return decision;
  }
  if (decision.snapshotLocal || decision.snapshotDisk) {
    saveOsSnapshot({
      at: new Date().toISOString(),
      ...(decision.snapshotLocal ? { local: decision.snapshotLocal } : {}),
      ...(decision.snapshotDisk ? { disk: decision.snapshotDisk } : {}),
    });
  }
  if (decision.status === 'restored' && decision.os) {
    if (decision.writeLocal) {
      try {
        store?.setItem(LIFEOS_KEY, decision.writeLocal);
      } catch {
        // 写不回本地也先用内存恢复的数据。
      }
    }
    replaceLifeOs(decision.os);
    bootWarnings = [...bootWarnings, ...decision.warnings];
    if (decision.mirrorLocal) mirrorOsState(packOsMirror(decision.os, Date.now()));
  } else {
    bootWarnings = [...bootWarnings, ...decision.warnings];
  }
  return decision;
}

/** 启动恢复时从磁盘救回来的数据；loadState 在 localStorage 读不到时用它。 */
export function restoredFallbackJson(): string | null {
  return restoredFallback;
}

/** 状态栏颜色跟着主题走，不然深色下顶上一条浅色很扎眼。Android 16 还要连窗口底色一起改。 */
function paintStatusBar(dark: boolean): void {
  const skin = document.documentElement.dataset.skin;
  const color =
    skin === 'nebula'
      ? THEME_COLOR.nebula
      : skin === 'daylight'
        ? THEME_COLOR.daylight
        : dark
          ? THEME_COLOR.dark
          : THEME_COLOR.light;
  void Chrome.setBackground({ color }).catch(() => {});
  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
  void StatusBar.setBackgroundColor({ color }).catch(() => {});
  void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {});
}

/** 原生壳的开机动作：状态栏、主题联动、把启动屏收掉。 */
export function initNativeShell(): void {
  if (!IS_NATIVE) return;

  const isDark = (): boolean => document.documentElement.dataset.theme === 'dark';
  paintStatusBar(isDark());

  const observer = new MutationObserver(() => paintStatusBar(isDark()));
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-skin'],
  });

  window.addEventListener('pagehide', () => {
    void flushMirror();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void flushMirror();
    } else if (pending !== null || lastError || osPending !== null || osLastError) {
      // 回前台把没写成功的再试一次。
      void flushMirror();
    }
  });

  void SplashScreen.hide().catch(() => {});
}

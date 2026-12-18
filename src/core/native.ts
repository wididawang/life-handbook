/**
 * 原生壳（Android / iOS）适配。
 *
 * 浏览器里 localStorage 就是全部；装进 App 之后它是「系统可以回收的缓存」，
 * 清缓存、换机、空间紧张都可能把它抹掉，而手帐数据只有这一份。
 * 所以这里做一件事：每次落盘再往 App 私有目录写一份 JSON 镜像，
 * 启动时如果 localStorage 是空的，就从这份镜像读回来。
 *
 * 界面侧完全不改：存储接口仍然是同步的，镜像在后台补。
 */
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { logDiag } from './diag';
import { STORAGE_KEYS } from './types';

/** 这里不 import storage：两边互相引用没必要，只是取一下 localStorage。 */
function localStorageOrNull(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export const IS_NATIVE: boolean = Capacitor.isNativePlatform();

/**
 * 知识包的下载地址。
 *
 * 装进 App 之后 `./plan-kb.json` 指向的是安装包里的那份，重装才变，
 * 所以必须指向线上，打开 App 才有机会拿到新版本。
 * 网页版继续用同源相对路径，不额外依赖外网。
 */
export const KNOWLEDGE_URL = IS_NATIVE
  ? 'https://wididawang.github.io/life-handbook/plan-kb.json'
  : './plan-kb.json';

/** 健康/减脂知识包：同样放到线上，App 里必须走绝对地址。 */
export const HEALTH_KB_URL = IS_NATIVE
  ? 'https://wididawang.github.io/life-handbook/health-kb.json'
  : './health-kb.json';

/** 放在 App 私有数据目录：卸载即清，不需要申请任何存储权限。 */
const FILE_NAME = 'life-handbook.json';
const DIR = Directory.Data;

const THEME_COLOR = { light: '#F3F7FC', dark: '#08111F' } as const;

/** 连打文字时不必每 300ms 都写一次文件，攒一下。 */
const MIRROR_DELAY = 800;
let timer: number | undefined;
/** 最近一次待写的内容；写盘期间来的新内容只覆盖它，不会被丢掉。 */
let pending: string | null = null;
let writing = false;
let lastError = '';

/** 串行写盘：同一时间只有一个写入任务，写完如果还有更新的内容就再写一轮。 */
async function drain(): Promise<void> {
  if (writing) return;
  writing = true;
  try {
    while (pending !== null) {
      const json = pending;
      pending = null;
      try {
        await Filesystem.writeFile({ path: FILE_NAME, directory: DIR, data: json, encoding: Encoding.UTF8 });
        lastError = '';
        await backupOnce(json);
      } catch (error) {
        // 写盘失败不打断操作，但留下痕迹，下次还能重试。
        pending = pending ?? json;
        lastError = String(error);
        logDiag('error', '镜像写入失败', lastError);
        break;
      }
    }
  } finally {
    writing = false;
  }
}

/** 最近一次镜像写入失败的原因，空串表示正常。 */
export function mirrorError(): string {
  return lastError;
}

/** 自动备份的目录与保留份数。 */
const BACKUP_DIR = 'backups';
const BACKUP_KEEP = 7;
let backupDay = '';

function dayStamp(date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

/**
 * 每天留一份带日期的备份，只保留最近 7 份。
 *
 * 主文件是「最新状态」，被写坏或被误覆盖时只能靠它；备份不显示在界面上，
 * 只有「更多 → 数据 → 从本机备份恢复」会去读。
 */
async function backupOnce(json: string): Promise<void> {
  if (!IS_NATIVE) return;
  const day = dayStamp();
  if (day === backupDay) return;
  backupDay = day;
  try {
    await Filesystem.mkdir({ path: BACKUP_DIR, directory: DIR, recursive: true });
    await Filesystem.writeFile({
      path: `${BACKUP_DIR}/life-handbook-${day}.json`,
      directory: DIR,
      data: json,
      encoding: Encoding.UTF8,
    });

    const listing = await Filesystem.readdir({ path: BACKUP_DIR, directory: DIR });
    const names = listing.files
      .map((item) => item.name)
      .filter((name) => name.startsWith('life-handbook-') && name.endsWith('.json'))
      .sort();
    for (const name of names.slice(0, Math.max(0, names.length - BACKUP_KEEP))) {
      await Filesystem.deleteFile({ path: `${BACKUP_DIR}/${name}`, directory: DIR }).catch(() => {});
    }
    logDiag('info', `自动备份 ${day}`);
  } catch (error) {
    // 备份失败不影响保存。
    logDiag('warn', '自动备份失败', String(error));
  }
}

export interface BackupEntry {
  name: string;
  /** 20261208 这种八位日期，用来显示和排序。 */
  day: string;
}

/** 列出本机自动备份，新的在前。 */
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

/** 读某一份自动备份，读不出来返回 null。 */
export async function readBackup(name: string): Promise<string | null> {
  if (!IS_NATIVE) return null;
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

/** 排队把这份数据镜像到磁盘；重复调用只保留最后一份。 */
export function mirrorState(json: string): void {
  if (!IS_NATIVE) return;
  pending = json;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void drain(), MIRROR_DELAY);
}

/** 立刻写盘（切后台、关页时用）。正在写也会等这一轮结束后补写最新一份。 */
export function flushMirror(): void {
  if (!IS_NATIVE) return;
  window.clearTimeout(timer);
  void drain();
}

/**
 * 启动时补一次数据：localStorage 为空就拿磁盘那份顶上，
 * 两边都有就以 localStorage 为准（每次保存都会先写它，它更新）。
 */
export async function restoreFromDisk(): Promise<'filled' | 'kept' | 'none'> {
  if (!IS_NATIVE) return 'none';

  let disk: string | null = null;
  try {
    const file = await Filesystem.readFile({ path: FILE_NAME, directory: DIR, encoding: Encoding.UTF8 });
    if (typeof file.data === 'string' && file.data.length > 1) disk = file.data;
  } catch {
    disk = null;
  }

  const store = localStorageOrNull();
  let local: string | null = null;
  try {
    local = store?.getItem(STORAGE_KEYS.life) ?? null;
  } catch {
    local = null;
  }

  if (local) {
    // 顺手把旧数据补进磁盘。
    if (!disk) mirrorState(local);
    return 'kept';
  }
  if (!disk) return 'none';

  try {
    store?.setItem(STORAGE_KEYS.life, disk);
    return 'filled';
  } catch {
    return 'none';
  }
}

/** 状态栏颜色跟着主题走，不然深色下顶上一条浅色很扎眼。 */
function paintStatusBar(dark: boolean): void {
  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: dark ? THEME_COLOR.dark : THEME_COLOR.light }).catch(() => {});
  void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {});
}

/** 原生壳的开机动作：状态栏、主题联动、把启动屏收掉。 */
export function initNativeShell(): void {
  if (!IS_NATIVE) return;

  const isDark = (): boolean => document.documentElement.dataset.theme === 'dark';
  paintStatusBar(isDark());

  const observer = new MutationObserver(() => paintStatusBar(isDark()));
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  window.addEventListener('pagehide', flushMirror);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushMirror();
  });

  void SplashScreen.hide().catch(() => {});
}

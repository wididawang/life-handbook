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

/** 放在 App 私有数据目录：卸载即清，不需要申请任何存储权限。 */
const FILE_NAME = 'life-handbook.json';
const DIR = Directory.Data;

const THEME_COLOR = { light: '#f6efe3', dark: '#15120e' } as const;

/** 连打文字时不必每 300ms 都写一次文件，攒一下。 */
const MIRROR_DELAY = 800;
let timer: number | undefined;
let queued: string | null = null;
let writing = false;

async function writeOnce(json: string): Promise<void> {
  if (writing) return;
  writing = true;
  try {
    await Filesystem.writeFile({ path: FILE_NAME, directory: DIR, data: json, encoding: Encoding.UTF8 });
  } catch {
    // 写不进去（空间满、权限异常）不该打断用户操作，localStorage 那份还在。
  } finally {
    writing = false;
  }
}

/** 排队把这份数据镜像到磁盘；重复调用只保留最后一份。 */
export function mirrorState(json: string): void {
  if (!IS_NATIVE) return;
  queued = json;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    const pendingJson = queued;
    queued = null;
    if (pendingJson) void writeOnce(pendingJson);
  }, MIRROR_DELAY);
}

/** 立刻写真（切后台、关页时用），不排队。 */
export function flushMirror(): void {
  if (!IS_NATIVE) return;
  window.clearTimeout(timer);
  const pendingJson = queued;
  queued = null;
  if (pendingJson) void writeOnce(pendingJson);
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
    // 浏览器/上一个版本留下的数据，顺手补进磁盘，下次清缓存也有底。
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

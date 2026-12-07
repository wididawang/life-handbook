/**
 * App 自身的版本更新（整包 APK）。
 *
 * 网页版没有「安装包」这回事，那边走 Service Worker（见 core/update.ts）；
 * 这里是原生专属：读 GitHub Release 的最新 tag，比当前版本，新就提示、下载、交给系统安装器。
 *
 * 发布一个版本的完整动作：
 *   1. 改 src/core/version.ts 和 android/app/build.gradle 的版本号
 *   2. 提交、推上去
 *   3. 打 tag v0.3.x（CI 会用这个 tag 出 APK 并挂到 Release）
 * 之后所有装了旧版的人，下次打开就会收到提示。
 */
import { registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { IS_NATIVE } from './native';
import { APP_VERSION } from './version';

const RELEASE_API = 'https://api.github.com/repos/wididawang/life-handbook/releases/latest';

interface ApkInstallerPlugin {
  canInstall(): Promise<{ allowed: boolean }>;
  install(options: { path: string }): Promise<void>;
  openSettings(): Promise<void>;
}

const ApkInstaller = registerPlugin<ApkInstallerPlugin>('ApkInstaller');

export interface ReleaseInfo {
  version: string;
  notes: string;
  apkUrl: string;
  size: number;
}

interface ReleaseJson {
  tag_name?: string;
  body?: string;
  assets?: { name?: string; browser_download_url?: string; size?: number }[];
}

/** 按数字逐段比：'0.3.5' 与 '0.3.10' 不能靠字符串比。 */
export function isNewer(remote: string, local: string): boolean {
  const a = remote.split(/[.\-+]/).map((part) => Number.parseInt(part, 10));
  const b = local.split(/[.\-+]/).map((part) => Number.parseInt(part, 10));
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const left = Number.isNaN(a[i]) ? 0 : a[i] ?? 0;
    const right = Number.isNaN(b[i]) ? 0 : b[i] ?? 0;
    if (left !== right) return left > right;
  }
  return false;
}

/** 查最新版本；没有更新、没网、Release 还没建，都返回 null，不打扰用户。 */
export async function checkAppUpdate(): Promise<ReleaseInfo | null> {
  if (!IS_NATIVE) return null;

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 10000);
  try {
    const response = await fetch(RELEASE_API, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller?.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as ReleaseJson;
    const version = (data.tag_name ?? '').replace(/^v/i, '').trim();
    if (!version || !isNewer(version, APP_VERSION)) return null;
    const apk = (data.assets ?? []).find(
      (item) => typeof item.name === 'string' && item.name.endsWith('.apk'),
    );
    if (!apk?.browser_download_url) return null;
    return {
      version,
      notes: (data.body ?? '').trim().slice(0, 400),
      apkUrl: apk.browser_download_url,
      size: apk.size ?? 0,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 下载并交给系统安装器。返回：
 * - `installed` 已经拉起安装界面，接下来是用户点「安装」
 * - `blocked`   没有「安装未知应用」权限，已跳到那个设置页
 * - `failed`    下载或调用失败，旧版本继续用
 */
export async function downloadAndInstall(info: ReleaseInfo): Promise<'installed' | 'blocked' | 'failed'> {
  if (!IS_NATIVE) return 'failed';

  const fileName = `life-handbook-${info.version}.apk`;
  let path: string | undefined;
  try {
    const result = await Filesystem.downloadFile({
      url: info.apkUrl,
      path: fileName,
      directory: Directory.Cache,
    });
    path = result.path;
  } catch {
    return 'failed';
  }
  if (!path) return 'failed';

  // 大小对不上多半是下载断了，别把一个坏包交给安装器。
  try {
    const stat = await Filesystem.stat({ path: fileName, directory: Directory.Cache });
    if (info.size > 0 && stat.size !== info.size) return 'failed';
  } catch {
    // 读不到大小就按路径继续，安装器自己也会校验。
  }

  try {
    const { allowed } = await ApkInstaller.canInstall();
    if (!allowed) {
      await ApkInstaller.openSettings();
      return 'blocked';
    }
    await ApkInstaller.install({ path });
    return 'installed';
  } catch {
    return 'failed';
  }
}

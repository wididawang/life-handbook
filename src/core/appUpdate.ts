/**
 * App 自身的版本更新（整包 APK）。
 *
 * 网页版没有「安装包」这回事，那边走 Service Worker（见 core/update.ts）；
 * 这里是原生专属：先看 GitHub Pages 上的版本清单，比当前版本，新就提示、下载、交给系统安装器。
 *
 * 为什么走 Pages 而不是 Release：国内直连 github.com 下 4MB 包经常断，
 * 实测同一条链路只下到 130KB 就超时。Pages 域名网页版本来就通，走它成功率更高。
 * Release 接口留作兜底，Pages 清单拿不到时才用。
 */
import { registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { IS_NATIVE } from './native';
import { APP_VERSION } from './version';

/** 版本清单：由发布流程在 public/dl/ 下生成，跟着 Pages 一起上线。 */
const MANIFEST_URL = 'https://wididawang.github.io/life-handbook/dl/latest.json';
const APK_FALLBACK = 'https://wididawang.github.io/life-handbook/dl/life-handbook.apk';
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

interface ManifestJson {
  version?: string;
  url?: string;
  size?: number;
  notes?: string;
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

/** 先读 Pages 版本清单；拿不到或没更新就退回 GitHub Release。 */
export async function checkAppUpdate(): Promise<ReleaseInfo | null> {
  if (!IS_NATIVE) return null;

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 10000);

  try {
    const manifest = await fetchManifest(controller?.signal);
    if (manifest) return manifest;
  } catch {
    // 清单不存在或被墙，往下走 Release
  }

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

async function fetchManifest(signal?: AbortSignal): Promise<ReleaseInfo | null> {
  const response = await fetch(MANIFEST_URL, { cache: 'no-store', signal });
  if (!response.ok) return null;
  const data = (await response.json()) as ManifestJson;
  const version = (data.version ?? '').replace(/^v/i, '').trim();
  if (!version || !isNewer(version, APP_VERSION)) return null;
  return {
    version,
    notes: (data.notes ?? '').trim().slice(0, 400),
    apkUrl: data.url || APK_FALLBACK,
    size: data.size ?? 0,
  };
}

export type DownloadStage = 'downloading' | 'verifying';

/**
 * 下载并交给系统安装器。返回：
 * - `installed` 已经拉起安装界面，接下来是用户点「安装」
 * - `blocked`   没有「安装未知应用」权限，已跳到那个设置页
 * - `failed`    下载或调用失败，旧版本继续用
 */
export async function downloadAndInstall(
  info: ReleaseInfo,
  onProgress?: (percent: number, stage: DownloadStage) => void,
): Promise<'installed' | 'blocked' | 'failed'> {
  if (!IS_NATIVE) return 'failed';

  const fileName = `life-handbook-${info.version}.apk`;
  let path: string | undefined;
  let handle: { remove: () => Promise<void> } | undefined;

  try {
    if (onProgress) {
      onProgress(0, 'downloading');
      handle = await Filesystem.addListener('progress', (event) => {
        const total = event.contentLength || info.size || 0;
        if (total <= 0) return;
        onProgress((event.bytes / total) * 100, 'downloading');
      });
    }
    const result = await Filesystem.downloadFile({
      url: info.apkUrl,
      path: fileName,
      directory: Directory.Cache,
      progress: Boolean(onProgress),
    });
    path = result.path;
  } catch {
    return 'failed';
  } finally {
    if (handle) {
      try {
        await handle.remove();
      } catch {
        // 监听器已经被回收，忽略
      }
    }
  }
  if (!path) return 'failed';

  onProgress?.(100, 'verifying');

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

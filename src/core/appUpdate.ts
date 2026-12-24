/**
 * App 自身的版本更新（整包 APK）。
 *
 * 网页版没有「安装包」这回事，那边走 Service Worker（见 core/update.ts）；
 * 这里是原生专属：先看 Pages 上的版本清单，比当前版本，新就提示、下载、交给系统安装器。
 *
 * 下载源不止一个：国内网络对 github.com / *.github.io / cdn.jsdelivr.net 的连通性时好时坏，
 * 清单里会给出几个候选地址，挨个试，全失败才算失败，并把手里的错误原因带回去显示。
 */
import { registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { logDiag } from './diag';
import { IS_NATIVE } from './native';
import { APP_VERSION } from './version';

/** 版本清单：由发布流程生成，跟着 Pages 一起上线。 */
const MANIFEST_URL = 'https://wididawang.github.io/life-handbook/dl/latest.json';
const APK_FALLBACK = 'https://wididawang.github.io/life-handbook/dl/life-handbook.apk';
const RELEASE_API = 'https://api.github.com/repos/wididawang/life-handbook/releases/latest';

interface ApkInstallerPlugin {
  canInstall(): Promise<{ allowed: boolean }>;
  install(options: { path: string }): Promise<void>;
  openSettings(): Promise<void>;
}

interface FastDownloadPlugin {
  download(options: { urls: string[]; fileName: string }): Promise<{ path: string; size: number }>;
  peek(): Promise<{ path?: string; size?: number }>;
  consume(): Promise<{ path?: string }>;
  sha256(options: { path: string }): Promise<{ hash: string; size: number }>;
  addListener(
    event: 'progress',
    listener: (data: {
      bytes: number;
      contentLength: number;
      percent: number;
      speed: number;
    }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const ApkInstaller = registerPlugin<ApkInstallerPlugin>('ApkInstaller');
const FastDownload = registerPlugin<FastDownloadPlugin>('FastDownload');

export interface ReleaseInfo {
  version: string;
  notes: string;
  /** 候选下载地址，按顺序试。 */
  urls: string[];
  size: number;
  /** 安装包的 SHA-256（大写十六进制）；拿不到就不校验。 */
  sha256?: string;
}

interface ReleaseJson {
  tag_name?: string;
  body?: string;
  assets?: { name?: string; browser_download_url?: string; size?: number; digest?: string }[];
}

interface ManifestJson {
  version?: string;
  url?: string;
  urls?: string[];
  size?: number;
  notes?: string;
  sha256?: string;
}

/** 清单里的哈希统一成大写、去掉 `sha256:` 前缀，方便直接比。 */
export function normalizeHash(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  const hex = value
    .replace(/^sha256:/i, '')
    .trim()
    .toUpperCase();
  return /^[0-9A-F]{64}$/.test(hex) ? hex : undefined;
}

interface ParsedVersion {
  core: [number, number, number];
  pre: string[];
}

function parseVersion(raw: string): ParsedVersion | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  const match = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
    text,
  );
  if (!match) return null;
  return {
    core: [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)],
    pre: match[4] ? match[4].split('.') : [],
  };
}

function comparePre(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 0;
  if (a.length === 0) return 1; // 正式版高于同主干的预发布版
  if (b.length === 0) return -1;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const left = a[i];
    const right = b[i];
    if (left === undefined) return -1;
    if (right === undefined) return 1;
    const ln = /^\d+$/.test(left);
    const rn = /^\d+$/.test(right);
    if (ln && rn) {
      const diff = Number(left) - Number(right);
      if (diff !== 0) return diff > 0 ? 1 : -1;
    } else if (ln !== rn) {
      return ln ? -1 : 1;
    } else if (left !== right) {
      return left > right ? 1 : -1;
    }
  }
  return 0;
}

/** 按数字逐段比，并正确处理预发布后缀：0.5.1-beta.1 低于 0.5.1。 */
export function isNewer(remote: string, local: string): boolean {
  const a = parseVersion(remote);
  const b = parseVersion(local);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i += 1) {
    if (a.core[i] !== b.core[i]) return a.core[i] > b.core[i];
  }
  return comparePre(a.pre, b.pre) > 0;
}

/** 先读 Pages 版本清单；拿不到或没更新就退回 GitHub Release。 */
export async function checkAppUpdate(): Promise<ReleaseInfo | null> {
  if (!IS_NATIVE) return null;

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 12000);

  try {
    const manifest = await fetchManifest(controller?.signal);
    if (manifest) return manifest;
  } catch {
    // 清单拿不到就走 Release。
  }

  logDiag('info', '清单没拿到，改查 GitHub Release');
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
      urls: [apk.browser_download_url],
      size: apk.size ?? 0,
      sha256: normalizeHash(apk.digest),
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

  const urls = [...(data.urls ?? []), data.url, APK_FALLBACK].filter(
    (item): item is string => typeof item === 'string' && item.length > 0,
  );
  return {
    version,
    notes: (data.notes ?? '').trim().slice(0, 400),
    urls: urls.length > 0 ? Array.from(new Set(urls)) : [APK_FALLBACK],
    size: data.size ?? 0,
    sha256: normalizeHash(data.sha256),
  };
}

/**
 * 先各取 64KB 试一遍，按耗时排序挑最快的那个。
 *
 * 串行「失败才换源」有个大坑：慢而不死的地址永远不报错，用户就卡在 20KB/s 上看进度条不动。
 * 所以下载前先实测，快慢一目了然。全部探不通就返回 null，外层退回串行重试。
 */
export async function pickFastest(urls: string[]): Promise<{ order: string[]; probe: string }> {
  const probes = await Promise.all(
    urls.map(async (url) => {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => controller?.abort(), 15000);
      const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
      try {
        const response = await fetch(url, {
          cache: 'no-store',
          headers: { Range: 'bytes=0-65535' },
          signal: controller?.signal,
        });
        // 服务器忽略 Range 返回整包时不能读 body，否则等于下载整个 APK。
        if (response.status === 200) {
          try {
            await response.body?.cancel();
          } catch {
            // 取消失败不影响结果。
          }
          return { url, ms: Infinity, why: '不支持分片' };
        }
        if (response.status !== 206) return { url, ms: Infinity, why: `HTTP ${response.status}` };
        const blob = await response.blob();
        if (blob.size < 8192) return { url, ms: Infinity, why: '样本太短' };
        const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
        return { url, ms: Math.max(1, ended - started), why: '' };
      } catch {
        return { url, ms: Infinity, why: '超时或网络错误' };
      } finally {
        clearTimeout(timer);
      }
    }),
  );

  const sorted = probes
    .filter((item) => Number.isFinite(item.ms))
    .sort((a, b) => a.ms - b.ms)
    .map((item) => item.url);
  if (sorted.length === 0) {
    return { order: urls, probe: '探不到任何可用地址，逐个硬试' };
  }
  // 探通的按实测耗时从快到慢，其余兜底。
  const rest = urls.filter((url) => !sorted.includes(url));
  const times = probes
    .filter((item) => Number.isFinite(item.ms))
    .sort((a, b) => a.ms - b.ms)
    .map((item) => `${Math.round(item.ms)}ms`)
    .join('/');
  return {
    order: [...sorted, ...rest],
    probe: `可用 ${sorted.length}/${urls.length} 个源（${times}）`,
  };
}

export type DownloadStage = 'downloading' | 'checking' | 'verifying';
export type ProgressFn = (percent: number, stage: DownloadStage, speed?: number) => void;

export interface InstallResult {
  /** `pending`：后台下完了，等回到前台再拉起安装界面（系统不许后台启动 Activity）。 */
  status: 'installed' | 'blocked' | 'pending' | 'failed';
  /** 失败时给用户看的短原因，能截图就能定位问题。 */
  message?: string;
}

/** 原生流式算哈希；插件不在（老包）就返回 null。 */
async function hashWithPlugin(path: string): Promise<string | null> {
  try {
    const result = await FastDownload.sha256({ path });
    return normalizeHash(result.hash) ?? null;
  } catch {
    return null;
  }
}

/** 退路：读成 base64 再在 JS 里算。只在原生插件缺失时走，4 MB 的解码内存扛得住。 */
async function hashInJs(fileName: string): Promise<string | null> {
  try {
    const file = await Filesystem.readFile({ path: fileName, directory: Directory.Cache });
    if (typeof file.data !== 'string') return null;
    const binary = atob(file.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  } catch {
    return null;
  }
}

/**
 * 下载并交给系统安装器：
 * - `installed` 已经拉起安装界面，接下来是用户点「安装」
 * - `blocked`   没有「安装未知应用」权限，已跳到那个设置页
 * - `pending`   在后台下完，回前台会自动接上
 * - `failed`    所有地址都没下成功，旧版本继续用
 */
export async function downloadAndInstall(
  info: ReleaseInfo,
  onProgress?: ProgressFn,
): Promise<InstallResult> {
  if (!IS_NATIVE) return { status: 'failed', message: '网页版不支持应用内更新' };

  const fileName = `life-handbook-${info.version}.apk`;
  let lastError = '未知原因';
  logDiag('info', `开始下载 ${info.version}`, `${info.urls.length} 个源`);

  // 先探再下，慢源排后面。
  onProgress?.(0, 'downloading');
  const { order, probe } = await pickFastest(info.urls);
  logDiag('info', '探源结果', probe);

  // 优先原生多线程下载，切后台也不断。
  let path: string | null = null;
  let nativeMissing = false;
  let fromPlugin = false;
  try {
    let listener: { remove: () => Promise<void> } | null = null;
    if (onProgress) {
      try {
        listener = await FastDownload.addListener('progress', (event) => {
          onProgress(event.percent >= 0 ? event.percent : 0, 'downloading', event.speed);
        });
      } catch {
        listener = null;
      }
    }
    try {
      const result = await FastDownload.download({ urls: order, fileName });
      if (info.size > 0 && result.size > 0 && result.size !== info.size) {
        lastError = `下载不完整（${result.size}/${info.size} 字节）`;
        logDiag('error', '字节数不符', lastError);
      } else {
        path = result.path;
        fromPlugin = true;
        logDiag('info', '下载完成', `${result.size} 字节`);
      }
    } finally {
      if (listener) {
        try {
          await listener.remove();
        } catch {
          // 监听器已回收。
        }
      }
    }
  } catch (error) {
    lastError = describe(error);
    nativeMissing = /not implemented|does not have|is not available|not supported/i.test(lastError);
    logDiag('error', '原生下载失败', lastError);
  }

  // 没有原生插件才退回单连接。
  if (!path && nativeMissing) {
    logDiag('warn', '退回单连接下载');
    for (const url of order) {
      let handle: { remove: () => Promise<void> } | undefined;
      let saved: string | undefined;
      try {
        if (onProgress) {
          handle = await Filesystem.addListener('progress', (event) => {
            const total = event.contentLength || info.size || 0;
            if (total <= 0) return;
            onProgress((event.bytes / total) * 100, 'downloading');
          });
        }
        const result = await Filesystem.downloadFile({
          url,
          path: fileName,
          directory: Directory.Cache,
          progress: Boolean(onProgress),
        });
        saved = result.path;
      } catch (error) {
        lastError = describe(error);
      } finally {
        if (handle) {
          try {
            await handle.remove();
          } catch {
            // 监听器已回收。
          }
        }
      }
      if (!saved) continue;

      try {
        const stat = await Filesystem.stat({ path: fileName, directory: Directory.Cache });
        if (info.size > 0 && stat.size !== info.size) {
          lastError = `下载不完整（${stat.size}/${info.size} 字节）`;
          continue;
        }
      } catch {
        // 读不到大小就继续。
      }
      path = saved;
      break;
    }
  }

  if (!path) {
    logDiag('error', '下载最终失败', `${lastError}（${probe}）`);
    return { status: 'failed', message: `${lastError}（${probe}）` };
  }

  // 下完先校验，对不上不装。
  onProgress?.(100, 'checking');
  if (!info.sha256) {
    logDiag('error', '更新清单缺少 SHA256，拒绝安装');
    return { status: 'failed', message: '更新清单缺少校验值，已停止安装' };
  }
  const actual = (fromPlugin ? await hashWithPlugin(path) : null) ?? (await hashInJs(fileName));
  if (!actual) {
    logDiag('error', '算不出安装包哈希，拒绝安装');
    return { status: 'failed', message: '算不出安装包校验值，已停止安装' };
  }
  if (actual !== info.sha256) {
    logDiag('error', '哈希不符', `${actual} ≠ ${info.sha256}`);
    return { status: 'failed', message: '安装包校验不通过（可能被替换过），已停止安装' };
  }
  logDiag('info', '哈希校验通过');

  onProgress?.(100, 'verifying');

  // 人不在 App 里就不拉安装界面。
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    logDiag('info', '在后台下完，等回前台再装');
    return { status: 'pending' };
  }
  return installFrom(path);
}

/** 后台下完、回到前台时接着装，不用用户再点一次。 */
export async function resumePendingInstall(): Promise<InstallResult | null> {
  if (!IS_NATIVE) return null;
  try {
    const { path } = await FastDownload.consume();
    if (!path) return null;
    return installFrom(path);
  } catch {
    return null;
  }
}

async function installFrom(path: string): Promise<InstallResult> {
  try {
    const { allowed } = await ApkInstaller.canInstall();
    if (!allowed) {
      logDiag('warn', '没有安装未知应用权限');
      await ApkInstaller.openSettings();
      return { status: 'blocked' };
    }
    await ApkInstaller.install({ path });
    logDiag('info', '已拉起安装界面');
    return { status: 'installed' };
  } catch (error) {
    logDiag('error', '拉起安装器失败', describe(error));
    return { status: 'failed', message: describe(error) };
  }
}

/** 把各种异常压成一句人能看懂的话。 */
export function describe(error: unknown): string {
  if (error instanceof Error) {
    const name = error.name || '';
    const text = error.message || '';
    if (/abort|timeout|timed out/i.test(`${name} ${text}`)) return '连接超时';
    if (/network|failed to connect|Unable to resolve host|ECONN/i.test(text)) return '网络连不上';
    if (/404|not found/i.test(text)) return '文件不存在';
    return text.slice(0, 80) || name || '未知原因';
  }
  if (typeof error === 'string' && error) return error.slice(0, 80);
  return '未知原因';
}

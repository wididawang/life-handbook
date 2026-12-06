// 新版本检测：GitHub Pages 每次部署都会换掉入口文件名（index-xxxx.js），
// 所以拿线上 index.html 引用的资源和本地页面比一下，就知道有没有新包。
// Service Worker 那条线只在 sw.js 自身变化时才会排队新版本，两条一起用。

type Listener = (ready: boolean) => void;

let ready = false;
let registration: ServiceWorkerRegistration | null = null;
let reloading = false;
const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) listener(ready);
}

function markReady(): void {
  if (ready) return;
  ready = true;
  emit();
}

export function subscribeUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener(ready);
  return () => {
    listeners.delete(listener);
  };
}

/** 注册 Service Worker，并开始定期检查线上入口文件。 */
export function initServiceWorker(): void {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

  window.addEventListener('load', () => {
    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    navigator.serviceWorker
      .register(swUrl, { updateViaCache: 'none' })
      .then((reg) => {
        registration = reg;

        // 已经有一个装好、在排队的版本：直接提示。
        if (reg.waiting && navigator.serviceWorker.controller) markReady();

        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) markReady();
          });
        });

        window.setInterval(() => void checkForUpdate(), 30 * 60 * 1000);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') void checkForUpdate();
        });
        void checkForUpdate();
      })
      .catch(() => {
        // 离线支持只是加分项，注册失败不影响使用。
      });
  });
}

/** 检查结果：有新版 / 已是最新 / 没查成（离线或线上文件读不出来）。 */
export type UpdateCheck = 'fresh' | 'current' | 'failed';

/** 从入口 HTML 里挑出构建产物名（`index-xxxx.js`、`index-xxxx.css`）。 */
export function assetNames(html: string): string[] {
  return [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map(
    (match) => match[1].split('/').pop() ?? '',
  );
}

/**
 * 三态判断，纯函数好测：
 * 线上 HTML 读不到 / 一份资源都没解析出来 → `failed`（多半是错误页）；
 * 线上任一资源本地页面没有 → `fresh`；
 * 两边资源名完全一致 → `current`。
 */
export function evaluateUpdate(onlineHtml: string | null, local: string[]): UpdateCheck {
  if (onlineHtml === null) return 'failed';
  const online = assetNames(onlineHtml);
  if (!online.length) return 'failed';
  return online.some((name) => !local.includes(name)) ? 'fresh' : 'current';
}

/** 当前页面自己引用的资源名，用来和线上入口文件比对。 */
function localAssets(): string[] {
  return [...document.querySelectorAll('script[src], link[href]')]
    .map((element) => (element.getAttribute('src') ?? element.getAttribute('href') ?? '').split('/').pop() ?? '')
    .filter(Boolean);
}

/** 线上入口已经换名，就是新版本。 */
export async function checkForUpdate(): Promise<UpdateCheck> {
  if (ready) {
    void registration?.update();
    return 'fresh';
  }
  const local = localAssets();
  let html: string | null = null;
  try {
    // 带一个时间戳绕开 Service Worker 的缓存匹配，否则拿到的是旧的 index.html。
    const url = `${import.meta.env.BASE_URL}index.html?v=${Date.now()}`;
    const response = await fetch(url, { cache: 'no-cache' });
    if (response.ok) html = await response.text();
  } catch {
    html = null;
  }
  const result = evaluateUpdate(html, local);
  void registration?.update();
  if (result === 'fresh') markReady();
  return result;
}

/** 用户点「刷新」：有排队的 SW 先让它接管再刷新；没有就直接刷新。 */
export function applyUpdate(): void {
  if (reloading) return;
  reloading = true;

  const done = (): void => window.location.reload();
  const waiting = registration?.waiting;
  if (!waiting) {
    done();
    return;
  }

  const timer = window.setTimeout(done, 1200);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    window.clearTimeout(timer);
    done();
  });
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

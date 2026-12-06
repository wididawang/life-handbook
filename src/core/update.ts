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

/** 线上入口已经换名，就是新版本。 */
export async function checkForUpdate(): Promise<UpdateCheck> {
  if (ready) {
    void registration?.update();
    return 'fresh';
  }
  try {
    // 带一个时间戳绕开 Service Worker 的缓存匹配，否则拿到的是旧的 index.html。
    const url = `${import.meta.env.BASE_URL}index.html?v=${Date.now()}`;
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) return 'failed';
    const html = await response.text();

    const online = [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map(
      (match) => match[1].split('/').pop() ?? '',
    );
    // 页面没解析出资源，多半是拿到了错误页，别当成「已是最新」。
    if (!online.length) return 'failed';

    const local = [...document.querySelectorAll('script[src], link[href]')]
      .map((element) => (element.getAttribute('src') ?? element.getAttribute('href') ?? '').split('/').pop() ?? '')
      .filter(Boolean);

    const fresh = online.some((name) => !local.includes(name));
    void registration?.update();
    if (!fresh) return 'current';
    markReady();
    return 'fresh';
  } catch {
    return 'failed';
  }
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

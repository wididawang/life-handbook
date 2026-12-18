// 离线缓存。Vite 给文件名带哈希，新部署自然换新文件；改这里的缓存逻辑时才动 CACHE_VERSION。

const CACHE_VERSION = 'life-handbook-v47';
const CORE = [
  './',
  './index.html',
  './theme-boot.js',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './favicon-32.png',
];

async function putAll(cache, urls, label, required = false) {
  let failed = 0;
  await Promise.allSettled(
    [...urls].map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`${url} ${response.status}`);
        await cache.put(url, response);
      } catch (error) {
        failed += 1;
        console.warn(`[sw] ${label} 缓存失败`, url, String(error));
      }
    }),
  );
  // 外壳是离线启动的底线，缺一个就放弃这次安装，不激活半残版本。
  if (required && failed > 0) throw new Error(`${label}有 ${failed} 个资源没缓存成功`);
}

async function dropCaches() {
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((key) => key.startsWith('life-handbook-'))
      .map((key) => caches.delete(key)),
  );
}

// 预缓存外壳、构建清单里的页面分包，以及 index.html 里带哈希的资源。
// 清单缺失或核心/入口资源失败都算安装失败，不留半残缓存。
async function precache() {
  const cache = await caches.open(CACHE_VERSION);
  await putAll(cache, CORE, '外壳', true);

  const manifestRes = await fetch('./precache-manifest.json', { cache: 'no-store' });
  if (!manifestRes.ok) throw new Error(`构建清单拉取失败 ${manifestRes.status}`);
  const manifest = await manifestRes.json();
  if (!Array.isArray(manifest.assets)) throw new Error('构建清单格式不对');
  await putAll(cache, manifest.assets, '分包', true);

  const response = await fetch('./index.html', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`入口页拉取失败 ${response.status}`);
  const html = await response.text();
  const matches = html.matchAll(/(?:src|href)="([^"]+)"/g);
  const urls = new Set();
  for (const match of matches) {
    const url = match[1];
    if (url.startsWith('./') || url.startsWith('/')) urls.add(url);
  }
  await putAll(cache, urls, '入口', true);
}

self.addEventListener('install', (event) => {
  // 不直接 skipWaiting：等用户点「刷新」再接管。
  event.waitUntil(
    precache().catch(async (error) => {
      console.warn('[sw] 预缓存失败，放弃这次安装并清理旧缓存', String(error));
      try {
        await dropCaches();
      } catch {
        // 清理失败也要让安装失败，不能激活半残版本。
      }
      throw error;
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('life-handbook-') && key !== CACHE_VERSION)
          .map((key) => caches.delete(key)),
      ),
    )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 知识包和构建清单要拿最新版，直接走网络。
  if (url.pathname.endsWith('/plan-kb.json') || url.pathname.endsWith('/health-kb.json') || url.pathname.endsWith('/precache-manifest.json')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (!response.ok) throw new Error(`navigation ${response.status}`);
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)));
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          return (
            (await cache.match(request)) ||
            (await cache.match('./index.html')) ||
            (await cache.match('./'))
          );
        }),
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            event.waitUntil(cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
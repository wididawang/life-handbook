// 离线缓存。每次构建由 vite.config.ts 注入唯一缓存名，安装失败只删本次新缓存，不碰旧版本。

const CACHE_VERSION = '__BUILD_CACHE_VERSION__';
const CORE_REQUIRED = [
  './',
  './index.html',
  './theme-boot.js',
  './manifest.webmanifest',
];
const CORE_OPTIONAL = [
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './favicon-32.png',
  './cats/cat2.json',
  './cats/cat3.json',
  './sounds/meow.ogg',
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


async function precache() {
  const cache = await caches.open(CACHE_VERSION);
  await putAll(cache, CORE_REQUIRED, '外壳', true);
  await putAll(cache, CORE_OPTIONAL, '图标', false);

  const manifestRes = await fetch('./precache-manifest.json', { cache: 'no-store' });
  if (!manifestRes.ok) throw new Error(`构建清单拉取失败 ${manifestRes.status}`);
  const manifest = await manifestRes.json();
  if (!Array.isArray(manifest.assets)) throw new Error('构建清单格式不对');
  // 猫咪素材可降级：动画或音效缺一份只少一只猫，绝不能让整个 SW 安装失败或拖垮主外壳。
  const isCatAsset = (url) => /^\.\/cat\//.test(url);
  await putAll(cache, manifest.assets.filter((url) => !isCatAsset(url)), '分包', true);
  await putAll(cache, manifest.assets.filter(isCatAsset), '猫咪', false);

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
      console.warn('[sw] 预缓存失败，放弃这次安装；旧缓存保持不动', String(error));
      try {
        // 只清本次构建的新缓存；旧版本的缓存绝不碰。
        await caches.delete(CACHE_VERSION);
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

// Offline cache. Asset names are content-hashed by Vite, so a new deploy
// simply fills the cache with new files. Bump CACHE_VERSION when the
// service worker logic itself changes.

const CACHE_VERSION = 'life-handbook-v36';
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

// Cache the shell plus the hashed JS/CSS referenced by index.html, so the
// app can open offline even on the very first visit.
async function precache() {
  const cache = await caches.open(CACHE_VERSION);
  // 逐项缓存：某个图标 404 不会让整个安装失败，缺的留给运行时再补。
  await Promise.allSettled(
    CORE.map(async (url) => {
      const response = await fetch(url, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`${url} ${response.status}`);
      await cache.put(url, response);
    }),
  );

  try {
    const response = await fetch('./index.html', { cache: 'no-cache' });
    if (!response.ok) return;
    const html = await response.text();
    const matches = html.matchAll(/(?:src|href)="([^"]+)"/g);
    const urls = new Set();
    for (const match of matches) {
      const url = match[1];
      if (url.startsWith('./') || url.startsWith('/')) urls.add(url);
    }
    await Promise.all(
      [...urls].map(async (url) => {
        try {
          const asset = await fetch(url, { cache: 'no-cache' });
          if (asset.ok) await cache.put(url, asset);
        } catch {
          // Skip assets that fail; the runtime cache will retry later.
        }
      }),
    );

    // 每次部署都会生成新的哈希文件名，旧文件永远不会再被请求。
    // 不按「index.html 有没有引用」来删（懒加载分包本来就不在里面），
    // 改成按数量兜底：assets 缓存超过 80 个就从最早进缓存的开始删。
    const assets = (await cache.keys()).filter((request) =>
      new URL(request.url).pathname.includes('/assets/'),
    );
    if (assets.length > 80) {
      await Promise.all(assets.slice(0, assets.length - 80).map((request) => cache.delete(request)));
    }
  } catch {
    // Offline during install: core shell is already cached.
  }
}

self.addEventListener('install', (event) => {
  // 不直接 skipWaiting：等用户点「刷新」再接管。
  // 旧页面里的分包还引用着旧文件名，立刻换缓存会让它取不到文件而白屏。
  event.waitUntil(precache());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 知识包要拿到最新版本，直接交给网络，不读也不写缓存。
  if (url.pathname.endsWith('/plan-kb.json')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Pages 偶尔会回 5xx/404；别把错误页当成首页交给浏览器，否则就是一片空白。
          if (!response.ok) throw new Error(`navigation ${response.status}`);
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(async () => {
          return (
            (await caches.match(request)) ||
            (await caches.match('./index.html')) ||
            (await caches.match('./'))
          );
        }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});





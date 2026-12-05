// Offline cache. Asset names are content-hashed by Vite, so a new deploy
// simply fills the cache with new files. Bump CACHE_VERSION when the
// service worker logic itself changes.

const CACHE_VERSION = 'life-handbook-v8';
const CORE = [
  './',
  './index.html',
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
  } catch {
    // Offline during install: core shell is already cached.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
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


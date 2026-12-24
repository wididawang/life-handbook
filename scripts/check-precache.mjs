#!/usr/bin/env node
/**
 * 部署前检查：预缓存清单和 index.html 里引用的每个本地资源，在静态服务下都必须 HEAD 200。
 * 任何 404（幽灵 chunk、漏拷的图、写错的相对路径）都直接退出码 1，阻断部署。
 *
 * 用法：npm run build && node scripts/check-precache.mjs
 * 不依赖任何第三方包，用 Node 自带 http 起一个只认真实文件的静态服务（不做 SPA 回退，
 * 否则缺文件会被 index.html 顶掉，404 就查不出来了）。
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, '../dist');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

async function serve() {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if (rel === '') rel = 'index.html';
      const file = path.resolve(DIST, rel);
      if (!file.startsWith(DIST + path.sep)) {
        res.writeHead(403).end('forbidden');
        return;
      }
      let stat = await fs.stat(file).catch(() => null);
      if (stat?.isDirectory()) {
        const index = path.join(file, 'index.html');
        stat = await fs.stat(index).catch(() => null);
        if (stat) rel = path.join(rel, 'index.html');
      }
      if (!stat?.isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('404');
        return;
      }
      const headers = {
        'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        'content-length': String(stat.size),
        'cache-control': 'no-store',
      };
      if (req.method === 'HEAD') {
        res.writeHead(200, headers).end();
        return;
      }
      res.writeHead(200, headers).end(await fs.readFile(file));
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, port: server.address().port };
}

const failures = [];
const notes = [];

function fail(msg) {
  failures.push(msg);
  console.log(`✗ ${msg}`);
}

function ok(msg) {
  console.log(`✓ ${msg}`);
}

async function head(url) {
  const res = await fetch(url, { method: 'HEAD' });
  const length = Number(res.headers.get('content-length') ?? -1);
  return { status: res.status, length };
}

async function main() {
  if (!existsSync(path.join(DIST, 'index.html'))) {
    console.error('dist/ 里没有 index.html，先跑 npm run build');
    process.exit(1);
  }
  const manifestPath = path.join(DIST, 'precache-manifest.json');
  if (!existsSync(manifestPath)) {
    console.error('dist/ 里没有 precache-manifest.json');
    process.exit(1);
  }
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];

  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}/`;
  try {
    // 1. 清单里每个 URL 都要 HEAD 200，且脚本/样式不能是空文件
    for (const asset of assets) {
      const rel = String(asset).replace(/^\.\//, '');
      const url = new URL(rel, base).toString();
      try {
        const { status, length } = await head(url);
        if (status !== 200) {
          fail(`${asset} → HTTP ${status}`);
        } else if (/\.(js|css)$/.test(rel) && length <= 1) {
          fail(`${asset} → 空文件（${length} 字节）`);
        }
      } catch (error) {
        fail(`${asset} → ${String(error)}`);
      }
    }
    if (!failures.length) ok(`清单 ${assets.length} 个资源全部 HEAD 200`);

    // 2. dist/assets 下实际存在的 js/css 不能漏出清单（漏了离线就用不上）
    const diskAssets = (await fs.readdir(path.join(DIST, 'assets')).catch(() => []))
      .filter((name) => /\.(js|css)$/.test(name) && !name.endsWith('.map'))
      .map((name) => `./assets/${name}`)
      .sort();
    const listed = new Set(assets);
    const unlisted = diskAssets.filter((a) => !listed.has(a));
    if (unlisted.length) fail(`磁盘上有但清单里没有：${unlisted.join('、')}`);
    else ok(`dist/assets 下 ${diskAssets.length} 个脚本/样式都在清单里`);

    // 3. index.html 引用的本地资源（%BASE_URL% 展开后是 ./）全部 HEAD 200
    const html = await fs.readFile(path.join(DIST, 'index.html'), 'utf8');
    const refs = new Set();
    for (const match of html.matchAll(/(?:src|href)="(\.\/[^"?#]+)"/g)) refs.add(match[1]);
    const brokenRefs = [];
    for (const ref of refs) {
      const url = new URL(ref.replace(/^\.\//, ''), base).toString();
      try {
        const { status } = await head(url);
        if (status !== 200) {
          brokenRefs.push(`${ref} → HTTP ${status}`);
          fail(`index.html 引用 ${ref} → HTTP ${status}`);
        }
      } catch (error) {
        brokenRefs.push(`${ref} → ${String(error)}`);
        fail(`index.html 引用 ${ref} → ${String(error)}`);
      }
    }
    if (!brokenRefs.length) ok(`index.html 引用 ${refs.size} 个本地资源全部 HEAD 200`);

    // 4. sw.js 的缓存版本必须已注入
    const sw = await fs.readFile(path.join(DIST, 'sw.js'), 'utf8');
    if (sw.includes('__BUILD_CACHE_VERSION__')) fail('dist/sw.js 的缓存版本没注入（还是占位符）');
    else ok('sw.js 缓存版本已注入');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  for (const n of notes) console.log(`  ${n}`);
  if (failures.length) {
    console.error(`\n${failures.length} 项没过，部署会被拦下`);
    process.exit(1);
  }
  console.log('\n预缓存检查通过');
}

await main();

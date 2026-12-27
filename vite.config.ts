import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// 线上加一层 CSP：页面只允许加载同源的脚本和样式，注入进来的东西跑不起来。
// 只在 build 时插入，开发服（HMR 要连 ws）保持原样。
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // 同源媒体资源。
  "media-src 'self'",
  // App 里知识包、版本清单、意见表单、天气 API 要从线上拉，只放行必要域名。
  "connect-src 'self' https://wididawang.github.io https://api.github.com https://formspree.io https://cdn.jsdelivr.net https://github.com https://objects.githubusercontent.com https://api.open-meteo.com https://api.bigdatacloud.net",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const cspMeta: Plugin = {
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml(html) {
    return {
      html,
      tags: [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
          injectTo: 'head-prepend',
        },
      ],
    };
  },
};

/**
 * 构建后按实际落盘文件生成预缓存清单，并做完构建检查。
 * 不能直接拿 Rollup bundle 的键当清单：偶尔会留下没写盘的占位 chunk（1 字符），
 * SW 安装时 fetch 到 404 就整个装不上，离线能力静默失效。
 */
function precacheManifest(): Plugin {
  return {
    name: 'lh-precache-manifest',
    apply: 'build',
    closeBundle() {
      const dist = resolve('dist');
      const assetsDir = resolve(dist, 'assets');
      const assets = existsSync(assetsDir)
        ? readdirSync(assetsDir)
            .filter((name) => /\.(js|css)$/.test(name) && !name.endsWith('.map'))
            .filter((name) => statSync(resolve(assetsDir, name)).size > 1)
            .map((name) => `./assets/${name}`)
        : [];
      const listed = [...assets].sort();

      // 构建检查：index.html 里所有本地资源引用（%BASE_URL% 展开后是 ./）必须真有这个文件。
      const htmlPath = resolve(dist, 'index.html');
      if (!existsSync(htmlPath)) this.error(`缺少 ${htmlPath}`);
      const html = readFileSync(htmlPath, 'utf8');
      const refs = new Set<string>();
      for (const match of html.matchAll(/(?:src|href)="(\.\/[^"?#]+)"/g)) refs.add(match[1]);
      const broken = [...refs].filter((ref) => !existsSync(resolve(dist, ref.slice(2))));
      if (broken.length) this.error(`index.html 引用的资源不存在：${broken.join('、')}`);
      for (const asset of listed) {
        if (!existsSync(resolve(dist, asset.slice(2))))
          this.error(`预缓存清单里的资源不存在：${asset}`);
      }

      const buildId = createHash('sha256')
        .update(listed.join('|'))
        .update(String(Date.now()))
        .digest('hex')
        .slice(0, 12);
      writeFileSync(
        resolve(dist, 'precache-manifest.json'),
        JSON.stringify({ version: buildId, assets: listed }, null, 2),
        'utf8',
      );

      try {
        const swPath = resolve(dist, 'sw.js');
        const source = readFileSync(swPath, 'utf8');
        if (!source.includes('__BUILD_CACHE_VERSION__')) return;
        // 每次构建注入唯一缓存名：安装失败只清本次新缓存，旧版本缓存保持可用。
        writeFileSync(
          swPath,
          source.replace('__BUILD_CACHE_VERSION__', `life-handbook-${buildId}`),
          'utf8',
        );
      } catch (error) {
        this.error(`写入 sw.js 缓存版本失败：${String(error)}`);
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preact(), cspMeta, precacheManifest()],
  server: {
    allowedHosts: ['.monkeycode-ai.online'],
  },
  preview: {
    allowedHosts: ['.monkeycode-ai.online'],
  },
});

import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// 线上加一层 CSP：页面只允许加载同源的脚本和样式，注入进来的东西跑不起来。
// 只在 build 时插入，开发服（HMR 要连 ws）保持原样。
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // 猫咪音效只允许放同源的短音频。
  "media-src 'self'",
  // App 里知识包、版本清单、意见表单都要从线上拉，放行这几个源。
  "connect-src 'self' https://wididawang.github.io https://api.github.com https://formspree.io https://cdn.jsdelivr.net https://github.com https://objects.githubusercontent.com",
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

// `base: './'` keeps asset paths relative, which works on GitHub Pages,
// a custom domain, and local preview without rebuilding.
/** 动态猫咪陪伴要用的本地素材（相对 public/），少一个就告警。 */
const CAT_REQUIRED_ASSETS = [
  'cat/real/face-orange.webp',
  'cat/real/face-ink.webp',
  'cat/real/face-cream.webp',
  'cat/real/face-calico.webp',
  'cat/real/face-gray.webp',
  'cat/real/bust-orange.webp',
  'cat/video/companion-idle.mp4',
  'cat/video/companion-idle.webp',
  'cat/video/companion-sleep.mp4',
  'cat/video/companion-sleep.webp',
  'cat/video/intro-kitten.mp4',
  'cat/video/intro-kitten.webp',
  'cat/sounds/cat-meow-soft.mp3',
  'cat/sounds/cat-purr-soft.mp3',
  'cat/sounds/cat-happy-chime.mp3',
];

/** 列出 public/cat 下的素材，供 Service Worker 和主外壳一起预缓存（离线也能用）。 */
function catAssets(): string[] {
  const out: string[] = [];
  for (const dir of ['real', 'video', 'sounds']) {
    const abs = resolve('public/cat', dir);
    if (!existsSync(abs)) continue;
    for (const name of readdirSync(abs).sort()) {
      if (name.startsWith('.') || /\.(md|txt|map)$/i.test(name)) continue;
      out.push(`./cat/${dir}/${name}`);
    }
  }
  return out;
}

/** 构建后列出所有 JS/CSS 分包与猫咪素材，Service Worker 安装时按清单预缓存六个页面。 */
function precacheManifest(): Plugin {
  let buildId = '';
  return {
    name: 'lh-precache-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const missing = CAT_REQUIRED_ASSETS.filter((file) => !existsSync(resolve('public', file)));
      if (missing.length) {
        this.warn(`猫咪素材缺失（不影响主应用，会退回静态猫）：${missing.join('、')}`);
      }
      const assets = [
        ...Object.keys(bundle)
          .filter((file) => /\.(js|css)$/.test(file) && !file.endsWith('.map'))
          .map((file) => `./${file}`),
        ...catAssets(),
      ].sort();
      buildId = createHash('sha256')
        .update(assets.join('|'))
        .update(String(Date.now()))
        .digest('hex')
        .slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify({ version: buildId, assets }, null, 2),
      });
    },
    closeBundle() {
      const swPath = resolve('dist/sw.js');
      try {
        const source = readFileSync(swPath, 'utf8');
        if (!buildId || !source.includes('__BUILD_CACHE_VERSION__')) return;
        // 每次构建注入唯一缓存名：安装失败只清本次新缓存，旧版本缓存保持可用。
        writeFileSync(swPath, source.replace('__BUILD_CACHE_VERSION__', `life-handbook-${buildId}`), 'utf8');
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

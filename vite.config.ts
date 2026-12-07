import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import preact from '@preact/preset-vite';

// 线上加一层 CSP：页面只允许加载同源的脚本和样式，注入进来的东西跑不起来。
// 只在 build 时插入，开发服（HMR 要连 ws）保持原样。
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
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
export default defineConfig({
  base: './',
  plugins: [preact(), cspMeta],
  server: {
    allowedHosts: ['.monkeycode-ai.online'],
  },
  preview: {
    allowedHosts: ['.monkeycode-ai.online'],
  },
});

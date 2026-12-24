#!/usr/bin/env node
/**
 * Life Handbook 3.0 关键路径冒烟 + PWA 离线烟测。
 * 用法：npm run build && node scripts/e2e/smoke.mjs
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const DIST = path.join(ROOT, 'dist');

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
      let file = path.join(DIST, decodeURIComponent(url.pathname));
      if (!file.startsWith(DIST)) {
        res.writeHead(403).end('forbidden');
        return;
      }
      let stat = await fs.stat(file).catch(() => null);
      if (stat?.isDirectory()) {
        file = path.join(file, 'index.html');
        stat = await fs.stat(file).catch(() => null);
      }
      if (!stat) {
        file = path.join(DIST, 'index.html');
        stat = await fs.stat(file).catch(() => null);
      }
      if (!stat) {
        res.writeHead(404).end('not found');
        return;
      }
      res.writeHead(200, {
        'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(await fs.readFile(file));
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, port: server.address().port };
}

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` · ${detail}` : ''}`);
}

async function openApp(page, url) {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('.v3-app', { timeout: 20000 });
  await page.waitForFunction(() => document.getElementById('boot') === null, null, { timeout: 15000 });
  await page.waitForLoadState('networkidle').catch(() => {});
}

async function main() {
  await fs.stat(path.join(DIST, 'index.html')).catch(() => {
    throw new Error('dist/ 里没有 index.html，先跑 npm run build');
  });
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || undefined,
    args: ['--force-color-profile=srgb'],
  });

  try {
    // —— A. 手机尺寸主流程 ——
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN' });
    const page = await context.newPage();
    await page.route('**/sw.js', (route) => route.abort());
    await page.addInitScript(() => {
      try {
        localStorage.setItem('lc_install_asked_v1', '9999999999999');
      } catch {
        // 隐私模式不计较
      }
    });
    await openApp(page, `${base}/`);

    const labels = (await page.locator('.tabs .tab').allTextContents()).map((t) => t.trim());
    check('只有四个一级栏目', (await page.locator('.tabs .tab').count()) === 4);
    check('栏目为今天/灵感/生活/我的', JSON.stringify(labels) === JSON.stringify(['今天', '灵感', '生活', '我的']), labels.join('·'));
    check(
      '旧版导航与旧页面入口已移除',
      (await page.locator('.tabs .tab', { hasText: '计划' }).count()) === 0 &&
        (await page.locator('.tabs .tab', { hasText: '复盘' }).count()) === 0 &&
        (await page.locator('.tabs .tab', { hasText: '更多' }).count()) === 0 &&
        (await page.locator('.cockpit-card, .today-brief, .task-deck').count()) === 0,
    );
    check('首次打开直接进今天页，没有开局引导', (await page.locator('.tab.on').innerText()).trim() === '今天' && (await page.locator('.intro, .build-card, .tips-card, .ys-sheet').count()) === 0);
    const dailyTitle = (await page.locator('.v3-daily-copy h3').innerText()).trim();
    check('今日首页有每日灵感内容', dailyTitle.length > 0, dailyTitle);
    check('今日首页有每日短句', (await page.locator('.v3-quote-card blockquote').innerText()).trim().length > 0);
    check('今日首页有今日生活建议', (await page.locator('.v3-advice-text').innerText()).trim().length > 0);
    check('今日首页有今天想做的事', (await page.locator('.v3-intent-card').count()) === 1);
    check('今日首页有今日心情', (await page.locator('.v3-mood-card').count()) === 1);
    check('今日首页有本周主题与轻挑战', (await page.locator('.v3-theme-card').count()) === 1 && (await page.locator('.v3-challenge-card').count()) === 1);
    check('今日首页有生活记忆回放', (await page.locator('.v3-memory-section').count()) === 1);
    check('今天页没有旧驾驶舱进度环', (await page.locator('.hero-ring, .hero').count()) === 0);
    check('四个页签都是贴纸线性图标', (await page.locator('.tab svg.tab-ico').count()) === 4);

    // 记一条生活片段 → 刷新还在
    const TEXT = `冒烟片段 ${Date.now()}`;
    await page.locator('.v3-hero-actions button', { hasText: '记录此刻' }).click();
    await page.waitForSelector('.v3-modal textarea');
    await page.locator('.v3-modal textarea').fill(TEXT);
    await page.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await page.waitForSelector('.v3-modal', { state: 'detached' });
    await page.locator('.tabs .tab', { hasText: '生活' }).click();
    await page.waitForSelector('.v3-moment-list');
    check('刚写的生活片段出现在列表里', (await page.getByText(TEXT, { exact: true }).count()) > 0);

    await openApp(page, `${base}/?tab=life&section=moments`);
    check('刷新后生活片段还在', (await page.getByText(TEXT, { exact: true }).count()) > 0);

    // 收藏一条灵感 → 我的收藏能看到
    await page.locator('.tabs .tab', { hasText: '灵感' }).click();
    await page.waitForSelector('.v3-content-card');
    const firstCardTitle = (await page.locator('.v3-content-title-btn h3').first().innerText()).trim();
    await page.locator('.v3-content-card .v3-fav-btn').first().click();
    await page.waitForFunction(() => document.querySelector('.v3-content-card .v3-fav-btn')?.textContent?.includes('已收藏'));
    await page.locator('.tabs .tab', { hasText: '生活' }).click();
    await page.locator('.v3-life-tab', { hasText: '我的收藏' }).click();
    await page.waitForSelector('.v3-fav-card');
    check('灵感收藏汇总到我的收藏', (await page.locator('.v3-fav-list').innerText()).includes(firstCardTitle));

    // 内容详情不是空壳
    await page.locator('.v3-fav-card button', { hasText: '查看内容' }).first().click();
    await page.waitForSelector('.v3-detail');
    check(
      '灵感详情有正文和来源',
      (await page.locator('.v3-detail-body p').count()) >= 2 && (await page.locator('.v3-source-box').innerText()).includes('来源：'),
    );
    await page.locator('.v3-modal-head .v3-icon-btn').click();

    // 心愿新增 → 刷新还在
    await page.locator('.v3-life-tab', { hasText: '心愿清单' }).click();
    await page.locator('.v3-section-title button', { hasText: '添加心愿' }).click();
    const WISH = `冒烟心愿 ${Date.now()}`;
    await page.locator('.v3-modal input[type=text]').fill(WISH);
    await page.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await page.waitForSelector('.v3-wish-card');
    check('心愿能新增并显示', (await page.locator('.v3-wish-list').innerText()).includes(WISH));
    await openApp(page, `${base}/?tab=life&section=wishes`);
    check('刷新后心愿还在', (await page.locator('.v3-wish-list').innerText()).includes(WISH));

    // 全局快捷入口
    await page.locator('.v3-fab').click();
    await page.waitForSelector('.v3-quick-grid');
    check('全局快捷入口有四个动作', (await page.locator('.v3-quick-item').count()) === 4);
    await page.locator('.v3-modal-head .v3-icon-btn').click();

    await context.close();

    // —— B. 安卓 WebView 兜底：没有 Notification 也能打开和切页 ——
    const bare = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN' });
    const barePage = await bare.newPage();
    await barePage.route('**/sw.js', (route) => route.abort());
    await barePage.addInitScript(() => {
      try {
        delete window.Notification;
      } catch {
        // ignore
      }
    });
    await openApp(barePage, `${base}/`);
    check('WebView 没有 Notification 也能打开', (await barePage.locator('.tab').count()) === 4);
    await barePage.locator('.tab').nth(1).click();
    await barePage.waitForSelector('.v3-inspire');
    check('打开后页签还能切换到灵感', (await barePage.locator('.tab.on').innerText()).trim() === '灵感');
    await bare.close();

    // —— C. PWA 安装条件 + 离线烟测 ——
    const installCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN' });
    const installPage = await installCtx.newPage();
    await installPage.addInitScript(() => {
      try {
        localStorage.setItem('lc_install_asked_v1', '9999999999999');
      } catch {
        // ignore
      }
    });
    await openApp(installPage, `${base}/`);
    const installInfo = await installPage.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      const href = link ? link.getAttribute('href') : null;
      if (!href) return { ok: false, reason: '没有 manifest link' };
      const res = await fetch(href, { cache: 'no-store' });
      if (!res.ok) return { ok: false, reason: `manifest ${res.status}` };
      const data = await res.json();
      const iconResults = [];
      for (const icon of data.icons ?? []) {
        const r = await fetch(new URL(icon.src, new URL(href, location.href)), { cache: 'no-store' });
        iconResults.push({ src: icon.src, status: r.status });
      }
      return { ok: true, data, iconResults };
    });
    check('manifest 可读取', installInfo.ok, installInfo.ok ? '' : installInfo.reason);
    if (installInfo.ok) {
      const d = installInfo.data;
      check('manifest 有 name / start_url / display', Boolean(d.name && d.start_url && ['standalone', 'fullscreen', 'minimal-ui'].includes(d.display)), `${d.name} · ${d.display}`);
      const icons = installInfo.iconResults;
      check(
        'manifest 图标（含 192 / 512 / maskable）全部可达',
        icons.length >= 3 && icons.every((item) => item.status === 200) && icons.some((item) => /192/.test(item.src)) && icons.some((item) => /512/.test(item.src)) && icons.some((item) => /maskable/.test(item.src)),
        icons.map((item) => `${item.src}:${item.status}`).join(' '),
      );
      check('manifest 快捷方式已改为 3.0 入口', (d.shortcuts ?? []).every((s) => !String(s.url).includes('tab=note') && !String(s.url).includes('tab=plan') && !String(s.url).includes('tab=review')));
    }

    const swState = await installPage
      .evaluate(async () => {
        if (!('serviceWorker' in navigator)) return { ok: false, active: false, keys: [], cached: 0, reason: '没有 serviceWorker' };
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(() => resolve(null), 20000)),
        ]);
        if (!reg) return { ok: false, active: false, keys: [], cached: 0, reason: 'SW ready 超时' };
        if (!navigator.serviceWorker.controller && reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        for (let i = 0; i < 60 && !navigator.serviceWorker.controller; i += 1) {
          await new Promise((r) => setTimeout(r, 250));
        }
        const keys = (await caches.keys()).filter((key) => key.startsWith('life-handbook-'));
        let cached = 0;
        if (keys.length) cached = (await (await caches.open(keys[keys.length - 1])).keys()).length;
        return { ok: Boolean(navigator.serviceWorker.controller), active: Boolean(reg.active), keys, cached };
      })
      .catch((error) => ({ ok: false, active: false, keys: [], cached: 0, reason: String(error) }));
    check('注册 SW → 激活并接管页面', swState.ok && swState.active, `${swState.keys.join(',') || swState.reason} · 缓存 ${swState.cached} 项`);

    const cachedInfo = await installPage
      .evaluate(async () => {
        const manifest = await fetch('./precache-manifest.json', { cache: 'no-store' }).then((r) => r.json());
        const keys = (await caches.keys()).filter((key) => key.startsWith('life-handbook-'));
        if (!keys.length) return { total: 0, missing: ['没有缓存'] };
        const cache = await caches.open(keys[keys.length - 1]);
        const missing = [];
        for (const asset of manifest.assets) {
          const hit = await cache.match(new URL(asset, location.href).toString());
          if (!hit) missing.push(asset);
        }
        return { total: manifest.assets.length, missing };
      })
      .catch((error) => ({ total: 0, missing: [String(error)] }));
    check('清单里的资源全部进了离线缓存', cachedInfo.total > 0 && cachedInfo.missing.length === 0, `共 ${cachedInfo.total} 项${cachedInfo.missing.length ? '，缺 ' + cachedInfo.missing.join('、') : ''}`);

    await installCtx.setOffline(true);
    let offlineOpened = false;
    let offlineTabs = 0;
    let offlineAsset = 0;
    try {
      await installPage.reload({ waitUntil: 'load', timeout: 15000 });
      await installPage.waitForSelector('.v3-app', { timeout: 15000 });
      offlineTabs = await installPage.locator('.tab').count();
      offlineOpened = (await installPage.locator('.v3-daily-copy h3').count()) === 1;
      const scriptSrc = await installPage.evaluate(() => {
        const el = document.querySelector('script[type="module"][src]');
        return el ? el.getAttribute('src') : '';
      });
      offlineAsset = await installPage.evaluate(async (src) => {
        if (!src) return 0;
        const res = await fetch(src).catch(() => null);
        if (!res || !res.ok) return 0;
        return (await res.arrayBuffer()).byteLength;
      }, scriptSrc);
    } catch (error) {
      console.warn('offline smoke failed', String(error));
    }
    check('断网后重开仍能进入今天页并看到内置内容', offlineOpened && offlineTabs === 4, `页签 ${offlineTabs}`);
    check('断网时入口脚本可从缓存读取', offlineAsset > 1000, `${offlineAsset} 字节`);
    await installCtx.setOffline(false);
    await installCtx.close();
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  const failed = checks.filter((item) => !item.ok);
  if (failed.length) {
    console.error(`\n${failed.length} 项没过：${failed.map((item) => item.name).join('、')}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\n${checks.length} 项全部通过`);
}

await main();
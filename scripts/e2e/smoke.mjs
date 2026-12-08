#!/usr/bin/env node
/**
 * 关键路径冒烟：只测「改了会让人立刻发现有问题的两件事」。
 *
 * 1. 记一条记录 → 刷新页面 → 还在（说明落盘链路没断）
 * 2. 在「更多」里收起一张卡 → 刷新 → 还是收着的（说明折叠状态存对了）
 *
 * 单测覆盖纯逻辑，视觉基线覆盖长相，中间这一层「点一下、刷新、结果还在」没人测，
 * 每次改存储或渲染都靠人手动点，容易漏。用法：node scripts/e2e/smoke.mjs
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
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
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
      const body = await fs.readFile(file);
      res.writeHead(200, {
        'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body);
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, port: server.address().port };
}

const TEXT = `冒烟记录 ${Date.now()}`;
const checks = [];

function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` · ${detail}` : ''}`);
}

async function openTab(page, url) {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('boot') === null, null, { timeout: 20000 });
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
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN' });
    const page = await context.newPage();
    // 离线缓存会让人看到上一版资源，这里直接掐掉，测的是 dist 本身
    await page.route('**/sw.js', (route) => route.abort());

    await page.addInitScript(() => {
      try {
        localStorage.setItem('lc_intro_seen_v1', 'v1');
        localStorage.setItem('lc_install_asked_v1', '9999999999999');
        // 首次建表向导会盖住页面，冒烟里选「先用默认表」，测的是默认模板那条路径
        localStorage.setItem('lc_build_v1', '1');
      } catch {
        // 隐私模式里存不下，这时冒烟本身会失败，也算一个信号
      }
    });

    // 1. 记一条 → 刷新 → 还在
    await openTab(page, `${base}/?tab=note`);
    await page.locator('textarea').first().fill(TEXT);
    await page.getByRole('button', { name: '记下来' }).click();
    await page.waitForTimeout(400);
    check('刚写的记录出现在列表里', await page.getByText(TEXT, { exact: true }).count() > 0);

    await openTab(page, `${base}/?tab=note`);
    check('刷新后记录还在', await page.getByText(TEXT, { exact: true }).count() > 0);

    // 2. 收起一张卡 → 刷新 → 还是收着的
    await openTab(page, `${base}/?tab=more`);
    const remindCard = page.locator('#sec-remind');
    const foldButton = remindCard.locator('.card-fold');
    const before = await remindCard.getAttribute('class');
    await foldButton.click();
    await page.waitForTimeout(300);
    const after = await remindCard.getAttribute('class');
    check('点一下能收起卡片', Boolean(before?.includes('is-folded')) !== Boolean(after?.includes('is-folded')));

    await openTab(page, `${base}/?tab=more`);
    const reloaded = await page.locator('#sec-remind').getAttribute('class');
    check('刷新后折叠状态保持', reloaded === after, `${after} → ${reloaded}`);

    // 3. 计划卡里改时间：滚轮必须贴着屏幕底，不能被卡片的 transform 困在卡片里
    await openTab(page, `${base}/?tab=plan`);
    await page.getByRole('button', { name: '改', exact: true }).first().click();
    await page.waitForTimeout(300);
    await page.locator('.tf-btn').first().click();
    await page.waitForTimeout(300);
    const okBox = await page.locator('.tw-ok').boundingBox();
    const vh = page.viewportSize()?.height ?? 0;
    const okBottom = okBox ? okBox.y + okBox.height : -1;
    check('时间滚轮的确定键在屏幕内', okBottom > 0 && okBottom <= vh, `底边 ${Math.round(okBottom)} / 屏高 ${vh}`);
    await page.locator('.tw-ok').click();
    await page.waitForTimeout(300);
    check('点确定后滚轮关掉', (await page.locator('.tw-mask').count()) === 0);

    await context.close();

    // 4. 安卓 WebView 里没有 Notification 这个对象，到这里必须照样能打开
    const bare = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN' });
    const barePage = await bare.newPage();
    await barePage.route('**/sw.js', (route) => route.abort());
    await barePage.addInitScript(() => {
      try {
        // 安卓 WebView 的现状：window.Notification 不存在
        delete window.Notification;
        localStorage.setItem('lc_intro_seen_v1', 'v1');
        localStorage.setItem('lc_build_v1', '1');
        localStorage.setItem('lc_remind_v1', '1');
      } catch {
        // 存不下就按空状态跑，这条断言仍然有效
      }
    });
    await openTab(barePage, `${base}/`);
    check('WebView 没有 Notification 也能打开', (await barePage.locator('.tab').count()) === 6);
    await barePage.locator('.tab').nth(1).click();
    await barePage.waitForTimeout(300);
    check(
      '打开后标签还能点',
      (await barePage.locator('.tab.on').innerText()) === '计划',
      await barePage.locator('.tab.on').innerText(),
    );
    await bare.close();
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

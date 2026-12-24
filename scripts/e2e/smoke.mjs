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
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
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
  await page.waitForFunction(() => document.getElementById('boot') === null, null, {
    timeout: 20000,
  });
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
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'zh-CN',
    });
    const page = await context.newPage();
    // 离线缓存会让人看到上一版资源，这里直接掐掉，测的是 dist 本身
    await page.route('**/sw.js', (route) => route.abort());

    await page.addInitScript(() => {
      try {
        localStorage.setItem('lc_intro_seen_v1', 'v1');
        localStorage.setItem('lc_install_asked_v1', '9999999999999');
        // 首次建表向导会盖住页面，冒烟里选「先用默认表」，测的是默认模板那条路径
        localStorage.setItem('lc_build_v1', '1');
        // 每日「今天的表」弹窗会挡住页面，这里当作今天已经确认过
        const d = new Date();
        const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        localStorage.setItem('lc_plan_day_v1', JSON.stringify({ day, blocks: 0 }));
        localStorage.setItem('lc_tips_v1', '1');
      } catch {
        // 隐私模式里存不下，这时冒烟本身会失败，也算一个信号
      }
    });

    // 1. 记一条 → 刷新 → 还在
    await openTab(page, `${base}/?tab=note`);
    await page.locator('textarea').first().fill(TEXT);
    await page.getByRole('button', { name: '记下来' }).click();
    await page.waitForTimeout(400);
    check('刚写的记录出现在列表里', (await page.getByText(TEXT, { exact: true }).count()) > 0);

    await openTab(page, `${base}/?tab=note`);
    check('刷新后记录还在', (await page.getByText(TEXT, { exact: true }).count()) > 0);

    // 2. 收起一张卡 → 刷新 → 还是收着的
    await openTab(page, `${base}/?tab=more`);
    const remindCard = page.locator('#sec-remind');
    const foldButton = remindCard.locator('.card-fold');
    const before = await remindCard.getAttribute('class');
    await foldButton.click();
    await page.waitForTimeout(300);
    const after = await remindCard.getAttribute('class');
    check(
      '点一下能收起卡片',
      Boolean(before?.includes('is-folded')) !== Boolean(after?.includes('is-folded')),
    );

    await openTab(page, `${base}/?tab=more`);
    const reloaded = await page.locator('#sec-remind').getAttribute('class');
    check('刷新后折叠状态保持', reloaded === after, `${after} → ${reloaded}`);

    // 3. 计划卡里改时间：滚轮必须贴着屏幕底，不能被卡片的 transform 困在卡片里
    await openTab(page, `${base}/?tab=plan`);
    // 时段默认收起，先点开上午，里面有「改」。
    await page.locator('.part-toggle').first().click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: '改', exact: true }).first().click();
    await page.waitForTimeout(300);
    await page.locator('.tf-btn').first().click();
    await page.waitForTimeout(300);
    const okBox = await page.locator('.tw-ok').boundingBox();
    const vh = page.viewportSize()?.height ?? 0;
    const okBottom = okBox ? okBox.y + okBox.height : -1;
    check(
      '时间滚轮的确定键在屏幕内',
      okBottom > 0 && okBottom <= vh,
      `底边 ${Math.round(okBottom)} / 屏高 ${vh}`,
    );
    await page.locator('.tw-ok').click();
    await page.waitForTimeout(300);
    check('点确定后滚轮关掉', (await page.locator('.tw-mask').count()) === 0);

    // 建表向导里点时间也要弹出来：滚轮当初被弹层盖住，点了没反应
    const wizard = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'zh-CN',
    });
    const wp = await wizard.newPage();
    await wp.route('**/sw.js', (route) => route.abort());
    await wp.addInitScript(() => {
      localStorage.setItem('lc_intro_seen_v1', 'v1');
      localStorage.removeItem('lc_build_v1');
    });
    await openTab(wp, `${base}/`);
    await wp.getByRole('button', { name: '下一步' }).click();
    await wp.waitForTimeout(200);
    await wp.getByRole('button', { name: '下一步' }).click();
    await wp.waitForTimeout(200);
    await wp.getByRole('button', { name: '生成我的表' }).click();
    await wp.waitForTimeout(300);
    await wp.getByRole('button', { name: '改', exact: true }).first().click();
    await wp.waitForTimeout(200);
    await wp.locator('.tf-btn').first().click();
    await wp.waitForTimeout(300);
    const wz = await wp
      .locator('.tw-mask')
      .evaluate((el) => Number(getComputedStyle(el).zIndex))
      .catch(() => 0);
    check(
      '向导里点时间弹得出来',
      (await wp.locator('.tw-mask').count()) === 1 && wz >= 60,
      `层级 ${wz}`,
    );
    await wizard.close();

    // 4. 饮食页点菜名就能改这一餐，不用滚回顶部找「编辑」
    await openTab(page, `${base}/?tab=diet`);
    await page.locator('.meal-text-edit').first().click();
    await page.waitForTimeout(300);
    const sheetShown = (await page.locator('.meal-sheet').count()) === 1;
    await page.locator('.meal-sheet-input').fill('一杯豆浆 + 两个鸡蛋');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await page.waitForTimeout(300);
    const mealText = await page.locator('.meal-text-edit').first().innerText();
    check(
      '点菜名弹出单餐编辑并保存',
      sheetShown && (await page.locator('.meal-sheet').count()) === 0 && mealText.includes('豆浆'),
      mealText.trim(),
    );

    // 5. 新版今天页：摘要先出来，牌堆默认收起，需要时再展开
    await openTab(page, `${base}/?tab=today`);
    check('今天页有今日摘要', (await page.locator('.today-brief').count()) === 1);
    check('牌堆默认收起', (await page.locator('.task-deck').count()) === 0);
    await page.getByRole('button', { name: '逐项处理', exact: true }).click();
    await page.waitForTimeout(300);
    check('点逐项处理后牌堆展开', (await page.locator('.task-deck').count()) === 1);

    // 6. 更多页：选角色模板 → 饮食模块开启 → 能打开饮食页
    await openTab(page, `${base}/?tab=more`);
    await page.getByRole('button', { name: /家庭用户/ }).click();
    await page.waitForTimeout(300);
    check(
      '选角色模板后显示已配好提示',
      (await page.locator('.role-note').innerText()).includes('家庭用户'),
    );
    const dietOpen = page.getByRole('button', { name: '打开饮食页' });
    check('角色模板会开启饮食模块入口', (await dietOpen.count()) === 1);
    await dietOpen.click();
    await page.waitForTimeout(400);
    check('模块入口能打开饮食页', (await page.locator('.meal-text-edit').count()) > 0);

    await context.close();

    // 4. 安卓 WebView 里没有 Notification 这个对象，到这里必须照样能打开
    const bare = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'zh-CN',
    });
    const barePage = await bare.newPage();
    await barePage.route('**/sw.js', (route) => route.abort());
    await barePage.addInitScript(() => {
      try {
        // 安卓 WebView 的现状：window.Notification 不存在
        delete window.Notification;
        localStorage.setItem('lc_intro_seen_v1', 'v1');
        localStorage.setItem('lc_build_v1', '1');
        localStorage.setItem('lc_remind_v1', '1');
        localStorage.setItem('lc_tips_v1', '1');
        const d = new Date();
        const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        localStorage.setItem('lc_plan_day_v1', JSON.stringify({ day, blocks: 0 }));
      } catch {
        // 存不下就按空状态跑，这条断言仍然有效
      }
    });
    await openTab(barePage, `${base}/`);
    check('WebView 没有 Notification 也能打开', (await barePage.locator('.tab').count()) === 5);
    await barePage.locator('.tab').nth(1).click();
    await barePage.waitForTimeout(300);
    check(
      '打开后标签还能点',
      (await barePage.locator('.tab.on').innerText()) === '计划',
      await barePage.locator('.tab.on').innerText(),
    );
    await bare.close();

    // 5. 每天都该主动问一句「今天的表」：首日给「排一张」，次日照昨天的来
    const fresh = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'zh-CN',
    });
    const freshPage = await fresh.newPage();
    await freshPage.route('**/sw.js', (route) => route.abort());
    await freshPage.addInitScript(() => {
      localStorage.setItem('lc_intro_seen_v1', 'v1');
      localStorage.setItem('lc_build_v1', '1');
      localStorage.setItem('lc_tips_v1', '1');
    });
    await openTab(freshPage, `${base}/`);
    await freshPage.waitForTimeout(400);
    check('首日弹出今天的表', (await freshPage.locator('.ys-sheet').count()) === 1);
    check(
      '首日给的是「排一张」',
      (await freshPage.getByRole('button', { name: '排一张', exact: true }).count()) === 1,
    );
    await freshPage.getByRole('button', { name: '先看默认表' }).click();
    await freshPage.waitForTimeout(300);
    check('选完关上', (await freshPage.locator('.ys-sheet').count()) === 0);
    await openTab(freshPage, `${base}/`);
    await freshPage.waitForTimeout(400);
    check('当天不再弹', (await freshPage.locator('.ys-sheet').count()) === 0);

    await freshPage.evaluate(() => {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const day = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
      localStorage.setItem('lc_plan_day_v1', JSON.stringify({ day, blocks: 11 }));
    });
    await openTab(freshPage, `${base}/`);
    await freshPage.waitForTimeout(400);
    check('次日又问一次', (await freshPage.locator('.ys-sheet').count()) === 1);
    await freshPage.getByRole('button', { name: '在昨天上改' }).click();
    await freshPage.waitForTimeout(400);
    check(
      '在昨天上改 → 去计划页',
      (await freshPage.locator('.tab.on').innerText()) === '计划',
      await freshPage.locator('.tab.on').innerText(),
    );

    await freshPage.getByRole('button', { name: '更多' }).click();
    await freshPage.waitForTimeout(300);
    check('更多页没有猫元素设置卡', (await freshPage.locator('.cat-density-seg').count()) === 0);
    check(
      '更多页没有猫咪陪伴/猫元素入口',
      (await freshPage.getByRole('button', { name: '猫咪陪伴', exact: true }).count()) === 0 &&
        (await freshPage.getByRole('button', { name: '猫元素', exact: true }).count()) === 0,
    );
    await freshPage.getByRole('button', { name: '今天' }).click();
    await freshPage.waitForTimeout(400);
    check(
      '今天页没有猫元素',
      (await freshPage
        .locator('.cat-bowl, .cat-face, .cat-companion, .cat-crew, .brand-cat, .cat-deco')
        .count()) === 0,
    );
    check('今天页有必做进度环', (await freshPage.locator('.hero-ring').count()) === 1);
    check('五个页签都是普通线性图标', (await freshPage.locator('.tab svg.tab-ico').count()) === 5);
    await freshPage.getByRole('button', { name: '更多' }).click();
    await freshPage.waitForTimeout(300);
    await freshPage.getByRole('button', { name: '再看一次上手' }).click();
    await freshPage.waitForTimeout(300);
    check('更多里能重看上手', (await freshPage.locator('.tips-card').count()) === 1);

    await fresh.close();

    // 6. PWA 安装条件 + 离线烟测：注册 SW → 激活接管 → 断网 → 重开
    // 前面几段把 sw.js 掐掉了（测 dist 本身），这一段反过来，专门测「装了 SW 之后断网还能不能用」。
    const installCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'zh-CN',
    });
    const installPage = await installCtx.newPage();
    await installPage.addInitScript(() => {
      try {
        localStorage.setItem('lc_intro_seen_v1', 'v1');
        localStorage.setItem('lc_install_asked_v1', '9999999999999');
        localStorage.setItem('lc_build_v1', '1');
        localStorage.setItem('lc_tips_v1', '1');
        const d = new Date();
        const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        localStorage.setItem('lc_plan_day_v1', JSON.stringify({ day, blocks: 0 }));
      } catch {
        // 存不下就按默认跑
      }
    });
    await openTab(installPage, `${base}/`);

    // 6a. 安装条件：manifest 拿得到、关键字段齐、图标全在
    const installInfo = await installPage.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      const href = link ? link.getAttribute('href') : null;
      if (!href) return { ok: false, reason: '没有 manifest link' };
      const res = await fetch(href, { cache: 'no-store' });
      if (!res.ok) return { ok: false, reason: `manifest ${res.status}` };
      const data = await res.json();
      const iconResults = [];
      for (const icon of data.icons ?? []) {
        const r = await fetch(new URL(icon.src, new URL(href, location.href)), {
          cache: 'no-store',
        });
        iconResults.push({ src: icon.src, status: r.status });
      }
      return { ok: true, data, iconResults };
    });
    check('manifest 可读取', installInfo.ok, installInfo.ok ? '' : installInfo.reason);
    if (installInfo.ok) {
      const d = installInfo.data;
      check(
        'manifest 有 name / start_url / display',
        Boolean(
          d.name && d.start_url && ['standalone', 'fullscreen', 'minimal-ui'].includes(d.display),
        ),
        `${d.name} · ${d.display}`,
      );
      const icons = installInfo.iconResults;
      check(
        'manifest 图标（含 192 / 512 / maskable）全部可达',
        icons.length >= 3 &&
          icons.every((item) => item.status === 200) &&
          icons.some((item) => /192/.test(item.src)) &&
          icons.some((item) => /512/.test(item.src)) &&
          icons.some((item) => /maskable/.test(item.src)),
        icons.map((item) => `${item.src}:${item.status}`).join(' '),
      );
    }

    // 6b. 注册 SW → 激活并接管页面
    const swState = await installPage
      .evaluate(async () => {
        if (!('serviceWorker' in navigator))
          return { ok: false, active: false, keys: [], cached: 0, reason: '没有 serviceWorker' };
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(() => resolve(null), 20000)),
        ]);
        if (!reg) return { ok: false, active: false, keys: [], cached: 0, reason: 'SW ready 超时' };
        if (!navigator.serviceWorker.controller && reg.waiting)
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        for (let i = 0; i < 60 && !navigator.serviceWorker.controller; i += 1) {
          await new Promise((r) => setTimeout(r, 250));
        }
        const keys = (await caches.keys()).filter((key) => key.startsWith('life-handbook-'));
        let cached = 0;
        if (keys.length) {
          const cache = await caches.open(keys[keys.length - 1]);
          cached = (await cache.keys()).length;
        }
        return {
          ok: Boolean(navigator.serviceWorker.controller),
          active: Boolean(reg.active),
          keys,
          cached,
        };
      })
      .catch((error) => ({ ok: false, active: false, keys: [], cached: 0, reason: String(error) }));
    check(
      '注册 SW → 激活并接管页面',
      swState.ok && swState.active,
      `${swState.keys.join(',') || swState.reason} · 缓存 ${swState.cached} 项`,
    );

    // 6c. 清单里的分包必须全部进了缓存（有幽灵 chunk / 404，这一步或上一步会红）
    const cachedInfo = await installPage
      .evaluate(async () => {
        const manifest = await fetch('./precache-manifest.json', { cache: 'no-store' }).then((r) =>
          r.json(),
        );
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
    check(
      '清单里的资源全部进了离线缓存',
      cachedInfo.total > 0 && cachedInfo.missing.length === 0,
      `共 ${cachedInfo.total} 项${cachedInfo.missing.length ? '，缺 ' + cachedInfo.missing.join('、') : ''}`,
    );

    // 6d. 断网 → 重开：能进今天页，入口脚本也能从缓存读出来
    await installCtx.setOffline(true);
    let offlineOpened = false;
    let offlineTabs = 0;
    let offlineAsset = 0;
    try {
      await installPage.reload({ waitUntil: 'load', timeout: 15000 });
      await installPage.waitForFunction(() => document.getElementById('boot') === null, null, {
        timeout: 15000,
      });
      offlineTabs = await installPage.locator('.tab').count();
      offlineOpened = (await installPage.locator('.today-brief').count()) === 1;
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
    check('断网后重开仍能进入今天页', offlineOpened && offlineTabs === 5, `页签 ${offlineTabs}`);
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

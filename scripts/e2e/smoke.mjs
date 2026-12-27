#!/usr/bin/env node
/**
 * Life Handbook 3.0.6 关键路径冒烟 + PWA 离线烟测 + IndexedDB 升级测试。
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

const modalCount = (page) => page.locator('.v3-modal').count();
const topModal = (page) => page.locator('.v3-modal').last();
const statNums = async (page) =>
  (await page.locator('[data-home-section="today"] .dash-stat strong').allTextContents()).map((text) =>
    text.trim(),
  );
// 3.2：日期节日/未来几天/快捷入口收进「更多」details，点快捷入口前先展开。
async function openMore(page) {
  const more = page.locator('[data-home-section="more"]');
  if ((await more.count()) && !(await more.evaluate((el) => el.open))) {
    await more.locator('summary').click();
  }
}
const fieldIn = (scope, label) =>
  scope.locator('label.field', { hasText: label }).locator('input, select, textarea').first();
async function waitModals(page, count) {
  await page.waitForFunction((n) => document.querySelectorAll('.v3-modal').length === n, count);
}
async function closeTopModal(page) {
  const before = await modalCount(page);
  await topModal(page).locator('.v3-modal-head .v3-icon-btn').click();
  await page.waitForFunction((n) => document.querySelectorAll('.v3-modal').length < n, before);
}

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const pad2 = (n) => String(n).padStart(2, '0');
const keyOfDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const smokeNow = new Date();
const dayKeyAt = (offset) => keyOfDate(new Date(smokeNow.getFullYear(), smokeNow.getMonth(), smokeNow.getDate() + offset));

async function eventRecordsByTitle(page, title) {
  return page.evaluate(async (wanted) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('life-handbook-3');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const rows = await new Promise((resolve, reject) => {
      const req = db.transaction('events', 'readonly').objectStore('events').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows
      .filter((row) => row.title === wanted)
      .map((row) => ({
        id: row.id,
        date: row.date,
        endDate: row.endDate ?? null,
        allDay: row.allDay,
        startTime: row.startTime,
        endTime: row.endTime,
      }));
  }, title);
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
  const ts = Date.now();

  try {
    // —— A. 手机尺寸主流程：首页工作台 ——
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'zh-CN',
      permissions: ['geolocation'],
      geolocation: { latitude: 31.2222, longitude: 121.4581 },
    });
    const page = await context.newPage();
    await page.route('**/sw.js', (route) => route.abort());
    // 逆地理编码在冒烟里固定返回上海，不依赖外网。
    await page.route('**/api.bigdatacloud.net/**', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          city: '上海',
          locality: '浦东新区',
          principalSubdivision: '上海市',
          countryCode: 'CN',
        }),
      }),
    );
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
    check(
      '首次打开直接进今天页，没有开局引导',
      (await page.locator('.tab.on').innerText()).trim() === '今天' &&
        (await page.locator('.intro, .build-card, .tips-card, .ys-sheet').count()) === 0,
    );
    check('四个页签都是贴纸线性图标', (await page.locator('.tab svg.tab-ico').count()) === 4);

    // 首页结构与顺序（3.1 个人生活仪表盘）
    const sectionOrder = await page.locator('[data-home-section]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-home-section')),
    );
    check(
      '首页模块顺序（3.2）：日期天气 → 每日一问 → 记忆回放 → 今日安排 → 连续性 → 更多',
      JSON.stringify(sectionOrder) ===
        JSON.stringify(['head', 'question', 'memory', 'today', 'continuity', 'more']),
      sectionOrder.join(' → '),
    );
    check(
      '每日一问有题目与输入框，记忆回放无数据显空状态，连续性数字为真实 0',
      (await page.locator('[data-home-section="question"] h2').innerText()).length > 4 &&
        (await page.locator('[data-home-section="question"] input').count()) === 1 &&
        (await page.locator('[data-home-section="memory"]').innerText()).includes('还没有可以回放的记忆') &&
        (await page.locator('[data-home-section="continuity"] .dash-stat strong').allTextContents())
          .map((t) => t.trim())
          .join('/') === '0/0/0',
    );
    // 回答每日一问后显示已答状态
    await page.locator('[data-home-section="question"] input').fill('冒烟回答：今天很好');
    await page.locator('[data-home-section="question"] button', { hasText: '记下' }).click();
    await page.waitForFunction(() =>
      document.querySelector('[data-home-section="question"]')?.textContent?.includes('今天已回答'),
    );
    check('每日一问可回答并显示已答', true);
    await openMore(page);
    const themeState = await page.evaluate(() => ({
      skin: document.documentElement.dataset.skin,
      theme: document.documentElement.dataset.theme,
      preset: localStorage.getItem('lc_theme_preset_v1'),
      mode: localStorage.getItem('lc_theme_v1'),
    }));
    check(
      '首次安装默认星云深色主题（nebula / auto）',
      themeState.skin === 'nebula' && themeState.theme === 'dark' && themeState.preset === 'nebula' && themeState.mode === 'auto',
      JSON.stringify(themeState),
    );
    const oldLook = await page.evaluate(() => ({
      bodyImage: getComputedStyle(document.body).backgroundImage,
      wordmark: Boolean(document.querySelector('.dash-brand .brand-mark')),
      sticker: Boolean(document.querySelector('.dash-brand .sticker-pal')),
      navIcons: document.querySelectorAll('.tabs .tab .tab-ico').length,
      shortcutIcons: document.querySelectorAll('.dash-shortcuts .tab-ico').length,
    }));
    check(
      '首页沿用旧版点阵背景、手绘字标与贴纸图标',
      oldLook.bodyImage.includes('radial-gradient') && oldLook.wordmark && oldLook.sticker && oldLook.navIcons === 4 && oldLook.shortcutIcons === 4,
      JSON.stringify({ dots: oldLook.bodyImage.includes('radial-gradient'), wordmark: oldLook.wordmark, sticker: oldLook.sticker, navIcons: oldLook.navIcons, shortcutIcons: oldLook.shortcutIcons }),
    );
    check(
      '首页顶部有日期、星期、农历与英文日期行',
      (await page.locator('.dash-head h1').innerText()).includes('今天，星期') &&
        (await page.locator('.dash-head-en').innerText()).includes('TODAY') &&
        (await page.locator('.dash-date-cn').innerText()).includes('农历'),
    );
    const weatherInitial = await page.locator('.dash-weather').innerText();
    const weatherFutureInitial = await page.locator('.dash-weather-future').innerText();
    check(
      '首页天气在未选择城市时显示真实提示，不显示虚构天气或温度',
      weatherInitial.includes('未选择城市') &&
        !/[°℃]|晴|多云|小雨|大雨|降雪|风/.test(weatherInitial) &&
        weatherFutureInitial.includes('选择城市后查看'),
    );
    check('首页有今日概览三项', (await page.locator('[data-home-section="today"] .dash-overview .dash-stat').count()) === 3);
    check('新用户今日概览数字全为真实 0', JSON.stringify(await statNums(page)) === JSON.stringify(['0', '0', '0']), (await statNums(page)).join('/'));
    const toolLabels = (await page.locator('.dash-shortcut strong').allTextContents()).map((t) => t.trim());
    check(
      '快捷入口为当前真实可用能力：日历 / 待办 / 购物 / 记录生活',
      JSON.stringify(toolLabels) === JSON.stringify(['日历', '待办', '购物', '记录生活']),
      toolLabels.join('·'),
    );
    check(
      '今天是什么日子展示农历与日期事实（不把国际纪念日冒充法定假日）',
      (await page.locator('.dash-more .dash-lunar').innerText()).includes('农历') &&
        (await page.locator('[data-home-section="more"]').count()) === 1 &&
        (await page.locator('.v3-home-advice, .v3-home-insp-list').count()) === 0,
    );
    await page.locator('.tabs .tab', { hasText: '我的' }).click();
    const holidaySetting = page.locator('[data-settings-section="holiday-region"]');
    await holidaySetting.waitFor();
    check(
      '我的设置包含节日日历地区（中国/日本可独立开关）',
      (await holidaySetting.locator('.chip').count()) === 2 &&
        (await holidaySetting.locator('.chip.on').count()) === 1,
    );
    await holidaySetting.locator('.chip', { hasText: '日本' }).click();
    await page.waitForFunction(() => document.querySelectorAll('[data-settings-section="holiday-region"] .chip.on').length === 2);
    check('中国和日本节日地区可以同时开启', (await holidaySetting.locator('.chip.on').count()) === 2);
    await holidaySetting.locator('.chip', { hasText: '中国' }).click();
    await page.waitForFunction(() => {
      const chips = [...document.querySelectorAll('[data-settings-section="holiday-region"] .chip')];
      return chips.length === 2 && !chips[0].classList.contains('on') && chips[1].classList.contains('on');
    });
    check('节日地区只保留日本时中国关闭', (await holidaySetting.locator('.chip.on').innerText()).includes('日本'));
    await holidaySetting.locator('.chip', { hasText: '中国' }).click();
    await page.waitForFunction(() => document.querySelectorAll('[data-settings-section="holiday-region"] .chip.on').length === 2);
    // 3.3 天气只用手机定位：无手动选城列表；模拟 GPS 在上海，点定位后当前城市应为上海
    const weatherSetting = page.locator('[data-settings-section="weather-city"]');
    check('天气设置无手动选城列表', (await weatherSetting.locator('.chip').count()) === 0);
    await weatherSetting.locator('button', { hasText: '获取手机定位' }).click();
    await page.waitForFunction(() =>
      document
        .querySelector('[data-settings-section="weather-city"]')
        ?.textContent?.includes('当前城市：上海'),
    );
    check(
      '获取手机定位可设为当前城市',
      (await weatherSetting.innerText()).includes('手机定位'),
    );
    await weatherSetting.locator('button', { hasText: '清除定位城市' }).click();
    await page.waitForFunction(() =>
      document.querySelector('[data-settings-section="weather-city"]')?.textContent?.includes('尚未定位'),
    );
    check('定位城市可清除', true);
    await page.locator('.tabs .tab', { hasText: '今天' }).click();
    await page.waitForSelector('.dash-home');

    // —— 待办：新增、排序、编辑、逾期、完成、恢复、删除 ——
    const TODO1 = `冒烟待办A ${ts}`;
    const TODO2 = `冒烟待办B ${ts}`;
    const TODO1_EDITED = `${TODO1} 已编辑`;
    const OVERDUE = `冒烟逾期 ${ts}`;
    const todoQuick = page.locator('.dash-todos .v3-home-quick-add input');
    await todoQuick.fill(TODO1);
    await page.locator('.dash-todos .v3-home-quick-add button', { hasText: '添加' }).click();
    await page.waitForFunction((text) => document.querySelector('.dash-todos')?.textContent?.includes(text), TODO1);
    await todoQuick.fill(TODO2);
    await page.locator('.dash-todos .v3-home-quick-add button', { hasText: '添加' }).click();
    await page.waitForFunction((text) => document.querySelector('.dash-todos')?.textContent?.includes(text), TODO2);
    check('快速添加待办出现在今日待办并同步首页数字', (await statNums(page))[0] === '2', (await statNums(page))[0]);

    let activeTitles = await page.locator('.dash-todos .v3-todo-row:not(.is-done) .v3-todo-title').allTextContents();
    check('待办按添加顺序排列', activeTitles[0] === TODO1 && activeTitles[1] === TODO2, activeTitles.join(' / '));
    // 排序在「全部待办」列表中操作，避免首页信息过热；排序后首页顺序同步。
    await page.locator('.dash-stat[aria-label^="今日待办"]').click();
    await waitModals(page, 1);
    let todoModal = topModal(page);
    await todoModal.locator('.v3-todo-row', { hasText: TODO1 }).locator('button[aria-label="下移待办"]').click();
    await page.waitForFunction(
      ([a, b]) => {
        const titles = [...document.querySelectorAll('.v3-modal .v3-todo-row:not(.is-done) .v3-todo-title')].map((el) => el.textContent);
        return titles[0] === b && titles[1] === a;
      },
      [TODO1, TODO2],
    );
    check('待办支持调整排序', true);
    await closeTopModal(page);
    await page.waitForFunction(
      ([a, b]) => {
        const titles = [...document.querySelectorAll('.dash-todos .v3-todo-row:not(.is-done) .v3-todo-title')].map((el) => el.textContent);
        return titles[0] === b && titles[1] === a;
      },
      [TODO1, TODO2],
    );

    await page.locator('.dash-todos .v3-todo-row', { hasText: TODO1 }).locator('button[aria-label="编辑待办"]').click();
    await waitModals(page, 1);
    let modal = topModal(page);
    await modal.locator('input[type=text]').fill(TODO1_EDITED);
    await modal.locator('select').selectOption('high');
    await modal.locator('textarea').fill('记得带账单');
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    const editedRowText = await page.locator('.dash-todos .v3-todo-row', { hasText: TODO1_EDITED }).innerText();
    check('待办可编辑标题、优先级和备注', editedRowText.includes('重要') && editedRowText.includes('记得带账单'));

    await page.locator('.dash-todo-done-line .dash-more-link').click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=text]').fill(OVERDUE);
    await modal.locator('input[type=date]').fill('2026-12-20');
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    check('逾期待办清晰但克制地展示', (await page.locator('.dash-overdue').innerText()).includes(OVERDUE) && (await page.locator('[data-home-section="today"] .dash-overview').innerText()).includes('1 项逾期'));
    check('逾期待办不计入今日待办数量', (await statNums(page))[0] === '2');

    await page.locator('.dash-todos .v3-todo-row', { hasText: TODO2 }).locator('.v3-check').click();
    await page.waitForFunction(() => document.querySelector('.dash-todo-done-line')?.textContent?.includes('今天已完成 1 项'));
    check('完成待办后进入今天已完成统计，数量同步', (await statNums(page))[0] === '1' && (await page.locator('.dash-todo-done-line').innerText()).includes('今天已完成 1 项'));
    // 在全部待办中恢复未完成。
    await page.locator('.dash-stat[aria-label^="今日待办"]').click();
    await waitModals(page, 1);
    todoModal = topModal(page);
    await todoModal.locator('.v3-todo-row', { hasText: TODO2 }).locator('.v3-check').click();
    await page.waitForFunction(
      (text) => document.querySelector('.v3-modal')?.textContent?.includes(`今天未完成 · ${2}`) && document.querySelector('.v3-modal')?.textContent?.includes(text),
      TODO2,
    );
    await closeTopModal(page);
    check('待办可恢复未完成', (await statNums(page))[0] === '2');

    await page.locator('.dash-overdue .v3-todo-row', { hasText: OVERDUE }).locator('button', { hasText: '移到今天' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.dash-overdue').length === 0);
    check('逾期待办可一键移到今天', (await statNums(page))[0] === '3', (await statNums(page))[0]);

    await page.locator('.dash-todos .v3-todo-row', { hasText: OVERDUE }).locator('button[aria-label="删除待办"]').click();
    await page.locator('.dash-todos .v3-todo-confirm button', { hasText: '删除' }).click();
    await page.waitForFunction((text) => !document.querySelector('.dash-todos')?.textContent?.includes(text), OVERDUE);
    check('删除待办后列表与数字同步', (await statNums(page))[0] === '2');

    await page.locator('.dash-stat[aria-label^="今日待办"]').click();
    await waitModals(page, 1);
    check('全部待办列表支持筛选切换', (await topModal(page).locator('.v3-todo-tabs button').count()) === 4 && (await topModal(page).locator('.v3-todo-row').count()) >= 2);
    await closeTopModal(page);

    // —— 日程：新增、全天、校验、编辑、删除、日历视图 ——
    const EVENT1 = `冒烟日程 ${ts}`;
    const EVENT1_EDITED = `${EVENT1} 已改`;
    const EVENT_ALL = `全天日程 ${ts}`;
    const CAL_TODO = `日历待办 ${ts}`;
    const CAL_EVENT = `日历日程 ${ts}`;
    const addEventBtn = page.locator('[data-home-section="today"] .dash-head-actions button', { hasText: '日程' });
    await addEventBtn.click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=text]').nth(0).fill(EVENT1);
    await modal.locator('input[type=time]').nth(0).fill('14:00');
    await modal.locator('input[type=time]').nth(1).fill('15:30');
    await modal.locator('input[type=text]').nth(1).fill('会议室');
    await modal.locator('textarea').fill('带资料');
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    const eventRowText = await page.locator('.dash-events .v3-event-row', { hasText: EVENT1 }).innerText();
    check('创建有开始和结束时间的日程并显示在首页', eventRowText.includes('14:00–15:30') && eventRowText.includes('会议室') && (await statNums(page))[1] === '1');

    await addEventBtn.click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    check('日程表单有必填校验', (await modal.locator('.v3-form-error').innerText()).includes('写下日程标题'));
    await modal.locator('input[type=text]').nth(0).fill(EVENT_ALL);
    await modal.locator('.v3-check-inline input[type=checkbox]').check();
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    const todayEventTitles = await page.locator('.dash-events .v3-event-title').allTextContents();
    check('全天日程排在当天最前并标记全天', todayEventTitles[0] === EVENT_ALL && (await page.locator('.dash-events .v3-event-row', { hasText: EVENT_ALL }).innerText()).includes('全天'), todayEventTitles.join(' / '));
    check('同一天可存在多条日程，首页数字同步', (await statNums(page))[1] === '2');

    await page.locator('.dash-events .v3-event-row', { hasText: EVENT1 }).locator('button[aria-label="编辑日程"]').click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=text]').nth(0).fill(EVENT1_EDITED);
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    check('日程可编辑', (await page.locator('.dash-events').innerText()).includes(EVENT1_EDITED));

    await page.locator('.dash-events .v3-event-row', { hasText: EVENT_ALL }).locator('button[aria-label="删除日程"]').click();
    await page.locator('.dash-events .v3-todo-confirm button', { hasText: '删除' }).click();
    await page.waitForFunction((text) => !document.querySelector('.dash-events')?.textContent?.includes(text), EVENT_ALL);
    check('删除日程不会误删待办', (await statNums(page))[1] === '1' && (await page.locator('.dash-todos').innerText()).includes(TODO1_EDITED));

    await page.locator('[data-home-section="today"] .dash-head-actions button', { hasText: '日历' }).click();
    await waitModals(page, 1);
    const calModal = topModal(page);
    check('完整日历有三种视图', (await calModal.locator('.v3-cal-views button').count()) === 3);
    check('月视图渲染 42 个日期格并显示当天待办与日程标记', (await calModal.locator('.v3-cal-cell').count()) === 42 && (await calModal.locator('.v3-cal-cell.is-today .v3-cal-dot').count()) === 2);
    const periodBefore = (await calModal.locator('.v3-cal-period').innerText()).trim();
    await calModal.locator('button[aria-label="下一月"]').click();
    const periodNext = (await calModal.locator('.v3-cal-period').innerText()).trim();
    await calModal.locator('button[aria-label="上一月"]').click();
    const periodBack = (await calModal.locator('.v3-cal-period').innerText()).trim();
    check('日历支持上一月 / 下一月切换', periodNext !== periodBefore && periodBack === periodBefore, `${periodBefore} → ${periodNext} → ${periodBack}`);

    await calModal.locator('.v3-cal-views button', { hasText: '周视图' }).click();
    check('周视图显示 7 天', (await calModal.locator('.v3-cal-week-cell').count()) === 7);
    await calModal.locator('.v3-cal-views button', { hasText: '日视图' }).click();
    check('日视图显示当天日期与安排', (await calModal.locator('.v3-cal-dayhero').count()) === 1 && (await calModal.locator('.v3-cal-panel').innerText()).includes(EVENT1_EDITED));
    await calModal.locator('.v3-cal-views button', { hasText: '月视图' }).click();

    // 点击另一个日期 → 查看当天安排 → 从该日期创建待办与日程
    const otherCell = calModal.locator('.v3-cal-cell:not(.is-out):not(.is-today)').nth(5);
    const otherLabel = await otherCell.getAttribute('aria-label');
    await otherCell.click();
    await calModal.locator('.v3-cal-panel-actions button', { hasText: '待办' }).click();
    await waitModals(page, 2);
    let nested = topModal(page);
    await nested.locator('input[type=text]').fill(CAL_TODO);
    const calTodoDate = await nested.locator('input[type=date]').inputValue();
    await nested.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 1);
    check('从日历日期直接创建待办并归属该日', calTodoDate.length === 10 && (await calModal.locator('.v3-cal-panel').innerText()).includes(CAL_TODO), `${otherLabel ?? ''} → ${calTodoDate}`);

    await calModal.locator('.v3-cal-panel-actions button', { hasText: '日程' }).click();
    await waitModals(page, 2);
    nested = topModal(page);
    await nested.locator('input[type=text]').nth(0).fill(CAL_EVENT);
    await nested.locator('.v3-check-inline input[type=checkbox]').check();
    await nested.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 1);
    check('从日历日期直接创建日程并显示在当天面板', (await calModal.locator('.v3-cal-panel').innerText()).includes(CAL_EVENT) && (await calModal.locator('.v3-cal-panel').innerText()).includes('全天'));
    await calModal.locator('button', { hasText: '回到今天' }).click();
    check('点击回到今天恢复今天安排', (await calModal.locator('.v3-cal-panel').innerText()).includes(EVENT1_EDITED));
    await calModal.locator('.v3-modal-foot button', { hasText: '关闭' }).click();
    await waitModals(page, 0);
    check('其它日期创建的待办 / 日程不混入今天', (await statNums(page))[0] === '2' && (await statNums(page))[1] === '1');

    // —— 跨天日程：单条记录、跨天覆盖、编辑/删除、日历节日/节气展示 ——
    const CROSS = `跨天日程 ${ts}`;
    const d0 = dayKeyAt(0);
    const d1 = dayKeyAt(1);
    const d2 = dayKeyAt(2);
    const d3 = dayKeyAt(3);
    await page.locator('[data-home-section="today"] .dash-head-actions button', { hasText: '日程' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=text]').nth(0).fill(CROSS);
    const eventDateInputs = modal.locator('input[type=date]');
    check(
      '日程编辑器区分开始日期与结束日期',
      (await eventDateInputs.count()) === 2 &&
        (await eventDateInputs.nth(0).inputValue()) === d0 &&
        (await eventDateInputs.nth(1).inputValue()) === d0,
      `${await eventDateInputs.nth(0).inputValue()} → ${await eventDateInputs.nth(1).inputValue()}`,
    );
    await eventDateInputs.nth(1).fill(d2);
    await modal.locator('.v3-check-inline input[type=checkbox]').check();
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    let crossRows = await eventRecordsByTitle(page, CROSS);
    const crossId = crossRows[0]?.id;
    check(
      '跨三天日程数据库只有一条记录和一个 ID',
      crossRows.length === 1 && crossRows[0].date === d0 && crossRows[0].endDate === d2 && Boolean(crossId),
      JSON.stringify(crossRows),
    );
    check(
      '今日日程识别跨天事件并显示开始日上下文',
      (await page.locator('.dash-events .v3-event-row', { hasText: CROSS }).innerText()).includes('全天 · 第 1/3 天'),
    );
    await openMore(page);
    const upcomingCross = await page.locator('.dash-upcoming .v3-event-row', { hasText: CROSS }).allInnerTexts();
    check(
      '未来 7 天包含进行中的跨天事件且只出现一条并显示完整日期范围',
      upcomingCross.length === 1 && upcomingCross[0].includes('–') && upcomingCross[0].includes('全天'),
      upcomingCross[0] ?? '',
    );

    await page.locator('[data-home-section="today"] .dash-head-actions button', { hasText: '日历' }).click();
    await waitModals(page, 1);
    const crossCal = topModal(page);
    const monthCrossDots = await Promise.all(
      [d0, d1, d2].map(async (d) => (await crossCal.locator(`.v3-cal-cell[data-date="${d}"] .v3-cal-dot-event`).count()) >= 1),
    );
    check('月视图跨天事件在三个涉及日期都显示标记', monthCrossDots.every(Boolean));
    await crossCal.locator(`.v3-cal-cell[data-date="${d1}"]`).click();
    check(
      '月视图从中间日期打开只显示同一条事件与持续中上下文',
      (await crossCal.locator('.v3-cal-panel .v3-event-row', { hasText: CROSS }).count()) === 1 &&
        (await crossCal.locator('.v3-cal-panel').innerText()).includes('持续中 · 第 2/3 天'),
    );

    await crossCal.locator('.v3-cal-views button', { hasText: '周视图' }).click();
    const weekDot = async (d) =>
      (await crossCal.locator(`.v3-cal-week-cell[data-date="${d}"] .v3-cal-dot-event`).count()) >= 1;
    const weekCrossDots = await Promise.all([d0, d1, d2].map(weekDot));
    // 跨天三天可能跨自然周（如周六开始到下周一结束）：不在当前周的日期翻周再查，查完翻回。
    for (const [index, label, back] of [
      [0, '上一周', '下一周'],
      [2, '下一周', '上一周'],
    ]) {
      const d = [d0, d1, d2][index];
      if (!weekCrossDots[index] && (await crossCal.locator(`.v3-cal-week-cell[data-date="${d}"]`).count()) === 0) {
        await crossCal.locator(`button[aria-label="${label}"]`).click();
        weekCrossDots[index] = await weekDot(d);
        await crossCal.locator(`button[aria-label="${back}"]`).click();
      }
    }
    check('周视图跨天事件在涉及日期都显示标记', weekCrossDots.every(Boolean), `${d0}/${d1}/${d2}`);
    await crossCal.locator(`.v3-cal-week-cell[data-date="${d1}"]`).click();
    check(
      '周视图选中中间日期只显示一条同 ID 事件',
      (await crossCal.locator('.v3-cal-panel .v3-event-row', { hasText: CROSS }).count()) === 1 &&
        (await crossCal.locator('.v3-cal-panel').innerText()).includes('持续中 · 第 2/3 天'),
    );

    await crossCal.locator('.v3-cal-views button', { hasText: '日视图' }).click();
    check(
      '日视图显示同一条跨天事件、农历与持续中上下文',
      (await crossCal.locator('.v3-cal-panel .v3-event-row', { hasText: CROSS }).count()) === 1 &&
        (await crossCal.locator('.v3-cal-panel').innerText()).includes('持续中 · 第 2/3 天') &&
        (await crossCal.locator('.v3-cal-dayhero').innerText()).includes('农历'),
    );

    await crossCal.locator('.v3-cal-panel .v3-event-row', { hasText: CROSS }).locator('button[aria-label="编辑日程"]').click();
    await waitModals(page, 2);
    nested = topModal(page);
    check(
      '从中间日期编辑带入原始起止日期',
      (await nested.locator('input[type=date]').nth(0).inputValue()) === d0 &&
        (await nested.locator('input[type=date]').nth(1).inputValue()) === d2,
    );
    await nested.locator('input[type=date]').nth(1).fill(d3);
    await nested.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 1);
    crossRows = await eventRecordsByTitle(page, CROSS);
    check(
      '从中间日期编辑一次后所有日期同步且仍为一条记录',
      crossRows.length === 1 && crossRows[0].id === crossId && crossRows[0].endDate === d3,
      JSON.stringify(crossRows),
    );
    check(
      '编辑后当前中间日期同步更新持续天数',
      (await crossCal.locator('.v3-cal-panel').innerText()).includes('持续中 · 第 2/4 天'),
    );

    await crossCal.locator('.v3-cal-views button', { hasText: '月视图' }).click();
    check(
      '编辑后新的结束日期在月视图出现标记',
      (await crossCal.locator(`.v3-cal-cell[data-date="${d3}"] .v3-cal-dot-event`).count()) >= 1,
    );
    await crossCal.locator(`.v3-cal-cell[data-date="${d3}"]`).click();
    check(
      '结束日期显示结束日上下文',
      (await crossCal.locator('.v3-cal-panel').innerText()).includes('全天 · 第 4/4 天'),
    );
    await crossCal.locator('.v3-cal-panel .v3-event-row', { hasText: CROSS }).locator('button[aria-label="删除日程"]').click();
    await crossCal.locator('.v3-cal-panel .v3-todo-confirm button', { hasText: '删除' }).click();
    await page.waitForFunction((text) => !document.querySelector('.v3-cal-panel')?.textContent?.includes(text), CROSS);
    check(
      '从任意一天删除跨天日程整条消失且数据库无残留',
      (await eventRecordsByTitle(page, CROSS)).length === 0,
    );
    const monthAfterDeleteDots = await Promise.all(
      [d1, d2, d3].map(async (d) => (await crossCal.locator(`.v3-cal-cell[data-date="${d}"] .v3-cal-dot-event`).count()) === 0),
    );
    check('删除后各关联日期均不再显示该日程标记', monthAfterDeleteDots.every(Boolean));

    // 日历里的农历 / 节气 / 国际纪念日 / 中国法定节假日 / 日本法定休息日
    const solarTermCell = crossCal.locator('.v3-cal-cell[data-date="2026-12-07"]');
    check(
      '月视图日期格显示农历短标签与节气短名',
      (await solarTermCell.locator('.v3-cal-fact.is-term').innerText()).trim() === '大雪' &&
        (await solarTermCell.locator('.v3-cal-fact').count()) >= 1,
    );
    await solarTermCell.click();
    const solarTermFacts = await crossCal.locator('.v3-cal-date-facts').innerText();
    check(
      '选中日期详情展示农历与完整节气分类，节气不冒充法定假日',
      (await crossCal.locator('.v3-cal-date-lunar').innerText()).includes('农历') &&
        solarTermFacts.includes('大雪') &&
        solarTermFacts.includes('节气') &&
        !solarTermFacts.includes('法定节假日'),
      solarTermFacts.replace(/\s+/g, ' ').slice(0, 120),
    );

    const humanRightsCell = crossCal.locator('.v3-cal-cell[data-date="2026-12-10"]');
    const humanRightsMonthText = (await humanRightsCell.locator('.v3-cal-fact').allInnerTexts()).join(' ');
    check('国际纪念日不在月视图日期格占用空间', !humanRightsMonthText.includes('世界人权日'), humanRightsMonthText);
    await humanRightsCell.click();
    const humanRightsFacts = await crossCal.locator('.v3-cal-date-facts').innerText();
    check(
      '国际纪念日只在选中日期详情显示并标注非假日',
      humanRightsFacts.includes('世界人权日') && humanRightsFacts.includes('国际 · 国际纪念日'),
    );

    const newYearCell = crossCal.locator('.v3-cal-cell[data-date="2027-01-01"]');
    check(
      '月格只显示一个跨中日元旦短标签',
      (await newYearCell.locator('.v3-cal-fact').count()) === 1 &&
        (await newYearCell.locator('.v3-cal-fact').innerText()).includes('元旦'),
    );
    await newYearCell.click();
    const newYearFacts = await crossCal.locator('.v3-cal-date-facts').innerText();
    check(
      '选中日详情区分中国法定节假日与日本法定休息日',
      newYearFacts.includes('中国 · 法定节假日') &&
        newYearFacts.includes('日本 · 日本法定休息日') &&
        newYearFacts.includes('元旦'),
      newYearFacts.replace(/\s+/g, ' ').slice(0, 160),
    );

    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(120);
    const cal320 = await crossCal.evaluate((el) => ({
      modal: el.scrollWidth - el.clientWidth,
      cells: Math.max(...[...el.querySelectorAll('.v3-cal-cell')].map((c) => c.scrollWidth - c.clientWidth)),
    }));
    check('320px 日历月视图无横向溢出', cal320.modal <= 0 && cal320.cells <= 0, JSON.stringify(cal320));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);

    await crossCal.locator('.v3-modal-foot button', { hasText: '关闭' }).click();
    await waitModals(page, 0);
    check('跨天日程删除后首页数字恢复', JSON.stringify(await statNums(page)) === JSON.stringify(['2', '1', '1']), (await statNums(page)).join('/'));

    // —— 购物清单 ——
    const SHOP_LIST = `冒烟购物 ${ts}`;
    const SHOP_MILK = `牛奶${ts}`;
    const SHOP_BREAD = `面包${ts}`;
    const SHOP_APPLE = `苹果${ts}`;
    const SHOP2 = `第二清单 ${ts}`;
    await openMore(page);
    await page.locator('.dash-shortcut', { hasText: '购物' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    check('没有购物清单时先引导创建', (await modal.locator('.v3-shop-create').count()) === 1);
    await modal.locator('.v3-shop-create input').fill(SHOP_LIST);
    await modal.locator('.v3-shop-create button', { hasText: '创建购物清单' }).click();
    await modal.locator('.v3-shop-head').waitFor();
    await fieldIn(modal, '商品名称').fill(SHOP_MILK);
    await fieldIn(modal, '数量').fill('2');
    await fieldIn(modal, '单位').fill('盒');
    await fieldIn(modal, '价格').fill('12.5');
    await fieldIn(modal, '备注').fill('低脂');
    await modal.locator('.v3-shop-add-card button', { hasText: '添加商品' }).click();
    await modal.locator('.v3-shop-row', { hasText: SHOP_MILK }).waitFor();
    check('购物清单支持名称、数量、单位、价格、备注', (await modal.locator('.v3-shop-row', { hasText: SHOP_MILK }).innerText()).includes('×2 盒 · ¥12.5'));
    await fieldIn(modal, '商品名称').fill(SHOP_BREAD);
    await modal.locator('.v3-shop-add-card button', { hasText: '添加商品' }).click();
    await modal.locator('.v3-shop-row', { hasText: SHOP_BREAD }).waitFor();
    await modal.locator('.v3-shop-row', { hasText: SHOP_BREAD }).locator('.v3-check').click();
    await page.waitForFunction((text) => document.querySelector('.v3-shop-row.is-done')?.textContent?.includes(text), SHOP_BREAD);
    check('勾选已购买后移到已购买分组', (await modal.locator('.v3-shop-head').innerText()).includes('待购买 1 / 共 2 项'));
    await modal.locator('.v3-shop-row', { hasText: SHOP_BREAD }).locator('.v3-check').click();
    await page.waitForFunction(() => document.querySelectorAll('.v3-shop-row.is-done').length === 0);
    check('取消已购买恢复待购买', (await modal.locator('.v3-shop-head').innerText()).includes('待购买 2 / 共 2 项'));

    await modal.locator('.v3-shop-row', { hasText: SHOP_MILK }).locator('button[aria-label="编辑商品"]').click();
    await waitModals(page, 2);
    nested = topModal(page);
    await fieldIn(nested, '数量').fill('3');
    await fieldIn(nested, '价格').fill('15');
    await nested.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 1);
    check('修改商品数量与价格', (await modal.locator('.v3-shop-row', { hasText: SHOP_MILK }).innerText()).includes('×3 盒 · ¥15'));

    await fieldIn(modal, '商品名称').fill(SHOP_APPLE);
    await modal.locator('.v3-shop-add-card button', { hasText: '添加商品' }).click();
    await modal.locator('.v3-shop-row', { hasText: SHOP_APPLE }).waitFor();
    check('购物清单内可快速添加商品并同步数量', (await modal.locator('.v3-shop-head').innerText()).includes('待购买 3 / 共 3 项'));
    await modal.locator('.v3-shop-row', { hasText: SHOP_APPLE }).locator('.v3-check').click();
    await page.waitForFunction(() => document.querySelectorAll('.v3-shop-row.is-done').length === 1);
    check('购物清单内可勾选已购买并更新待购买数量', (await modal.locator('.v3-shop-head').innerText()).includes('待购买 2 / 共 3 项'));
    await modal.locator('.v3-modal-foot button', { hasText: '关闭' }).click();
    await waitModals(page, 0);

    // 新建第二个购物清单：最近使用的清单切换到新清单
    await openMore(page);
    await page.locator('.dash-shortcut', { hasText: '购物' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    check('首页购物快捷入口打开最近清单', (await modal.locator('.v3-shop-head').innerText()).includes(SHOP_LIST) && (await modal.locator('.v3-shop-head').innerText()).includes('待购买 2 / 共 3 项'));
    await modal.locator('.v3-modal-foot button', { hasText: '新建清单' }).click();
    await modal.locator('.v3-shop-create input').fill(SHOP2);
    await modal.locator('.v3-shop-create button', { hasText: '创建购物清单' }).click();
    await modal.locator('.v3-shop-head').waitFor();
    await fieldIn(modal, '商品名称').fill('牙膏');
    await modal.locator('.v3-shop-add-card button', { hasText: '添加商品' }).click();
    await modal.locator('.v3-shop-row', { hasText: '牙膏' }).waitFor();
    await modal.locator('.v3-modal-foot button', { hasText: '关闭' }).click();
    await waitModals(page, 0);

    // 快捷入口再次打开时直接落到最近使用的清单
    await openMore(page);
    await page.locator('.dash-shortcut', { hasText: '购物' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    check('购物快捷入口直接打开最近使用的清单', (await modal.locator('.v3-shop-create').count()) === 0 && (await modal.locator('.v3-shop-head').innerText()).includes(SHOP2) && (await modal.locator('.v3-shop-head').innerText()).includes('待购买 1 / 共 1 项'));
    await closeTopModal(page);

    // —— 心愿 / 生活清单入口 / 生活记录 ——
    const WISH = `冒烟心愿 ${ts}`;
    await page.locator('.tabs .tab', { hasText: '生活' }).click();
    await page.waitForSelector('.v3-life');
    await page.locator('.v3-life-tab', { hasText: '心愿清单' }).click();
    check('生活页进入心愿清单', (await page.locator('.v3-life-tab.on').innerText()).includes('心愿清单'));
    await page.locator('.v3-section-title button', { hasText: '添加心愿' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=text]').first().fill(WISH);
    await modal.locator('select').selectOption('other');
    await modal.locator('input[type=text]').nth(1).fill('想养花');
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    await page.waitForSelector('.v3-wish-card');
    check('心愿支持自定义分类并保存', (await page.locator('.v3-wish-list').innerText()).includes(WISH) && (await page.locator('.v3-wish-list').innerText()).includes('想养花'));
    await page.locator('.v3-wish-card', { hasText: WISH }).locator('.v3-wish-check').click();
    await page.waitForFunction(() => document.querySelector('.v3-wish-card.is-done') !== null);
    check('心愿可标记完成并在生活页保留', (await page.locator('.v3-wish-card.is-done').innerText()).includes(WISH));

    await page.locator('.v3-life-tab', { hasText: '生活清单' }).click();
    check(
      '生活页进入生活清单列表并提供新增入口',
      (await page.locator('.v3-life-tab.on').innerText()).includes('生活清单') &&
        (await page.locator('.v3-section-title button', { hasText: '新建清单' }).count()) === 1,
    );
    await page.locator('.tabs .tab', { hasText: '今天' }).click();
    await page.waitForSelector('.dash-home');

    const MOMENT_TEXT = `冒烟生活记录一句话 ${ts}`;
    await openMore(page);
    await page.locator('.dash-shortcut', { hasText: '记录生活' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('textarea').fill(MOMENT_TEXT);
    await modal.locator('.chip', { hasText: '平静' }).click();
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    await page.locator('.tabs .tab', { hasText: '生活' }).click();
    await page.locator('.v3-life-tab', { hasText: '生活片段' }).click();
    await page.waitForSelector('.v3-moment-card');
    check('新增纯文字生活记录并保留在生活 · 生活片段', (await page.locator('.v3-moment-list').innerText()).includes(MOMENT_TEXT));
    await page.locator('.v3-moment-card', { hasText: MOMENT_TEXT }).locator('button', { hasText: '查看' }).click();
    await waitModals(page, 1);
    check('点击生活记录可查看详情', (await topModal(page).locator('.v3-moment-detail').innerText()).includes(MOMENT_TEXT));
    await topModal(page).locator('.v3-modal-foot button', { hasText: '关闭' }).click();
    await waitModals(page, 0);

    // 只上传图片也能记录
    await page.locator('.tabs .tab', { hasText: '今天' }).click();
    await page.waitForSelector('.dash-home');
    await openMore(page);
    await page.locator('.dash-shortcut', { hasText: '记录生活' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=file]').setInputFiles({ name: 'tiny.png', mimeType: 'image/png', buffer: TINY_PNG });
    await modal.locator('.v3-edit-photo').first().waitFor();
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    await page.locator('.tabs .tab', { hasText: '生活' }).click();
    await page.locator('.v3-life-tab', { hasText: '生活片段' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.v3-moment-card .v3-moment-photos').length >= 1);
    check('允许只上传图片完成记录', (await page.locator('.v3-moment-card .v3-moment-photos').count()) >= 1 && (await page.locator('.v3-moment-card .v3-moment-photos img, .v3-moment-card .v3-moment-photos svg').count()) >= 1);
    await page.locator('.tabs .tab', { hasText: '今天' }).click();
    await page.waitForSelector('.dash-home');

    // —— 灵感收藏与旧主流程 ——
    await page.locator('.v3-fab').click();
    await page.waitForSelector('.v3-quick-grid');
    check('全局快捷入口仍是四个动作（添加待办已对接新待办）', (await page.locator('.v3-quick-item').count()) === 4 && (await page.locator('.v3-quick-grid').innerText()).includes('添加待办'));
    await closeTopModal(page);

    await page.locator('.tabs .tab', { hasText: '灵感' }).click();
    await page.waitForSelector('.v3-content-card');
    const firstCardTitle = (await page.locator('.v3-content-title-btn h3').first().innerText()).trim();
    await page.locator('.v3-content-card .v3-fav-btn').first().click();
    await page.waitForFunction(() => document.querySelector('.v3-content-card .v3-fav-btn')?.textContent?.includes('已收藏'));
    await page.locator('.tabs .tab', { hasText: '生活' }).click();
    await page.locator('.v3-life-tab', { hasText: '我的收藏' }).click();
    await page.waitForSelector('.v3-fav-card');
    check('灵感收藏汇总到我的收藏', (await page.locator('.v3-fav-list').innerText()).includes(firstCardTitle));
    await page.locator('.v3-fav-card button', { hasText: '查看内容' }).first().click();
    await page.waitForSelector('.v3-detail');
    check('灵感详情有正文和来源', (await page.locator('.v3-detail-body p').count()) >= 2 && (await page.locator('.v3-source-box').innerText()).includes('来源：'));
    await closeTopModal(page);

    // —— 刷新后数据仍在，首页数字与真实数据一致 ——
    await openApp(page, `${base}/`);
    const homeText = await page.locator('.dash-home').innerText();
    check(
      '刷新后待办、日程仍在首页',
      homeText.includes(TODO1_EDITED) && homeText.includes(EVENT1_EDITED),
    );
    // CAL_TODO 建在过去的日期（12月6日），因此首页第三格“重要提醒”为 1 项逾期；今日待办仍 2 项。
    check('刷新后首页概览数字与真实数据一致', JSON.stringify(await statNums(page)) === JSON.stringify(['2', '1', '1']), (await statNums(page)).join('/'));
    const todoActiveCount = await page.evaluate(
      () => [...document.querySelectorAll('.dash-todos .v3-todo-row:not(.is-done)')].filter((el) => !el.closest('.dash-overdue')).length,
    );
    const eventCount = await page.locator('.dash-events .v3-event-row').count();
    const overdueCount = await page.locator('.dash-overdue .v3-todo-row').count();
    check(
      '首页数字 = 各模块真实列表条数',
      todoActiveCount === Number((await statNums(page))[0]) && eventCount === Number((await statNums(page))[1]) && overdueCount === Number((await statNums(page))[2]),
      `${todoActiveCount}/${eventCount}/${overdueCount}`,
    );
    // 首页精简后，购物 / 心愿 / 生活记录仍保存在生活页，刷新不丢。
    await page.locator('.tabs .tab', { hasText: '生活' }).click();
    await page.locator('.v3-life-tab', { hasText: '生活清单' }).click();
    const shopPersisted = (await page.locator('.v3-life').innerText()).includes(SHOP2);
    await page.locator('.v3-life-tab', { hasText: '心愿清单' }).click();
    const wishPersisted = (await page.locator('.v3-life').innerText()).includes(WISH);
    await page.locator('.v3-life-tab', { hasText: '生活片段' }).click();
    const momentPersisted = (await page.locator('.v3-life').innerText()).includes(MOMENT_TEXT);
    check('刷新后购物、心愿、生活记录数据仍保留在生活页', shopPersisted && wishPersisted && momentPersisted, `${shopPersisted}/${wishPersisted}/${momentPersisted}`);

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
      offlineOpened = (await installPage.locator('.dash-head h1').count()) === 1 && (await installPage.locator('[data-home-section="today"] .dash-stat').count()) === 3;
      const weatherOffline = await installPage.locator('.dash-weather').innerText();
      if (!weatherOffline.includes('未选择城市')) offlineOpened = false;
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
    check('断网后重开仍能进入今天工作台', offlineOpened && offlineTabs === 4, `页签 ${offlineTabs}`);
    check('断网时入口脚本可从缓存读取', offlineAsset > 1000, `${offlineAsset} 字节`);

    // 离线时仍可新增待办，且离线刷新后数据还在
    let offlineTodoOk = false;
    try {
      await installPage.locator('.dash-todos .v3-home-quick-add input').fill(`离线待办 ${ts}`);
      await installPage.locator('.dash-todos .v3-home-quick-add button', { hasText: '添加' }).click();
      await installPage.waitForFunction((text) => document.querySelector('.dash-todos')?.textContent?.includes(text), `离线待办 ${ts}`, { timeout: 8000 });
      await installPage.reload({ waitUntil: 'load', timeout: 15000 });
      await installPage.waitForSelector('.dash-todos', { timeout: 15000 });
      offlineTodoOk = (await installPage.locator('.dash-todos').innerText()).includes(`离线待办 ${ts}`);
    } catch (error) {
      console.warn('offline todo failed', String(error));
    }
    check('离线时可新增待办并在离线重开后保留', offlineTodoOk);
    await installCtx.setOffline(false);
    await installCtx.close();

    // —— D. IndexedDB v1 → v2 升级：旧 3.0 用户数据不丢 ——
    const upgradeCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN' });
    const upgradePage = await upgradeCtx.newPage();
    await upgradePage.route('**/sw.js', (route) => route.abort());
    await upgradePage.addInitScript(() => {
      try {
        localStorage.setItem('lc_install_asked_v1', '9999999999999');
      } catch {
        // ignore
      }
    });
    await upgradePage.goto(`${base}/manifest.webmanifest`, { waitUntil: 'load' });
    await upgradePage.evaluate(async () => {
      await new Promise((resolve, reject) => {
        const req = indexedDB.deleteDatabase('life-handbook-3');
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
        req.onblocked = () => resolve();
      });
      const oldStores = {
        profile: 'id',
        moments: 'id',
        favorites: 'id',
        wishes: 'id',
        lists: 'id',
        listItems: 'id',
        history: 'contentId',
        challengeState: 'challengeId',
        contentCache: 'id',
        preferences: 'id',
        images: 'id',
        intents: 'id',
        dailyMoods: 'date',
        dailySkips: 'id',
        meta: 'key',
      };
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('life-handbook-3', 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          for (const [name, keyPath] of Object.entries(oldStores)) {
            if (!d.objectStoreNames.contains(name)) d.createObjectStore(name, { keyPath });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const iso = '2026-12-20T08:00:00.000Z';
      const tx = db.transaction(['profile', 'moments', 'wishes', 'lists', 'listItems', 'intents', 'preferences'], 'readwrite');
      tx.objectStore('preferences').put({ id: 'app', theme: 'auto', themePreset: 'daylight', notifyDaily: true, displayDensity: 'comfy', networkEnabled: true, feedUrl: './content/feed.json', updatedAt: iso });
      tx.objectStore('profile').put({ id: 'me', nickname: '老用户', bio: '', avatarImageId: null, interests: [], updatedAt: iso });
      tx.objectStore('moments').put({ id: 'mo-old', text: '升级前的片段', imageIds: [], mood: null, tags: [], date: '2026-12-20', createdAt: iso, updatedAt: iso });
      tx.objectStore('wishes').put({ id: 'wi-old', title: '升级前的心愿', category: 'place', imageId: null, note: '', targetDate: null, done: false, completedAt: null, linkedFavoriteId: null, createdAt: iso, updatedAt: iso });
      tx.objectStore('lists').put({ id: 'li-old', name: '升级前的普通清单', category: 'custom', createdAt: iso, updatedAt: iso });
      tx.objectStore('listItems').put({ id: 'it-old', listId: 'li-old', text: '升级前的事项', done: false, order: 0, createdAt: iso, updatedAt: iso });
      tx.objectStore('intents').put({ id: 'in-old', date: '2026-12-20', text: '旧版今天想做的事', done: false, createdAt: iso });
      await new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    });
    await openApp(upgradePage, `${base}/`);
    const upgradeInfo = await upgradePage.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('life-handbook-3');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const names = [...db.objectStoreNames];
      const getAll = (store) =>
        new Promise((resolve, reject) => {
          const req = db.transaction(store, 'readonly').objectStore(store).getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      const prefRows = await getAll('preferences');
      const out = {
        version: db.version,
        names,
        skin: document.documentElement.dataset.skin,
        uiTheme: document.documentElement.dataset.theme,
        lsPreset: localStorage.getItem('lc_theme_preset_v1'),
        lsMode: localStorage.getItem('lc_theme_v1'),
        prefTheme: prefRows[0]?.theme,
        prefPreset: prefRows[0]?.themePreset,
        holidayRegions: prefRows[0]?.holidayRegions,
        moments: (await getAll('moments')).length,
        wishes: (await getAll('wishes')).length,
        lists: (await getAll('lists')).length,
        listItems: (await getAll('listItems')).length,
        intents: (await getAll('intents')).length,
        todos: (await getAll('todos')).length,
        events: (await getAll('events')).length,
      };
      db.close();
      return out;
    });
    check('IndexedDB 从 v1 升级到 v3 并补齐 todos / events / dailyAnswers', upgradeInfo.version === 3 && upgradeInfo.names.includes('todos') && upgradeInfo.names.includes('events') && upgradeInfo.names.includes('dailyAnswers'), `v${upgradeInfo.version} · ${upgradeInfo.names.length} stores`);
    check('升级后旧 3.0 用户数据原样保留', upgradeInfo.moments === 1 && upgradeInfo.wishes === 1 && upgradeInfo.lists === 1 && upgradeInfo.listItems === 1 && upgradeInfo.intents === 1, JSON.stringify(upgradeInfo));
    check(
      '升级后已有用户主题保留（daylight 不被新默认覆盖）并按设备语言补 holidayRegions',
      upgradeInfo.prefPreset === 'daylight' && upgradeInfo.prefTheme === 'auto' && upgradeInfo.skin === 'daylight' && upgradeInfo.uiTheme === 'light' && upgradeInfo.lsPreset === 'daylight' && upgradeInfo.lsMode === 'auto' && JSON.stringify(upgradeInfo.holidayRegions) === JSON.stringify(['CN']),
      JSON.stringify({ skin: upgradeInfo.skin, uiTheme: upgradeInfo.uiTheme, lsPreset: upgradeInfo.lsPreset, lsMode: upgradeInfo.lsMode, holidayRegions: upgradeInfo.holidayRegions }),
    );
    await upgradePage.locator('.tabs .tab', { hasText: '生活' }).click();
    await upgradePage.locator('.v3-life-tab', { hasText: '心愿清单' }).click();
    const oldWishVisible = (await upgradePage.locator('.v3-life').innerText()).includes('升级前的心愿');
    await upgradePage.locator('.v3-life-tab', { hasText: '生活片段' }).click();
    const oldMomentVisible = (await upgradePage.locator('.v3-life').innerText()).includes('升级前的片段');
    check('升级后旧用户的心愿与生活记录仍可在生活页查看', oldWishVisible && oldMomentVisible);
    await upgradePage.locator('.tabs .tab', { hasText: '今天' }).click();
    await upgradePage.waitForSelector('.dash-home');
    check('升级后首页问候使用旧用户昵称', (await upgradePage.locator('.dash-greeting').innerText()).includes('老用户'));
    check('升级后首页数字仍按真实数据计算（新表为空 → 0）', JSON.stringify(await statNums(upgradePage)) === JSON.stringify(['0', '0', '0']));
    await upgradePage.locator('.dash-todos .v3-home-quick-add input').fill('升级后新增待办');
    await upgradePage.locator('.dash-todos .v3-home-quick-add button', { hasText: '添加' }).click();
    await upgradePage.waitForFunction(() => document.querySelector('.dash-todos')?.textContent?.includes('升级后新增待办'));
    const afterUpgrade = await upgradePage.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('life-handbook-3');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const count = (store) =>
        new Promise((resolve, reject) => {
          const req = db.transaction(store, 'readonly').objectStore(store).count();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      const out = { todos: await count('todos'), moments: await count('moments'), wishes: await count('wishes'), lists: await count('lists') };
      db.close();
      return out;
    });
    check('升级后写入新待办不影响旧数据', afterUpgrade.todos === 1 && afterUpgrade.moments === 1 && afterUpgrade.wishes === 1 && afterUpgrade.lists === 1, JSON.stringify(afterUpgrade));
    await upgradeCtx.close();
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
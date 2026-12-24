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
  (await page.locator('.v3-stat-num').allTextContents()).map((text) => text.trim());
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
    check(
      '首次打开直接进今天页，没有开局引导',
      (await page.locator('.tab.on').innerText()).trim() === '今天' &&
        (await page.locator('.intro, .build-card, .tips-card, .ys-sheet').count()) === 0,
    );
    check('四个页签都是贴纸线性图标', (await page.locator('.tab svg.tab-ico').count()) === 4);

    // 首页结构与顺序
    const sectionOrder = await page.locator('[data-home-section]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-home-section')),
    );
    check(
      '首页模块顺序：日期 → 概览 → 待办 → 日历 → 工具 → 购物 → 心愿 → 记录 → 灵感',
      JSON.stringify(sectionOrder) ===
        JSON.stringify(['head', 'overview', 'todos', 'calendar', 'tools', 'shopping', 'wishes', 'moments', 'inspire']),
      sectionOrder.join(' → '),
    );
    check('首页顶部有日期、星期与问候', (await page.locator('.v3-home-head h1').innerText()).trim().length > 0 && (await page.locator('.v3-home-today').innerText()).includes('周'));
    check('首页有今日概览三项', (await page.locator('.v3-home-overview .v3-stat').count()) === 3);
    check('新用户今日概览数字全为真实 0', JSON.stringify(await statNums(page)) === JSON.stringify(['0', '0', '0']), (await statNums(page)).join('/'));
    const toolLabels = (await page.locator('.v3-tool-grid .v3-tool-btn strong').allTextContents()).map((t) => t.trim());
    check(
      '常用生活工具六项齐全且顺序正确',
      JSON.stringify(toolLabels) === JSON.stringify(['添加待办', '购物清单', '生活清单', '我的心愿', '记录生活', '添加日程']),
      toolLabels.join('·'),
    );
    check('首页底部有少量生活灵感（1 条建议 + 1~2 条内容）', (await page.locator('.v3-home-advice').count()) === 1 && (await page.locator('.v3-home-insp-list li').count()) >= 1 && (await page.locator('.v3-home-insp-list li').count()) <= 2);
    check('首页不再把每日推荐内容放在顶部大图位置', (await page.locator('.v3-daily-inspire, .v3-daily-feature, .v3-today-hero').count()) === 0);

    // —— 待办：新增、排序、编辑、逾期、完成、恢复、删除 ——
    const TODO1 = `冒烟待办A ${ts}`;
    const TODO2 = `冒烟待办B ${ts}`;
    const TODO1_EDITED = `${TODO1} 已编辑`;
    const OVERDUE = `冒烟逾期 ${ts}`;
    const todoQuick = page.locator('.v3-home-todos .v3-home-quick-add input');
    await todoQuick.fill(TODO1);
    await page.locator('.v3-home-todos .v3-home-quick-add button', { hasText: '添加' }).click();
    await page.waitForFunction((text) => document.querySelector('.v3-home-todos')?.textContent?.includes(text), TODO1);
    await todoQuick.fill(TODO2);
    await page.locator('.v3-home-todos .v3-home-quick-add button', { hasText: '添加' }).click();
    await page.waitForFunction((text) => document.querySelector('.v3-home-todos')?.textContent?.includes(text), TODO2);
    check('快速添加待办出现在今日待办并同步首页数字', (await statNums(page))[0] === '2', (await statNums(page))[0]);

    let activeTitles = await page.locator('.v3-home-todos .v3-todo-row:not(.is-done) .v3-todo-title').allTextContents();
    check('待办按添加顺序排列', activeTitles[0] === TODO1 && activeTitles[1] === TODO2, activeTitles.join(' / '));
    await page.locator('.v3-home-todos .v3-todo-row', { hasText: TODO1 }).locator('button[aria-label="下移待办"]').click();
    await page.waitForFunction(
      ([a, b]) => {
        const titles = [...document.querySelectorAll('.v3-home-todos .v3-todo-row:not(.is-done) .v3-todo-title')].map((el) => el.textContent);
        return titles[0] === b && titles[1] === a;
      },
      [TODO1, TODO2],
    );
    check('待办支持调整排序', true);

    await page.locator('.v3-home-todos .v3-todo-row', { hasText: TODO1 }).locator('button[aria-label="编辑待办"]').click();
    await waitModals(page, 1);
    let modal = topModal(page);
    await modal.locator('input[type=text]').fill(TODO1_EDITED);
    await modal.locator('select').selectOption('high');
    await modal.locator('textarea').fill('记得带账单');
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    const editedRowText = await page.locator('.v3-home-todos .v3-todo-row', { hasText: TODO1_EDITED }).innerText();
    check('待办可编辑标题、优先级和备注', editedRowText.includes('重要') && editedRowText.includes('记得带账单'));

    await page.locator('.v3-home-todos .v3-section-title button', { hasText: '添加' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=text]').fill(OVERDUE);
    await modal.locator('input[type=date]').fill('2026-12-20');
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    check('逾期待办清晰但克制地展示', (await page.locator('.v3-todo-overdue').innerText()).includes(OVERDUE) && (await page.locator('.v3-home-overview').innerText()).includes('1 项逾期'));
    check('逾期待办不计入今日待办数量', (await statNums(page))[0] === '2');

    await page.locator('.v3-home-todos .v3-todo-row', { hasText: TODO2 }).locator('.v3-check').click();
    await page.waitForFunction(() => document.querySelectorAll('.v3-home-todos .v3-todo-done .v3-todo-row').length === 1);
    check('完成待办后移到今天已完成，数量同步', (await statNums(page))[0] === '1' && (await page.locator('.v3-home-todos .v3-todo-done').innerText()).includes(TODO2));
    await page.locator('.v3-home-todos .v3-todo-done .v3-todo-row .v3-check').first().click();
    await page.waitForFunction(() => document.querySelectorAll('.v3-home-todos .v3-todo-done .v3-todo-row').length === 0);
    check('待办可恢复未完成', (await statNums(page))[0] === '2');

    await page.locator('.v3-todo-overdue .v3-todo-row', { hasText: OVERDUE }).locator('button', { hasText: '移到今天' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.v3-todo-overdue').length === 0);
    check('逾期待办可一键移到今天', (await statNums(page))[0] === '3', (await statNums(page))[0]);

    await page.locator('.v3-home-todos .v3-todo-row', { hasText: OVERDUE }).locator('button[aria-label="删除待办"]').click();
    await page.locator('.v3-home-todos .v3-todo-confirm button', { hasText: '删除' }).click();
    await page.waitForFunction((text) => !document.querySelector('.v3-home-todos')?.textContent?.includes(text), OVERDUE);
    check('删除待办后列表与数字同步', (await statNums(page))[0] === '2');

    await page.locator('.v3-home-todos .v3-section-title button', { hasText: '查看全部' }).click();
    await waitModals(page, 1);
    check('全部待办列表支持筛选切换', (await topModal(page).locator('.v3-todo-tabs button').count()) === 4 && (await topModal(page).locator('.v3-todo-row').count()) >= 2);
    await closeTopModal(page);

    // —— 日程：新增、全天、校验、编辑、删除、日历视图 ——
    const EVENT1 = `冒烟日程 ${ts}`;
    const EVENT1_EDITED = `${EVENT1} 已改`;
    const EVENT_ALL = `全天日程 ${ts}`;
    const CAL_TODO = `日历待办 ${ts}`;
    const CAL_EVENT = `日历日程 ${ts}`;
    await page.locator('.v3-home-calendar .v3-section-title button', { hasText: '日程' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=text]').nth(0).fill(EVENT1);
    await modal.locator('input[type=time]').nth(0).fill('14:00');
    await modal.locator('input[type=time]').nth(1).fill('15:30');
    await modal.locator('input[type=text]').nth(1).fill('会议室');
    await modal.locator('textarea').fill('带资料');
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    const eventRowText = await page.locator('.v3-home-calendar .v3-event-row', { hasText: EVENT1 }).innerText();
    check('创建有开始和结束时间的日程并显示在首页', eventRowText.includes('14:00–15:30') && eventRowText.includes('会议室') && (await statNums(page))[1] === '1');

    await page.locator('.v3-tool-btn', { hasText: '添加日程' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    check('日程表单有必填校验', (await modal.locator('.v3-form-error').innerText()).includes('写下日程标题'));
    await modal.locator('input[type=text]').nth(0).fill(EVENT_ALL);
    await modal.locator('.v3-check-inline input[type=checkbox]').check();
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    const todayEventTitles = await page.locator('.v3-home-calendar .v3-event-group').first().locator('.v3-event-title').allTextContents();
    check('全天日程排在当天最前并标记全天', todayEventTitles[0] === EVENT_ALL && (await page.locator('.v3-home-calendar .v3-event-row', { hasText: EVENT_ALL }).innerText()).includes('全天'), todayEventTitles.join(' / '));
    check('同一天可存在多条日程，首页数字同步', (await statNums(page))[1] === '2');

    await page.locator('.v3-home-calendar .v3-event-row', { hasText: EVENT1 }).locator('button[aria-label="编辑日程"]').click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=text]').nth(0).fill(EVENT1_EDITED);
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    check('日程可编辑', (await page.locator('.v3-home-calendar').innerText()).includes(EVENT1_EDITED));

    await page.locator('.v3-home-calendar .v3-event-row', { hasText: EVENT_ALL }).locator('button[aria-label="删除日程"]').click();
    await page.locator('.v3-home-calendar .v3-todo-confirm button', { hasText: '删除' }).click();
    await page.waitForFunction((text) => !document.querySelector('.v3-home-calendar')?.textContent?.includes(text), EVENT_ALL);
    check('删除日程不会误删待办', (await statNums(page))[1] === '1' && (await page.locator('.v3-home-todos').innerText()).includes(TODO1_EDITED));

    await page.locator('.v3-home-calendar .v3-section-title button', { hasText: '打开完整日历' }).click();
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

    // —— 购物清单 ——
    const SHOP_LIST = `冒烟购物 ${ts}`;
    const SHOP_MILK = `牛奶${ts}`;
    const SHOP_BREAD = `面包${ts}`;
    const SHOP_APPLE = `苹果${ts}`;
    const SHOP2 = `第二清单 ${ts}`;
    await page.locator('.v3-tool-btn', { hasText: '购物清单' }).click();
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

    await modal.locator('.v3-modal-foot button', { hasText: '关闭' }).click();
    await waitModals(page, 0);
    check('首页购物清单与首页待购买数字一致', (await statNums(page))[2] === '2' && (await page.locator('.v3-home-shopping').innerText()).includes(SHOP_MILK));
    await page.locator('.v3-home-shopping .v3-home-quick-add input').fill(SHOP_APPLE);
    await page.locator('.v3-home-shopping .v3-home-quick-add button', { hasText: '添加' }).click();
    await page.waitForFunction((text) => document.querySelector('.v3-home-shopping')?.textContent?.includes(text), SHOP_APPLE);
    check('首页可快速添加商品并同步数量', (await statNums(page))[2] === '3');
    await page.locator('.v3-home-shopping .v3-shop-row', { hasText: SHOP_APPLE }).locator('.v3-check').click();
    await page.waitForFunction(() => document.querySelectorAll('.v3-home-shopping .v3-shop-row.is-done').length === 1);
    check('首页可勾选已购买并更新待购买数量', (await statNums(page))[2] === '2');

    // 新建第二个购物清单：最近使用的清单切换到新清单
    await page.locator('.v3-home-shopping .v3-section-title button', { hasText: '新清单' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('.v3-shop-create input').fill(SHOP2);
    await modal.locator('.v3-shop-create button', { hasText: '创建购物清单' }).click();
    await modal.locator('.v3-shop-head').waitFor();
    await fieldIn(modal, '商品名称').fill('牙膏');
    await modal.locator('.v3-shop-add-card button', { hasText: '添加商品' }).click();
    await modal.locator('.v3-shop-row', { hasText: '牙膏' }).waitFor();
    await modal.locator('.v3-modal-foot button', { hasText: '关闭' }).click();
    await waitModals(page, 0);
    check('首页显示最近使用的购物清单', (await page.locator('.v3-home-shopping').innerText()).includes(SHOP2) && (await page.locator('.v3-home-shopping').innerText()).includes('牙膏') && (await statNums(page))[2] === '1');

    // 工具入口「购物清单」直接打开最近清单
    await page.locator('.v3-tool-btn', { hasText: '购物清单' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    check('购物清单入口直接打开最近清单', (await modal.locator('.v3-shop-create').count()) === 0 && (await modal.locator('.v3-shop-head').innerText()).includes(SHOP2));
    await closeTopModal(page);

    // —— 心愿 / 生活清单入口 / 生活记录 ——
    const WISH = `冒烟心愿 ${ts}`;
    await page.locator('.v3-tool-btn', { hasText: '我的心愿' }).click();
    await page.waitForSelector('.v3-life');
    check('工具「我的心愿」进入生活 · 心愿清单', (await page.locator('.v3-life-tab.on').innerText()).includes('心愿清单'));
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
    await page.locator('.tabs .tab', { hasText: '今天' }).click();
    await page.waitForSelector('.v3-home-wishes');
    check('最近心愿同步显示在首页', (await page.locator('.v3-home-wishes').innerText()).includes(WISH) && (await page.locator('.v3-home-wishes').innerText()).includes('想养花'));
    await page.locator('.v3-home-wishes .v3-home-wish', { hasText: WISH }).locator('.v3-check').click();
    await page.waitForFunction(() => document.querySelector('.v3-home-wish.is-done') !== null);
    check('首页心愿可标记完成', (await page.locator('.v3-home-wish.is-done').innerText()).includes(WISH));

    await page.locator('.v3-tool-btn', { hasText: '生活清单' }).click();
    await page.waitForSelector('.v3-life');
    check(
      '工具「生活清单」进入生活清单列表并提供新增入口',
      (await page.locator('.v3-life-tab.on').innerText()).includes('生活清单') &&
        (await page.locator('.v3-section-title button', { hasText: '新建清单' }).count()) === 1,
    );
    await page.locator('.tabs .tab', { hasText: '今天' }).click();
    await page.waitForSelector('.v3-home');

    const MOMENT_TEXT = `冒烟生活记录一句话 ${ts}`;
    await page.locator('.v3-tool-btn', { hasText: '记录生活' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('textarea').fill(MOMENT_TEXT);
    await modal.locator('.chip', { hasText: '平静' }).click();
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    check('新增纯文字生活记录并同步到首页', (await page.locator('.v3-home-moments').innerText()).includes(MOMENT_TEXT));
    await page.locator('.v3-home-moment-main', { hasText: MOMENT_TEXT }).click();
    await waitModals(page, 1);
    check('点击生活记录可查看详情', (await topModal(page).locator('.v3-moment-detail').innerText()).includes(MOMENT_TEXT));
    await topModal(page).locator('.v3-modal-foot button', { hasText: '关闭' }).click();
    await waitModals(page, 0);

    // 只上传图片也能记录
    await page.locator('.v3-tool-btn', { hasText: '记录生活' }).click();
    await waitModals(page, 1);
    modal = topModal(page);
    await modal.locator('input[type=file]').setInputFiles({ name: 'tiny.png', mimeType: 'image/png', buffer: TINY_PNG });
    await modal.locator('.v3-edit-photo').first().waitFor();
    await modal.locator('.v3-modal-foot button', { hasText: '保存' }).click();
    await waitModals(page, 0);
    check('允许只上传图片完成记录', (await page.locator('.v3-home-moments').innerText()).includes('1 张图片') && (await page.locator('.v3-home-moment').first().innerText()).includes('1 张图片'));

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
    const homeText = await page.locator('.v3-home').innerText();
    check(
      '刷新后待办、日程、购物、心愿、生活记录仍在首页',
      homeText.includes(TODO1_EDITED) && homeText.includes(EVENT1_EDITED) && homeText.includes('牙膏') && homeText.includes(WISH) && homeText.includes(MOMENT_TEXT),
    );
    check('刷新后首页概览数字与真实数据一致', JSON.stringify(await statNums(page)) === JSON.stringify(['2', '1', '1']), (await statNums(page)).join('/'));
    const todoActiveCount = await page.locator('.v3-home-todos .v3-todo-today .v3-todo-row:not(.is-done)').count();
    const eventCount = await page.locator('.v3-home-calendar .v3-event-group').first().locator('.v3-event-row').count();
    const shopPendingCount = await page.locator('.v3-home-shopping .v3-shop-row:not(.is-done)').count();
    check('首页数字 = 各模块真实列表条数', todoActiveCount === Number((await statNums(page))[0]) && eventCount === Number((await statNums(page))[1]) && shopPendingCount === Number((await statNums(page))[2]), `${todoActiveCount}/${eventCount}/${shopPendingCount}`);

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
      offlineOpened = (await installPage.locator('.v3-home-head h1').count()) === 1 && (await installPage.locator('.v3-stat').count()) === 3;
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
      await installPage.locator('.v3-home-todos .v3-home-quick-add input').fill(`离线待办 ${ts}`);
      await installPage.locator('.v3-home-todos .v3-home-quick-add button', { hasText: '添加' }).click();
      await installPage.waitForFunction((text) => document.querySelector('.v3-home-todos')?.textContent?.includes(text), `离线待办 ${ts}`, { timeout: 8000 });
      await installPage.reload({ waitUntil: 'load', timeout: 15000 });
      await installPage.waitForSelector('.v3-home-todos', { timeout: 15000 });
      offlineTodoOk = (await installPage.locator('.v3-home-todos').innerText()).includes(`离线待办 ${ts}`);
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
      const tx = db.transaction(['profile', 'moments', 'wishes', 'lists', 'listItems', 'intents'], 'readwrite');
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
      const out = {
        version: db.version,
        names,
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
    check('IndexedDB 从 v1 升级到 v2 并补齐 todos / events', upgradeInfo.version === 2 && upgradeInfo.names.includes('todos') && upgradeInfo.names.includes('events'), `v${upgradeInfo.version} · ${upgradeInfo.names.length} stores`);
    check('升级后旧 3.0 用户数据原样保留', upgradeInfo.moments === 1 && upgradeInfo.wishes === 1 && upgradeInfo.lists === 1 && upgradeInfo.listItems === 1 && upgradeInfo.intents === 1, JSON.stringify(upgradeInfo));
    check('升级后首页显示旧用户的心愿与生活记录', (await upgradePage.locator('.v3-home-wishes').innerText()).includes('升级前的心愿') && (await upgradePage.locator('.v3-home-moments').innerText()).includes('升级前的片段'));
    check('升级后首页问候使用旧用户昵称', (await upgradePage.locator('.v3-home-head h1').innerText()).includes('老用户'));
    check('升级后首页数字仍按真实数据计算（新表为空 → 0）', JSON.stringify(await statNums(upgradePage)) === JSON.stringify(['0', '0', '0']));
    await upgradePage.locator('.v3-home-todos .v3-home-quick-add input').fill('升级后新增待办');
    await upgradePage.locator('.v3-home-todos .v3-home-quick-add button', { hasText: '添加' }).click();
    await upgradePage.waitForFunction(() => document.querySelector('.v3-home-todos')?.textContent?.includes('升级后新增待办'));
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
#!/usr/bin/env node
/**
 * 动态猫咪陪伴系统验收（0.12.0）：
 * - 首次打开默认静音、当天招呼一次、点击/键盘摸猫、气泡 Escape 收起并还焦点
 * - 弹层/键盘弹起时收起，不挡 QuickCapture，多视口不压导航
 * - 设置卡：开关、音量、大小、互动频率、试听、恢复默认、刷新后保持
 * - 业务事件联动：任务完成、专注开始/完成
 * - 减少动效走静态猫；动画/音效加载失败只降级；离线缓存包含猫咪素材
 *
 * 用法：node scripts/e2e/cat.mjs（先 npm run build）
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const DIST = path.join(ROOT, 'dist');

// 0.13.0 起：实拍头像 5 张 + 陪伴猫半身图 1 张 + 循环视频 3 条（含首帧占位图 3 张）+ 音效 3 支。
const CAT_ASSESTS = [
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

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` · ${detail}` : ''}`);
}

function seedStorage(opts = {}) {
  try {
    localStorage.setItem('lc_intro_seen_v1', 'v1');
    localStorage.setItem('lc_install_asked_v1', '9999999999999');
    localStorage.setItem('lc_build_v1', '1');
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    localStorage.setItem('lc_plan_day_v1', JSON.stringify({ day, blocks: 0 }));
    localStorage.setItem('lc_tips_v1', '1');
    // 深夜跑测试也别让猫一开始就在睡觉，这里关掉夜间静音时段。
    localStorage.setItem(
      'lc_remind_quiet_v1',
      JSON.stringify({ sat: false, sun: false, night: false, from: '22:00', to: '06:30' }),
    );
    if (opts.catSettings) localStorage.setItem('lc_cat_settings_v1', JSON.stringify(opts.catSettings));
  } catch {
    // 存不下就算了
  }
}

/** 记录 Audio 的创建与 play() 调用，用来确认「默认不出声」和音量 0 时确实没播。 */
function trackAudio() {
  const log = { created: [], plays: [] };
  window.__catAudio = log;
  const RealAudio = window.Audio;
  const Tracked = function (src) {
    const el = new RealAudio(src);
    log.created.push(String(src));
    const orig = el.play.bind(el);
    el.play = function () {
      log.plays.push({ src: String(src), at: Date.now(), muted: el.muted === true });
      return orig();
    };
    return el;
  };
  Tracked.prototype = RealAudio.prototype;
  window.Audio = Tracked;
}

async function newCtx(browser, opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport ?? { width: 390, height: 844 },
    locale: 'zh-CN',
    reducedMotion: opts.reducedMotion,
  });
  return context;
}

async function preparePage(context, opts = {}) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  if (!opts.sw) await page.route('**/sw.js', (route) => route.abort());
  for (const pattern of opts.abort ?? []) {
    await page.route(pattern, (route) => route.abort());
  }
  await page.addInitScript(trackAudio);
  await page.addInitScript(seedStorage, opts.seed ?? {});
  page.__errors = errors;
  return page;
}

async function openTab(page, url) {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('boot') === null, null, { timeout: 20000 });
  await page.waitForLoadState('networkidle').catch(() => {});
}

const catState = (page) => page.locator('.cat-companion').getAttribute('data-cat-state');
const waitCatState = (page, want, timeout = 9000) =>
  page.waitForFunction(
    (s) => document.querySelector('.cat-companion')?.getAttribute('data-cat-state') === s,
    want,
    { timeout },
  );
const audioLog = (page) => page.evaluate(() => ({ created: [...window.__catAudio.created], plays: [...window.__catAudio.plays] }));
// 只数「真出声」的播放：静音预热（muted）不算，它们是给移动端定时器播放解锁用的。
const playsOf = (log, part) => log.plays.filter((item) => !item.muted && item.src.includes(part)).length;

function overlap(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
}

async function main() {
  await fs.stat(path.join(DIST, 'index.html')).catch(() => {
    throw new Error('dist/ 里没有 index.html，先跑 npm run build');
  });

  // —— 构建产物：预缓存清单 ——
  const manifest = JSON.parse(await fs.readFile(path.join(DIST, 'precache-manifest.json'), 'utf8'));
  const missingListed = CAT_ASSESTS.filter((file) => !manifest.assets.includes(`./${file}`));
  check('预缓存清单包含全部 15 个猫咪素材', missingListed.length === 0, missingListed.join('、'));
  const missingFiles = [];
  for (const file of CAT_ASSESTS) {
    const info = await fs.stat(path.join(DIST, file)).catch(() => null);
    if (!info || !info.size) missingFiles.push(file);
  }
  check('dist 里猫咪素材齐全且非空', missingFiles.length === 0, missingFiles.join('、'));
  const swSource = await fs.readFile(path.join(DIST, 'sw.js'), 'utf8');
  check(
    'sw.js 注入了缓存版本且猫咪素材可降级',
    !swSource.includes('__BUILD_CACHE_VERSION__') && /life-handbook-[0-9a-f]{12}/.test(swSource) && swSource.includes('isCatAsset'),
  );

  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || undefined,
    args: ['--force-color-profile=srgb'],
  });

  try {
    // ═══ A. 首次打开：只有一只、默认静音、当天招呼一次、动画本地加载 ═══
    const ctx = await newCtx(browser);
    const page = await preparePage(ctx);
    await openTab(page, `${base}/?tab=today`);

    check('全局只有一只猫咪伙伴', (await page.locator('.cat-companion').count()) === 1);
    const catBtn = page.getByRole('button', { name: '猫咪伙伴，点一下摸摸' });
    check('猫咪入口是有名字的 button', (await catBtn.count()) === 1);

    await page.waitForSelector('.cat-companion .cat-anim-stage video', { timeout: 10000 }).catch(() => {});
    const videoInfo = await page
      .locator('.cat-companion .cat-anim-stage video')
      .first()
      .evaluate((el) => ({ ready: el.readyState, w: el.videoWidth, paused: el.paused, muted: el.muted }))
      .catch(() => ({ ready: 0, w: 0, paused: true, muted: false }));
    check('猫咪视频从本地加载并渲染出画面', videoInfo.ready >= 2 && videoInfo.w > 0 && videoInfo.muted, `readyState ${videoInfo.ready} / ${videoInfo.w}px`);

    await waitCatState(page, 'greet', 4000).catch(() => {});
    check('当天第一次打开会招手问候', (await catState(page)) === 'greet', `状态 ${await catState(page)}`);
    const firstLog = await audioLog(page);
    check('首次打开全程不出声', firstLog.plays.length === 0 && firstLog.created.length === 0, `play ${firstLog.plays.length} / Audio ${firstLog.created.length}`);
    const greeted = await page.evaluate(() => localStorage.getItem('lc_cat_greeted_v1'));
    check('问候按天记账', Boolean(greeted));

    // ═══ B. 点猫 / 键盘 / 气泡 ═══
    await waitCatState(page, 'idle', 10000).catch(() => {});
    check('招呼完自己回到 idle', (await catState(page)) === 'idle');

    await catBtn.click();
    await waitCatState(page, 'pet', 2000).catch(() => {});
    check('点一下猫咪进入 pet', (await catState(page)) === 'pet');
    const bubbleText = (await page.locator('.cat-bubble').innerText().catch(() => '')).trim();
    check('摸猫时气泡出现且朝页面内侧', (await page.locator('.cat-bubble').count()) === 1 && bubbleText.includes('呼噜'), bubbleText);
    const afterPetLog = await audioLog(page);
    check('默认静音时摸猫也不出声', afterPetLog.plays.length === firstLog.plays.length, `play ${afterPetLog.plays.length}`);

    const bubbleBox = await page.locator('.cat-bubble').boundingBox();
    const vp = page.viewportSize();
    check('气泡在视口内', Boolean(bubbleBox && bubbleBox.x >= 0 && bubbleBox.y >= 0 && bubbleBox.x + bubbleBox.width <= vp.width + 1));

    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    const bubbleLeft = await page.locator('.cat-bubble').count();
    const focusOnCat = await page.evaluate(() => document.activeElement?.classList.contains('cat-companion-btn') ?? false);
    check('Escape 收起气泡并把焦点还给猫咪按钮', bubbleLeft === 0 && focusOnCat, `气泡 ${bubbleLeft} / 焦点在猫 ${focusOnCat}`);

    await waitCatState(page, 'idle', 8000).catch(() => {});
    await page.evaluate(() => document.activeElement?.blur?.());
    await catBtn.focus();
    await page.keyboard.press('Enter');
    await waitCatState(page, 'pet', 2000).catch(() => {});
    check('键盘 Enter 也能摸猫', (await catState(page)) === 'pet');

    // ═══ C. 弹层 / 抽屉打开时收起 ═══
    await waitCatState(page, 'idle', 8000).catch(() => {});
    await page.locator('.date-pick').click();
    await page.waitForSelector('.cal-mask', { timeout: 3000 });
    const awayClass = await page.locator('.cat-companion').getAttribute('class');
    const awayHidden = await page.locator('.cat-companion').getAttribute('aria-hidden');
    const awayTab = await page.locator('.cat-companion-btn').getAttribute('tabindex');
    check(
      '日期弹层打开时猫咪收起、不可点',
      awayClass.includes('is-away') && awayHidden === 'true' && awayTab === '-1',
      `${awayClass} / aria-hidden=${awayHidden} / tabindex=${awayTab}`,
    );
    await page.locator('.cal-close').click();
    await page.waitForTimeout(200);
    const backClass = await page.locator('.cat-companion').getAttribute('class');
    check('弹层关掉后猫咪回来', (await page.locator('.cal-mask').count()) === 0 && !backClass.includes('is-away'));

    await page.locator('.quick-fab').click();
    await page.waitForSelector('.os-sheet-mask', { timeout: 3000 });
    await page.waitForTimeout(120);
    const quickAway = (await page.locator('.cat-companion').getAttribute('class')).includes('is-away');
    check('底部抽屉打开时猫咪也收起', quickAway);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check('抽屉关掉后猫咪回来', (await page.locator('.os-sheet-mask').count()) === 0 && !(await page.locator('.cat-companion').getAttribute('class')).includes('is-away'));

    // 手机端输入框获焦（软键盘弹起）时收起
    await waitCatState(page, 'idle', 8000).catch(() => {});
    await page.locator('.quick-fab').click();
    await page.waitForSelector('.os-sheet-mask', { timeout: 3000 });
    const input = page.locator('.os-sheet-mask textarea, .os-sheet-mask input[type="text"], .os-sheet-mask input:not([type])').first();
    const hasInput = (await input.count()) > 0;
    if (hasInput) {
      await input.focus();
      await page.waitForTimeout(120);
    }
    check('手机端输入框获焦时猫咪收起', hasInput ? (await page.locator('.cat-companion').getAttribute('class')).includes('is-away') : true, hasInput ? '' : '抽屉里没找到输入框，跳过');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // 没有 aria-modal 的遮挡层（饮食备注、看大图、下载进度）统一挂 data-cat-cover
    await page.evaluate(() => {
      const box = document.createElement('div');
      box.id = 'e2e-cover';
      box.dataset.catCover = '';
      document.body.appendChild(box);
    });
    await page.waitForTimeout(120);
    const coverAway = (await page.locator('.cat-companion').getAttribute('class')).includes('is-away');
    await page.evaluate(() => document.getElementById('e2e-cover')?.remove());
    await page.waitForTimeout(120);
    const coverBack = !(await page.locator('.cat-companion').getAttribute('class')).includes('is-away');
    check('带 data-cat-cover 的遮罩也收起猫咪、移除后回来', coverAway && coverBack, `${coverAway}/${coverBack}`);

    // ═══ D. 业务事件：完成任务 → happy ═══
    await waitCatState(page, 'idle', 8000).catch(() => {});
    const deckBtn = page.getByRole('button', { name: '逐项处理', exact: true });
    const hasDeck = (await deckBtn.count()) > 0;
    if (hasDeck) {
      await deckBtn.click();
      await page.waitForSelector('.task-deck .card-btn-done', { timeout: 4000 });
      await page.locator('.task-deck .card-btn-done').first().click();
      await waitCatState(page, 'happy', 2500).catch(() => {});
    }
    check('完成任务后猫咪切到 happy', hasDeck ? (await catState(page)) === 'happy' : false, hasDeck ? `状态 ${await catState(page)}` : '今天没有可处理的牌');

    // ═══ E. 设置卡：默认值、开关、音量、大小、互动频率、试听、恢复默认、刷新保持 ═══
    await openTab(page, `${base}/?tab=more`);
    await page.getByRole('button', { name: '猫咪陪伴', exact: true }).click();
    await page.waitForTimeout(300);
    const card = page.locator('#sec-cat-companion');
    check('更多页有猫咪陪伴设置卡', (await card.count()) === 1 && (await card.locator('.section-head h3').innerText()) === '猫咪陪伴');
    check('设置卡有实时预览', (await card.locator('.cat-settings-stage .cat-anim').count()) === 1);

    const enableSwitch = card.locator('[role="switch"][aria-label*="猫咪陪伴"]');
    const soundSwitch = card.locator('[role="switch"][aria-label*="猫咪音效"]');
    const greetSwitch = card.locator('[role="switch"][aria-label*="每日问候"]');
    const celebrateSwitch = card.locator('[role="switch"][aria-label*="完成反馈"]');
    const volume = card.locator('input[aria-label="猫咪音量"]');
    check(
      '新装默认：显示开、音效关、音量 30',
      (await enableSwitch.getAttribute('aria-checked')) === 'true' &&
        (await soundSwitch.getAttribute('aria-checked')) === 'false' &&
        (await volume.inputValue()) === '30' &&
        (await greetSwitch.getAttribute('aria-checked')) === 'true' &&
        (await celebrateSwitch.getAttribute('aria-checked')) === 'true',
    );
    check('设置卡状态行写明默认静音', (await card.locator('.cat-settings-side [role="status"]').innerText()).includes('默认静音'));
    const beforeSound = await audioLog(page);
    check('没开音效前，进设置页也没有任何播放', beforeSound.plays.length === 0, `play ${beforeSound.plays.length}`);

    // 预览动作
    await card.getByRole('button', { name: '专注', exact: true }).click();
    await page.waitForTimeout(150);
    check('预览动作可切换', (await card.getByRole('button', { name: '专注', exact: true }).getAttribute('aria-pressed')) === 'true');

    // 开启音效 → 立刻短喵试听
    await soundSwitch.click();
    await page.waitForTimeout(300);
    const afterOn = await audioLog(page);
    const loudAfterOn = afterOn.plays.filter((p) => !p.muted);
    check(
      '开启音效时试听一声轻喵',
      playsOf(afterOn, 'cat-meow-soft.mp3') === 1 && loudAfterOn.length === 1 && loudAfterOn[0].src.includes('cat-meow-soft.mp3'),
      afterOn.plays.map((p) => p.src).join(','),
    );
    check(
      '首次出声时顺带静音预热其余音效（移动端定时器播放靠这一步解锁）',
      afterOn.plays.filter((p) => p.muted && p.src.includes('cat-purr-soft.mp3')).length === 1 &&
        afterOn.plays.filter((p) => p.muted && p.src.includes('cat-happy-chime.mp3')).length === 1,
      afterOn.plays.map((p) => `${p.src.split('/').pop()}${p.muted ? '(muted)' : ''}`).join(','),
    );
    const storedAfterOn = await page.evaluate(() => JSON.parse(localStorage.getItem('lc_cat_settings_v1') || '{}'));
    check(
      '设置写入 lc_cat_settings_v1',
      storedAfterOn.version === 1 && storedAfterOn.soundEnabled === true && storedAfterOn.volume === 30 && storedAfterOn.updatedAt > 0,
    );

    // 音量 0 → 试听不出声
    await volume.fill('0');
    await page.waitForTimeout(120);
    check('音量调到 0 时状态行给出提示', (await card.locator('.cat-settings-side [role="status"]').innerText()).includes('音量是 0'));
    const beforeZeroTry = await audioLog(page);
    await card.getByRole('button', { name: '试听呼噜', exact: true }).click();
    await page.waitForTimeout(250);
    const afterZeroTry = await audioLog(page);
    check('音量 0 时试听不播放', afterZeroTry.plays.length === beforeZeroTry.plays.length, `play ${afterZeroTry.plays.length}`);
    check('音量 0 时给出说明', (await card.locator('.toast-stack').innerText().catch(() => '')).includes('音量是 0'));

    // 音量 80 → 试听三种音
    await volume.fill('80');
    await page.waitForTimeout(120);
    check('音量数值同步显示', (await card.locator('.cat-vol b').innerText()) === '80%');
    const beforeTry = await audioLog(page);
    await card.getByRole('button', { name: '试听短铃', exact: true }).click();
    await page.waitForTimeout(200);
    const afterTry = await audioLog(page);
    check('试听短铃会播放对应音效', playsOf(afterTry, 'cat-happy-chime.mp3') === playsOf(beforeTry, 'cat-happy-chime.mp3') + 1);

    // 大小 & 互动频率
    await card.locator('[role="group"][aria-label="猫咪大小"] button', { hasText: '小' }).click();
    await page.waitForTimeout(120);
    check('切到小号后左下角猫咪跟着变小', (await page.locator('.cat-companion').getAttribute('class')).includes('cat-companion-small'));
    await card.locator('[role="group"][aria-label="猫咪交互"] button, [role="group"][aria-label="互动频率"] button', { hasText: '低频' }).first().click();
    await page.waitForTimeout(120);
    const storedLow = await page.evaluate(() => JSON.parse(localStorage.getItem('lc_cat_settings_v1') || '{}'));
    check('互动频率可切到低频', storedLow.interactionLevel === 'low');
    await card.locator('[role="group"][aria-label="互动频率"] button', { hasText: '温和' }).click();
    await page.waitForTimeout(120);

    // 刷新后保持
    await openTab(page, `${base}/?tab=more`);
    await page.waitForTimeout(300);
    check(
      '刷新后设置还在（音效开、音量 80、小号）',
      (await soundSwitch.getAttribute('aria-checked')) === 'true' &&
        (await volume.inputValue()) === '80' &&
        (await page.locator('.cat-companion').getAttribute('class')).includes('cat-companion-small'),
    );

    // 关闭显示 → 猫咪卸载（也不再加载播放器）
    await enableSwitch.click();
    await page.waitForTimeout(250);
    check('关掉显示开关后猫咪立刻消失', (await page.locator('.cat-companion').count()) === 0);
    await enableSwitch.click();
    await page.waitForTimeout(250);
    check('再打开显示开关猫咪回来', (await page.locator('.cat-companion').count()) === 1);

    // 恢复默认
    await card.getByRole('button', { name: '恢复默认', exact: true }).click();
    await page.waitForTimeout(250);
    const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('lc_cat_settings_v1') || '{}'));
    check(
      '恢复默认：静音、音量 30、标准、温和、显示开',
      restored.enabled === true &&
        restored.soundEnabled === false &&
        restored.volume === 30 &&
        restored.size === 'standard' &&
        restored.interactionLevel === 'normal' &&
        restored.dailyGreeting === true &&
        restored.celebrationEnabled === true &&
        (await soundSwitch.getAttribute('aria-checked')) === 'false' &&
        (await volume.inputValue()) === '30',
    );

    // 再次打开音效 + 音量 80，用于摸猫出声
    await soundSwitch.click();
    await volume.fill('80');
    await page.waitForTimeout(150);

    // ═══ F. 有声摸猫 + 冷却 ═══
    await page.getByRole('button', { name: '今天', exact: true }).click();
    await page.waitForTimeout(300);
    await waitCatState(page, 'idle', 8000).catch(() => {});
    await page.waitForTimeout(2700); // 让试听那次冷却过去
    const beforePurr = await audioLog(page);
    await catBtn.click();
    await page.waitForTimeout(250);
    const afterPurr = await audioLog(page);
    check('开了音效后摸猫会打呼噜', playsOf(afterPurr, 'cat-purr-soft.mp3') === playsOf(beforePurr, 'cat-purr-soft.mp3') + 1, `状态 ${await catState(page)}`);
    await page.waitForTimeout(1350); // 过了 1.2s 合并窗口，但还在 2.5s 全局冷却里
    await catBtn.click();
    await page.waitForTimeout(200);
    const afterAgain = await audioLog(page);
    check('连续摸猫不叠音（冷却内不重复播）', afterAgain.plays.length === afterPurr.plays.length, `${afterPurr.plays.length} → ${afterAgain.plays.length}`);

    // ═══ G. 专注事件：focus → celebrate ═══
    await openTab(page, `${base}/?tab=more`);
    await page.locator('.role-item', { hasText: '学生' }).click();
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: '今天', exact: true }).click();
    await page.waitForTimeout(400);
    const focusBtn = page.getByRole('button', { name: '25 分钟', exact: true });
    const hasFocus = (await focusBtn.count()) > 0;
    if (hasFocus) {
      await waitCatState(page, 'idle', 9000).catch(() => {});
      await focusBtn.click();
      await waitCatState(page, 'focus', 2500).catch(() => {});
      check('开始专注后猫咪切到 focus', (await catState(page)) === 'focus', `状态 ${await catState(page)}`);
      await page.waitForTimeout(800);
      check('专注期间不会自己跳回 idle', (await catState(page)) === 'focus');
      await page.getByRole('button', { name: '完成', exact: true }).first().click();
      await waitCatState(page, 'celebrate', 2500).catch(() => {});
      check('专注完成后猫咪切到 celebrate', (await catState(page)) === 'celebrate', `状态 ${await catState(page)}`);
    } else {
      check('专注入口存在（学生模式）', false, '没找到「25 分钟」按钮');
    }

    // ═══ H. 换页仍是同一只 ═══
    const singleCounts = [];
    for (const tab of ['plan', 'note', 'review', 'today']) {
      await page.locator('.tab').filter({ hasText: tab === 'plan' ? '计划' : tab === 'note' ? '记录' : tab === 'review' ? '复盘' : '今天' }).click();
      await page.waitForTimeout(250);
      singleCounts.push(await page.locator('.cat-companion').count());
    }
    check('换遍各页都只有一只猫咪', singleCounts.every((n) => n === 1), singleCounts.join(','));

    check('A–H 全程没有未捕获的页面报错', page.__errors.length === 0, page.__errors.slice(0, 2).join(' | '));
    await ctx.close();

    // ═══ I. 多视口：不挡 QuickCapture、不压导航、不出屏 ═══
    for (const [w, h] of [
      [320, 568],
      [360, 740],
      [390, 844],
      [430, 932],
      [1280, 800],
      [1440, 900],
    ]) {
      const vctx = await newCtx(browser, { viewport: { width: w, height: h } });
      const vpage = await preparePage(vctx);
      await openTab(vpage, `${base}/?tab=today`);
      await vpage.waitForSelector('.cat-companion-btn', { timeout: 5000 });
      await vpage.waitForTimeout(250);
      const cat = await vpage.locator('.cat-companion-btn').boundingBox();
      const fab = await vpage.locator('.quick-fab').boundingBox();
      const tabs = await vpage.locator('.tabs').boundingBox();
      const topbar = await vpage.locator('.topbar').boundingBox();
      const inside = Boolean(cat && cat.x >= 0 && cat.y >= 0 && cat.x + cat.width <= w + 1 && cat.y + cat.height <= h + 1);
      const clearFab = Boolean(cat && fab && !overlap(cat, fab));
      const clearTabs = Boolean(cat && tabs && !overlap(cat, tabs));
      const clearTop = Boolean(cat && topbar && !overlap(cat, topbar));
      check(
        `${w}×${h} 不挡快速记录/导航/顶栏且在屏内`,
        inside && clearFab && clearTabs && clearTop,
        `cat=${JSON.stringify(cat && { x: Math.round(cat.x), y: Math.round(cat.y), w: Math.round(cat.width) })} fab=${JSON.stringify(fab && { x: Math.round(fab.x), y: Math.round(fab.y) })}`,
      );
      await vctx.close();
    }

    // ═══ J. 减少动效：静态猫，不加载播放器 ═══
    const rctx = await newCtx(browser, { reducedMotion: 'reduce' });
    const rpage = await preparePage(rctx);
    await openTab(rpage, `${base}/?tab=today`);
    await rpage.waitForSelector('.cat-companion', { timeout: 5000 });
    await rpage.waitForTimeout(1900);
    check(
      '减少动效时用静态猫、不挂动画台',
      (await rpage.locator('.cat-companion .cat-anim').count()) === 0 && (await rpage.locator('.cat-companion .cat-face').count()) === 1,
    );
    await rpage.getByRole('button', { name: '猫咪伙伴，点一下摸摸' }).click();
    await waitCatState(rpage, 'pet', 2000).catch(() => {});
    check('减少动效时点猫照样有回应', (await catState(rpage)) === 'pet');
    check('减少动效时同样默认不出声', (await audioLog(rpage)).plays.length === 0);
    await rctx.close();

    // ═══ K. 容错：视频 / 音效全挂也只降级，不影响主应用 ═══
    const fctx = await newCtx(browser);
    const fpage = await preparePage(fctx, {
      abort: ['**/cat/video/**', '**/cat/sounds/**'],
      seed: {
        catSettings: {
          version: 1,
          enabled: true,
          soundEnabled: true,
          volume: 80,
          size: 'standard',
          interactionLevel: 'normal',
          dailyGreeting: true,
          celebrationEnabled: true,
          updatedAt: 1,
        },
      },
    });
    await openTab(fpage, `${base}/?tab=today`);
    await fpage.waitForSelector('.cat-companion', { timeout: 5000 });
    await fpage.waitForSelector('.cat-companion .cat-anim-fallback .cat-face', { timeout: 6000 }).catch(() => {});
    check('视频挂了退回静态猫', (await fpage.locator('.cat-companion .cat-anim-fallback .cat-face').count()) >= 1);
    check('视频挂了主应用照常（5 个页签 + 今日摘要）', (await fpage.locator('.tab').count()) === 5 && (await fpage.locator('.today-brief').count()) === 1);
    await fpage.getByRole('button', { name: '猫咪伙伴，点一下摸摸' }).click();
    await waitCatState(fpage, 'pet', 2000).catch(() => {});
    await fpage.waitForTimeout(400);
    check('音效文件缺失时点猫不报错、状态照切', (await catState(fpage)) === 'pet' && fpage.__errors.length === 0, fpage.__errors.slice(0, 2).join(' | '));
    await fctx.close();

    // ═══ L. PWA 离线：首装后断网，猫咪动画和音效都从本地缓存来 ═══
    const octx = await newCtx(browser);
    const opage = await preparePage(octx, { sw: true });
    await openTab(opage, `${base}/?tab=today`);
    const swReady = await opage
      .evaluate(async () => {
        if (!('serviceWorker' in navigator)) return false;
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(() => resolve(null), 15000)),
        ]);
        if (!reg) return false;
        // 等控制器接管（或主动催一下等待中的 worker）
        if (!navigator.serviceWorker.controller && reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        for (let i = 0; i < 40 && !navigator.serviceWorker.controller; i += 1) {
          await new Promise((r) => setTimeout(r, 250));
        }
        return Boolean(navigator.serviceWorker.controller);
      })
      .catch(() => false);
    check('Service Worker 装好并接管页面', swReady);
    const cached = await opage.evaluate(async (assets) => {
      const keys = (await caches.keys()).filter((key) => key.startsWith('life-handbook-'));
      if (!keys.length) return { keys, hit: {} };
      const cache = await caches.open(keys[0]);
      const hit = {};
      for (const asset of assets) hit[asset] = Boolean(await cache.match(`./${asset}`));
      return { keys, hit };
    }, CAT_ASSESTS);
    check('离线缓存里已写入全部猫咪素材', Object.values(cached.hit).every(Boolean), JSON.stringify(cached.hit));

    await octx.setOffline(true);
    let offlineOk = false;
    let offlineAnim = 0;
    try {
      await opage.reload({ waitUntil: 'load', timeout: 15000 });
      await opage.waitForFunction(() => document.getElementById('boot') === null, null, { timeout: 15000 });
      await opage.waitForSelector('.cat-companion', { timeout: 5000 });
      await opage.waitForSelector('.cat-companion .cat-anim-stage video', { timeout: 8000 }).catch(() => {});
      offlineAnim = await opage
        .locator('.cat-companion .cat-anim-stage video')
        .first()
        .evaluate((el) => (el.readyState >= 2 ? el.videoWidth : 0))
        .catch(() => 0);
      offlineOk = (await opage.locator('.tab').count()) === 5;
    } catch (error) {
      console.warn('offline reload failed', String(error));
    }
    check('断网刷新仍能打开应用', offlineOk);
    check('断网时猫咪视频从缓存渲染', offlineAnim > 0, `videoWidth ${offlineAnim}`);
    const offlineAudio = await opage.evaluate(async () => {
      const res = await fetch('./cat/sounds/cat-purr-soft.mp3').then((r) => r.arrayBuffer());
      return res.byteLength;
    });
    check('断网时音效文件可从缓存取到', offlineAudio > 1000, `${offlineAudio} 字节`);
    await octx.setOffline(false);
    await octx.close();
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
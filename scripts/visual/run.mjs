#!/usr/bin/env node
/**
 * 界面回归：六个页面 × 两种宽度 × 两套主题，各截一张整页图，和仓库里的基线比像素；
 * 同时量一遍横向溢出和「卡片里被裁掉一截」，这两个是纯数字判断，比像素更容易看懂。
 *
 * 用法：
 *   node scripts/visual/run.mjs            # 比对（CI 用这个）
 *   node scripts/visual/run.mjs --update   # 重新生成基线（只在 Linux/CI 上做）
 *   node scripts/visual/run.mjs --shots    # 只截图，不比对（本地看效果用）
 *   node scripts/visual/run.mjs --only=review   # 只跑文件名里带 review 的
 *
 * 为什么基线只在 Linux 上生成：中文在不同系统上走不同字体（Windows 是雅黑，
 * Linux 是 Noto），同一个页面在两边渲染出来像素必然不同。所以基线以 CI 为准，
 * 本地跑出来的图放在 visual/current 里自己看，别拿去覆盖基线。
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const DIST = path.join(ROOT, 'dist');
const BASE_DIR = path.join(ROOT, 'visual/baseline');
const CUR_DIR = path.join(ROOT, 'visual/current');
const DIFF_DIR = path.join(ROOT, 'visual/diff');

/** 固定「今天」，不然日期、周次、进度每天都不一样，基线第二天就红了。 */
const FIXED_TIME = '2026-12-06T15:00:00+08:00';

const TABS = ['today', 'plan', 'note', 'diet', 'review', 'more'];
const SIZES = [
  [320, 568],
  [390, 844],
];
const THEMES = ['light', 'dark'];

/** 像素差异占比超过这个值就算变了。文字抗锯齿会有几十个像素抖动。 */
const MAX_DIFF_RATIO = 0.002;
/** 单像素颜色差超过多少才算「不同」。 */
const PIXEL_THRESHOLD = 0.12;

const args = new Set(process.argv.slice(2));
const UPDATE = args.has('--update');
const SHOTS_ONLY = args.has('--shots');
const ONLY = [...args].find((a) => a.startsWith('--only='))?.slice('--only='.length);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const caseName = (tab, w, h, theme) => `${tab}-${w}x${h}-${theme}`;

function cases() {
  const list = [];
  for (const tab of TABS) {
    for (const [w, h] of SIZES) {
      for (const theme of THEMES) {
        const name = caseName(tab, w, h, theme);
        if (ONLY && !name.includes(ONLY)) continue;
        list.push({ name, tab, w, h, theme });
      }
    }
  }
  return list;
}

/** 起一个只读 dist 的小服务：不引 SPA 规则以外的依赖，端口随机避免打架。 */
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
        // 认不出的路径交给 index.html，和线上 404.html 回落一致。
        if (path.extname(url.pathname)) {
          res.writeHead(404).end('not found');
          return;
        }
        file = path.join(DIST, 'index.html');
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

/**
 * 页面里跑的体检：整页有没有横向溢出、有没有元素跑出视口、
 * 有没有哪个容器把内容裁掉了一截（「按钮只露半个」那种）。
 */
function auditPage() {
  const vw = document.documentElement.clientWidth;
  const docW = document.documentElement.scrollWidth;
  const name = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return el.tagName.toLowerCase() + (cls ? `.${cls}` : '');
  };
  /** 祖先里有横向滚动容器，且它确实能滚 —— 里面的东西伸出去是正常的。 */
  const inScroller = (el, stop) => {
    for (let p = el.parentElement; p && p !== stop; p = p.parentElement) {
      const style = getComputedStyle(p);
      if (!/auto|scroll/.test(style.overflowX)) continue;
      if (p.scrollWidth > p.clientWidth + 4) return true;
    }
    return false;
  };

  /** 祖先已经把横向溢出裁掉了 —— 那部分本来就不该被看见，算它的账，不算这里的。 */
  const hiddenAbove = (el, stop) => {
    for (let p = el.parentElement; p && p !== stop; p = p.parentElement) {
      const style = getComputedStyle(p);
      if (/hidden|clip/.test(style.overflowX)) return true;
    }
    return false;
  };

  const offscreen = [];
  for (const el of document.querySelectorAll('body *')) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (rect.right <= vw + 1 && rect.left >= -1) continue;
    if (inScroller(el) || hiddenAbove(el)) continue;
    offscreen.push({ el: name(el), left: Math.round(rect.left), right: Math.round(rect.right) });
    if (offscreen.length >= 8) break;
  }

  // 「卡片把内容裁掉一截」：只看真正跑出容器的元素。
  // 不用 scrollWidth 判断，是因为卡片的 ::after 装饰光斑本来就故意伸到外面被裁掉，
  // 那会把每个卡片都算成有问题。
  const clipped = [];
  for (const box of document.querySelectorAll('body *')) {
    const style = getComputedStyle(box);
    if (!/hidden|clip/.test(style.overflowX)) continue;
    const edge = box.getBoundingClientRect();
    if (edge.width <= 0 || edge.height <= 0) continue;
    const over = [];
    for (const el of box.querySelectorAll('*')) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.right <= edge.right + 1.5 && rect.left >= edge.left - 1.5) continue;
      if (inScroller(el, box) || hiddenAbove(el, box)) continue;
      over.push(name(el));
      if (over.length >= 3) break;
    }
    if (over.length) clipped.push({ el: name(box), over: over.join('、') });
    if (clipped.length >= 6) break;
  }

  return { vw, docW, docOver: docW - vw, offscreen, clipped };
}

async function shoot(browser, base, item) {
  const context = await browser.newContext({
    viewport: { width: item.w, height: item.h },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  });
  const page = await context.newPage();

  // 离线缓存和「有新版本」横条都会让截图忽有忽无，这里直接断掉，测的是界面本身。
  await page.route('**/sw.js', (route) => route.abort());

  await page.addInitScript(
    ([theme]) => {
      try {
        localStorage.setItem('lc_intro_seen_v1', 'v1');
        localStorage.setItem('lc_install_asked_v1', '9999999999999');
        localStorage.setItem('lc_theme_v1', theme);
      } catch {
        // 存不下也不影响这次截图，主题还有 index.html 的兜底。
      }
    },
    [item.theme],
  );

  await page.clock.setFixedTime(new Date(FIXED_TIME));

  await page.goto(`${base}/?tab=${item.tab}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  // 换页动画 190ms，留够时间让位移落定。
  await page.waitForTimeout(400);

  const audit = await page.evaluate(auditPage);

  await fs.mkdir(CUR_DIR, { recursive: true });
  const file = path.join(CUR_DIR, `${item.name}.png`);
  await page.screenshot({ path: file, fullPage: true, animations: 'disabled' });

  await context.close();
  return { file, audit };
}

function readPng(buffer) {
  return PNG.sync.read(buffer);
}

async function compare(item) {
  const expectedPath = path.join(BASE_DIR, `${item.name}.png`);
  const actualPath = path.join(CUR_DIR, `${item.name}.png`);
  const expectedRaw = await fs.readFile(expectedPath).catch(() => null);
  if (!expectedRaw) return { status: 'missing' };

  const expected = readPng(expectedRaw);
  const actual = readPng(await fs.readFile(actualPath));

  if (expected.width !== actual.width || expected.height !== actual.height) {
    await fs.mkdir(DIFF_DIR, { recursive: true });
    await fs.copyFile(actualPath, path.join(DIFF_DIR, `${item.name}.png`));
    return {
      status: 'size',
      expected: `${expected.width}x${expected.height}`,
      actual: `${actual.width}x${actual.height}`,
    };
  }

  const diff = new PNG({ width: expected.width, height: expected.height });
  const changed = pixelmatch(expected.data, actual.data, diff.data, expected.width, expected.height, {
    threshold: PIXEL_THRESHOLD,
  });
  const ratio = changed / (expected.width * expected.height);

  if (ratio > MAX_DIFF_RATIO) {
    await fs.mkdir(DIFF_DIR, { recursive: true });
    await fs.writeFile(path.join(DIFF_DIR, `${item.name}.png`), PNG.sync.write(diff));
    return { status: 'diff', ratio, pixels: changed };
  }
  return { status: 'same', ratio };
}

async function saveBaseline(item) {
  await fs.mkdir(BASE_DIR, { recursive: true });
  await fs.copyFile(path.join(CUR_DIR, `${item.name}.png`), path.join(BASE_DIR, `${item.name}.png`));
}

/** 基线里多出来的图（改了用例名、删了用例）清掉，免得一直留着重影。 */
async function pruneBaseline(items) {
  const keep = new Set(items.map((item) => `${item.name}.png`));
  const files = await fs.readdir(BASE_DIR).catch(() => []);
  for (const file of files) {
    if (file === '.gitkeep' || keep.has(file)) continue;
    await fs.rm(path.join(BASE_DIR, file), { force: true });
  }
}

const pct = (value) => `${(value * 100).toFixed(2)}%`;

/** dist 比源码旧的时候提醒一句：截图截的是 dist，不重建就测的是老版本。 */
async function warnIfStale() {
  const stamp = await fs.stat(path.join(DIST, 'index.html')).then((s) => s.mtimeMs);
  const dirs = ['src', 'public'].map((dir) => path.join(ROOT, dir));
  const files = [path.join(ROOT, 'index.html')];
  for (const dir of dirs) {
    const walked = await fs.readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);
    for (const entry of walked) {
      if (entry.isFile()) files.push(path.join(entry.parentPath ?? dir, entry.name));
    }
  }
  for (const file of files) {
    const mtime = await fs.stat(file).then((s) => s.mtimeMs).catch(() => 0);
    if (mtime > stamp + 1000) {
      console.warn('⚠ dist 比源码旧，先 npm run build，否则截到的是上一版');
      return;
    }
  }
}

async function main() {
  const items = cases();
  if (!items.length) throw new Error('没有匹配的用例');

  await fs.stat(path.join(DIST, 'index.html')).catch(() => {
    throw new Error('dist/ 里没有 index.html，先跑 npm run build');
  });
  await warnIfStale();

  // 第一次接入时仓库里还一张基线都没有：这次的结果就当成基线，别让 main 直接变红。
  const known = (await fs.readdir(BASE_DIR).catch(() => [])).filter((file) => file.endsWith('.png'));
  const bootstrap = !UPDATE && !SHOTS_ONLY && known.length === 0;
  if (bootstrap) console.warn('基线还是空的，先把这次的结果写成基线');

  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  // 本机不想下 200MB 的 Chromium 时，给个 PW_CHANNEL=msedge 走系统 Edge 也行。
  const browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || undefined,
    args: ['--force-color-profile=srgb', '--font-render-hinting=none'],
  });

  const failures = [];
  const rows = [];

  try {
    for (const item of items) {
      const { audit } = await shoot(browser, base, item);
      const layout = [];
      if (audit.docOver > 0) layout.push(`横向溢出 ${audit.docOver}px`);
      if (audit.offscreen.length) {
        layout.push(
          `跑出视口：${audit.offscreen.map((o) => `${o.el}[${o.right}]`).join('、')}`,
        );
      }
      if (audit.clipped.length) {
        layout.push(
          `被裁掉：${audit.clipped.map((c) => `${c.el} 里的 ${c.over}`).join('；')}`,
        );
      }
      if (layout.length) failures.push({ name: item.name, why: layout.join('；') });

      let verdict = '—';
      if (UPDATE || bootstrap) {
        await saveBaseline(item);
        verdict = '已写入基线';
      } else if (!SHOTS_ONLY) {
        const result = await compare(item);
        if (result.status === 'missing') {
          verdict = '缺基线';
        } else if (result.status === 'size') {
          verdict = `尺寸变了 ${result.expected} → ${result.actual}`;
          failures.push({ name: item.name, why: verdict });
        } else if (result.status === 'diff') {
          verdict = `像素差 ${pct(result.ratio)}（${result.pixels} 点）`;
          failures.push({ name: item.name, why: verdict });
        } else {
          verdict = '一致';
        }
      }
      rows.push({ name: item.name, verdict, layout: layout.length ? '有' : '好' });
      console.log(`${item.name.padEnd(26)} ${verdict}${layout.length ? ' · ' + layout.join('；') : ''}`);
    }

    if (UPDATE || bootstrap) await pruneBaseline(items);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  const missing = rows.filter((row) => row.verdict === '缺基线').length;
  console.log('');
  console.log(`${rows.length} 个用例，${failures.length} 处待处理`);
  if (missing) {
    console.log(`有 ${missing} 张基线还没有：用 --update 生成一次，再一起提交。`);
  }
  if (UPDATE || bootstrap) {
    console.log(`基线已写入 visual/baseline（${rows.length} 张）`);
  } else if (!SHOTS_ONLY) {
    console.log('当前图在 visual/current，差异图在 visual/diff');
  }

  const summary = await fs.open(process.env.GITHUB_STEP_SUMMARY ?? '/dev/null', 'a').catch(() => null);
  if (summary) {
    await summary.write('| 用例 | 结论 | 布局 |\n| --- | --- | --- |\n');
    for (const row of rows) await summary.write(`| ${row.name} | ${row.verdict} | ${row.layout} |\n`);
    await summary.close();
  }

  // workflow 靠这个决定要不要把新基线提交回来。
  if (process.env.GITHUB_OUTPUT) {
    await fs.appendFile(process.env.GITHUB_OUTPUT, `bootstrapped=${bootstrap || UPDATE ? 1 : 0}\n`);
  }

  // 缺基线算「提醒」不算失败：第一次接入时不该把 main 打红。
  if (failures.length) {
    console.error('\n需要处理：');
    for (const failure of failures) console.error(`  ${failure.name}: ${failure.why}`);
    process.exitCode = 1;
  }
}

await main();

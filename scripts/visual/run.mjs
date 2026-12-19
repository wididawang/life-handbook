#!/usr/bin/env node
/**
 * 界面回归：六个页面 × 两种宽度 × 两套主题，各截一张整页图，和仓库里的基线比像素；
 * 同时量一遍横向溢出和「卡片里被裁掉一截」，这两个是纯数字判断，比像素更容易看懂。
 *
 * 用法：
 *   node scripts/visual/run.mjs            # 比对（CI 用这个）
 *   node scripts/visual/run.mjs --update   # 只补缺的基线，已有的不碰（只在 Linux/CI 上做）
 *   node scripts/visual/run.mjs --rebuild  # 连已有的基线一起重写，环境真变了才用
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

/** 有数据态的种子：一份用了几个月的手帐，字段形状和 normalizeState 对得上。 */
const SEED = await fs.readFile(path.join(HERE, 'seed.json'), 'utf8');

const TABS = ['today', 'plan', 'note', 'diet', 'review', 'more'];
const SIZES = [
  [320, 568],
  [390, 844],
];
const THEMES = ['light', 'dark'];
/**
 * 每个页面拍两种数据状态：
 * empty = 只有模板和空列表，full = 塞进一份用了几个月的真实数据。
 * 空态能测出「元素没了」的问题，但「内容变长把东西挤出去」只有 full 才测得到。
 */
const DATASETS = ['empty', 'full'];

/**
 * 专项用例：只有 1 张，专门照那些「偶尔才出现、但一出现就难看」的状态。
 * empty/full 矩阵测不到它们，因为要改的是运行环境本身。
 */
const SPECIAL = [
  // 停在旧版本的人会看到「有新版本」横条，它压在内容上面，得确认不挡字。
  { name: 'today-320x568-light-update', tab: 'today', w: 320, h: 568, theme: 'light', data: 'full', prep: 'update' },
  // Safari 无痕 / 关掉 Cookie：localStorage 不可用，引导页每次都出现，只能截视口——
  // 引导是全屏 fixed 层，整页截图会把它只画在上半屏，下面透出内容，看着像布局塌了。
  { name: 'today-320x568-light-privacy', tab: 'today', w: 320, h: 568, theme: 'light', data: 'empty', prep: 'nostorage', flat: true },
  // 系统开了「减少动效」：进场动画被关掉，元素该在的位置不能变。
  { name: 'today-320x568-light-calm', tab: 'today', w: 320, h: 568, theme: 'light', data: 'full', prep: 'calm' },
];

/** 小于这个占比当没变：字体抗锯齿总会有几十个像素的抖动。 */
const NOISE_RATIO = 0.001;
/**
 * 超过这个占比才算真坏。
 * 0.1%~0.5% 之间只记「轻微」不判红：换 Chromium 版本、字体包升版都可能整屏微移，
 * 那不是界面坏了，一次误报就会让人不再信这个护栏。
 */
const FAIL_RATIO = 0.005;
/** 单像素颜色差超过多少才算「不同」。 */
const PIXEL_THRESHOLD = 0.12;

const args = new Set(process.argv.slice(2));
/** 只补缺的基线，已有的一个都不碰。 */
const UPDATE = args.has('--update');
/** 连已有的基线一起重写。环境真的变了才该用这个。 */
const REBUILD = args.has('--rebuild');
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

/** 空态沿用原来的名字，免得已有的 24 张基线作废；有数据的那一份加 `-full`。 */
const caseName = (tab, w, h, theme, data) =>
  `${tab}-${w}x${h}-${theme}${data === 'full' ? '-full' : ''}`;

/** `--only` 只用来少跑几个，不能拿它去决定「哪些基线该删」。 */
function cases(withFilter = true) {
  const list = [];
  for (const tab of TABS) {
    for (const [w, h] of SIZES) {
      for (const theme of THEMES) {
        for (const data of DATASETS) {
          const name = caseName(tab, w, h, theme, data);
          if (withFilter && ONLY && !name.includes(ONLY)) continue;
          list.push({ name, tab, w, h, theme, data });
        }
      }
    }
  }
  for (const item of SPECIAL) {
    if (withFilter && ONLY && !item.name.includes(ONLY)) continue;
    list.push(item);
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
  /** 祖先里有滚动容器，且它确实能滚 —— 里面的东西伸出去是正常的。 */
  const inScroller = (el, stop, axis = 'x') => {
    for (let p = el.parentElement; p && p !== stop; p = p.parentElement) {
      const style = getComputedStyle(p);
      const overflow = axis === 'y' ? style.overflowY : style.overflowX;
      if (!/auto|scroll/.test(overflow)) continue;
      const slack =
        axis === 'y' ? p.scrollHeight - p.clientHeight : p.scrollWidth - p.clientWidth;
      if (slack > 4) return true;
    }
    return false;
  };

  /** 祖先已经把这一方向的溢出裁掉了 —— 那部分本来就不该被看见，算它的账，不算这里的。 */
  const hiddenAbove = (el, stop, axis = 'x') => {
    for (let p = el.parentElement; p && p !== stop; p = p.parentElement) {
      const style = getComputedStyle(p);
      const overflow = axis === 'y' ? style.overflowY : style.overflowX;
      if (/hidden|clip/.test(overflow)) return true;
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

  // 「卡片把内容裁掉一截」：只看真正跑出容器的元素，横向纵向都要看。
  // 不用 scrollWidth 判断，是因为卡片的 ::after 装饰光斑本来就故意伸到外面被裁掉，
  // 那会把每个卡片都算成有问题。
  const clipped = [];
  for (const box of document.querySelectorAll('body *')) {
    // SVG 里的 path/g 边界是几何边界，描边和变换会伸到 viewBox 外面，量它没有意义；
    // 圆环进度条就属于这种，跟着动画状态还会飘。
    if (box.ownerSVGElement) continue;
    // .ac 是会动的猫：外框故意 overflow:hidden，里面的播放台按 zoom 放大裁掉动画四周的留白，
    // 这是组件设计（AnimatedCat.tsx），不算布局裁切。
    if (box.closest('.ac')) continue;
    const style = getComputedStyle(box);
    const clipsX = /hidden|clip/.test(style.overflowX);
    const clipsY = /hidden|clip/.test(style.overflowY);
    if (!clipsX && !clipsY) continue;
    const edge = box.getBoundingClientRect();
    if (edge.width <= 0 || edge.height <= 0) continue;

    /** 这块矩形被容器吃掉一截了吗？横纵分开算，方向写进报告里。 */
    const eaten = (rect, el) => {
      const outX = rect.right > edge.right + 1.5 || rect.left < edge.left - 1.5;
      const outY = rect.bottom > edge.bottom + 1.5 || rect.top < edge.top - 1.5;
      const lostX = outX && clipsX && !inScroller(el, box, 'x') && !hiddenAbove(el, box, 'x');
      const lostY = outY && clipsY && !inScroller(el, box, 'y') && !hiddenAbove(el, box, 'y');
      return lostY ? '上下' : lostX ? '左右' : null;
    };

    const over = [];
    const report = (label) => {
      over.push(label);
      return over.length >= 3;
    };

    // 先看元素。纯元素越界多半是「整个块被推出去了」。
    for (const el of box.querySelectorAll('*')) {
      if (el.ownerSVGElement || el.closest('.ac')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const dir = eaten(rect, el);
      if (dir && report(`${name(el)}（${dir}）`)) break;
    }

    // 再看文字。文字被切掉半行时，切掉的那部分不是元素，量不到 rect，
    // 只能用 Range 一段段量——「按钮只露半个」好查，文字被切断才是最常见的坏法。
    if (!over.length) {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        // 一段文字跨几行就有几个矩形，报一次就够，别把同一句话列三遍。
        const dir = Array.from(range.getClientRects())
          .map((rect) => (rect.width > 0 && rect.height > 0 ? eaten(rect, node.parentElement ?? box) : null))
          .find(Boolean);
        if (dir && report(`文字「${node.textContent.trim().slice(0, 10)}」（${dir}被切）`)) break;
      }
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
    reducedMotion: item.prep === 'calm' ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();

  // 离线缓存和「有新版本」横条都会让截图忽有忽无，这里直接断掉，测的是界面本身。
  await page.route('**/sw.js', (route) => route.abort());
  if (item.prep === 'update') {
    // 线上入口引用了一个本地没有的资源名，更新检测就会判成「有新版本」。
    await page.route('**/index.html*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><head><script src="./assets/index-freshlook.js"></script></head></html>',
      }),
    );
  }

  await page.addInitScript(
    ([theme, seed, prep]) => {
      if (prep === 'nostorage') {
        // 模拟隐私模式：读 localStorage 直接抛 SecurityError。
        Object.defineProperty(window, 'localStorage', {
          configurable: true,
          get() {
            throw new DOMException('denied', 'SecurityError');
          },
        });
        return;
      }
      try {
        localStorage.setItem('lc_intro_seen_v1', 'v1');
        localStorage.setItem('lc_install_asked_v1', '9999999999999');
        localStorage.setItem('lc_theme_v1', theme);
        if (seed) localStorage.setItem('lc_life_v1', seed);
      } catch {
        // 存不下也不影响这次截图，主题还有 index.html 的兜底。
      }
    },
    [item.theme, item.data === 'full' ? SEED : null, item.prep ?? null],
  );

  await page.clock.setFixedTime(new Date(FIXED_TIME));

  // catStatic=1：把全局猫咪固定成静态猫脸，Lottie 逐帧动画不会让截图落在随机帧上。
  await page.goto(`${base}/?tab=${item.tab}&catStatic=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  // 换页动画 190ms，留够时间让位移落定。
  await page.waitForTimeout(400);

  const audit = await page.evaluate(auditPage);

  await fs.mkdir(CUR_DIR, { recursive: true });
  const file = path.join(CUR_DIR, `${item.name}.png`);
  // 全屏浮层（引导页、新版本横条那种）只截视口，整页截图会把 fixed 层画在上半屏。
  await page.screenshot({ path: file, fullPage: !item.flat, animations: 'disabled' });

  await context.close();
  return { file, audit };
}

function readPng(buffer) {
  return PNG.sync.read(buffer);
}

/**
 * 几张图左右拼成一张，底板铺白。
 * 差异图本身是半透明的，直接拼或者直接看都会糊成一团黑，垫上白底才看得见。
 */
function stitch(images, gap = 8) {
  const width = images.reduce((sum, img) => sum + img.width, 0) + gap * (images.length - 1);
  const height = Math.max(...images.map((img) => img.height));
  const out = new PNG({ width, height });
  out.data.fill(255);
  let left = 0;
  for (const img of images) {
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const from = (y * img.width + x) << 2;
        const to = (y * width + left + x) << 2;
        const alpha = img.data[from + 3] / 255;
        for (let c = 0; c < 3; c += 1) {
          out.data[to + c] = img.data[from + c] * alpha + 255 * (1 - alpha);
        }
        out.data[to + 3] = 255;
      }
    }
    left += img.width + gap;
  }
  return out;
}

/** 变了的像素落在哪一段：报告里直接说 y 从哪到哪，比让人翻图猜快。 */
function changedBox(diff) {
  let top = Infinity;
  let bottom = -1;
  let left = Infinity;
  let right = -1;
  for (let y = 0; y < diff.height; y += 1) {
    for (let x = 0; x < diff.width; x += 1) {
      const i = (y * diff.width + x) << 2;
      // 差异点画成纯红，没变的地方是灰的，用「红明显压过绿蓝」把它挑出来。
      if (diff.data[i] > diff.data[i + 1] + 40 && diff.data[i] > diff.data[i + 2] + 40) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  return bottom < 0 ? null : { top, bottom, left, right };
}

async function writeDiff(item, image) {
  await fs.mkdir(DIFF_DIR, { recursive: true });
  await fs.writeFile(path.join(DIFF_DIR, `${item.name}.png`), PNG.sync.write(image));
}

async function compare(item) {
  const expectedPath = path.join(BASE_DIR, `${item.name}.png`);
  const actualPath = path.join(CUR_DIR, `${item.name}.png`);
  const expectedRaw = await fs.readFile(expectedPath).catch(() => null);
  if (!expectedRaw) return { status: 'missing' };

  const expected = readPng(expectedRaw);
  const actual = readPng(await fs.readFile(actualPath));

  // 尺寸变了就没法逐点比，左右并排摆出来，多出来的那一截一眼能看见。
  if (expected.width !== actual.width || expected.height !== actual.height) {
    await writeDiff(item, stitch([expected, actual]));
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
  const box = changedBox(diff);

  // 三联：基线 | 现在 | 差异，从哪开始不一样、多了还是少了，看一张图就够。
  if (ratio > NOISE_RATIO) {
    await writeDiff(item, stitch([expected, actual, diff]));
    return {
      status: ratio > FAIL_RATIO ? 'diff' : 'warn',
      ratio,
      pixels: changed,
      box,
    };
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

/** 变了的范围写进结论：「改在 y 620~700」，比只说百分比有用得多。 */
const nearby = (box) => (box ? `，改在 y ${box.top}~${box.bottom}` : '');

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
  // 只重建自己确认过的那几张：改一页就只刷那一页，别拿全量 --rebuild 顺手把 bug 一起写进基线
  if (ONLY) console.log(`--only=${ONLY}：只处理 ${items.length} 个用例，其余基线原样保留`);

  await fs.stat(path.join(DIST, 'index.html')).catch(() => {
    throw new Error('dist/ 里没有 index.html，先跑 npm run build');
  });
  await warnIfStale();

  // 第一次接入时仓库里还一张基线都没有：这次的结果就当成基线，别让 main 直接变红。
  const known = (await fs.readdir(BASE_DIR).catch(() => [])).filter((file) => file.endsWith('.png'));
  const bootstrap = !UPDATE && !REBUILD && !SHOTS_ONLY && known.length === 0;
  if (bootstrap) console.warn('基线还是空的，先把这次的结果写成基线');

  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  // 本机不想下 200MB 的 Chromium 时，给个 PW_CHANNEL=msedge 走系统 Edge 也行。
  const browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || undefined,
    args: ['--force-color-profile=srgb', '--font-render-hinting=none'],
  });

  const failures = [];
  const warnings = [];
  const rows = [];
  let wrote = 0;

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
      const hasBaseline = await fs
        .stat(path.join(BASE_DIR, `${item.name}.png`))
        .then(() => true)
        .catch(() => false);

      // --update 只补缺的那几张；已经有基线还想改，必须显式 --rebuild。
      // 这样换了 Chromium 版本导致整屏微移时，不会有人顺手 --update 把基准悄悄改掉。
      if (REBUILD || bootstrap || (UPDATE && !hasBaseline)) {
        await saveBaseline(item);
        wrote += 1;
        verdict = REBUILD || bootstrap ? '已写入基线' : '已补基线';
      } else if (!SHOTS_ONLY) {
        const result = await compare(item);
        if (result.status === 'missing') {
          verdict = '缺基线';
        } else if (result.status === 'size') {
          verdict = `尺寸变了 ${result.expected} → ${result.actual}`;
          failures.push({ name: item.name, why: verdict });
        } else if (result.status === 'diff') {
          verdict = `像素差 ${pct(result.ratio)}（${result.pixels} 点${nearby(result.box)}）`;
          failures.push({
            name: item.name,
            why: UPDATE ? `${verdict}；确认这是有意改的再跑 --rebuild` : verdict,
          });
        } else if (result.status === 'warn') {
          // 轻微变化只记下来，不判红：多半是渲染环境挪了一两像素。
          verdict = `轻微差异 ${pct(result.ratio)}（${result.pixels} 点${nearby(result.box)}）`;
          warnings.push({ name: item.name, why: verdict });
        } else {
          verdict = '一致';
        }
      }
      rows.push({ name: item.name, verdict, layout: layout.length ? '有' : '好' });
      console.log(`${item.name.padEnd(26)} ${verdict}${layout.length ? ' · ' + layout.join('；') : ''}`);
    }

    // 删旧基线只在全量重建时做；补缺的时候不碰已有文件。
    if (REBUILD || bootstrap) await pruneBaseline(cases(false));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  const missing = rows.filter((row) => row.verdict === '缺基线').length;
  console.log('');
  console.log(`${rows.length} 个用例，${failures.length} 处待处理，${warnings.length} 处轻微`);
  if (wrote) console.log(`这次写下 ${wrote} 张基线`);
  if (missing) {
    console.log(`有 ${missing} 张基线还没有：用 --update 生成一次，再一起提交。`);
  }
  if (warnings.length) {
    console.log('轻微差异（不判红，先看看是不是渲染环境变了）：');
    for (const warning of warnings) console.log(`  ${warning.name}: ${warning.why}`);
  }
  if (SHOTS_ONLY) {
    console.log('只截图，没比对（--shots）');
  } else if (!wrote) {
    console.log('当前图在 visual/current，差异图在 visual/diff');
  }

  const summary = await fs.open(process.env.GITHUB_STEP_SUMMARY ?? '/dev/null', 'a').catch(() => null);
  if (summary) {
    await summary.write('| 用例 | 结论 | 布局 |\n| --- | --- | --- |\n');
    for (const row of rows) await summary.write(`| ${row.name} | ${row.verdict} | ${row.layout} |\n`);
    if (failures.length) {
      await summary.write('\n**需要处理：**\n\n');
      for (const failure of failures) await summary.write(`- \`${failure.name}\` ${failure.why}\n`);
    }
    if (warnings.length) {
      await summary.write('\n**轻微差异（不判红）：**\n\n');
      for (const warning of warnings) await summary.write(`- \`${warning.name}\` ${warning.why}\n`);
    }
    await summary.close();
  }

  // workflow 靠这个决定要不要把新基线提交回来。
  if (process.env.GITHUB_OUTPUT) {
    await fs.appendFile(
      process.env.GITHUB_OUTPUT,
      `bootstrapped=${bootstrap ? 1 : 0}\nwrote=${wrote > 0 ? 1 : 0}\n`,
    );
  }

  // 缺基线算「提醒」不算失败：第一次接入时不该把 main 打红。
  if (failures.length) {
    console.error('\n需要处理：');
    for (const failure of failures) console.error(`  ${failure.name}: ${failure.why}`);
    process.exitCode = 1;
  }
}

await main();

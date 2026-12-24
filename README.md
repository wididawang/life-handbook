# 生活手帐 · Life Handbook 3.0

把普通日子，过得更有意思。

面向 20–30 岁年轻职场人的生活方式型个人生活空间：每天打开有内容可看、有东西可收藏、有生活值得记录，而不是被未完成任务追着跑。纯前端、本地优先，数据保存在设备本地 IndexedDB，PWA 可离线使用，同时打包 Capacitor Android。

线上：<https://wididawang.github.io/life-handbook/> · 仓库：<https://github.com/wididawang/life-handbook>

## 当前版本

当前版本：**3.0.9**（Android `versionCode 66`）。版本号唯一来源是 `src/core/version.ts` 的 `APP_VERSION`；`package.json` 的 `version` 与 `android/app/build.gradle` 的 `versionName` 必须与它一致（`src/core/version.test.ts` 在 `npm test` 里校验）。`docs/last-version.json` 记录最近一次**已发布**版本（3.0.9 / 66）。

验证基线（2026-12-24，v3.0.9，Node v22.23.2）：

- `npm run typecheck`：0 error
- `npm run lint`：0 error / 0 warning
- `npm test`：11 个测试文件，81 个用例全部通过（新增 `home.test.ts` 22 个：待办 / 日程 / 日历 / 购物 / 首页聚合 / 备份兼容）
- `npm run build`：成功（Vite 6.4.6，75 modules；输出 `assets/index-CAM0cC3U.js`、`assets/index-CXaHw6sM.css` 等）
- `npm run check:precache`：通过（清单 4 项、入口 6 项本地资源全部 HEAD 200）
- `node scripts/e2e/smoke.mjs`：79 项全部通过（首页工作台全流程、日历三视图、购物清单、PWA 安装条件、SW 接管、离线重开与离线新增待办、IndexedDB v1→v2 升级数据不丢）
- 启动动画浏览器实测：6 项通过（手机 390×844 无 video/无 canvas、帧号按时间单调推进 f31→f71→f112、约 8.1 秒播完自动进首页、慢网下不冻结不跳完、Esc 可跳过、无页面报错）
- 视觉自检（`node scripts/visual/run.mjs --shots`）：4 栏 × 320/390 × 深浅主题 + 1 专项共 17 用例，横向溢出 0、裁切 0
- Android：`npx cap sync android` 成功；`dist/` 174 个文件与 `android/app/src/main/assets/public/` 对应文件 SHA-256 全部一致（含 151 张帧图；Android 目录另有 Capacitor 生成的 `cordova.js`、`cordova_plugins.js` 2 个额外文件）

各段历史轮次里的测试数字（如 0.16.x 的 268 用例 / 29 项 smoke / 51 视觉用例）都是旧版快照，3.0 以本节为准。首页改造详细报告见 `docs/v3.0.6-home-workbench-report.md`，3.0.0 初始架构报告见 `docs/v3.0-delivery-report.md`。

## 产品结构

一级导航只有四个：

| 栏目 | 内容 |
|---|---|
| 今天 | **实用型生活工作台**：日期问候 → 今日概览（待办 / 日程 / 待购买）→ 今日待办（逾期、今天、已完成）→ 日历与近期日程（月 / 周 / 日三视图可切换）→ 六个常用工具 → 最近使用的购物清单 → 最近心愿 → 最近生活记录 → 少量生活灵感（1 条建议 + 1~2 条精选） |
| 灵感 | 六大分类（穿搭与形象 / 美食与日常 / 城市与旅行 / 居家与生活 / 兴趣与成长 / 情绪与关系）、搜索、推荐、最近浏览、内容详情与来源、收藏、相关推荐、手动刷新网络内容 |
| 生活 | 生活片段（多图/纯文字/心情/标签/搜索/月份/图片预览）、我的收藏、心愿清单、生活清单（含购物清单商品数量/单位/价格/备注）、我的足迹（含「历史上的今天」） |
| 我的 | 头像昵称简介、内容偏好、收藏/浏览入口、通知与紧凑显示、主题、网络内容源配置、导出/恢复备份、旧数据归档下载、隐私说明、关于、启动画面设置 |

全局悬浮按钮提供四个快捷动作：记录生活、添加待办（写入今天的待办）、保存灵感、添加心愿，不依赖返回首页。

## 内置内容与网络内容

- 内置内容 120 条：6 个分类各 20 条，每条有标题、摘要、正文、分类、封面、标签、来源与推荐状态；每类前 10 条为每日首页候选（共 60 条每日灵感）。
- 每周生活主题 14 个；轻量生活挑战 32 个；每日短句 60 条 + 生活建议 45 条 = 105 条。
- 6 张本地 SVG 分类封面：`public/covers/*.svg`。
- 静态网络内容源：`public/content/feed.json`（自有静态 JSON，12 条；来源标注「生活手帐 · 周末刊」，带原始链接与发布/更新时间），通过 `ContentProvider` 接口读取；支持超时重试、7 天缓存、去重、离线降级与来源失效处理。可在「我的 → 网络内容」关闭或更换内容源地址。
- 首页每日灵感只从内置每日候选按日期确定性选择，网络刷新不会让当天首页内容跳变。离线时全部使用内置内容与本地缓存。

## 数据与存储

- IndexedDB 数据库：`life-handbook-3`，版本 **v2**（3.0.6 升级：只补建 `todos`、`events` 两个独立 object store，旧 3.0 用户的 15 个 store 数据原样保留）。共 17 个 store：`profile / moments / favorites / wishes / lists / listItems / history / challengeState / contentCache / preferences / images / intents / dailyMoods / dailySkips / todos / events / meta`。
- 待办（`todos`）与日程（`events`）是两种独立数据类型：待办有归属日期（默认今天）、优先级、备注、完成状态和排序；日程有明确日期、全天标记、可选的本地 `HH:mm` 起止时间、地点和备注。
- 购物清单继续使用 `lists`（`category === 'shopping'`）与 `listItems` 的统一数据；`listItems` 扩展可选字段 `quantity / unit / price / note`，旧普通清单项目缺省时按无商品字段处理，不影响原有生活清单。
- 图片走 `images` store 的 Blob 受管存储（上传前压缩到最长边 1600 JPEG），删除生活片段时按引用回收；数据库只保存图片 ID、文件名、类型、大小等元信息。
- 收藏、心愿、清单、待办、日程、生活片段共享同一份 IndexedDB 数据，首页通过 `HomeDashboardService` 聚合，首页/灵感/生活/我的实时同步。
- 备份格式：`{ kind: 'life-handbook-backup', schemaVersion: 3, exportedAt, data }`；3.0.6 起 `data` 增加 `todos` / `events`（旧备份缺失时按空数组导入）；导出前 64 MB 体积检查；导入严格校验 schema、结构与图片引用，先建当前数据保护点，失败回滚，不部分成功。
- 旧版数据（`lc_*` 业务 localStorage 键与 IndexedDB `lc-photos`）在 3.0 首次启动时：先完整读取 → 写入新库 `meta.legacyBackup` 并做校验和回读 → 校验通过才清理旧业务数据；保留主题、安装提示与运行恢复键（`lc_theme_v1`、`lc_theme_preset_v1`、`lc_install_asked_v1`、`lc_chunk_reload_v1`）。旧线稿版启动配置 `lc_boot_cfg_v1` 已废弃，按旧数据归档后清理，并在读取新启动配置时兜底删除。旧数据不迁移进新产品，3.0 从空白个人空间 + 内置内容开始。备份失败时绝不清理旧数据。

## 启动动画（3.0.9 手机独立 JPEG 逐帧 <img> 顺序预加载 + 帧时钟缓冲播放 / 桌面 4K 视频）

- 按用户要求整体替换为冷却塔项目同款的启动动画：原版 4K 60fps `public/boot/aemeath_startup.mp4`（7.5 秒，89,263,739 字节，SHA-256 `26c506c078862d059fa8736ffe23c93e3a568ae25de4afe98768899a4ed9f7e9`，来源见 `docs/boot-splash-license.txt`）。
- **手机/小屏（视口宽度 ≤ 1024px）直接用独立 JPEG 逐帧 `<img>` 轮播**：`public/boot/frames/f001.jpg` … `f151.jpg`（20fps、每帧 480×270、每张约 20 KB、共约 3.06 MB）；JS 按播放顺序用 6 路并发预加载，按 50ms 帧时钟切换可见 `<img>` 的 `src`：目标帧未就绪时停在当前帧等它就绪，不跳帧、不抢跑，首帧 4 秒未到直接放行；**手机端完全不创建 `<video>`、不使用 Canvas**，规避 iOS 主屏幕 PWA 的视频自动播放限制以及 Canvas 大图解码/绘制兼容问题。
- 桌面端仍播 4K 原片 `<video>`；若自动播放被拒、解码失败或 1 秒内未开播，同样自动切到上述逐帧 `<img>` 轮播，不黑屏等到超时。
- 启动动画**每次打开都播**，不再因系统「减少动效」跳过（自动化测试浏览器仍直接跳过）；点击任意处或按 Esc 仍可跳过，播放结束自动淡出进入应用；关闭开关、加载/解码失败、硬超时（手机逐帧 20 秒、桌面 10 秒）都会直接放行到业务界面，不会卡死。
- 启动层右下角显示当前版本号（如 `v3.0.9`），一眼可确认手机实际加载到哪一版。
- 启动动画视频与逐帧图片请求不经过 Service Worker，直接交给浏览器原生加载与缓存；离线时第一张帧图未缓存会在加载失败后放行进入首页。
- **PWA 自动更新**：`public/sw.js` 预缓存成功后 `skipWaiting()`，`activate` 清旧缓存并 `clients.claim()`；页面导航请求 `cache: 'no-store'` 拿最新入口；`update.ts` 冷启动首次检查发现线上资源名变化时自动刷新一次（sessionStorage 记录目标构建防循环），并继续保留更新提示条兜底。
- 交互：点击任意处或按 Esc 跳过；播放结束自动淡出进入应用；启动动画设置（我的 → 启动动画设置）仍控制开关、主标题、字号、跳过提示、播放速度（0.5×–1.5×）、淡出时长。
- 配置保存在本机 `lc_boot_cfg_v2`；旧线稿版配置 `lc_boot_cfg_v1` 不再读取并会被删除，旧背景图/头像/自动线稿设置及相关代码已移除。
- 说明：3.0.0 文档里的 11 文件 SHA-256 锁定基线（`docs/boot-animation-diff-v3.0.md`、`docs/boot-animation-lock-v3.0.sha256`）只作历史记录，已随本次用户指令替换而失效。

## 快速开始

```bash
npm install
npm run dev        # 本地开发
npm run build      # 生产构建（tsc -b && vite build）
npm run preview    # 预览 dist
npm test           # 单元测试（vitest run）
npm run typecheck
npm run lint
node scripts/check-precache.mjs   # 需先 build
node scripts/e2e/smoke.mjs        # 需先 build；30 项冒烟 + PWA 离线
node scripts/visual/run.mjs --shots   # 可选：本地视觉自检截图（不覆盖基线）
```

Android 同步（需先 `npm run build`）：

```bash
npx cap sync android
# Android 资源位于 android/app/src/main/assets/public
```

`visual/baseline/` 仍是 0.14.0 旧版界面基线；3.0 重构了信息架构，本地截图不覆盖基线。CI `Visual check` 工作流不阻断发布，需要时在 GitHub Actions 手动触发 `rebuild_baseline=true` 由 Linux/CJK 字体环境重建基线。

## 目录结构

```
src/
  app/          LifeApp.tsx（根组件）、v3.css、视频版启动动画（BootSplash / bootConfig / BootSettings）与锁定保留的旧 App.tsx（不参与构建）
  content/      内置内容库：categories / 6 类 items / weeklyThemes / challenges / dailyWisdom
  core/v3/      3.0 数据层与业务服务：types / db / images / discovery / network / backup / legacy / legacyNative / lifestyle / calendar / home（HomeDashboardService）
  features/v3/  四个主页面、HomeEditors（待办/日程/购物/记录详情编辑层）、CalendarModal、编辑弹层、上下文、轻量组件
  ui/           life-icons.tsx 四栏贴纸图标；保留的少量公共 UI
  core/         保留的底层能力（version / time / theme / update / chunkRecovery / checksum / download 等）
  main.tsx      入口：主题 → IndexedDB 初始化 → 旧数据归档清理 → 服务初始化 → 渲染 LifeApp + SW 注册
public/         covers/*.svg、content/feed.json、sw.js、manifest.webmanifest、boot/aemeath_startup.mp4
docs/           v3.0 交付报告、启动动画来源说明与历史哈希对照
scripts/        e2e/smoke.mjs、visual/run.mjs、check-precache.mjs
android/        Capacitor Android 工程（versionCode 66 / versionName 3.0.9）
```

## 已知限制与待办

- 本轮不做云账户、服务端、跨设备同步与社区；仅保留本地数据服务边界，未建设无用同步架构。
- 网络内容目前使用自有静态 `feed.json`；如需扩充在线来源（合法 RSS/公开 API），需要部署可访问的内容源或代理服务，客户端不得内置密钥；当前无需额外部署即可离线使用全部内置内容。
- 桌面端启动视频为 4K 原片，约 85 MB，首次在线打开需要下载；手机/小屏走独立 JPEG 逐帧 `<img>` 轮播（151 张、约 3.06 MB，20fps），不依赖视频自动播放也不依赖 Canvas。
- 本机没有 JDK / Android SDK，因此只完成了 Web 构建、`npx cap sync android` 与 dist/Android 资源逐文件哈希核对，**未在本机构建 APK、未在 Android 真机运行**；仓库已有 `android.yml` 在推送 tag `v3.0.9` 或手动触发时用 GitHub Actions 构建签名 APK。
- 旧数据归档/清理在浏览器里用模拟旧键与旧照片验证通过；真实用户设备上的旧数据会在首次打开 3.0 时按同一逻辑自动归档后清理，建议首次打开前仍保留一份 `G:\lc\AI产出\_backup\life-handbook_before_v3_20261224.zip` 作为独立归档。
- 3.0.9 发布后 `docs/last-version.json` 记录为 3.0.9 / 66；本地已提交并推送 `main`，线上由 GitHub Actions Pages 发布。

## 版本记录

### 3.0.9｜手机启动动画改为 6 路顺序预加载 + 帧时钟缓冲，避免慢网跳过/卡在暗线稿

- 用户 iPhone v3.0.8 截图显示黑底上已出现白色线稿粒子帧与「生活手账」标题、`v3.0.8` 版本号——说明独立 JPEG `<img>` 路径在真机已能出帧（原片 0~2 秒本来就是暗线稿/粒子，约 3 秒才显彩色人物）。
- 3.0.8 一次性并发请求 151 张图，在 iOS 上可能排队导致帧滞后于墙钟、被跳帧或停在暗线稿后被 10 秒硬超时切断；改为 6 路并发按播放顺序预加载（`onload/onerror` 继续下一张、失败帧跳过），播放用 50ms 帧时钟：下一帧未就绪就停在当前帧等它，不跳帧、不抢跑；首帧 4 秒未到直接放行；手机逐帧硬超时放宽到 20 秒。
- 本地模拟 iPhone 390×844 慢网（每帧 +120ms）实测：f49→f99→f150 持续推进不冻结不跳完；正常网速约 8.1 秒自动进首页；Esc 可跳过；81 单测、79 smoke 通过。
- 版本 3.0.9 / versionCode 66；`docs/last-version.json` 更新为 3.0.9 / 66。

### 3.0.8｜手机启动动画改为独立 JPEG 逐帧 `<img>` 轮播（Canvas 在真机仍黑屏）

- 用户 iPhone 截图确认已加载到 v3.0.7：黑底、「生活手账」标题与右下角版本号正常显示，但 Canvas 区域全黑，说明 iOS 主屏幕 PWA 里 Canvas 对 2400×3240 大图精灵的解码/绘制不可靠。
- 改为 151 张独立的 480×270 JPEG 小帧（`public/boot/frames/f001.jpg`…`f151.jpg`，20fps，每张约 20 KB，共约 3.06 MB），预加载后轮播一个可见 `<img>` 的 `src`；手机端不创建 video、不使用 Canvas，DOM 图片渲染在 iOS 上最稳定。
- 首帧只有约 20 KB，不再整张 1.5 MB 精灵图解码后才能出画；未就绪帧自动复用前一帧，避免黑屏。
- 本地模拟 iPhone 390×844（开启减少动效）实测：无 video、无 canvas，`<img>` 正常显示且 src 从 f003 推进到 f059（480×270、390×219 展示区），210 次帧请求正常，约 7.9 秒播完自动进首页，无页面报错。
- 版本 3.0.8 / versionCode 65；`docs/last-version.json` 更新为 3.0.8 / 65。

### 3.0.7｜手机启动动画改为 Canvas 逐帧主路径 + 自动更新

- 现象：iPhone 主屏幕 PWA 上启动层只有黑底 +「生活手账」标题，视频始终不出画面，等待硬超时后进首页；3.0.5 的逐帧兜底只有在检测到视频失败时触发，仍依赖部分 iOS 上不稳定的视频状态判断。
- 手机/小屏（≤1024px）不再创建 `<video>`、不再请求视频，直接播放同片源抽帧的 JPEG 精灵图（20fps / 151 帧 / 480×270 / 3 张共约 3.4 MB）；桌面端仍播 4K 原片，失败时同样切逐帧 Canvas。
- 启动层右下角新增淡色版本号（如 `v3.0.7`），用来一眼确认手机实际加载到的版本。
- PWA 更新机制加强：`sw.js` 预缓存成功后 `skipWaiting()`，激活后 `clients.claim()` 并清理旧缓存；页面导航 `cache: 'no-store'`；冷启动首次检查到线上入口变化自动刷新一次（sessionStorage 记录防循环），解决 iPhone 主屏幕 PWA 长期用旧 JS 的问题。
- 本地模拟 iPhone 390×844（开启减少动效）实测：无 video 元素、Canvas 直接出帧，3 秒后画面明显变化，约 8.0 秒播完自动进首页；Esc 跳过正常；桌面 1280×800 仍播 4K 视频不触发逐帧。
- 版本 3.0.7 / versionCode 64；`docs/last-version.json` 更新为 3.0.7 / 64。

### 3.0.6｜首页改为实用型生活工作台（待办 / 日历日程 / 购物清单）

- 首页重排为九段：日期问候 → 今日概览三项（今日待办 / 今日日程 / 待购买）→ 今日待办（逾期未完成、今天未完成、今天已完成）→ 日历与近期日程 → 六个常用生活工具 → 最近使用的购物清单 → 最近心愿 → 最近生活记录 → 少量生活灵感。
- 新增独立数据模型：待办 `todos`（标题必填、日期默认今天、优先级、备注、完成/恢复、排序）与日程 `events`（标题、日期、全天标记、开始/结束时间、地点、备注）；IndexedDB `life-handbook-3` 升级到 v2，只补建两个 store，不覆盖旧 3.0 数据。
- 新增完整日历：月视图 / 周视图 / 日视图、上一月/下一月（周、日对应上一周/前一天）、回到今天、点击日期查看当天待办与日程、从日期直接创建待办或日程；当天格子显示待办与日程圆点标记。
- 购物清单继续复用「生活 · 生活清单」统一数据，扩展商品字段（数量、单位、价格、备注），首页显示最近使用的购物清单与待购买数量，支持快速添加、勾选/取消已购买、编辑、删除与新建清单。
- 新增 `HomeDashboardService`（`src/core/v3/home.ts`）统一聚合首页所有数字与列表；组件只展示与交互，首页数字全部来自真实数据。
- 心愿扩展「其他心愿」自定义分类名称，支持首页快速新增、标记完成；最近生活记录支持查看详情、快速记录、只发图片保存。
- 首页移除大面积装饰 hero、每日一句/每周主题/轻挑战/记忆回放/今日心情等旧内容位；灵感栏目保持完整。全局快捷入口的「添加想做的事」改为写入今天的待办。
- 备份新增 `todos` / `events` 字段，兼容旧版 3.0 备份（缺失时按空数组导入）。
- 版本 3.0.6 / versionCode 63；`docs/last-version.json` 更新为 3.0.6 / 63；详细报告见 `docs/v3.0.6-home-workbench-report.md`。

### 3.0.5｜启动动画增加逐帧 Canvas 兜底（解决 iPhone 黑屏有标题不进动画）

- 现象定位：iPhone 主屏幕 PWA 上启动层已显示（黑底 +「生活手账」标题），但视频未真正开播，等 10 秒硬超时后进入首页。
- 兜底方案：视频 `NotAllowedError` / 解码错误 / `play()` 异常 / 1 秒内未开始播放时，自动切到同片源抽帧的两张 WebP 精灵图（15fps、114 帧、480×270、共约 1.4 MB），Canvas 按 requestAnimationFrame 播放完整 7.5 秒动画，标题遮罩保留，结束后进入首页。
- 同时移除 `.boot-stage` 的 `container-type: size` 并把 `cqw` 换成 `min(vw, vh)`，避免 Safari 在容器查询容器内渲染视频层的兼容风险。
- 模拟 iOS 拒绝自动播放实测：0.3 秒内切到 Canvas 并出帧，完整播放约 8.2 秒后进入首页；正常 iPhone 场景仍播 1080p 视频且不误触发兜底；桌面仍播 4K 原片。
- 版本 3.0.5 / versionCode 62；`docs/last-version.json` 更新为 3.0.5 / 62。

### 3.0.4｜iPhone 启动动画兜底：1080p 小屏视频 + 忽略减少动效 + SW 直连

- 手机/小屏（≤900px）改播同片源的 1080p H.264 60fps 版本 `aemeath_startup-mobile.mp4`（2.23 MB，faststart），桌面仍播 4K 原片；降低 iPhone 解码压力与首次加载时间。
- `<video>` 改为原始 HTML 创建，`muted` / `autoplay` / `playsinline` / `webkit-playsinline` 在插入 DOM 前即存在，彻底绕开 Preact 属性输出差异。
- 启动动画不再因系统「减少动效」跳过，每次打开都尝试播放（自动化浏览器仍跳过）。
- `public/sw.js` 对两个启动视频路径直接放行，不经过 Service Worker，避免 Safari 对 SW 转发 Range 视频支持不稳。
- 模拟 iPhone 390×844（含减少动效开启）实测选用 1080p 视频并真实播放；桌面 1280×800 仍播 4K；SW 激活后重开手机端可播。
- 版本 3.0.4 / versionCode 61；`docs/last-version.json` 更新为 3.0.4 / 61。

### 3.0.3｜修复 iPhone 主屏幕 PWA 不播放启动动画

- 根因：Preact 只设置 `<video>` 的 `muted` 对象属性，没有输出 `muted` HTML 特性；iOS Safari / 主屏幕 PWA 的自动播放策略检查内容属性，认为视频未静音而拒绝自动播放，视频停在黑屏并被硬超时送入首页。
- 修复：`BootSplash.tsx` 在 `ref` 挂载和播放 effect 中显式设置 `defaultMuted = true`、`muted = true`，补上 `muted` / `playsinline` / `webkit-playsinline` 特性；实测渲染出的 `<video>` 已包含 `muted=""` 与 `webkit-playsinline=""`。
- 版本 3.0.3 / versionCode 60；`docs/last-version.json` 更新为 3.0.3 / 60。iPhone 主屏幕 PWA 需重新打开/刷新一次让 Service Worker 拉取新构建。

### 3.0.2｜隐藏启动动画左下角跳过提示文字

- `DEFAULT_BOOT_CONFIG.showSkipHint` 改为 `false`：默认不显示「ESC 跳过」文字，原片自带提示仍由静默遮罩盖住；Esc / 点击任意处跳过、自动结束进首页等行为不变。
- 启动动画设置里仍保留「显示跳过提示」开关与文案输入，需要时可手动打开。
- 版本 3.0.2 / versionCode 59；`docs/last-version.json` 更新为 3.0.2 / 59。

### 3.0.1｜启动动画换成冷却塔同款 4K 视频版

- 按用户要求，把启动动画整体替换为冷却塔项目同款原版 4K 60fps 视频 `public/boot/aemeath_startup.mp4`（7.5 秒，SHA-256 `26c506c078862d059fa8736ffe23c93e3a568ae25de4afe98768899a4ed9f7e9`）；原片烧录标题与左下角提示由遮罩盖掉，叠加默认标题「生活手账」与跳过提示「ESC 跳过」。
- 重写 `BootSplash.tsx`、`boot-splash.css`、`bootConfig.ts`、`BootSettings.tsx`、`boot-settings.css`、`bootConfig.test.ts`；启动设置改为视频版字段（启用开关、主标题、字号、跳过提示、倍速、淡出时长）。
- 新配置键 `lc_boot_cfg_v2`；旧线稿配置 `lc_boot_cfg_v1` 不再读取并从 localStorage / 旧数据清理中删除；删除 `bootOutline.ts`、`public/boot/char-gpt.webp`。
- `index.html` 移除旧 `char-gpt.webp` 预加载并更新 3.0 描述文案；视频不打进首屏预缓存，首次播放后由 Service Worker 按需缓存。
- 版本 3.0.1 / versionCode 58；`docs/last-version.json` 更新为 3.0.1 / 58。

### 3.0.0｜生活方式型个人生活空间

- 旧版今日驾驶舱、任务/项目、饮食、日记、复盘统计、复杂习惯、纪念日、模板中心、财务账本、旧五页签导航与旧业务模块全部退出用户入口并移除源码。
- 新一级栏目：今天 / 灵感 / 生活 / 我的；新 3.0 数据模型与 IndexedDB 分 store 存储；从空白空间开始，旧数据先独立归档校验再清理。
- 新增 120 条内置灵感内容、14 个每周主题、32 个轻量挑战、105 条短句/建议、6 张本地封面、静态网络内容源与可替换 `ContentProvider`。
- 新增生活片段（多图受管存储）、统一收藏、心愿清单、生活清单、我的足迹/历史上的今天、每日想做的事与心情、每周主题与挑战。
- 备份格式 `schemaVersion: 3`，导出前 64 MB 检查，恢复前保护点与失败回滚。
- 修复 Service Worker 在 3.0 启动较慢时错过 `load` 事件导致不注册的问题；`public/sw.js` 预算 6 张分类封面。
- 更新 `scripts/e2e/smoke.mjs` 为 3.0 30 项冒烟（含 PWA 离线），更新 `scripts/visual/run.mjs` 为四栏 3.0 用例；版本 3.0.0 / versionCode 57。
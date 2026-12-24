# 生活手帐 · Life Handbook 3.0

把普通日子，过得更有意思。

面向 20–30 岁年轻职场人的生活方式型个人生活空间：每天打开有内容可看、有东西可收藏、有生活值得记录，而不是被未完成任务追着跑。纯前端、本地优先，数据保存在设备本地 IndexedDB，PWA 可离线使用，同时打包 Capacitor Android。

线上：<https://wididawang.github.io/life-handbook/> · 仓库：<https://github.com/wididawang/life-handbook>

## 当前版本

当前版本：**3.0.0**（Android `versionCode 57`）。版本号唯一来源是 `src/core/version.ts` 的 `APP_VERSION`；`package.json` 的 `version` 与 `android/app/build.gradle` 的 `versionName` 必须与它一致（`src/core/version.test.ts` 在 `npm test` 里校验）。`docs/last-version.json` 记录最近一次**已发布**版本（目前仍为 0.16.3 / 56；3.0.0 尚未发布，符合「本地版本必须高于已发布记录」的校验规则）。

验证基线（2026-12-24，v3.0.0，Node v22.23.2）：

- `npm run typecheck`：0 error
- `npm run lint`：0 error / 0 warning
- `npm test`：10 个测试文件，58 个用例全部通过
- `npm run build`：成功（Vite 6.4.6，72 modules）
- `npm run check:precache`：通过（清单 4 项、入口 7 项本地资源全部 HEAD 200）
- `node scripts/e2e/smoke.mjs`：30 项全部通过（含 PWA 安装条件、SW 接管、离线重开）
- 浏览器端完整验收：13 组流程全部通过（旧数据归档清理、四栏、内容/搜索/网络刷新、生活片段图片、收藏汇总、心愿、清单、足迹、备份恢复回滚、PWA 离线、启动动画重播）
- 视觉自检（`node scripts/visual/run.mjs --shots`）：4 栏 × 320/390 × 深浅主题 + 1 专项共 17 用例，横向溢出 0、裁切 0
- Android：`npx cap sync android` 成功；`dist/` 22 个文件与 `android/app/src/main/assets/public/` 对应文件 SHA-256 全部一致（Android 目录另有 Capacitor 生成的 `cordova.js`、`cordova_plugins.js` 2 个额外文件）

各段历史轮次里的测试数字（如 0.16.x 的 268 用例 / 29 项 smoke / 51 视觉用例）都是旧版快照，3.0 以本节为准。详细报告见 `docs/v3.0-delivery-report.md`。

## 产品结构

一级导航只有四个：

| 栏目 | 内容 |
|---|---|
| 今天 | 日期季节与问候、每日灵感、每日一句、今日生活建议、今天想做的事、今日心情、每周生活主题与轻量挑战、生活记忆回放 |
| 灵感 | 六大分类（穿搭与形象 / 美食与日常 / 城市与旅行 / 居家与生活 / 兴趣与成长 / 情绪与关系）、搜索、推荐、最近浏览、内容详情与来源、收藏、相关推荐、手动刷新网络内容 |
| 生活 | 生活片段（多图/纯文字/心情/标签/搜索/月份/图片预览）、我的收藏、心愿清单、生活清单、我的足迹（含「历史上的今天」） |
| 我的 | 头像昵称简介、内容偏好、收藏/浏览入口、通知与紧凑显示、主题、网络内容源配置、导出/恢复备份、旧数据归档下载、隐私说明、关于、启动画面设置 |

全局悬浮按钮提供四个快捷动作：记录生活、添加想做的事、保存灵感、添加心愿，不依赖返回首页。

## 内置内容与网络内容

- 内置内容 120 条：6 个分类各 20 条，每条有标题、摘要、正文、分类、封面、标签、来源与推荐状态；每类前 10 条为每日首页候选（共 60 条每日灵感）。
- 每周生活主题 14 个；轻量生活挑战 32 个；每日短句 60 条 + 生活建议 45 条 = 105 条。
- 6 张本地 SVG 分类封面：`public/covers/*.svg`。
- 静态网络内容源：`public/content/feed.json`（自有静态 JSON，12 条；来源标注「生活手帐 · 周末刊」，带原始链接与发布/更新时间），通过 `ContentProvider` 接口读取；支持超时重试、7 天缓存、去重、离线降级与来源失效处理。可在「我的 → 网络内容」关闭或更换内容源地址。
- 首页每日灵感只从内置每日候选按日期确定性选择，网络刷新不会让当天首页内容跳变。离线时全部使用内置内容与本地缓存。

## 数据与存储

- IndexedDB 数据库：`life-handbook-3`，15 个 object store：`profile / moments / favorites / wishes / lists / listItems / history / challengeState / contentCache / preferences / images / intents / dailyMoods / dailySkips / meta`。
- 图片走 `images` store 的 Blob 受管存储（上传前压缩到最长边 1600 JPEG），删除生活片段时按引用回收；数据库只保存图片 ID、文件名、类型、大小等元信息。
- 收藏、心愿、清单、足迹共享同一份 IndexedDB 数据，首页/灵感/生活/我的实时同步。
- 备份格式：`{ kind: 'life-handbook-backup', schemaVersion: 3, exportedAt, data }`，导出前 64 MB 体积检查；导入严格校验 schema、结构与图片引用，先建当前数据保护点，失败回滚，不部分成功。
- 旧版数据（`lc_*` 业务 localStorage 键与 IndexedDB `lc-photos`）在 3.0 首次启动时：先完整读取 → 写入新库 `meta.legacyBackup` 并做校验和回读 → 校验通过才清理旧业务数据；保留主题、启动画面配置、安装提示与运行恢复键（`lc_theme_v1`、`lc_theme_preset_v1`、`lc_boot_cfg_v1`、`lc_install_asked_v1`、`lc_chunk_reload_v1`）。旧数据不迁移进新产品，3.0 从空白个人空间 + 内置内容开始。备份失败时绝不清理旧数据。

## 启动动画保护

启动动画 11 个锁定文件本轮未做任何修改，文件内容与当前线程/上一条已推送提交 `9c415e3` 完全一致（git status 对这 11 个文件无改动）。当前 SHA-256 清单见 `docs/boot-animation-lock-v3.0.sha256`，与旧锁文件对照见 `docs/boot-animation-diff-v3.0.md`。

说明：旧锁清单是更早版本留下的；在上一轮 0.16.3 启动画面重设计时，`BootSplash.tsx`、`boot-splash.css`、`bootOutline.ts`、`BootSettings.tsx`、`index.html` 5 个文件已经发生过变化，本轮没有碰它们，因此这 5 项与旧锁不一致属于既有基线差异，其余 6 项完全一致。旧版五页签根组件 `src/app/App.tsx`（也在 11 文件锁定清单里）原样保留、从 `tsconfig.app.json` 排除出构建；3.0 根组件是新增的 `src/app/LifeApp.tsx`。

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
  app/          LifeApp.tsx（3.0 根组件）、v3.css、启动动画与锁定文件（App.tsx 原样保留但不参与构建）
  content/      内置内容库：categories / 6 类 items / weeklyThemes / challenges / dailyWisdom
  core/v3/      3.0 数据层与业务服务：types / db / images / discovery / network / backup / legacy / legacyNative / lifestyle
  features/v3/  四个主页面、编辑弹层、上下文、轻量组件
  ui/           life-icons.tsx 四栏贴纸图标；保留的少量公共 UI
  core/         保留的底层能力（version / time / theme / update / chunkRecovery / checksum / download 等）
  main.tsx      入口：主题 → IndexedDB 初始化 → 旧数据归档清理 → 服务初始化 → 渲染 LifeApp + SW 注册
public/         covers/*.svg、content/feed.json、sw.js、manifest.webmanifest、boot 资源
docs/           v3.0 交付报告与启动动画哈希对照
scripts/        e2e/smoke.mjs、visual/run.mjs、check-precache.mjs
android/        Capacitor Android 工程（versionCode 57 / versionName 3.0.0）
```

## 已知限制与待办

- 本轮不做云账户、服务端、跨设备同步与社区；仅保留本地数据服务边界，未建设无用同步架构。
- 网络内容目前使用自有静态 `feed.json`；如需扩充在线来源（合法 RSS/公开 API），需要部署可访问的内容源或代理服务，客户端不得内置密钥；当前无需额外部署即可离线使用全部内置内容。
- 本机没有 JDK / Android SDK，因此只完成了 Web 构建、`npx cap sync android` 与 dist/Android 资源逐文件哈希核对，**未在本机构建 APK、未在 Android 真机运行**；仓库已有 `android.yml` 在推送 tag `v3.0.0` 或手动触发时用 GitHub Actions 构建签名 APK。
- `index.html` 属于启动动画锁定文件，保持字节未动；其中的 `<meta name="description">` 仍是旧版产品文案「本地保存的生活计划、打卡、饮食与复盘手帐。」，待未来启动动画锁允许调整时再同步为 3.0 文案。`manifest.webmanifest` 与页面标题已更新。
- 旧数据归档/清理在浏览器里用模拟旧键与旧照片验证通过；真实用户设备上的旧数据会在首次打开 3.0 时按同一逻辑自动归档后清理，建议首次打开前仍保留一份 `G:\lc\AI产出\_backup\life-handbook_before_v3_20261224.zip` 作为独立归档。
- 3.0.0 尚未执行 Git 提交与推送，`docs/last-version.json` 仍记录已发布的 0.16.3 / 56。

## 版本记录

### 3.0.0｜生活方式型个人生活空间

- 旧版今日驾驶舱、任务/项目、饮食、日记、复盘统计、复杂习惯、纪念日、模板中心、财务账本、旧五页签导航与旧业务模块全部退出用户入口并移除源码。
- 新一级栏目：今天 / 灵感 / 生活 / 我的；新 3.0 数据模型与 IndexedDB 分 store 存储；从空白空间开始，旧数据先独立归档校验再清理。
- 新增 120 条内置灵感内容、14 个每周主题、32 个轻量挑战、105 条短句/建议、6 张本地封面、静态网络内容源与可替换 `ContentProvider`。
- 新增生活片段（多图受管存储）、统一收藏、心愿清单、生活清单、我的足迹/历史上的今天、每日想做的事与心情、每周主题与挑战。
- 备份格式 `schemaVersion: 3`，导出前 64 MB 检查，恢复前保护点与失败回滚。
- 修复 Service Worker 在 3.0 启动较慢时错过 `load` 事件导致不注册的问题；`public/sw.js` 预算 6 张分类封面。
- 更新 `scripts/e2e/smoke.mjs` 为 3.0 30 项冒烟（含 PWA 离线），更新 `scripts/visual/run.mjs` 为四栏 3.0 用例；版本 3.0.0 / versionCode 57。
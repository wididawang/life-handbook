# 生活手帐 (Life Handbook)

用 Vite + Preact（React 兼容层）+ TypeScript 构建的个人生活手帐。纯前端、数据存在浏览器本地，可部署到 GitHub Pages。

## 当前进度

重写已完成：六个页面、旧数据兼容、离线可用的 PWA，以及 GitHub Pages 自动部署。

- 从原项目 `app.js` 中还原出完整数据结构（`src/data/types.ts`）。
- 旧数据兼容层：读取浏览器里原有的 `lc_life_v1` 数据，逐字段校验，坏数据跳过而不是整体崩溃（`src/data/schema.ts`）。
- 计划表、打卡、进度统计的纯函数逻辑（`src/lib/plan.ts`）。
- 本地存储、备份导出、从备份恢复（`src/lib/storage.ts`）。
- 「今天」页面：点日期打开月历选任意一天，卡片式时间轴，完成 / 只做最低 / 跳过三种打卡，必做与弹性进度，页脚可直接导出备份。
- 「计划」页面：工作日/休息日切换、编辑/删除/还原时间块、改最低线、添加自定义任务、冲突检测与自动排进空档。
- 「记录」页面：标签、随手记、按日期分组展示、删除。
- 「饮食」页面：按星期查看餐食、营养粗估、缺少项提示、一键微调、七天概览。
- 「复盘」页面：周一到周日的完成度柱状图、每周切换、模块达标、最近 30 天热力图。
- 「更多」页面：纪念日倒计时、戒习惯打卡与连续天数、环习惯三环方法、下载/导入备份、按月导出汇总与明细 CSV。
- PWA：应用图标、`manifest.webmanifest`、`sw.js` 离线缓存，可安装到手机主屏。
- GitHub Actions：推送后自动跑测试、构建并发布到 GitHub Pages（`.github/workflows/deploy.yml`）。
- 数据变更为纯函数（`src/lib/mutations.ts`），配套测试覆盖迁移与增删改。
- **AI 生活规划师**：读近 7 天真实打卡，按规则引擎 + 健康作息知识包给建议，可一键写回计划；知识包联网刷新、断网用离线版。
- **首页玻璃水环**：水位 = 必做完成度，渐变水流 + 水面起伏；每日一句按日期稳定轮换。
- **按平台安装引导**：只有浏览器触发 `beforeinstallprompt` 才显示「现在安装」；iOS 只在 Safari 里给「分享 → 添加到主屏幕」步骤，桌面和普通安卓浏览器不再打扰。
- **可缩放**：viewport 不再锁 `maximum-scale` / `user-scalable`，也不拦手势，系统字号与双指放大都可用。
- **开场封面**：橘猫封面 + 日期 + 当日一句 + 「翻开今天」，只在首次安装或版本升级后出现一次（`lc_intro_seen_v1`）；`index.html` 的纯 CSS 开机骨架只撑第一帧，React 挂载后立即移除，与开场弹层解耦；猫图 9 KB，尺寸统一 168。
- **首屏性能**：六个页面全部 `React.lazy` 按需加载；运行时用 Preact 兼容层，入口 JS 34.3 KB（gzip 14.7 KB），首屏 Today 依赖合计约 21 KB（gzip），远低于 70 KB 目标。
- **卡片式时间表**：今天的时间块改成一叠纸卡，只亮当前一张；定了完成 / 最低 / 跳过才翻开下一张，转场是 3D 纸张翻页（下一张从右往左翻，上一张从左往右翻），可回看已定的卡。

## 运行

```bash
# 安装依赖
npm install

# 本地开发
npm run dev

# 类型检查（strict，要求 0 error）
npm run typecheck

# 运行测试
npm test

# 类型检查 + 生产构建
npm run build
```

## 目录结构

```
src/
  data/
    types.ts       数据结构的唯一来源，先读这个
    builtin.ts     内置的工作日 / 休息日计划表、饮食模板（从原项目导出）
    schema.ts      旧数据校验与迁移，normalizeState 永不抛错
    planKnowledge.ts 健康作息知识包（离线内置版，每条建议都有出处）
    quotes.ts      每日一句文案
    data.test.ts   迁移契约测试
    quotes.test.ts 文案轮换测试
  lib/
    time.ts        日期与时间的小工具
    plan.ts        纯函数：生成某天的计划、计算完成度、找空档与冲突分析
    deck.ts        卡片牌堆索引：当前该翻到哪张（纯函数）
    planner.ts     AI 规划师内核：近 7 天统计 + 建议生成 + 一键应用（纯函数）
    planner.test.ts 统计口径、建议触发、应用结果的测试
    knowledge.ts   知识包缓存（lc_kn_v2）与联网刷新
    intro.ts       开场只出现一次的记忆（lc_intro_seen_v1）
    diet.ts        纯函数：餐食营养粗估、饮食建议、一键微调
    review.ts      纯函数：周复盘聚合、模块统计、30 天热力数据
    anni.ts        纯函数：纪念日倒计时与周年计算
    quit.ts        纯函数：戒习惯总天数与连续天数
    exportCsv.ts   纯函数：按月生成汇总 / 明细 CSV
    download.ts    浏览器下载文本文件的小工具
    mutations.ts   纯函数：增删改计划、任务、最低线
    storage.ts     localStorage 读写、备份、恢复
    useLifeState.ts 状态与自动保存
  components/
    WaterRing.tsx 首页玻璃水环（SVG）
    TaskCard.tsx  时间块卡片（纸张翻页）
    QuoteCard.tsx 每日一句卡片
    AiPlanner.tsx AI 规划师面板（统计 + 建议 + 应用）
    IntroScreen.tsx   首次 / 版本升级时出现一次的开场封面
    InstallPrompt.tsx 按平台展示的安装引导
  pages/
    TodayPage.tsx  「今天」页面
    PlanPage.tsx   「计划」页面（顶部嵌入 AI 规划师）
    NotesPage.tsx  「记录」页面
    DietPage.tsx   「饮食」页面
    ReviewPage.tsx 「复盘」页面
    MorePage.tsx   「更多」页面
  App.tsx          顶部标签、懒加载页面与开机骨架移除
  styles.css       基础样式
  app-extras.css   水环 / 文案卡 / AI 面板 / 安装弹窗样式
public/
  manifest.webmanifest  PWA 清单
  sw.js                 离线缓存脚本
  plan-kb.json          在线知识包（每次打开尝试拉取，失败走离线版）
  icon-*.png / favicon-32.png  橘猫应用图标（统一奶纸底：#FEEFD8）
.github/workflows/
  deploy.yml            自动测试、构建、发布到 GitHub Pages
```

## AI 规划师怎么算的

1. `analyzeWeek` 读最近 7 天每一天的计划与打卡，统计必做完成率、跳过次数、睡眠模块达成、健身天数、崩溃日，并与上一周对比趋势。
2. `buildAdvice` 用这些数字触发规则（完成率 < 55%、睡眠达成 < 70%、健身 < 2 天、某弹性项跳过 ≥ 3 次等），每条建议都带「为什么」的数字依据和一条知识包出处。
3. `applyAdvice` 把建议落到计划上：改最低线，或把新任务塞进当天第一个空档（冲突时自动改存为待排）。
4. 知识包：`loadKnowledge` 先读 `lc_kn_v2` 缓存，`refreshKnowledge` 再拉 `plan-kb.json`；断网时直接用内置 `OFFLINE_KB`，完全不影响出建议。

> 这一版是「本地规则引擎 + 知识包」，不调用远端大模型，所以离线可用、响应即时、不花钱；代价是话术不如大模型灵活。


## 数据迁移约定

原项目把整个应用状态存成一个对象：

```
localStorage["lc_life_v1"] = {
  days, min, diet, planEdit, tasks, notes, anni, quit
}
```

新版本继续使用同一个 key 和同一套字段名。所有外部输入（本地存储、粘贴的备份）都先经过 `normalizeState` 再进入应用，保证：

- 新增字段有默认值。
- 无法识别的字段被丢弃，不会污染状态。
- 单个坏记录只影响自己，不会让整个应用白屏。

修改数据结构时，先改 `types.ts`，再改 `schema.ts` 的迁移逻辑，最后在 `data.test.ts` 补一条用例。

## 部署到 GitHub Pages

这个仓库已经配置好自动部署，不需要手动构建上传。

1. 在 GitHub 新建一个仓库，把本目录推到 `master` 或 `main` 分支。
2. 打开仓库的 **Settings → Pages**，把 **Source** 选成 **GitHub Actions**。
3. 之后每次推送，GitHub Actions 会自动运行测试、构建并发布。
4. 发布地址是 `https://<你的用户名>.github.io/<仓库名>/`。
5. 在手机浏览器打开这个地址，菜单里选「添加到主屏幕」，就是一个独立的应用图标。

想先在本地看生产版（开发模式不会注册离线缓存）：

```bash
# 构建生产版本并本地预览
npm run build
npm run preview
```

## 说明

- 数据只存在浏览器的 `localStorage`，不上传服务器。换手机或清浏览器数据前，先在「更多 → 数据」里下载备份。
- 离线缓存只在生产构建里启用，开发和本地预览默认不受缓存影响；`sw.js` 逐项缓存，单个图标缺失不会让安装整体失败。
- 想换应用图标，替换 `public/icon-192.png`、`public/icon-512.png`、`public/icon-180.png`、`public/icon-maskable-512.png` 和 `public/favicon-32.png` 即可；底色统一用 `#FEEFD8`。

## 学习建议

按这个顺序读代码：`types.ts` → `builtin.ts` → `plan.ts` → `storage.ts` → `schema.ts` → `App.tsx`。
先弄清「数据长什么样」，再看「怎么算」，最后看「怎么显示」。




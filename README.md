# 生活手帐 (Life Handbook)

用 Vite + Preact（React 兼容层）+ TypeScript 构建的个人生活手帐。纯前端、数据存在浏览器本地，可部署到 GitHub Pages。

## 当前进度

重写已完成：六个页面、旧数据兼容、离线可用的 PWA，以及 GitHub Pages 自动部署。

- 从原项目 `app.js` 中还原出完整数据结构（`src/core/types.ts`）。
- 旧数据兼容层：读取浏览器里原有的 `lc_life_v1` 数据，逐字段校验，坏数据跳过而不是整体崩溃（`src/core/schema.ts`）。
- 计划表、打卡、进度统计的纯函数逻辑（`src/core/plan.ts`）。
- 本地存储、备份导出、从备份恢复（`src/core/storage.ts`）。
- 「今天」页面：点日期打开月历选任意一天，卡片式时间轴，完成 / 只做最低 / 跳过三种打卡，必做与弹性进度，页脚可直接导出备份。
- 「计划」页面：工作日/休息日切换、编辑/删除/还原时间块、改最低线、添加自定义任务、冲突检测与自动排进空档。
- 「记录」页面：标签、随手记、按日期分组展示、删除。
- 「饮食」页面：按星期查看餐食、营养粗估、缺少项提示、一键微调、七天概览。
- 「复盘」页面：周一到周日的完成度柱状图、每周切换、模块达标、最近 30 天热力图。
- 「更多」页面：纪念日倒计时、戒习惯打卡与连续天数、环习惯三环方法、下载/导入备份、按月导出汇总与明细 CSV。
- PWA：应用图标、`manifest.webmanifest`、`sw.js` 离线缓存，可安装到手机主屏。
- GitHub Actions：推送后自动跑测试、构建并发布到 GitHub Pages（`.github/workflows/deploy.yml`）。
- 数据变更为纯函数（`src/core/mutations.ts`），配套测试覆盖迁移与增删改。
- **AI 生活规划师**：读近 7 天真实打卡，按规则引擎 + 健康作息知识包给建议，可一键写回计划；知识包联网刷新、断网用离线版。
- **首页玻璃水环**：水位 = 必做完成度，渐变水流 + 水面起伏；每日一句按日期稳定轮换。
- **按平台安装引导**：只有浏览器触发 `beforeinstallprompt` 才显示「现在安装」；iOS 只在 Safari 里给「分享 → 添加到主屏幕」步骤，桌面和普通安卓浏览器不再打扰。
- **可缩放**：viewport 不再锁 `maximum-scale` / `user-scalable`，也不拦手势，系统字号与双指放大都可用。
- **开场封面**：橘猫封面 + 日期 + 当日一句 + 「翻开今天」，只在首次安装或版本升级后出现一次（`lc_intro_seen_v1`）；`index.html` 的纯 CSS 开机骨架只撑第一帧，React 挂载后立即移除，与开场弹层解耦；猫图 9 KB，尺寸统一 168。
- **首屏性能**：六个页面全部 `React.lazy` 按需加载；运行时用 Preact 兼容层，入口 JS 38.0 KB（gzip 16.1 KB），首屏 Today 依赖合计约 23 KB（gzip），远低于 70 KB 目标。
- **到点自动补勾**：今天某个时间块过了结束时间还没勾，自动记为「完成」，牌堆自己往下翻；只补今天，昨天及更早的空白保持原样，事后手动改成「只做最低 / 跳过」不会被改回去。
- **卡片式时间表**：今天的时间块改成一叠纸卡，只亮当前一张；定了完成 / 最低 / 跳过才翻开下一张，转场是 3D 纸张翻页（下一张从右往左翻，上一张从左往右翻），可回看已定的卡。

## 稳定性加固

一轮「查 bug + 补漏洞」的结论与改动，都写在代码注释里，这里只列行为上的变化：

- **多标签页不再互相覆盖**：`store` 监听 `storage` 事件，谁写的就听谁的；本地还有没落盘的改动时先把自己的写下去，再忽略这次广播。之前两个标签页各存一份，后写的会把先写的整份盖掉。
- **写盘防抖 300ms**：输入框连打文字不再每个键都整份 `JSON.stringify`；关页、切后台、卸载时立刻 `flush()`，最后 300ms 的改动不会丢。
- **隐私模式不崩**：所有 `localStorage` 访问都走 `safeStorage()`，Safari 无痕里只是不保存，不会白屏。
- **导入备份有上限**：超过 8 MB 直接拒绝；`file.text()` 失败也会给提示，不再无声失败。
- **Safari 下载不再被掐**：`revokeObjectURL` 延迟 1 秒，链接加 `rel=noopener`。
- **CSV 公式注入防护**：以 `= + - @` 开头的单元格加前置单引号，任务名不会被 Excel/WPS 当公式执行。
- **跨零点跟随**：今天页停在昨天时，跨过零点会自动换到新的一天并清掉预览态。
- **过点新增不再白送勾**：新增或 AI 写回的任务如果结束时间已经过了，从当前分钟起找空档重排，排不下就存成待排——不会被「到点自动补勾」立刻记成完成。
- **排进今天不会自己撞自己**：找空档时忽略任务自身占的位。
- **时间区间纠正**：结束早于开始按 30 分钟补齐并提示；`99:99` 这类坏时间在迁移时被丢弃，不再悄悄变成 `00:00`。
- **日期与星期校验**：`2026-02-30` 这类不存在的日期被丢弃，重复的星期去重。
- **闰日纪念日**：2/29 的纪念日在平年落到 2/28，不再滑到 3/1。
- **复盘不硬凑结论**：最好与最差并列时不说「最稳 / 最掉」。
- **删任务顺手清打卡**：删除任务时同时清掉 `days[*].st[taskId]`，存储不会越用越大。
- **CSP**：构建产物注入 `Content-Security-Policy`（`default-src 'self'`，只允许本地脚本/样式/图片），`object-src`、`base-uri`、`form-action` 全关。开发服不受影响。

第二轮加固（体验与边界）：

- **安装引导不再漏事件**：`beforeinstallprompt` 常常在 React 挂载前就抛出，现在模块一加载就接住，挂载后再弹；`prompt()` 被浏览器拒绝时不再抛未处理异常，改成提示用浏览器菜单安装。
- **开机画面有退路**：JS 加载失败或分包缺失时，`#boot` 停 4 秒后变成「点一下重试」，不再无限停在「正在打开今天…」。
- **渲染出错不白屏**：页面抛错时换成一句提示 + 「刷新试试」，换个标签页会重试。
- **跨零点一致性**：饮食页（没手动挑星期时）、计划页「排进今天」、记录页「今天 ·」前缀、复盘页当前周、AI 规划师统计窗口，现在都跟着新的今天走。
- **日期弹层可键盘操作**：打开时焦点落在选中日期，Tab 在弹层内循环，Esc 关闭后焦点还给原来的按钮。
- **知识包同步有节制**：6 小时内不重复拉取，`fetch` 8 秒超时，网络卡住不会一直显示「同步中…」。
- **离线缓存有上限**：`assets` 缓存超过 80 个就从最早的开始删，避免每次部署都堆一批旧哈希文件。
- **导入可撤回**：导入备份后点「撤回导入」直接退回导入前的数据。
- **输入有字数上限**：记录 500 字、纪念日/习惯名 20 字、习惯办法 30 字，避免一段粘贴把 localStorage 撑爆。
- **CSV 不预判未来**：当月还没到的日子完成度写「—」，不再显示成 0%。
- **存储更干净**：只认 0-6 的餐食键，笔记时间统一补成 `HH:mm`，坏时间丢弃。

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

按「一个界面一个文件夹」组织：想改哪一屏，就只进那一屏的文件夹。

```
src/
  main.tsx              挂载入口，只引入基础样式
  app/                  应用外壳（不属于任何一屏）
    App.tsx             顶部标签、懒加载页面、全局提示
    ErrorBoundary.tsx   某一页渲染出错时的兜底
    IntroScreen.tsx     开场封面
    InstallPrompt.tsx   按平台安装引导
    intro.ts            开场只出现一次的记忆（lc_intro_seen_v1）
    base.css            设计变量 + 布局骨架 + 通用按钮/卡片/列表/表单
    intro.css / install.css
  core/                 六屏共用的数据层，界面代码不写在这里
    types.ts            数据结构的唯一来源，先读这个
    schema.ts           旧数据校验与迁移，normalizeState 永不抛错
    storage.ts          localStorage 读写（safeStorage）、备份、恢复、导入体积上限
    store.ts            状态与自动保存（useLifeState，300ms 防抖 + 多标签同步）
    plan.ts             纯函数：某天的计划、完成度、找空档、冲突分析
    mutations.ts        纯函数：改计划、任务、最低线、记录、饮食、纪念日、习惯
    time.ts / ids.ts / download.ts / useToday.ts
    autoDone.ts         到点没勾的块该补成完成（纯函数）
    useAutoDone.ts      今天页里每分钟 / 回前台时执行补勾
  ui/                   跨屏复用的小组件
    DatePicker.tsx      月历弹层（今天页在用）
    calendar.ts         月历格子计算（纯函数）
    date-picker.css
  data/                 内置内容（文案、模板、知识包），只读不改逻辑
    builtin.ts          工作日 / 休息日计划表、饮食模板、标签、方法库
    quotes.ts           每日一句
    planKnowledge.ts    健康作息知识包（离线版）
  features/              ← 六个界面，各自独立
    today/    TodayPage / TaskCard / WaterRing / QuoteCard / deck / today.css
    plan/     PlanPage / AiPlanner / planner / knowledge / plan.css
    notes/    NotesPage / notes.css
    diet/     DietPage / diet / diet.css
    review/   ReviewPage / review / review.css
    more/     MorePage / anni / quit / exportCsv / more.css
```

### 改一个界面，只动一个文件夹

| 想改的东西 | 去哪 |
| --- | --- |
| 今天页的卡片、水环、文案卡、翻页 | `src/features/today/` |
| 计划表、AI 规划师、加任务/改任务 | `src/features/plan/` |
| 随手记 | `src/features/notes/` |
| 饮食页与营养估算 | `src/features/diet/` |
| 周复盘、30 天热力图 | `src/features/review/` |
| 纪念日、戒习惯、备份与 CSV | `src/features/more/` |
| 顶部标签、开场、安装提示 | `src/app/` |
| 按钮/卡片/表单这类通用样式 | `src/app/base.css` |
| 数据结构或存储 | `src/core/`（改完记得补测试） |

每个页面的样式就放在自己文件夹里，由页面自己 `import './xxx.css'`，构建时按页拆成独立 CSS，改一屏不会碰到别的屏。`core/` 只放跨屏共用的纯逻辑，任何界面都能删掉而不影响其他界面编译。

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

按这个顺序读代码：`core/types.ts` → `data/builtin.ts` → `core/plan.ts` → `core/storage.ts` → `core/schema.ts` → `app/App.tsx` → `features/today/`。
先弄清「数据长什么样」，再看「怎么算」，最后看「怎么显示」。




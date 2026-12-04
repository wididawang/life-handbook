# 生活手帐 (Life Handbook)

用 Vite + React + TypeScript 重建的个人生活手帐。纯前端、数据存在浏览器本地，可部署到 GitHub Pages。

## 当前进度

重写已完成：六个页面、旧数据兼容、离线可用的 PWA，以及 GitHub Pages 自动部署。

- 从原项目 `app.js` 中还原出完整数据结构（`src/data/types.ts`）。
- 旧数据兼容层：读取浏览器里原有的 `lc_life_v1` 数据，逐字段校验，坏数据跳过而不是整体崩溃（`src/data/schema.ts`）。
- 计划表、打卡、进度统计的纯函数逻辑（`src/lib/plan.ts`）。
- 本地存储、备份导出、从备份恢复（`src/lib/storage.ts`）。
- 「今天」页面：日期切换、时间轴、完成 / 只做最低 / 跳过三种打卡、必做与弹性进度。
- 「计划」页面：工作日/休息日切换、编辑/删除/还原时间块、改最低线、添加自定义任务、冲突检测与自动排进空档。
- 「记录」页面：标签、随手记、按日期分组展示、删除。
- 「饮食」页面：按星期查看餐食、营养粗估、缺少项提示、一键微调、七天概览。
- 「复盘」页面：周一到周日的完成度柱状图、每周切换、模块达标、最近 30 天热力图。
- 「更多」页面：纪念日倒计时、戒习惯打卡与连续天数、环习惯三环方法、下载/导入备份、按月导出汇总与明细 CSV。
- PWA：应用图标、`manifest.webmanifest`、`sw.js` 离线缓存，可安装到手机主屏。
- GitHub Actions：推送后自动跑测试、构建并发布到 GitHub Pages（`.github/workflows/deploy.yml`）。
- 数据变更为纯函数（`src/lib/mutations.ts`），配套测试覆盖迁移与增删改。

## 运行

```bash
# 安装依赖
npm install

# 本地开发
npm run dev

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
    data.test.ts   迁移契约测试
  lib/
    time.ts        日期与时间的小工具
    plan.ts        纯函数：生成某天的计划、计算完成度、找空档与冲突分析
    diet.ts        纯函数：餐食营养粗估、饮食建议、一键微调
    review.ts      纯函数：周复盘聚合、模块统计、30 天热力数据
    anni.ts        纯函数：纪念日倒计时与周年计算
    quit.ts        纯函数：戒习惯总天数与连续天数
    exportCsv.ts   纯函数：按月生成汇总 / 明细 CSV
    download.ts    浏览器下载文本文件的小工具
    mutations.ts   纯函数：增删改计划、任务、最低线
    storage.ts     localStorage 读写、备份、恢复
    useLifeState.ts React 状态与自动保存
  pages/
    TodayPage.tsx  「今天」页面
    PlanPage.tsx   「计划」页面
    NotesPage.tsx  「记录」页面
    DietPage.tsx   「饮食」页面
    ReviewPage.tsx 「复盘」页面
    MorePage.tsx   「更多」页面
  App.tsx          顶部标签与页面切换
  styles.css       样式
public/
  manifest.webmanifest  PWA 清单
  sw.js                 离线缓存脚本
  icon-*.png            应用图标
.github/workflows/
  deploy.yml            自动测试、构建、发布到 GitHub Pages
```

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
- 离线缓存只在生产构建里启用，开发和本地预览默认不受缓存影响。
- 想换应用图标，替换 `public/icon-192.png`、`public/icon-512.png`、`public/icon-180.png` 和 `public/favicon.svg` 即可。

## 学习建议

按这个顺序读代码：`types.ts` → `builtin.ts` → `plan.ts` → `storage.ts` → `schema.ts` → `App.tsx`。
先弄清「数据长什么样」，再看「怎么算」，最后看「怎么显示」。

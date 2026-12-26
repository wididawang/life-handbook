# 生活手帐 · Life Handbook 3.2

把普通日子，过得更有意思。

**个人生活仪表盘**：简洁、高级、实用、智能。打开应用，第一眼就知道今天是什么日子、今天有什么安排；需要管理生活时，也能快速找到对应功能。纯前端、本地优先，数据保存在设备本地 IndexedDB，PWA 可离线使用，同时打包 Capacitor Android。

线上：<https://wididawang.github.io/life-handbook/> · 仓库：<https://github.com/wididawang/life-handbook>

> **当前发布（2026-12-25）**：Life Handbook **3.1.0**（Android versionCode 67）已发布到 GitHub Pages。
>
> **开发中（2026-12-26，未发布）**：**3.2.0** 天气设置入口 + 每日一问/记忆回放/首页重构/连续性 + 文件同步，详见下方「3.2」一节；发布时需同步 `android/app/build.gradle` 的 `versionName`/`versionCode`（>67）并更新 `docs/last-version.json`。

## 3.2（天气入口 + 每日一问/记忆回放/首页重构/连续性 + 文件同步）

- **天气设置**：「我的 → 天气城市」手动选择内置 31 城（中国 20 + 日本 11，可清除，不请求定位），写 `preferences.weatherLocation`；首页未选城市时可一键跳设置。页面重新进入（`visibilitychange`/`focus`）与网络恢复（`online`）自动刷新，30 分钟缓存内不重复请求（`WeatherController.refreshIfStale`）。
- **每日一问**：72 题题库（`src/content/dailyQuestions.ts`）按日期确定性选题，同日不变；答案存 IndexedDB 新 store `dailyAnswers`（DB v2→v3，升级只补建 store；一天一条，`id`=日期键，含问题快照）。选新 store 而非复用 moments 打 tag：避免污染生活片段列表/统计、天然防同日重复、历史按题回看干净；升级路径与 3.0.6 加 todos/events 相同，低风险。首页卡片一句话输入、已答可改、历史答案弹层（同题往年回答 + 全部列表）。
- **记忆回放**：首页卡片按「去年今日 → 上月今日（月末钳制）→ 最近一条」推真实生活片段，点击进详情；无往日记录显空状态引导，不编造。
- **首页重构**：只留大日期+天气（`head`）→ 每日一问（`question`）→ 记忆回放（`memory`）→ 今日安排（`today`，日程+待办精简）→ 连续性（`continuity`：累计/当前连续/最长连续天数 + 年度回顾弹层统计今年记录数/心情分布/心愿完成）→ 其余（日期节日/未来 7 天/小时与 7 天天气/快捷入口）收进可展开的「更多」（`more`）；日历入口保留在今日安排与连续性区。
- **数据同步最小版**：文件同步——「我的 → 数据同步与备份」导出同步文件；导入先预览（备份时间/版本 + 当前 vs 备份条数对比）人工确认，绝不静默覆盖，沿用备份校验与失败回滚。WebDAV 因 CSP `connect-src` 不放宽、凭据明文存储、CORS 三重风险本版不实现，路线对比与前置条件见 [`docs/sync-plan.md`](docs/sync-plan.md)。
- **兼容**：备份 `schemaVersion` 保持 3，`data.dailyAnswers` 可选，旧备份可导入；CSP 不放宽；无数据一律空状态。

## 3.1 第一阶段（个人生活仪表盘）

本阶段范围：重写首页仪表盘 + 沿用旧版手账视觉 + 真实公历/农历/中国与日本节日/国际纪念日展示 + 独立节日日历地区设置。

- **首页五个区域**（`data-home-section` 顺序）：`head`（LIFE HANDBOOK / 今日日期 / 问候 / 公历·农历·季节 / 今日事实徽章 / 天气未启用占位）→ `today`（今日概览三项 + 下一项安排 + 今日日程 / 今日待办）→ `day`（今天是什么日子：农历 + 今日全部日期事实 + 下一节日倒计时）→ `upcoming`（未来 7 天日程 + 未来 7 天节日/纪念日 + 天气占位）→ `tools`（快捷入口：日历 / 待办 / 购物 / 记录生活）。
- **首页约定**：首屏是日期与今日信息，不再放大面积装饰 hero、每日一句、每周主题、轻挑战、记忆回放、心情或旧工具宫格；今日概览三项改为「待办事项（今天未完成）/ 日程安排（今天）/ 重要提醒（逾期未完成）」，数字全部来自真实数据；「今日待办」内新增待办，逾期待办最多显示 2 条并可一键移到今天，排序/筛选在「完整添加」弹层里完成；购物清单、心愿、生活记录不再占首页，仍完整保留在「生活」页与首页快捷入口。
- **天气**：第一/二阶段开发时为真实「未启用」占位；3.1.0 已由第三阶段首页真实天气界面替换（Open-Meteo，不请求定位，默认未选择城市、不显示虚构天气），详见下方第三阶段说明。
- **主题与旧版视觉**：新安装默认沿用旧版「星云」深色（`nebula` + `auto`），首页与全站保留点阵纸底、手绘「生活手帐」字标与贴纸、彩色贴纸图标和硬描边纸片卡片；`business` 仅作为可选低饱和配色保留在主题列表末尾，不再覆盖旧版背景、贴纸图标、卡片与按钮样式；`aurora`、`nebula`、`daylight` 全部保留。`public/theme-boot.js`、`index.html`、`manifest.webmanifest` 首帧背景与状态栏颜色同步为 `#0d0b1a`。旧用户 `init()` 仍保留已有 `theme` / `themePreset`，并由 `syncThemeFromPreferences()` 写回 localStorage，IndexedDB 偏好优先。
- **农历与节日**：使用 `solarlunar@3.1.0`（ISC，1900–2100）做农历/节气转换；`src/content/holidays/` 管理官方年度数据；`src/core/v3/almanac.ts` 聚合日期事实。当前分类：法定节假日（`statutory-holiday`） / 调休休息日（`adjusted-rest-day`） / 调休工作日（`adjusted-workday`） / 传统节日（`traditional-festival`） / 日本法定休息日（`public-holiday`） / 国际纪念日（`international-day`） / 节气（`solar-term`）；没有可靠官方年度数据的年份不显示法定/调休，不推算不编造。数据来源与覆盖年份见 [`docs/holiday-data-sources.md`](docs/holiday-data-sources.md)。
- **节日日历地区**：`HolidayRegion = 'CN' | 'JP'`，可同时开启，至少保留一个；首次安装/升级旧偏好缺 `holidayRegions` 时按设备语言补默认（`/^ja/` → 日本，其余 → 中国），已有选择完全保留；设置入口在「我的 → 节日日历地区」，与未来天气定位互相独立。
- **生活记录详情入口**：首页精简后，「生活 → 生活片段」每条记录新增「查看」按钮，保留原有详情弹层；其余数据与备份格式保持兼容（备份 `schemaVersion` 仍为 3，`preferences` 新增可选 `holidayRegions`）。

阶段验证（2026-12-25，Node v22.23.2）见下方「当前验证」；本阶段改动随 3.1.0 一并发布。

## 3.1 第二阶段（日历升级 + 跨天日程）

本阶段范围：单条跨天日程记录、日历农历/二十四节气/中日节日分类展示、日程编辑器与首页适配、备份与旧数据兼容。

- **单条跨天日程**：`CalendarEvent` 保留 `date` 作为开始日期，新增可选 `endDate`（含当天，缺省 = 单日）；一条跨天事件在数据库中始终只有一条记录和一个 `id`，不按天拆成多条独立事件；月/周/日视图、首页今日日程/下一项/未来 7 天都通过 `eventCoversDate` 从同一记录派生。
- **日程语义**：跨天定时必须填写结束时间；单日结束时间仍可选；全天跨天不带时间；允许 23:00 → 次日 01:00；起止按完整本地日期 + 分钟比较，结束时刻必须晚于开始时刻；日期比较使用 `YYYY-MM-DD` 日期键，日期加减使用本地日历算法，`daysBetween` 用纯整数日历序号计算（不直接相减毫秒时间戳）。
- **首页**：今日日程包含覆盖今天的跨天事件（含昨天开始、今天仍在持续的）；“下一项安排”返回 `{ event, status: 'ongoing' | 'upcoming' }`，区分正在进行与尚未开始；未来 7 天包含未来 7 天内开始的事件，以及今天已进行且结束日期晚于今天的跨天事件，按 id 去重、每条只出现一次并显示完整日期范围；今天结束的单日日程不重复进入未来列表。
- **日历**：`CalendarModal` 接入 `getDayFacts` / `lunarDateOf`；月/周格只放一个短标签（法定节假日/法定休息日 → 调休休息日 → 调休工作日 → 传统节日 → 日本法定休息日 → 节气 → 农历短日），月/周视图只基于当前可见日期格计算事件覆盖；选中日期详情展示完整农历、当日全部日期事实（名称 + 地区/分类 + 备注）；日视图展示完整名称与分类；国际纪念日只在选中日期详情显示，不进月视图/周视图日期格；320px / 390px 无横向溢出。
- **节日分类**：中国假期区间内区分法定节假日（`statutoryDates`）、调休休息日（区间内非法定且为周一至周五）、调休工作日（官方调休上班日）；区间内普通周六日不生成假期事实；新增《全国年节及纪念日放假办法》2024 修订作为法定日期依据，年度数据记录来源、来源链接、发布日期、核验日期；日本保留 `national-holiday / substitute-holiday / citizens-holiday` 原始类别与准确名称，展示统一归入「日本法定休息日」；二十四节气全部 24 个独立为 `solar-term`，不冒充法定假日、不随地区开关隐藏；2028 等缺官方数据年份不编造。
- **旧数据与备份**：不升级 IndexedDB 版本（仍为 v2），旧日程缺 `endDate` 时按 `date` 单日处理；不批量改写旧记录；备份 `schemaVersion` 仍为 3，旧备份缺 `endDate` 可导入，新备份校验 `endDate` 合法性、跨天定时必填结束时间与完整时间先后；多日编辑回单日会清除 `endDate`。
- **验证与约束**：开发期间版本冻结为 3.0.9，最终随 3.1.0 一并发布；保留现有主题/品牌视觉/启动动画修改；`smoke` 新增跨天单条记录、月/周/日同步、从中间日期编辑/删除、日历农历/节气/国际纪念日/中日假日分类与 320px 日历溢出检查。

## 3.1 第三阶段（首页真实天气界面，随 3.1.0 发布）

- **数据层**：Open-Meteo 免费非商业 API + 内置 31 个中日常用城市目录（20 中国 + 11 日本）；城市身份强校验（命中目录且名称/国家/经纬度/时区精确匹配）；不请求浏览器或系统定位，不使用前端长期 API Key；当前网络环境已实测 HTTPS/CORS/当前/小时/每日预报，日本本地网络、Android WebView 与 iOS PWA 仍待真机验证。
- **缓存与备份**：天气快照缓存在现有 IndexedDB `meta.weatherCache`（30 分钟有效期；不升级数据库版本、不新增 store、不进入用户备份）；`preferences.weatherLocation` 与 `holidayRegions` 独立；旧备份缺字段兼容，`BACKUP_SCHEMA_VERSION` 保持 3。
- **首页界面**：新增本地 SVG 天气图标与 `WeatherCard` / `WeatherHourly` / `WeatherFuture`；展示城市、当前温度、天气现象、体感温度、最高/最低温、降水概率、最近更新时间、未来 12 小时横向滚动、未来 7 天（日期按天气城市当地日期，不做设备时区换算）；覆盖未选择城市、加载中、无缓存失败（不显示虚构天气）、有缓存刷新失败（保留旧数据）、缓存与离线状态。
- **独立加载与保护**：天气请求由 `WeatherController` 异步加载，不阻塞首页日程、待办与日历；切换城市不闪现旧城市天气；页面卸载取消进行中请求；`WeatherCard` 底部展示 `Weather data by Open-Meteo.com` 并链接官方站点；生产 CSP 的 `connect-src` 仅追加 `https://api.open-meteo.com`，不放宽 `img-src`、不新增代理。
- **当前限制**：天气城市手动选择设置入口（`MePage`）及页面重新进入/网络恢复自动刷新（原阶段 D）、完整 mock 天气 E2E 与视觉验收（原阶段 E）尚未接入；3.1.0 默认未选择城市，首页显示「未选择城市」提示且不发起天气请求，不显示虚构天气。

## 当前版本

当前版本：**3.2.0**（开发中未发布；已发布 3.1.0 / Android `versionCode 67`，2026-12-25）。发布 3.2.0 时 `android/app/build.gradle` 的 `versionName` 改 3.2.0、`versionCode` 升至 >67。版本号唯一来源是 `src/core/version.ts` 的 `APP_VERSION`；`package.json` 的 `version` 与 `android/app/build.gradle` 的 `versionName` 必须与它一致（`src/core/version.test.ts` 在 `npm test` 里校验）。`docs/last-version.json` 记录最近一次**已发布**版本（3.1.0 / 67）。

当前验证（2026-12-25，3.1.0 发布，Node v22.23.2）：

- `npm run typecheck`：通过（0 error）
- `npm run lint`：通过（0 error / 0 warning）
- `npm test`：14 个测试文件，164 个用例全部通过（含版本一致性校验：`src/core/version.test.ts`）
- `npm run build`：成功（`dist/assets/index-eB3VjKQn.js`，369.95 kB，gzip 126.52 kB；`dist/assets/index-BIC4MdqR.css`，113.47 kB）
- `npm run check:precache`：通过（清单 4 项资源全部 HEAD 200，sw.js 缓存版本已注入）
- `node scripts/e2e/smoke.mjs`：108 项全部通过（首页天气原「未启用」断言已更新为未选择城市真实提示；保留跨天日程、日历、购物、心愿、生活记录、离线与 IndexedDB 升级/旧用户覆盖）
- 天气首页界面本地验证通过：无城市不请求 API；慢请求不阻塞首页；当前/12 小时/7 天正常显示；无缓存失败不显示虚构天气；过期缓存刷新失败保留旧数据；390px / 320px 无横向溢出（临时验证文件已清理）
- 3.1.0 发布后 `docs/last-version.json` 更新为 3.1.0 / 67；线上由 GitHub Actions Pages 发布（`main` 推送触发）

3.0.9 发布时基线（2026-12-24，历史留档）：11 个测试文件 81 个用例、79 项 smoke、Android `npx cap sync android` 资源哈希一致等。旧版报告见 `docs/v3.0.6-home-workbench-report.md`、`docs/v3.0-delivery-report.md`。

## 产品结构

一级导航只有四个：

| 栏目 | 内容                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 今天 | **个人生活仪表盘**：LIFE HANDBOOK 今日头部（公历/农历/季节、今日事实徽章、天气未启用占位）→ 今日概览（待办 / 日程 / 重要提醒 + 下一项安排）→ 今日日程 / 今日待办（今日日程含覆盖今天的跨天事件）→ 今天是什么日子（农历 + 今日全部日期事实 + 下一节日倒计时）→ 未来几天（未来 7 天日程、节日与纪念日、天气占位；跨天事件按 id 去重）→ 快捷入口（日历 / 待办 / 购物 / 记录生活）；日历支持月/周/日视图、跨天事件覆盖、农历、二十四节气与中日节假日分类 |
| 灵感 | 六大分类（穿搭与形象 / 美食与日常 / 城市与旅行 / 居家与生活 / 兴趣与成长 / 情绪与关系）、搜索、推荐、最近浏览、内容详情与来源、收藏、相关推荐、手动刷新网络内容                                                                                                                                                                                                                                                                                      |
| 生活 | 生活片段（多图/纯文字/心情/标签/搜索/月份/图片预览/查看详情）、我的收藏、心愿清单、生活清单（含购物清单商品数量/单位/价格/备注）、我的足迹（含「历史上的今天」）                                                                                                                                                                                                                                                                                     |
| 我的 | 头像昵称简介、内容偏好、收藏/浏览入口、通知与紧凑显示、主题（极光 / 星云 / 晨雾 / 商务可选）、节日日历地区（中国/日本可同时开启）、网络内容源配置、导出/恢复备份、旧数据归档下载、隐私说明、关于、启动画面设置                                                                                                                                                                                                                                       |

全局悬浮按钮提供四个快捷动作：记录生活、添加待办（写入今天的待办）、保存灵感、添加心愿，不依赖返回首页。

## 内置内容与网络内容

- 内置内容 120 条：6 个分类各 20 条，每条有标题、摘要、正文、分类、封面、标签、来源与推荐状态；每类前 10 条为每日首页候选（共 60 条每日灵感）。
- 每周生活主题 14 个；轻量生活挑战 32 个；每日短句 60 条 + 生活建议 45 条 = 105 条。
- 6 张本地 SVG 分类封面：`public/covers/*.svg`。
- 静态网络内容源：`public/content/feed.json`（自有静态 JSON，12 条；来源标注「生活手帐 · 周末刊」，带原始链接与发布/更新时间），通过 `ContentProvider` 接口读取；支持超时重试、7 天缓存、去重、离线降级与来源失效处理。可在「我的 → 网络内容」关闭或更换内容源地址。
- 首页每日灵感只从内置每日候选按日期确定性选择，网络刷新不会让当天首页内容跳变。离线时全部使用内置内容与本地缓存。

## 数据与存储

- IndexedDB 数据库：`life-handbook-3`，版本 **v2**（3.0.6 升级：只补建 `todos`、`events` 两个独立 object store，旧 3.0 用户的 15 个 store 数据原样保留）。共 17 个 store：`profile / moments / favorites / wishes / lists / listItems / history / challengeState / contentCache / preferences / images / intents / dailyMoods / dailySkips / todos / events / meta`。
- 待办（`todos`）与日程（`events`）是两种独立数据类型：待办有归属日期（默认今天）、优先级、备注、完成状态和排序；日程有明确开始日期 `date`、可选结束日期 `endDate`（含当天，缺省为单日，跨天仍为同一条记录）、全天标记、可选的本地 `HH:mm` 起止时间、地点和备注；跨天定时必须填写结束时间，结束日期不能早于开始日期，结束时刻必须晚于开始时刻。
- 购物清单继续使用 `lists`（`category === 'shopping'`）与 `listItems` 的统一数据；`listItems` 扩展可选字段 `quantity / unit / price / note`，旧普通清单项目缺省时按无商品字段处理，不影响原有生活清单。
- 图片走 `images` store 的 Blob 受管存储（上传前压缩到最长边 1600 JPEG），删除生活片段时按引用回收；数据库只保存图片 ID、文件名、类型、大小等元信息。
- 首页通过 `HomeDashboardService` 与 `almanac.ts` 聚合真实数据，首页/灵感/生活/我的实时同步。
- 偏好（`preferences.theme` / `themePreset` / `holidayRegions`）：新装默认 `nebula` + `auto`（星云深色，沿用旧版视觉）；旧用户已有主题偏好保留，缺少 `holidayRegions` 时按设备语言补 `['CN']` 或 `['JP']`；`holidayRegions` 至少保留一个地区，非法值拒绝保存/导入。
- 备份格式：`{ kind: 'life-handbook-backup', schemaVersion: 3, exportedAt, data }`；3.0.6 起 `data` 增加 `todos` / `events`（旧备份缺失时按空数组导入）；3.1 起 `preferences` 支持 `business` 预设与可选 `holidayRegions`（缺失时按设备语言补默认，存在但非法则拒绝导入），日程支持可选 `endDate`（旧备份缺字段可导入，跨天定时缺结束时间、范围非法、全天带时间或结束时刻不晚于开始时刻则拒绝导入）；导出前 64 MB 体积检查；导入严格校验 schema、结构与图片引用，先建当前数据保护点，失败回滚，不部分成功。
- 旧版数据（`lc_*` 业务 localStorage 键与 IndexedDB `lc-photos`）在 3.0 首次启动时：先完整读取 → 写入新库 `meta.legacyBackup` 并做校验和回读 → 校验通过才清理旧业务数据；保留主题、安装提示与运行恢复键（`lc_theme_v1`、`lc_theme_preset_v1`、`lc_install_asked_v1`、`lc_chunk_reload_v1`）。旧线稿版启动配置 `lc_boot_cfg_v1` 已废弃，按旧数据归档后清理，并在读取新启动配置时兜底删除。旧数据不迁移进新产品，3.0 从空白个人空间 + 内置内容开始。备份失败时绝不清理旧数据。

## 启动动画（桌面默认 1080p + 封面兜底，手机 151 张独立 JPEG 逐帧 <img>）

- 按用户要求整体替换为冷却塔项目同款的启动动画：原版 4K 60fps `public/boot/aemeath_startup.mp4`（7.5 秒，89,263,739 字节，SHA-256 `26c506c078862d059fa8736ffe23c93e3a568ae25de4afe98768899a4ed9f7e9`，来源见 `docs/boot-splash-license.txt`）**完整保留，不删除不修改**，不再被主动请求。
- **桌面端默认播放 1080p 版本** `public/boot/aemeath_startup-mobile.mp4`（1920×1080、H.264 60fps、7.5 秒、faststart，2,336,959 字节 / 约 2.23 MiB，画面、时长、转场与原片一致）；桌面 `<video>` 带 `poster="boot/boot-cover.jpg"`，并在视频上方叠一层同图封面，`playing` 后 240ms 淡出，避免从封面直接跳回暗色首帧产生闪烁。
- 静态封面 `public/boot/boot-cover.jpg` 取自 1080p 视频 1.6 秒帧（1280×720、169,533 字节），视频首帧到达前显示；已加入 `sw.js` 的 `CORE_OPTIONAL` 普通缓存，离线可用。
- **手机/小屏（视口宽度 ≤ 1024px）直接用独立 JPEG 逐帧 `<img>` 轮播**：`public/boot/frames/f001.jpg` … `f151.jpg`（20fps、每帧 480×270、每张约 20 KB、共约 3.06 MB）；JS 按播放顺序用 6 路并发预加载，按 50ms 帧时钟切换可见 `<img>` 的 `src`：目标帧未就绪时停在当前帧等它就绪，不跳帧、不抢跑，首帧 4 秒未到直接放行；**手机端完全不创建 `<video>`、不使用 Canvas**，规避 iOS 主屏幕 PWA 的视频自动播放限制以及 Canvas 大图解码/绘制兼容问题。
- 桌面端视频自动播放被拒、解码失败或 1 秒内未开播，自动切到上述逐帧 `<img>` 轮播（逐帧兜底保持不变），不黑屏等到超时。
- 启动动画**每次打开都播**，不再因系统「减少动效」跳过（自动化测试浏览器仍直接跳过）；点击任意处或按 Esc 仍可跳过，播放结束自动淡出进入应用；关闭开关、加载/解码失败、硬超时（手机逐帧 20 秒、桌面 10 秒）都会直接放行到业务界面，不会卡死。
- 启动层右下角显示当前版本号（如 `v3.0.9`），一眼可确认手机实际加载到哪一版。
- 启动动画视频与逐帧图片请求不经过 Service Worker，直接交给浏览器原生加载与缓存；封面图走普通缓存并纳入预缓存可选清单；离线时第一张帧图未缓存会在加载失败后放行进入首页。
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
node scripts/e2e/smoke.mjs        # 需先 build；108 项冒烟 + PWA 离线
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
  content/      内置内容库：categories / 6 类 items / weeklyThemes / challenges / dailyWisdom / holidays（中日年度官方假日、传统节日、国际纪念日）
  core/v3/      3.0 数据层与业务服务：types / db / images / discovery / network / backup / legacy / legacyNative / lifestyle / calendar / home（HomeDashboardService）/ almanac（农历与日期事实）
  core/weather/ 天气核心：types / cities / weatherCodes / provider / openMeteo / cache / controller / format
  features/v3/  四个主页面（TodayPage 为 3.1 首页仪表盘）、WeatherCard/WeatherHourly/WeatherFuture/WeatherIcon、HomeEditors（待办/日程/购物/记录详情编辑层）、CalendarModal、编辑弹层、上下文、轻量组件
  ui/           life-icons.tsx 四栏贴纸图标；保留的少量公共 UI
  core/         保留的底层能力（version / time / theme / update / chunkRecovery / checksum / download 等）
  main.tsx      入口：主题 → IndexedDB 初始化 → 旧数据归档清理 → 服务初始化 → 渲染 LifeApp + SW 注册
public/         covers/*.svg、content/feed.json、sw.js、manifest.webmanifest、theme-boot.js、boot/aemeath_startup.mp4
docs/           v3.0 交付报告、v3.1 节日/农历/节气数据来源说明（holiday-data-sources.md）、启动动画来源说明与历史哈希对照
scripts/        e2e/smoke.mjs、visual/run.mjs、check-precache.mjs
android/        Capacitor Android 工程（versionCode 67 / versionName 3.1.0）
```

## 已知限制与待办

- 天气：3.1.0 已接入 Open-Meteo 首页真实天气（当前 / 12 小时 / 未来 7 天、缓存与失败保留旧数据），默认未选择城市、不请求定位、不显示虚构天气；天气城市手动选择设置入口与页面重进/网络恢复自动刷新留待下一阶段，日本本地网络、Android WebView、iOS PWA 真机表现待验证。
- 农历转换依赖 `solarlunar@3.1.0`（声明支持 1900–2100），边界与闰月/除夕/春节/24 节气已加自动化测试；中国法定节假日与调休官方数据目前仅收录 **2026、2027** 两年，日本祝日/休日官方数据同样仅收录 2026、2027（内阁府年度页面未单列发布日期时 `publishedAt` 保留 `null`，不编造）；其他年份只展示可可靠推算的农历/传统节日/国际纪念日，不显示也不编造法定/调休数据。法定日期清单与放假区间分开记录，详见 `docs/holiday-data-sources.md`。
- `visual/baseline/` 仍为 0.14.0 旧版界面基线，3.1.0 未重建；CI `Visual check` 工作流不阻断发布。
- 本轮不做云账户、服务端、跨设备同步与社区；仅保留本地数据服务边界，未建设无用同步架构。
- 网络内容目前使用自有静态 `feed.json`；如需扩充在线来源（合法 RSS/公开 API），需要部署可访问的内容源或代理服务，客户端不得内置密钥；当前无需额外部署即可离线使用全部内置内容。
- 桌面端启动视频默认 1080p（约 2.23 MiB）；4K 母版仍保留在 `public/boot/` 并会进入 `dist/` 与 Android 构建产物（约 85.1 MiB），本阶段只解决启动下载，安装包瘦身可后续独立安排资源减包；手机/小屏走独立 JPEG 逐帧 `<img>` 轮播（151 张、约 3.06 MB，20fps），不请求视频、不依赖视频自动播放也不依赖 Canvas。
- 本机没有 JDK / Android SDK，因此未在本机构建 APK、未在 Android 真机运行；本次 3.1.0 只完成 Web 构建与 GitHub Pages 发布，未执行 Android `cap sync`/APK 打包；仓库已有 `android.yml` 在推送 tag `v3.1.0` 或手动触发时用 GitHub Actions 构建签名 APK。
- 旧数据归档/清理在浏览器里用模拟旧键与旧照片验证通过；真实用户设备上的旧数据会在首次打开 3.0 时按同一逻辑自动归档后清理，建议首次打开前仍保留一份 `G:\lc\AI产出\_backup\life-handbook_before_v3_20261224.zip` 作为独立归档。
- 3.1.0 发布后 `docs/last-version.json` 记录为 3.1.0 / 67；本地已提交并推送 `main`，线上由 GitHub Actions Pages 发布。

## 版本记录

### 3.1.0｜个人生活仪表盘 + 日历升级与跨天日程 + 首页真实天气界面（已发布）

- 集成 3.1 第一阶段（首页个人生活仪表盘、旧版手账视觉、农历与中日节日分类、节日地区独立设置）、第二阶段（单条跨天日程、日历月/周/日视图、二十四节气与假日分类、旧备份兼容）和第三阶段（Open-Meteo 真实天气核心、`meta.weatherCache` 缓存、`weatherLocation` 偏好与备份校验、首页天气卡片/小时预报/7 天预报及状态展示）。
- 启动视频优化保留：桌面默认 1080p + 封面兜底；4K 原片与封面 SHA-256 与既有基线一致；手机走 151 张独立 JPEG 逐帧 `<img>`。
- 发布验证见上方「当前验证」；版本 3.1.0 / versionCode 67；`docs/last-version.json` 更新为 3.1.0 / 67。天气城市选择设置与生命周期刷新留到下一阶段。
- 3.1.0 版本记录见下方各阶段详细条目（已合并发布）。

### 3.1 第二阶段｜日历升级 + 跨天日程（随 3.1.0 发布）

- 日程数据模型：`CalendarEvent` 在 `date` 之外新增可选 `endDate`（含当天），跨天事件始终只有一条记录和一个 `id`；`calendar.ts` 新增 `eventEndDate / isMultiDayEvent / eventCoversDate / eventDurationDays / eventDayNumber / compareEventDateTime / formatEventDayLabel`，`eventsOnDate` 按覆盖区间匹配，`upcomingEvents` 按“今天至未来第 7 天（含首尾）+ 今天已开始且结束晚于今天的持续事件”取数并按 id 去重；`nextTimedEventOnDate` 改为返回 `{ event, status: 'ongoing' | 'upcoming' }`。
- 本地日期语义：`time.ts` 新增 `addDaysToKey`，`daysBetween` 改为纯整数公历日序号计算，不再直接相减毫秒时间戳；跨月、跨年、闰年、设备时区（`TZ=America/New_York`）测试通过。
- 日程校验与编辑：`lifestyle.ts` 的 `EventDraft` 支持可选 `endDate`；跨天定时必填结束时间，单日结束时间仍可选，全天跨天不带时间，允许 23:00→次日 01:00，结束时刻必须晚于开始；`updateEvent` 显式重建记录，多日改回单日清除 `endDate`；编辑器新增开始/结束日期输入、结束日期自动跟随开始日期、跨天提示；从任意日期编辑/删除都只操作同一 `id` 并同步所有日期。
- 日历升级：`CalendarModal` 月/周日期格只计算当前可见日期；日期格显示一个短标签（法定节假日/法定休息日→调休休息日→调休工作日→传统节日→日本法定休息日→节气→农历短日）；选中日期详情与日视图展示完整农历、节气、全部日期事实与分类备注；国际纪念日只在选中日期详情显示，不进月格；月/周/日支持跨天事件覆盖、持续天数上下文、从中间日期编辑/删除；320px/390px 无横向溢出。
- 节日数据升级：中国 `HolidayRange` 增加 `statutoryDates`，区分法定节假日（`statutory-holiday`）、调休休息日（`adjusted-rest-day`）、调休工作日（`adjusted-workday`），区间内普通周六日不生成假日事实；新增《全国年节及纪念日放假办法》2024 修订（国务院令第 795 号）依据与来源/发布日期/核验日期元数据（2026：2025-11-04；2027：2026-11-05）；日本保留 `national-holiday / substitute-holiday / citizens-holiday` 原始类别（展示统一「日本法定休息日」，备注保留原始类别与法条），`publishedAt` 无官方页面日期时保持 `null`；新增全部二十四节气 `solar-term` 独立分类（不冒充法定假日、不随地区开关隐藏）。
- 首页与备份：`home.ts` 的 `formatEventWhen` 支持跨天范围（跨年带年份）；首页下一项显示「进行中」/「即将开始」，今日日程传 `displayDate` 展示开始/持续中/结束日上下文；`backup.ts` 校验可选 `endDate`、范围、跨天结束时间与完整时间先后，旧备份兼容、`schemaVersion` 保持 3、IndexedDB 版本保持 v2。
- 测试与验证：13 文件 121 单测、108 项 smoke、17 项视觉自检（0 溢出/0 轻微）、`check:precache`、`typecheck`、`lint`、`build` 全部通过；`TZ=America/New_York` 全量 121 单测通过；启动视频 4K/1080p/封面 SHA-256 与既有基线一致。
- 开发阶段记录：当时未升级版本号、未提交 Git；最终随 3.1.0 一并发布；数据来源与分类规则见 `docs/holiday-data-sources.md`。

### 3.1 第一阶段｜个人生活仪表盘 + 旧版手账视觉 + 农历与中日节日（随 3.1.0 发布）

- 首页重写为五个区域：今日头部（日期/农历/季节/今日事实/天气未启用占位）→ 今日概览（待办/日程/重要提醒 + 下一项安排）→ 今日日程/今日待办 → 今天是什么日子（农历 + 官方假日/调休/传统节日/国际纪念日 + 下一节日倒计时）→ 未来几天（7 天日程、节日与纪念日、天气占位）→ 快捷入口（日历/待办/购物/记录生活）。首页不再展示旧工具宫格、购物清单、心愿、生活记录与每日灵感；旧模块数据保留在「生活」页与快捷入口。
- 视觉按验收反馈沿用旧版：默认恢复星云深色（`nebula` + `auto`），全站保留点阵背景、手绘字标 + 贴纸、彩色贴纸图标与硬描边卡片；首页快捷入口改用旧版贴纸图标组件；`business` 仅保留为可选配色，不再覆盖背景、图标与组件样式；旧用户主题偏好优先；首帧背景与 manifest 状态栏颜色同步 `#0d0b1a`。
- 新增 `solarlunar@3.1.0` 农历/节气转换；新增中国 2026/2027 法定节假日与调休官方数据、日本 2026/2027 内阁府祝日·休日数据、中国传统节日、日本民间传统节日与 21 个国际纪念日；分类展示，不把纪念日冒充法定假日，缺官方数据年份不编造。
- 新增节日日历地区设置（中国/日本独立开关、可同时开启、至少保留一个，旧用户按设备语言补默认）；新增 `almanac.ts` 及 21 项测试、`theme.test.ts` 3 项、偏好兼容与下一项日程测试。
- 生活片段新增「查看」入口保留原详情弹层；`smoke.mjs` 84 项全过；`visual --shots` 17 用例 0 溢出 0 裁切（浅色用例显式用晨雾、深色用例用星云）。
- 开发阶段记录：当时未升级版本号、未提交 Git；最终随 3.1.0 一并发布；详细节日数据来源见 `docs/holiday-data-sources.md`。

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

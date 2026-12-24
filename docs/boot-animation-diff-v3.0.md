# 启动动画 11 个锁定文件 SHA-256 对照（Life Handbook 3.0）

> **已过时（仅作 3.0.0 历史记录）**：3.0.1 已按用户 2026-12-24 指令，把启动动画整体替换为冷却塔项目同款 4K 视频版（`public/boot/aemeath_startup.mp4`），旧线稿版 `BootSplash.tsx`、`boot-splash.css`、`bootConfig.ts`、`BootSettings.tsx`、`boot-settings.css`、`bootOutline.ts`、`public/boot/char-gpt.webp` 已由视频版替换或删除；本页 11 文件锁定基线不再适用于当前版本。

- 对照旧锁：`G:\lc\AI产出\_backup\life-handbook_boot-animation-lock.sha256`（更早版本留下的原始清单）
- 当前锁：`docs/boot-animation-lock-v3.0.sha256`
- 计算方式：PowerShell `Get-FileHash -Algorithm SHA256`，路径统一为正斜杠
- 本轮开发基线：commit `9c415e3`（0.16.3 / versionCode 56，已推送）
- **本轮改动：0 个文件。** `git status --short` 对这 11 个路径输出为空，全部与 `9c415e3` 字节一致。

| # | 文件 | 旧锁 SHA-256（前 12 位） | 当前 SHA-256（前 12 位） | 与旧锁比较 | 说明 |
|---|---|---|---|---|---|
| 1 | `src/app/BootSplash.tsx` | `408aba1ee4f6` | `74b9ca04d711` | 不一致（既有） | 上一轮 0.16.3 启动画面重设计已修改；本轮未改 |
| 2 | `src/app/boot-splash.css` | `005056ee604b` | `d27950890c72` | 不一致（既有） | 上一轮 0.16.3 已修改；本轮未改 |
| 3 | `src/app/bootConfig.ts` | `d9429baf958d` | `d9429baf958d` | 一致 | — |
| 4 | `src/app/bootOutline.ts` | `977c53bdcc9d` | `73b93926d182` | 不一致（既有） | 上一轮 0.16.3 线稿轮廓优化已修改；本轮未改 |
| 5 | `src/app/BootSettings.tsx` | `b06c6abba584` | `0490a0c6a7c9` | 不一致（既有） | 上一轮 0.16.3 已修改；本轮未改 |
| 6 | `src/app/boot-settings.css` | `d329e42d82eb` | `d329e42d82eb` | 一致 | — |
| 7 | `src/app/bootConfig.test.ts` | `e22f6a307814` | `e22f6a307814` | 一致 | 4 个单测通过 |
| 8 | `public/boot/char-gpt.webp` | `eac0660ba048` | `eac0660ba048` | 一致 | — |
| 9 | `docs/boot-splash-license.txt` | `9e0103a17d32` | `9e0103a17d32` | 一致 | — |
| 10 | `index.html` | `b7e9df2f83e5` | `810ac82f2c29` | 不一致（既有） | 上一轮 0.16.3 首屏底色改暗紫；本轮未改 |
| 11 | `src/app/App.tsx` | `15c7aad8c9d4` | `15c7aad8c9d4` | 一致 | 旧 5 页签根组件，原样保留；3.0 新根组件为 `src/app/LifeApp.tsx`，旧文件从 `tsconfig.app.json` exclude、不参与构建 |

## 结论

- 与旧锁相比：**6 个一致、5 个不一致**。5 个不一致全部发生在上一轮 0.16.3 的启动画面改版中（当时已提交在 `9c415e3`），不是本轮 3.0 重构改动的。
- 与 3.0 开工基线（`9c415e3`）相比：**11 个文件全部一致，本轮 0 改动**。
- 行为验证：浏览器验收第 13 组「启动动画仍按原逻辑播放，可跳过，从我的设置保存并重播」通过；`src/app/bootConfig.test.ts` 4 项通过。`main.tsx` 仍挂载锁定的 `BootSplash`，保留 `reduceMotion` / `navigator.webdriver` / `lh-boot-preview` 重播逻辑与原有 `bootConfig` 配置键 `lc_boot_cfg_v1`。
- 如实说明：因为旧锁早于 0.16.3，若以旧锁作为唯一验收依据，则其中 5 项从 0.16.3 起就已是新基线；本报告提供当前完整哈希清单作为 3.0 基线。未对任何启动动画文件做改写、替换资源或绕过入口的操作。
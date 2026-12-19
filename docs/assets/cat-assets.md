# 猫咪陪伴系统素材许可登记表

登记日期：2026-12-19（北京时间）
登记人：AI 执行（生活手帐 0.13.0：写实猫替换原 Lottie 卡通猫）

规则：所有照片、视频与音效均自托管在 `public/cat/`，运行时不请求 pexels.com 等第三方地址；素材只作为应用整体的一部分发布，不单独打包成可下载素材库。

---

## 一、实拍照片（头像与半身图，WebP）

统一信息

- 来源：Pexels（https://www.pexels.com ）
- 许可名称：Pexels License（https://www.pexels.com/license/ ）
- 许可要点：免费用于商业和非商业项目；允许修改（裁切、抠图、调色）；不要求署名（App「更多 → 猫元素」与本文档仍列出作者）；不可把原图单独出售、不可把素材原样重新分发成竞品素材库、不可暗示图中人物或作者为产品背书
- 加工：下载 Pexels 原图（宽 1600px）→ 媒体工具抠透明底输出 WebP → ffmpeg 裁成方形并缩到 256（头像）/ 512（半身图），质量 82–84。只做裁切、缩放、提亮与去背景，未改动猫的形态

| 项目内文件 | 尺寸 / 大小 | 来源页面（Pexels） | 作者 | 用途 |
| --- | --- | --- | --- | --- |
| `public/cat/real/face-orange.webp` | 256×256 / 9,774 B | https://www.pexels.com/photo/an-orange-tabby-kitten-11132156/ | qiana zhang | 橘子：值班室 / 小档案 / 猫元素头像 |
| `public/cat/real/face-ink.webp` | 256×256 / 10,198 B | https://www.pexels.com/photo/a-black-cat-looking-at-the-camera-7725951/ | Arina Krasnikova | 墨墨头像 |
| `public/cat/real/face-cream.webp` | 256×256 / 11,264 B | https://www.pexels.com/photo/short-coated-beige-cat-on-white-knitted-textile-982299/ | Alena Koval | 年糕头像 |
| `public/cat/real/face-calico.webp` | 256×256 / 7,696 B | https://www.pexels.com/photo/calico-cat-1571076/ | Cats Coming | 小花头像 |
| `public/cat/real/face-gray.webp` | 256×256 / 10,784 B | https://www.pexels.com/photo/portrait-of-a-british-shorthair-cat-with-amber-eyes-29750372/ | Siegfried Poepperl | 灰灰头像 |
| `public/cat/real/bust-orange.webp` | 512×512 / 24,862 B | 同 `face-orange`（11132156） | qiana zhang | 左下角陪伴猫动作态（摸猫 / 招手 / 开心 / 庆祝）的橘猫半身图 |

---

## 二、实拍视频（无声短循环，MP4 + 首帧 WebP）

统一信息

- 来源：Pexels（视频由 Pexels 上的作者上传）
- 许可：同上，Pexels License
- 加工：下载 HD 1280×720 原片 → ffmpeg 裁成 720×720 方格、缩到 360×360、24fps、H.264（main profile，CRF 27，slow 预设）、去音轨、`+faststart`；首帧导出为 360×360 WebP 当占位图。循环未做转场融合（待机与打盹两段猫姿态近乎静止，直接循环可接受）

| 项目内文件 | 尺寸 / 时长 / 大小 | 来源页面（Pexels） | 作者 | 用途 |
| --- | --- | --- | --- | --- |
| `public/cat/video/companion-idle.mp4` + `.webp` | 360×360 / 6 s / 150,383 B + 26,592 B | https://www.pexels.com/video/lazy-cat-854992/ （取 3–9 s） | Pixabay（Pexels 账号） | 左下角陪伴猫：待着 / 专注 / 空着 |
| `public/cat/video/companion-sleep.mp4` + `.webp` | 360×360 / 6 s / 87,057 B + 22,278 B | https://www.pexels.com/video/cute-cat-falling-asleep-854864/ （取 16–22 s） | Pixabay（Pexels 账号） | 左下角陪伴猫：犯困（闭眼趴睡） |
| `public/cat/video/intro-kitten.mp4` + `.webp` | 360×360 / 6 s / 297,807 B + 12,856 B | https://www.pexels.com/video/a-playful-cute-kitten-1722593/ （取 2–8 s） | Hans Muggesen | 开场页「扑线团的小猫」 |

动作态（招手 / 摸猫 / 开心 / 庆祝）不单独做视频，用 `bust-orange.webp` 配 CSS 微动效（轻跳、歪头、呼吸）；系统开「减少动效」时所有视频与动效停止，只显示静态实拍图。

---

## 三、音效（MP3，沿用 0.12.0）

统一信息

- 来源：Mixkit 免费音效库（https://mixkit.co/free-sound-effects/cat/ 、https://mixkit.co/free-sound-effects/bell/ ）
- 许可名称：Mixkit Sound Effects Free License（https://mixkit.co/license/modal/sfxFree/ ）
- 许可要点：允许把音效融入更大的、有独创性的 End Product（网站、App、视频等）；不得把原始音效单独作为素材、模板或源文件重新分发
- 是否允许商业使用：是（作为 End Product 的组成部分）
- 是否允许修改：是（许可允许在项目内剪辑加工）
- 是否要求署名：否（非强制）
- 加工：ffmpeg 裁前后静音与过长尾音、单声道、44.1 kHz、CBR 96–112 kbps、响度归一；默认播放音量 30%，每个音效再按独立 gain 衰减（meow 0.7 / purr 0.5 / chime 0.25）

| 项目内文件 | Mixkit 素材（页面标题 / id） | 成品时长 / 码率 / 大小 | 用途 |
| --- | --- | --- | --- |
| `public/cat/sounds/cat-meow-soft.mp3` | Sweet kitty meow (#93) | 0.91 s / 96 kbps mono / 11,329 B | 摸猫、每日问候等轻互动 |
| `public/cat/sounds/cat-purr-soft.mp3` | Sphinx cat purr (#3091) | 2.53 s / 96 kbps mono / 30,765 B | 摸猫时的短呼噜 |
| `public/cat/sounds/cat-happy-chime.mp3` | Achievement bell (#600) | 0.94 s / 112 kbps mono / 13,575 B | 任务/专注完成时的极轻短铃音 |

继续保留的旧素材：`public/sounds/meow.ogg`（Wikimedia Commons，CC BY-SA 3.0，最早期猫叫音）。

---

## 四、体积汇总与变更记录

- 照片 6 张 74,578 B；视频 3 条 + 首帧 3 张 601,974 B；音效 3 支 55,669 B；合计约 732 KB（比 0.12.0 的 Lottie 方案多约 15 KB，但在视频可离线播放的前提下无可压缩空间；其中开场视频 298 KB 只在开场页加载）。
- 0.13.0 起删除旧 Lottie 动画（`public/cat/animations/*.json`、`public/cats/cat2.json`、`cat3.json`、`public/intro-cat.webp`）与 `lottie-web` 依赖。

| 日期 | 版本 | 变更 |
| --- | --- | --- |
| 2026-12-19 | 0.12.0 | 首次登记：4 支 Lottie（Christine）与 3 支 Mixkit 音效。 |
| 2026-12-19 | 0.13.0 | 删除全部 Lottie 与旧 SVG 卡通猫，改为 6 张 Pexels 实拍抠图 + 3 条 Pexels 实拍视频（Pexels License）；音效沿用。 |
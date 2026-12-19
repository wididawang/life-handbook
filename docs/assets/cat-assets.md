# 猫咪陪伴系统素材许可登记表

登记日期：2026-12-19（北京时间）
登记人：AI 执行（生活手帐 0.12.0 / 方案文档《动态猫咪陪伴系统》）

规则：所有动画与音效均自托管在 `public/cat/`，运行时不请求 lottiefiles.com / pixabay.com / mixkit.co 等第三方地址；素材只作为应用整体的一部分发布，不单独打包成可下载素材库。

---

## 一、动画（Lottie）

统一信息

- 作者：Christine（LottieFiles 个人主页 `/user/a29ccdc8-ab0a-49fc-b263-32073008b985`）
- 来源：LottieFiles 免费动画页，每项页面均标注 Free / Lottie Simple License
- 许可名称：Lottie Simple License（正式文本 https://lottiefiles.com/page/license ，基础说明 https://help.lottiefiles.com/animation-licensing-basics- ）
- 许可要点：可用于商业项目、网站与 App；允许修改；署名非强制但官方鼓励；修改后的作品仍受同一许可约束；不可把素材作为独立动画文件转售或重新打包成素材库，不可收集素材建立竞争性动画服务
- 是否允许商业使用：是
- 是否允许修改：是
- 是否要求署名：否（已在 App「更多 → 猫元素」与本文档署名）
- 下载方式说明：LottieFiles 页面上的 Download 按钮需登录账号；本次未登录，改从公开 embed 页面（`https://embed.lottiefiles.com/animation/<id>`）引用的公开资源地址取得 `.lottie` 原始包（zip，内含 `a/Main Scene.json`），解包后仅保留标准 Lottie JSON，未改画笔/颜色/图层。此方式与任务书「登录后点官方 Download 按钮」不一致，已在交付说明中列为待确认项；如不接受，可在登录后从官方按钮重新下载同名文件替换，文件内 `nm` 仍为 `Main Scene`，SHA-256 会变，需同步更新本表。

| 项目内文件 | 对应 LottieFiles 页面（来源 URL） | 原始 `.lottie` SHA-256 | 项目内 JSON SHA-256 | 尺寸 / 帧数 | 许可 |
| --- | --- | --- | --- | --- | --- |
| `public/cat/animations/companion-main.json` | https://lottiefiles.com/free-animation/orangecat-0aSrmcIdAc （Free orangeCat Animation by Christine） | `316e7bb2a8181639ec3295d2074873c5afaec023f69bc6ad9612446ba5282bfb` | `fa4658db4d56fe0fab7a83d44fc648a4d84071bb96953ecc5e0049c6dbd9dfe5` | 222.09×200，60fps，1080 帧（18s），152,703 B | Lottie Simple License |
| `public/cat/animations/companion-greet.json` | https://lottiefiles.com/free-animation/funny-cat-d184bQuDaM （Free funny cat Animation by Christine，任务书候选 S3） | `d36fef7ce127c7ed9419dc225683388d381aa53ffc37f49ddf928a0cab46bcb3` | `efc1de6ed8da2c08ffade0f72733871893a670da0f993115b3797cbfc316f09c` | 608.47×460，60fps，420 帧（7s），58,216 B | Lottie Simple License |
| `public/cat/animations/companion-pet.json` | https://lottiefiles.com/free-animation/cool-cat-R68WyUB8Sp （Free cool cat Animation by Christine） | `00d36771102af97963f5248d627861e10a6c62ae03743dae1c9fa1b5b460a2bf` | `6dd87d3538bad4471f11aacc94588190aaf6772002c05aaabc53363e9cbb19c4` | 450×521.37，60fps，240 帧（4s），299,417 B | Lottie Simple License |
| `public/cat/animations/companion-happy.json` | https://lottiefiles.com/free-animation/cat-rating-wApLF0JTol （Free cat_rating Animation by Christine，任务书候选 S5） | `741659f0a75a35af18d64d907abb90d2da3c795419d9883d0e279389aff87ca5` | `35483dbf4a730ca341cbd395e6c060847c8ad7c08c31100530675232acae8097` | 1134.22×1200，60fps，300 帧（5s），151,124 B | Lottie Simple License |

编辑性改动（均为裁切/组织，不改画面）：

- 四个文件均为纯矢量图层：无文字层（`ty:5`）、无图片层（`ty:2`）、无任何 `http(s)://` 外链（构建脚本检查通过）；不含 LottieFiles 角标（预览图上的角标是网站缩略图水印，不在动画数据内）。
- `companion-main.json` 是同一只橘猫的完整多状态动画，保留原始 markers，运行时按 markers 切段播放，不改动 JSON：
  - `idle state @0+99` → 陪伴态（坐姿、眨眼）
  - `thinking state @100+135` → 专注态（托腮思考）
  - `tired and speaking @631+325` → 夜间/休息态（半眯眼犯困）
  - `sad and tensed @994+60` → 空状态（歪头看你）
  - `lecturing state @251+377`、`pause state @1059+21` 未使用
- `companion-greet.json`、`companion-pet.json`、`companion-happy.json` 为原样 JSON（仅重新序列化为同样 152,703 B 等原大小，未裁剪）。
- 角色说明：四段动画都是同一作者笔下的同一只橘猫（橘色短毛、白肚兜、大眼睛、腮红、胡须），其中 `companion-main` 戴学士帽（原作者“学者猫”系列），其余三支为不戴帽的日常造型；不是同一个 state machine 实时驱动，而是同作者同角色包的独立动作文件，按任务书「否则从同一作者同一角色包选多个独立动作」执行。

> 继续保留的旧素材（0.8.0 引入，未改动）：`public/cats/cat2.json`、`public/cats/cat3.json`（GitHub `ruby840124/catAnimationUseLottie`，Lottie 格式）、`public/sounds/meow.ogg`（Wikimedia Commons，CC BY-SA 3.0）。旧素材许可记录沿用早前版本说明。

---

## 二、音效（MP3）

统一信息

- 来源：Mixkit 免费音效库（https://mixkit.co/free-sound-effects/cat/ 、https://mixkit.co/free-sound-effects/bell/ ）
- 许可名称：Mixkit Sound Effects Free License（https://mixkit.co/license/modal/sfxFree/ ）
- 许可要点：允许把音效融入更大的、有独创性的 End Product（网站、App、视频等）；不得把原始音效单独作为素材、模板或源文件重新分发
- 是否允许商业使用：是（作为 End Product 的组成部分）
- 是否允许修改：是（许可允许在项目内剪辑加工）
- 是否要求署名：否（非强制）
- 下载方式：从 Mixkit 分类页公开列出的 `https://assets.mixkit.co/active_storage/sfx/<id>/<id>-preview.mp3` 取得（页面试听文件，即官方提供的音频文件本体）；Pixabay 两个候选页（purring-261128 / meow-401729）本次直连返回 HTTP 403，无法取得文件，改用任务书列出的备选声音库 Mixkit，属于与任务书「从 Pixabay 获取」的偏差，已在交付说明中列明。
- 加工：ffmpeg 6.1.1（仅本地处理，产物入库，工具未随项目发布）——裁前后静音与过长尾音、单声道、44.1 kHz、CBR 96–112 kbps、响度归一（EBU R128 测量）、峰值控制 ≤ -1 dBTP；默认播放音量仍只设 30%，并由每个音效的独立 gain 再衰减（meow 0.7 / purr 0.5 / chime 0.25）。

| 项目内文件 | Mixkit 素材（页面标题 / id） | 原始文件 SHA-256 | 成品 SHA-256 | 成品时长 / 码率 / 大小 | 响度（I / TP） | 用途 |
| --- | --- | --- | --- | --- | --- | --- |
| `public/cat/sounds/cat-meow-soft.mp3` | Sweet kitty meow (#93)，原 0.94 s（整段，仅首尾微淡） | `c23169140be166dc88a76c33dce1e446e6b5804f0b00b728d038f69a0f807c18` | `7b4cede1097db3044deb3b67c7acfe75170b194263b592cc49b9c266a934e186` | 0.91 s / 96 kbps mono / 11,329 B | -20.5 LUFS / -10.8 dBFS | 摸猫、每日问候等轻互动 |
| `public/cat/sounds/cat-purr-soft.mp3` | Sphinx cat purr (#3091)，原 7.37 s，截取 0.25–2.75 s，首尾淡入淡出 | `527ecd5ae8520f8fce57dd3c39437efc3c5275100bbc5e2502fee393f694d14b` | `25da73c63e8ca2402ea9fbcd1b42963b258fddbb806b7b0bcb69a4ad5b49c283` | 2.53 s / 96 kbps mono / 30,765 B | -20.5 LUFS / -1.0 dBFS | 摸猫时的短呼噜 |
| `public/cat/sounds/cat-happy-chime.mp3` | Achievement bell (#600)，原 2.46 s（发声约 0.83 s），裁到 0.9 s 尾部淡出 | `f9ad8bc90064e3873756900265d4a36f48014214bd0a1a6c4e61317a6eb7473e` | `4e484fce7664e37431a72113d06be1a1552470688be1864296801e1532e963c8` | 0.94 s / 112 kbps mono / 13,575 B | -16.0 LUFS / -2.1 dBFS | 任务/专注完成时的极轻短铃音 |

说明：

- 未做 `cat-paw-tap.mp3`（任务书标注“可选，第一期可不做”）。
- 未能人工试听（执行环境无音频输出）：曲目筛选依据 Mixkit 页面标题与音频响度/静音段分析（`silencedetect` + `ebur128`），真机听感需在 Android 上验收微调（可调项：`src/features/cat/catAudio.ts` 中每个音效的 `gain` 与目标响度）。
- 三支成品合计 55,669 B；四支动画 + 三支音效合计 717,129 B（700.3 KB），在任务书建议的 1.2 MB 总预算内。

---

## 三、变更记录

| 日期 | 版本 | 变更 |
| --- | --- | --- |
| 2026-12-19 | 0.12.0 | 首次登记：新增 4 支 Lottie（orangecat / funny-cat / cool-cat / cat_rating，作者 Christine）与 3 支 Mixkit 音效（#93 / #3091 / #600）。 |
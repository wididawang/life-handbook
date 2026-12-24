// 手绘「生活手帐」贴纸字标（scrapbook-ui 的 wordmark 画法）：
// 逐字中心线 + 四层描边（硬下沿 / 深靛外轮廓 / 白边 / 淡紫字面）+ 金 / 珊瑚四芒星。
// 作为页眉品牌入口，提供可访问名称「生活手帐」；装饰图形对读屏隐藏。

export function Wordmark() {
  return (
    <svg
      className="brand-mark"
      viewBox="-4 1 334 122"
      role="img"
      aria-label="生活手帐"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <g id="sbwm-sheng">
          <path d="M27 6 Q20 20 9 29" />
          <path d="M17 28 Q34 26 51 24" />
          <path d="M17 43 Q32 41 46 40" />
          <path d="M32 15 V59" />
          <path d="M7 60 Q32 58 56 57" />
        </g>
        <g id="sbwm-huo">
          <path d="M9 15 Q13 17 16 21" />
          <path d="M8 31 L15 37" />
          <path d="M8 53 Q14 45 22 39" />
          <path d="M45 7 Q38 15 28 18" />
          <path d="M25 24 Q38 22 53 22" />
          <path d="M39 17 V36" />
          <path d="M27 38 H51 V57 H27 Z" />
        </g>
        <g id="sbwm-shou">
          <path d="M45 8 Q32 15 16 18" />
          <path d="M15 28 Q32 26 49 25" />
          <path d="M10 42 Q32 40 53 38" />
          <path d="M32 15 V55 Q32 60 25 58" />
        </g>
        <g id="sbwm-zhang">
          <path d="M11 25 V59" />
          <path d="M11 26 H28 V54 Q28 58 23 56" />
          <path d="M19.5 9 V62" />
          <path d="M50 8 Q45 22 38 29" />
          <path d="M35 34 Q47 33 59 32" />
          <path d="M44 17 V50 L52 45" />
          <path d="M46 36 Q52 47 58 55" />
        </g>
      </defs>
      <g transform="rotate(-3 158 68)">
        <g transform="translate(12 32)">
          <use href="#sbwm-sheng" stroke="#353054" strokeWidth={31.5} transform="translate(0 4.5)" />
          <use href="#sbwm-sheng" stroke="#353054" strokeWidth={31.5} />
          <use href="#sbwm-sheng" stroke="#ffffff" strokeWidth={26.5} />
          <use href="#sbwm-sheng" stroke="#6f63d8" strokeWidth={14.5} />
        </g>
        <g transform="translate(79 32)">
          <use href="#sbwm-huo" stroke="#353054" strokeWidth={29.5} transform="translate(0 4.5)" />
          <use href="#sbwm-huo" stroke="#353054" strokeWidth={29.5} />
          <use href="#sbwm-huo" stroke="#ffffff" strokeWidth={24.5} />
          <use href="#sbwm-huo" stroke="#6f63d8" strokeWidth={12.5} />
        </g>
        <g transform="translate(146 32)">
          <use href="#sbwm-shou" stroke="#353054" strokeWidth={32} transform="translate(0 4.5)" />
          <use href="#sbwm-shou" stroke="#353054" strokeWidth={32} />
          <use href="#sbwm-shou" stroke="#ffffff" strokeWidth={27} />
          <use href="#sbwm-shou" stroke="#6f63d8" strokeWidth={15} />
        </g>
        <g transform="translate(213 32)">
          <use href="#sbwm-zhang" stroke="#353054" strokeWidth={29.5} transform="translate(0 4.5)" />
          <use href="#sbwm-zhang" stroke="#353054" strokeWidth={29.5} />
          <use href="#sbwm-zhang" stroke="#ffffff" strokeWidth={24.5} />
          <use href="#sbwm-zhang" stroke="#6f63d8" strokeWidth={12.5} />
        </g>
        <path
          d="M300 23.5 Q301.68 32.32 310.5 34 Q301.68 35.68 300 44.5 Q298.32 35.68 289.5 34 Q298.32 32.32 300 23.5 Z"
          fill="#ffc452"
          stroke="#393359"
          strokeWidth={2.6}
        />
        <path
          d="M20 20 Q20.96 25.04 26 26 Q20.96 26.96 20 32 Q19.04 26.96 14 26 Q19.04 25.04 20 20 Z"
          fill="#ff8b79"
          stroke="#393359"
          strokeWidth={2.2}
        />
      </g>
    </svg>
  );
}
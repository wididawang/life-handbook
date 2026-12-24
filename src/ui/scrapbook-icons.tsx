// 手绘贴纸风页签图标（scrapbook-ui 规范）：统一 32×32 画布、深靛 #393359 圆头描边 2.25、
// 奶油纸面 + 淡紫 / 珊瑚 / 金黄小面积亮色。根节点保留 .tab-ico，导航逻辑不动。

const base = {
  className: 'tab-ico',
  viewBox: '0 0 32 32',
  'aria-hidden': true,
  fill: 'none',
  stroke: '#393359',
  strokeWidth: 2.25,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/** 今天：奶油日历纸 + 珊瑚顶栏 + 金黄四芒星（复用 scrapbook-ui 的 calendar）。 */
export function TodayIcon() {
  return (
    <svg {...base}>
      <rect x="3.8" y="6.8" width="24.4" height="21.4" rx="3.8" fill="#fffaf0" />
      <path
        d="M3.8 13.4 V10.6 Q3.8 6.8 7.6 6.8 H24.4 Q28.2 6.8 28.2 10.6 V13.4 Z"
        fill="#ff947d"
      />
      <path d="M10.8 3.6 V8.6 M21.2 3.6 V8.6" strokeWidth={2.55} />
      <path
        d="M16 15.8 Q16.9 19.7 20.8 20.6 Q16.9 21.5 16 25.4 Q15.1 21.5 11.2 20.6 Q15.1 19.7 16 15.8 Z"
        fill="#ffd561"
        strokeWidth={1.75}
      />
    </svg>
  );
}

/** 计划：奶油清单板 + 淡紫夹子 + 两行打勾。 */
export function PlanIcon() {
  return (
    <svg {...base}>
      <rect x="4.6" y="6.6" width="22.8" height="21.4" rx="3.6" fill="#fffaf0" />
      <path
        d="M10.6 3.8 H21.4 A2.4 2.4 0 0 1 23.8 6.2 V9.4 H8.2 V6.2 A2.4 2.4 0 0 1 10.6 3.8 Z"
        fill="#a4a0f6"
      />
      <circle cx="16" cy="6.7" r="1.05" fill="#fffaf0" strokeWidth={1.5} />
      <path
        d="M8.8 15.3 L10.6 17.2 L13.7 13.5 M16.6 15.6 H23.4"
        fill="none"
        strokeWidth={1.8}
      />
      <path
        d="M8.8 21 L10.6 22.9 L13.7 19.2 M16.6 21.3 H21.2"
        fill="none"
        strokeWidth={1.8}
      />
    </svg>
  );
}

/** 记录：紫色封皮的打开书本 + 珊瑚书签（复用 scrapbook-ui 的 library）。 */
export function NoteIcon() {
  return (
    <svg {...base}>
      <path d="M2 8 Q10 7 16 12 Q22 7 30 8 V27 Q23 25 16 29 Q9 25 2 27 Z" fill="#9888ec" />
      <path d="M4 5 Q12 5 16 9 Q21 5 28 5 V23 Q21 23 16 27 Q11 23 4 23 Z" fill="#fffaf0" />
      <path d="M16 9 V26 M7.5 12 L12 13.1 M7.5 16.5 L11 17.5" fill="none" strokeWidth={1.6} />
      <path d="M20 6.6 Q23 5.3 25 5.2 V16.6 L22.5 14.6 L20 17 Z" fill="#ff947d" strokeWidth={1.7} />
    </svg>
  );
}

/** 复盘：奶油小卡片 + 金黄 / 珊瑚 / 淡紫三根小柱。 */
export function ReviewIcon() {
  return (
    <svg {...base}>
      <rect x="4.4" y="6.2" width="23.2" height="21.6" rx="3.8" fill="#fffaf0" />
      <rect x="8.6" y="19.2" width="4.2" height="5" rx="1.5" fill="#ffd561" strokeWidth={1.8} />
      <rect x="13.9" y="16" width="4.2" height="8.2" rx="1.5" fill="#ff947d" strokeWidth={1.8} />
      <rect x="19.2" y="12.6" width="4.2" height="11.6" rx="1.5" fill="#a4a0f6" strokeWidth={1.8} />
    </svg>
  );
}

/** 更多：四块奶油 / 金黄 / 淡紫 / 珊瑚小方块。 */
export function MoreIcon() {
  return (
    <svg {...base}>
      <rect x="5.3" y="5.3" width="9.4" height="9.4" rx="2.7" fill="#ffd561" strokeWidth={2.1} />
      <rect x="17.3" y="5.3" width="9.4" height="9.4" rx="2.7" fill="#a4a0f6" strokeWidth={2.1} />
      <rect x="5.3" y="17.3" width="9.4" height="9.4" rx="2.7" fill="#ff947d" strokeWidth={2.1} />
      <rect x="17.3" y="17.3" width="9.4" height="9.4" rx="2.7" fill="#fffaf0" strokeWidth={2.1} />
    </svg>
  );
}
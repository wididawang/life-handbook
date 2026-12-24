// Q 版贴纸人物：粉发蓝眼的小搭档，贴在页眉角落当手账贴纸。
// 画法参考 scrapbook-ui：粗描边 + 白边 + 平涂色块，贴纸边缘留一圈白。
// 纯装饰，对读屏隐藏；不参与任何交互与数据。

export function StickerPal({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`sticker-pal ${className}`.trim()}
      viewBox="0 0 120 132"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* 贴纸白边 + 硬投影底 */}
      <path
        d="M60 6c26 0 46 17 46 40 0 9-2 17-6 24 4 9 5 19 3 27-1 5-7 6-10 2-4-5-8-8-12-9-7 3-14 5-21 5-26 0-46-18-46-41S34 6 60 6Z"
        fill="#ffffff"
        stroke="#2f2a4a"
        strokeWidth={4.4}
      />
      {/* 头发后层 */}
      <path
        d="M26 46c0-19 15-32 34-32s34 13 34 32c0 8-2 16-5 23-2 5-9 4-9-2 0-8-3-13-6-16-3 5-9 8-14 8s-11-3-14-8c-3 3-6 8-6 16 0 6-7 7-9 2-3-7-5-15-5-23Z"
        fill="#ff9fc4"
        stroke="#2f2a4a"
        strokeWidth={4.2}
      />
      {/* 脸 */}
      <path
        d="M34 50c0-14 11-23 26-23s26 9 26 23c0 17-11 31-26 31S34 67 34 50Z"
        fill="#ffe8d8"
        stroke="#2f2a4a"
        strokeWidth={4}
      />
      {/* 刘海 */}
      <path
        d="M33 47c1-15 12-24 27-24s26 9 27 24c-5-4-9-6-13-7 1 4 1 8 0 11-3-6-8-9-14-10 1 3 1 6 0 9-3-6-9-9-16-9-4 0-8 2-11 6Z"
        fill="#ff9fc4"
        stroke="#2f2a4a"
        strokeWidth={4}
      />
      {/* 左眼 */}
      <ellipse cx="47" cy="55" rx="5.6" ry="6.6" fill="#2f2a4a" />
      <circle cx="47" cy="55" r="4" fill="#5aa9f5" />
      <circle cx="48.4" cy="53.2" r="1.7" fill="#ffffff" />
      {/* 右眼 */}
      <ellipse cx="73" cy="55" rx="5.6" ry="6.6" fill="#2f2a4a" />
      <circle cx="73" cy="55" r="4" fill="#5aa9f5" />
      <circle cx="74.4" cy="53.2" r="1.7" fill="#ffffff" />
      {/* 腮红 */}
      <ellipse cx="38" cy="65" rx="4.6" ry="3" fill="#ffb0b8" opacity="0.85" />
      <ellipse cx="82" cy="65" rx="4.6" ry="3" fill="#ffb0b8" opacity="0.85" />
      {/* 嘴 */}
      <path d="M55 68c2 3 8 3 10 0" stroke="#2f2a4a" strokeWidth={3.2} />
      {/* 领口 */}
      <path
        d="M44 92c3 6 9 9 16 9s13-3 16-9"
        stroke="#2f2a4a"
        strokeWidth={4}
        fill="#9fe3d2"
      />
      <path d="M60 101v9" stroke="#2f2a4a" strokeWidth={3.4} />
      {/* 星星贴纸 */}
      <path
        d="M101 22q1.6 8 9 9.4-7.4 1.4-9 9.4-1.6-8-9-9.4 7.4-1.4 9-9.4Z"
        fill="#ffd24f"
        stroke="#2f2a4a"
        strokeWidth={3}
      />
      <path
        d="M17 74q1.4 6.4 7.4 7.6-6 1.2-7.4 7.6-1.4-6.4-7.4-7.6 6-1.2 7.4-7.6Z"
        fill="#9fd8ff"
        stroke="#2f2a4a"
        strokeWidth={2.8}
      />
    </svg>
  );
}

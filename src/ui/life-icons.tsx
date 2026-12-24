// 3.0 四个一级栏目图标：沿用现有手绘贴纸风（32×32、深靛圆头描边、奶油纸面 + 淡紫/珊瑚/金黄点缀）。
import { TodayIcon } from './scrapbook-icons';

export { TodayIcon };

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

/** 灵感：一本摊开的灵感手帐 + 金黄小星光。 */
export function InspireIcon() {
  return (
    <svg {...base}>
      <path d="M3.2 8.2 Q9.8 6.8 16 11 Q22.2 6.8 28.8 8.2 V25.6 Q22.2 24.2 16 27.8 Q9.8 24.2 3.2 25.6Z" fill="#fffaf0" />
      <path d="M16 11 V27.8" strokeWidth={1.9} />
      <path d="M7 12.8 Q10.4 12.2 13.2 13.8 M7 17 Q10.4 16.4 12.6 17.8" strokeWidth={1.6} />
      <path d="M20.2 5.6 Q21 8.8 24.2 9.6 Q21 10.4 20.2 13.6 Q19.4 10.4 16.2 9.6 Q19.4 8.8 20.2 5.6Z" fill="#ffd561" strokeWidth={1.5} />
      <path d="M7.6 20.8 Q9.4 20.4 10.8 21.2" strokeWidth={1.5} />
    </svg>
  );
}

/** 生活：一朵奶油小花，配一片淡紫叶子。 */
export function LifeIcon() {
  return (
    <svg {...base}>
      <path d="M21.6 22.6 Q25.4 18.6 29 19.4 Q27.6 24.8 21.6 22.6Z" fill="#a4a0f6" strokeWidth={1.9} />
      <path d="M22.8 22.2 L26.8 20.4" strokeWidth={1.5} />
      <circle cx="13.2" cy="12.4" r="5.2" fill="#ff947d" strokeWidth={2} />
      <circle cx="21.2" cy="16.8" r="5.2" fill="#fffaf0" strokeWidth={2} />
      <circle cx="15.2" cy="21.4" r="5.2" fill="#ffd561" strokeWidth={2} />
      <circle cx="8.6" cy="18.2" r="4.8" fill="#a4a0f6" strokeWidth={2} />
      <circle cx="14.2" cy="16.4" r="3.1" fill="#fffaf0" strokeWidth={1.9} />
    </svg>
  );
}

/** 我的：奶油小圆脸 + 淡紫上衣。 */
export function MeIcon() {
  return (
    <svg {...base}>
      <path d="M5.2 26.4 Q6.4 19.4 16 19.4 Q25.6 19.4 26.8 26.4Z" fill="#a4a0f6" />
      <circle cx="16" cy="11.4" r="6.8" fill="#fffaf0" />
      <path d="M9.4 10.4 Q10.4 4.8 16 4.8 Q21.6 4.8 22.6 10.4 Q19.4 8 16 8 Q12.6 8 9.4 10.4Z" fill="#ffd0b5" strokeWidth={2} />
      <circle cx="13.4" cy="12.2" r="0.9" fill="#393359" stroke="none" />
      <circle cx="18.6" cy="12.2" r="0.9" fill="#393359" stroke="none" />
      <path d="M14.4 15 Q16 16.4 17.6 15" strokeWidth={1.6} />
      <path d="M22.4 7.4 Q24.4 5.2 26.4 6.2" stroke="#ff947d" strokeWidth={2} />
    </svg>
  );
}
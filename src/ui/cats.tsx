// 界面里的猫：五只实拍猫（Pexels 免费素材，已抠透明底）负责头像与表情，爪印和页签图标仍是内联 SVG。
import { useId } from 'react';
import './cats.css';

export type CatTone = 'orange' | 'ink' | 'cream' | 'calico' | 'gray';
export type CatMood = 'open' | 'happy' | 'sleepy' | 'calm';

const BASE = import.meta.env.BASE_URL;

/** 五只猫的实拍头像（相对 BASE_URL，256×256，透明底 WebP）。半身大图只有陪伴猫用，见 catClips.ts。 */
export const CAT_PHOTO: Record<CatTone, string> = {
  orange: `${BASE}cat/real/face-orange.webp`,
  ink: `${BASE}cat/real/face-ink.webp`,
  cream: `${BASE}cat/real/face-cream.webp`,
  calico: `${BASE}cat/real/face-calico.webp`,
  gray: `${BASE}cat/real/face-gray.webp`,
};

// 爪印颜色：跟着每只猫的毛色走。
const PAW_COLOR: Record<CatTone, string> = {
  orange: '#f8b573',
  ink: '#4a4e5c',
  cream: '#e8d7bb',
  calico: '#f2a869',
  gray: '#c7cfdb',
};

/** 每只猫的嗓音：数值是猫叫的播放倍速，墨墨低一点，小花脆一点。 */
export const CAT_VOICE: Record<CatTone, number> = {
  orange: 1,
  ink: 0.82,
  cream: 0.92,
  calico: 1.18,
  gray: 0.96,
};

/** 五只猫的档案：名字、差事，还有一句它们自己的话。 */
export const CAT_ROSTER: { tone: CatTone; name: string; role: string; line: string; mood: CatMood }[] = [
  { tone: 'orange', name: '橘子', role: '打卡管家', line: '你每做完一件，我就替你叫一声好。', mood: 'open' },
  { tone: 'ink', name: '墨墨', role: '守夜猫', line: '夜里和复盘的时候，我在旁边陪着。', mood: 'calm' },
  { tone: 'cream', name: '年糕', role: '看家猫', line: '空着的地方，我先替你蹲着。', mood: 'sleepy' },
  { tone: 'calico', name: '小花', role: '报喜猫', line: '好日子和好事情，我最积极。', mood: 'happy' },
  { tone: 'gray', name: '灰灰', role: '陪坐猫', line: '状态不好的时候，我不催你。', mood: 'open' },
];

/** 猫脸：实拍头像，眨眼、歪头、呼吸这些“小动作”交给 CSS 微动效。 */
export function CatFace({
  tone = 'orange',
  mood = 'open',
  size = 40,
  className = '',
  title,
}: {
  tone?: CatTone;
  mood?: CatMood;
  size?: number;
  className?: string;
  title?: string;
}) {
  return (
    <img
      className={`cat-face${className ? ` ${className}` : ''}`}
      src={CAT_PHOTO[tone]}
      width={size}
      height={size}
      data-tone={tone}
      data-mood={mood}
      alt={title ?? ''}
      aria-hidden={title ? undefined : true}
      draggable={false}
      decoding="async"
    />
  );
}

export function PawPrint({ size = 16, className = '', tone = 'orange' }: { size?: number; className?: string; tone?: CatTone }) {
  return (
    <svg
      className={`cat-paw ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ color: PAW_COLOR[tone] }}
    >
      <ellipse cx="12" cy="15.6" rx="5.6" ry="5" fill="currentColor" />
      <ellipse cx="5.4" cy="9.4" rx="2.5" ry="3" fill="currentColor" />
      <ellipse cx="10" cy="6.6" rx="2.4" ry="3.1" fill="currentColor" />
      <ellipse cx="14.4" cy="6.6" rx="2.4" ry="3.1" fill="currentColor" />
      <ellipse cx="18.8" cy="9.6" rx="2.4" ry="2.9" fill="currentColor" />
    </svg>
  );
}

/** 猫碗：水位就是必做完成度，碗后头有只猫在看着；低电量日它陪你打盹。 */
export function CatBowl({ pct, done, total, mood }: { pct: number; done: number; total: number; mood?: CatMood }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const bottom = 106;
  const top = 57;
  const height = (bottom - top) * (clamped / 100);
  const surface = bottom - height;
  const uid = `cat-bowl-${useId().replace(/:/g, '')}`;
  const faceMood: CatMood = mood ?? (clamped >= 100 ? 'happy' : 'open');

  return (
    <div className="ring-wrap cat-bowl-wrap">
      <CatFace tone="orange" mood={faceMood} size={54} className="cat-bowl-peek" />
      <svg className="cat-bowl" viewBox="0 0 132 120" role="img" aria-label={`必做完成 ${clamped}%，${done}/${total} 件，猫碗水位`}>
        <defs>
          <clipPath id={uid}>
            <path d="M25 57 L107 57 L100 98 A9 9 0 0 1 92 106 H40 A9 9 0 0 1 32 98 Z" />
          </clipPath>
          <linearGradient id={`${uid}-water`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#1b6a86" />
            <stop offset="55%" stopColor="#3ac0dd" />
            <stop offset="100%" stopColor="#9c9cff" />
          </linearGradient>
        </defs>

        {/* 碗身 */}
        <path d="M18 52 L114 52 L106 100 A12 12 0 0 1 94 110 H38 A12 12 0 0 1 26 100 Z" fill="rgba(255,255,255,0.14)" />
        <g clipPath={`url(#${uid})`}>
          <rect x="25" y="57" width="82" height="49" fill="rgba(99,215,245,0.12)" />
          <rect
            x="25"
            y={surface}
            width="82"
            height={height}
            fill={`url(#${uid}-water)`}
            className="cat-bowl-water"
          />
          {clamped > 2 && clamped < 99 && (
            <path
              className="cat-bowl-wave"
              d={`M25 ${surface} q6.8 -3 13.6 0 q6.8 3 13.6 0 q6.8 -3 13.6 0 q6.8 3 13.6 0 q6.8 -3 13.6 0 q6.8 3 13.6 0`}
            />
          )}
        </g>
        <path d="M18 52 L114 52 L106 100 A12 12 0 0 1 94 110 H38 A12 12 0 0 1 26 100 Z" fill="none" stroke="rgba(255,255,255,0.78)" strokeWidth="2.2" />
        <path d="M20 54 h92" stroke="rgba(255,255,255,0.5)" strokeWidth="1.2" />
        <g opacity="0.55">
          <ellipse cx="48" cy="88" rx="4.4" ry="3.8" fill="currentColor" />
          <ellipse cx="43.4" cy="83.4" rx="2" ry="2.4" fill="currentColor" />
          <ellipse cx="47" cy="81.6" rx="1.9" ry="2.5" fill="currentColor" />
          <ellipse cx="50.8" cy="81.8" rx="1.9" ry="2.4" fill="currentColor" />
          <ellipse cx="54" cy="83.8" rx="1.9" ry="2.3" fill="currentColor" />
        </g>
        <g opacity="0.35">
          <ellipse cx="84" cy="90" rx="3.6" ry="3.1" fill="currentColor" />
          <ellipse cx="80.4" cy="86.4" rx="1.6" ry="2" fill="currentColor" />
          <ellipse cx="83.4" cy="85" rx="1.6" ry="2" fill="currentColor" />
          <ellipse cx="86.4" cy="85.2" rx="1.6" ry="2" fill="currentColor" />
          <ellipse cx="89" cy="86.8" rx="1.6" ry="1.9" fill="currentColor" />
        </g>
      </svg>
    </div>
  );
}

export function CatDivider({ className = '' }: { className?: string }) {
  return (
    <div className={`cat-divider ${className}`} aria-hidden="true">
      <span />
      <PawPrint size={13} />
      <span />
    </div>
  );
}

/** 底部页签图标：五个都带猫。 */
const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export const TAB_CAT_ICONS = {
  today: (
    <svg className="tab-ico" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      <path d="M6.6 9.4 6 4.6l4.2 2.6" />
      <path d="M17.4 9.4 18 4.6l-4.2 2.6" />
      <path d="M12 6.6c3.7 0 6.3 2.1 6.3 5.4S15.7 18.6 12 18.6 5.7 15.3 5.7 12 8.3 6.6 12 6.6Z" />
      <path d="M9.6 11.6h.01M14.4 11.6h.01" />
      <path d="M12 13.6v.9" />
    </svg>
  ),
  plan: (
    <svg className="tab-ico" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      <path d="M5.4 6.4h13.2v12.4H5.4z" />
      <path d="M7.6 6.4 7 3.6l3 1.9" />
      <path d="M16.4 6.4 17 3.6l-3 1.9" />
      <path d="M9 11.4h6M9 14.6h4" />
    </svg>
  ),
  note: (
    <svg className="tab-ico" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      <path d="M5.4 5.4h10.2l3 3v10.2H5.4z" />
      <path d="M15.2 5.4v3h3" />
      <path d="M8.6 12.4h6.2M8.6 15.4h4" />
      <path d="M17.8 9.6c1.5 0 2.6.9 2.6 2.2 0 1.1-.8 1.9-1.9 2" opacity="0.6" />
    </svg>
  ),
  review: (
    <svg className="tab-ico" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      <path d="M4.2 19.2V5.2M4.2 19.2H20" />
      <path d="M7.6 16.2v-4.4M11.6 16.2V8.6M15.6 16.2v-6" />
      <path d="M18.6 12.4c1.9 0 2.4-2.2 1-3.4" />
    </svg>
  ),
  more: (
    <svg className="tab-ico" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
      <path d="M6.8 9 6.3 5l3.2 2" />
      <path d="M17.2 9 17.7 5l-3.2 2" />
      <path d="M12 6.6c2.8 0 4.4 1.6 4.4 3.6" opacity="0.5" />
      <path d="M7.4 13h.01M12 13h.01M16.6 13h.01M7.4 17h.01M12 17h.01M16.6 17h.01" />
    </svg>
  ),
};

export type TabIconKind = keyof typeof TAB_CAT_ICONS;
// 界面里的猫：五种花色、几种表情，全是内联 SVG，不加载图片也能随主题变色。
import { useId, type ReactNode } from 'react';
import './cats.css';

export type CatTone = 'orange' | 'ink' | 'cream' | 'calico' | 'gray';
export type CatMood = 'open' | 'happy' | 'sleepy' | 'calm';

// 治愈系配色：奶油底色 + 暖棕描边 + 腮红，五只猫各有花色。
const FUR: Record<CatTone, { body: string; ear: string; stripe: string; eye: string; line: string; blush: string }> = {
  orange: { body: '#f8b573', ear: '#f19b58', stripe: '#e28a45', eye: '#4b3626', line: '#8c5f3c', blush: '#f79a9a' },
  ink: { body: '#4a4e5c', ear: '#3a3e4a', stripe: '#5d6373', eye: '#f5c15a', line: '#2a2d37', blush: '#e98d9a' },
  cream: { body: '#fbf2e2', ear: '#f3e2c8', stripe: '#e8d7bb', eye: '#4b3626', line: '#ad8a63', blush: '#f7a3a3' },
  calico: { body: '#fdf7ee', ear: '#f2a869', stripe: '#6b5442', eye: '#4b3626', line: '#8c6a4e', blush: '#f7a3a3' },
  gray: { body: '#c7cfdb', ear: '#b0bac9', stripe: '#9daab9', eye: '#4b3626', line: '#74839a', blush: '#f0a2a9' },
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

/** 每只猫的一件小装扮：像治愈系小镇里上班的猫，各有各的行头。 */
function outfit(tone: CatTone, line: string): ReactNode {
  if (tone === 'orange') {
    // 项圈 + 小铃铛
    return (
      <>
        <path d="M17.4 48.4 Q32 56.4 46.6 48.4" fill="none" stroke="#d9605c" strokeWidth="3" strokeLinecap="round" />
        <circle cx="32" cy="53.4" r="3" fill="#f6c453" stroke={line} strokeWidth="1.3" />
        <path d="M30.5 53.8 h3" stroke={line} strokeWidth="0.9" strokeLinecap="round" />
      </>
    );
  }
  if (tone === 'ink') {
    // 睡帽 + 小绒球
    return (
      <>
        <path d="M27.6 19 Q29.6 9.6 37.4 5.2 Q39.4 10.4 36.4 19 Z" fill="#6a78ad" stroke={line} strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="26" y="16.4" width="12" height="4.4" rx="2.2" fill="#8f9dd0" stroke={line} strokeWidth="1.4" />
        <circle cx="38.6" cy="4.6" r="2.3" fill="#fdf3dd" stroke={line} strokeWidth="1.3" />
      </>
    );
  }
  if (tone === 'cream') {
    // 小围巾
    return (
      <>
        <path d="M16.6 47.4 Q32 59 47.4 47.4" fill="none" stroke={line} strokeWidth="5.8" strokeLinecap="round" />
        <path d="M16.6 47.4 Q32 59 47.4 47.4" fill="none" stroke="#f5c97f" strokeWidth="3.6" strokeLinecap="round" />
        <path d="M41.6 53.4 l5 3.2 -1.6 3.8 -4.8 -2.6 Z" fill="#f5c97f" stroke={line} strokeWidth="1.2" strokeLinejoin="round" />
      </>
    );
  }
  if (tone === 'calico') {
    // 耳朵上的蝴蝶结
    return (
      <>
        <path d="M43 14 C38.6 9.6 35.4 11.6 36.2 14.6 C36.9 17 40.4 16.4 43 14 Z" fill="#f28c8c" stroke={line} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M43 14 C47.4 9.6 50.6 11.6 49.8 14.6 C49.1 17 45.6 16.4 43 14 Z" fill="#f28c8c" stroke={line} strokeWidth="1.3" strokeLinejoin="round" />
        <circle cx="43" cy="14.1" r="1.8" fill="#e26a6a" stroke={line} strokeWidth="1.1" />
      </>
    );
  }
  // 灰灰：圆框眼镜
  return (
    <g fill="none" stroke="#6d6250" strokeWidth="1.5">
      <circle cx="23.4" cy="35.4" r="6.4" />
      <circle cx="40.6" cy="35.4" r="6.4" />
      <path d="M29.8 34.4 q2.2 -1.6 4.4 0" strokeLinecap="round" />
      <path d="M17 34.8 l-4 -1.2" strokeLinecap="round" />
      <path d="M47 34.8 l4 -1.2" strokeLinecap="round" />
    </g>
  );
}

function eyes(mood: CatMood, color: string, y: number): ReactNode {
  const left = 23.4;
  const right = 40.6;
  if (mood === 'happy') {
    return (
      <>
        <path d={`M${left - 4.6} ${y + 1.4} q4.6 -6 9.2 0`} stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d={`M${right - 4.6} ${y + 1.4} q4.6 -6 9.2 0`} stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </>
    );
  }
  if (mood === 'sleepy') {
    return (
      <>
        <path d={`M${left - 4.6} ${y - 0.4} q4.6 4.8 9.2 0`} stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d={`M${right - 4.6} ${y - 0.4} q4.6 4.8 9.2 0`} stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </>
    );
  }
  if (mood === 'calm') {
    return (
      <>
        <path d={`M${left - 4.2} ${y} h8.4`} stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d={`M${right - 4.2} ${y} h8.4`} stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </>
    );
  }
  return (
    <>
      <ellipse cx={left} cy={y} rx="3.5" ry="4.2" fill={color} />
      <ellipse cx={right} cy={y} rx="3.5" ry="4.2" fill={color} />
      <circle cx={left + 1.15} cy={y - 1.5} r="1.2" fill="#fff" />
      <circle cx={right + 1.15} cy={y - 1.5} r="1.2" fill="#fff" />
      <circle cx={left - 1.1} cy={y + 1.5} r="0.6" fill="#fff" opacity="0.65" />
      <circle cx={right - 1.1} cy={y + 1.5} r="0.6" fill="#fff" opacity="0.65" />
    </>
  );
}

export function CatFace({
  tone = 'orange',
  mood = 'open',
  size = 40,
  className = '',
  title,
  outfit: dressed = false,
}: {
  tone?: CatTone;
  mood?: CatMood;
  size?: number;
  className?: string;
  title?: string;
  /** 戴上这只猫的小装扮（领结、睡帽、围巾之类），小图标里默认不戴。 */
  outfit?: boolean;
}) {
  const c = FUR[tone];
  return (
    <svg
      className={`cat-face ${className}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? 'img' : 'presentation'}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {/* 耳朵：圆润三角 + 暖棕描边 + 粉色耳窝 */}
      <path d="M17 27.6 C12.8 20 12.6 12 14.8 8.8 C19 9.6 25.2 13.6 29.8 17.6 Z" fill={c.ear} stroke={c.line} strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M47 27.6 C51.2 20 51.4 12 49.2 8.8 C45 9.6 38.8 13.6 34.2 17.6 Z" fill={c.ear} stroke={c.line} strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M18 21.6 C16 17.6 16 14.4 16.8 12.4 C19.2 13.2 22 15.6 24.4 17.8 Z" fill="#f6b6ae" opacity="0.75" />
      <path d="M46 21.6 C48 17.6 48 14.4 47.2 12.4 C44.8 13.2 42 15.6 39.6 17.8 Z" fill="#f6b6ae" opacity="0.75" />

      {/* 圆脸 */}
      <ellipse cx="32" cy="36.2" rx="20" ry="17.2" fill={c.body} stroke={c.line} strokeWidth="1.7" />

      {tone === 'calico' && (
        <>
          <path d="M12.6 33 q6 -9.4 13.4 -4.2 q-6 7.4 -13.4 4.2 Z" fill="#f2a869" />
          <path d="M46.2 30.4 q7.4 3 5.4 11.6 q-8.4 0 -9.6 -7.4 Z" fill="#6b5442" opacity="0.78" />
        </>
      )}
      {tone !== 'cream' && tone !== 'calico' && (
        <>
          <path d="M27 21.6 q2 4 1 6.5" stroke={c.stripe} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M33 20.6 q1.4 4.4 0.2 7" stroke={c.stripe} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M39 21.7 q-1.6 4 -1.2 6.4" stroke={c.stripe} strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      )}

      {/* 腮红 */}
      <ellipse cx="17.6" cy="41.4" rx="4.6" ry="2.8" fill={c.blush} opacity="0.55" />
      <ellipse cx="46.4" cy="41.4" rx="4.6" ry="2.8" fill={c.blush} opacity="0.55" />

      <g className="cat-eyes">{eyes(mood, c.eye, 35.4)}</g>

      {/* 粉鼻头 + 小嘴 */}
      <path d="M32 42.8 l-2.9 -2.6 h5.8 z" fill="#ef9b9b" stroke={c.line} strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M32 43.4 q-3.3 4.4 -6.4 2.4" stroke={c.eye} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.8" />
      <path d="M32 43.4 q3.3 4.4 6.4 2.4" stroke={c.eye} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.8" />

      {/* 胡须 */}
      <g stroke={c.line} strokeWidth="1.3" strokeLinecap="round" opacity="0.6">
        <path d="M11.6 34.4 h-6.4" />
        <path d="M12.2 39 l-6.2 1.6" />
        <path d="M13 43.4 l-5.6 3" />
        <path d="M52.4 34.4 h6.4" />
        <path d="M51.8 39 l6.2 1.6" />
        <path d="M51 43.4 l5.6 3" />
      </g>

      {dressed && outfit(tone, c.line)}
    </svg>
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
      style={{ color: FUR[tone].body }}
    >
      <ellipse cx="12" cy="15.6" rx="5.6" ry="5" fill="currentColor" />
      <ellipse cx="5.4" cy="9.4" rx="2.5" ry="3" fill="currentColor" />
      <ellipse cx="10" cy="6.6" rx="2.4" ry="3.1" fill="currentColor" />
      <ellipse cx="14.4" cy="6.6" rx="2.4" ry="3.1" fill="currentColor" />
      <ellipse cx="18.8" cy="9.6" rx="2.4" ry="2.9" fill="currentColor" />
    </svg>
  );
}

/** 猫碗：水位就是必做完成度，碗后头有只猫在看着；全做完它会笑，低电量日它陪你打盹。 */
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

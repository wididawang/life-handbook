// 界面里的猫：五种花色、几种表情，全是内联 SVG，不加载图片也能随主题变色。
import { useId, type ReactNode } from 'react';
import './cats.css';

export type CatTone = 'orange' | 'ink' | 'cream' | 'calico' | 'gray';
export type CatMood = 'open' | 'happy' | 'sleepy' | 'calm';

const FUR: Record<CatTone, { body: string; ear: string; stripe: string; eye: string }> = {
  orange: { body: '#f2a05a', ear: '#e08a45', stripe: '#d97a34', eye: '#2b2f39' },
  ink: { body: '#3b3f4a', ear: '#2a2d36', stripe: '#4b505c', eye: '#f0b64c' },
  cream: { body: '#f7efe1', ear: '#e9dcc6', stripe: '#ddd0b8', eye: '#2b2f39' },
  calico: { body: '#f8f2e9', ear: '#eaa96a', stripe: '#5c4a3c', eye: '#2b2f39' },
  gray: { body: '#b8c0cc', ear: '#a3acba', stripe: '#94a0b0', eye: '#2b2f39' },
};

function eyes(mood: CatMood, color: string, y: number): ReactNode {
  const left = 24;
  const right = 40;
  if (mood === 'happy') {
    return (
      <>
        <path d={`M${left - 4} ${y + 1} q4 -5.5 8 0`} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d={`M${right - 4} ${y + 1} q4 -5.5 8 0`} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </>
    );
  }
  if (mood === 'sleepy') {
    return (
      <>
        <path d={`M${left - 4} ${y - 1} q4 4.5 8 0`} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d={`M${right - 4} ${y - 1} q4 4.5 8 0`} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </>
    );
  }
  if (mood === 'calm') {
    return (
      <>
        <path d={`M${left - 4} ${y} h8`} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d={`M${right - 4} ${y} h8`} stroke={color} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </>
    );
  }
  return (
    <>
      <ellipse cx={left} cy={y} rx="3.1" ry="3.6" fill={color} />
      <ellipse cx={right} cy={y} rx="3.1" ry="3.6" fill={color} />
      <circle cx={left + 1} cy={y - 1.2} r="0.9" fill="#fff" />
      <circle cx={right + 1} cy={y - 1.2} r="0.9" fill="#fff" />
    </>
  );
}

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
      <path d="M15 27 L13.5 8.5 L30 17.5 Z" fill={c.ear} />
      <path d="M49 27 L50.5 8.5 L34 17.5 Z" fill={c.ear} />
      <path d="M17.6 24 L16.8 13.6 L26.4 19 Z" fill="rgba(255,255,255,0.55)" />
      <path d="M46.4 24 L47.2 13.6 L37.6 19 Z" fill="rgba(255,255,255,0.55)" />
      <ellipse cx="32" cy="36" rx="19.5" ry="16.5" fill={c.body} />
      {tone === 'calico' && (
        <>
          <path d="M13 32 q6 -9 13 -4 q-6 7 -13 4 Z" fill="#eaa96a" />
          <path d="M46 30 q7 3 5 11 q-8 0 -9 -7 Z" fill="#5c4a3c" opacity="0.75" />
        </>
      )}
      {tone !== 'cream' && tone !== 'calico' && (
        <>
          <path d="M27 21.5 q2 4 1 6.5" stroke={c.stripe} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M33 20.5 q1.4 4.4 0.2 7" stroke={c.stripe} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M39 21.6 q-1.6 4 -1.2 6.4" stroke={c.stripe} strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      )}
      <g className="cat-eyes">{eyes(mood, c.eye, 35)}</g>
      <path d="M32 43.5 l-3 -3 h6 z" fill="#e88f8f" />
      <path d="M32 43.8 q-3.4 4.2 -6.6 2.4" stroke={c.eye} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.75" />
      <path d="M32 43.8 q3.4 4.2 6.6 2.4" stroke={c.eye} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.75" />
      <g stroke={c.ear} strokeWidth="1.4" strokeLinecap="round" opacity="0.85">
        <path d="M12 33 h-6" />
        <path d="M12.6 38 l-6 1.6" />
        <path d="M13.4 42.6 l-5.4 3" />
        <path d="M52 33 h6" />
        <path d="M51.4 38 l6 1.6" />
        <path d="M50.6 42.6 l5.4 3" />
      </g>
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

/** 猫碗：水位就是必做完成度，碗后头有只猫在看着。 */
export function CatBowl({ pct, done, total }: { pct: number; done: number; total: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const bottom = 106;
  const top = 57;
  const height = (bottom - top) * (clamped / 100);
  const surface = bottom - height;
  const uid = `cat-bowl-${useId().replace(/:/g, '')}`;

  return (
    <div className="ring-wrap cat-bowl-wrap">
      <CatFace tone="orange" mood="open" size={54} className="cat-bowl-peek" />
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

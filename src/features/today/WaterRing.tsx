import { useId } from 'react';

interface Props {
  pct: number;
  done: number;
  total: number;
}

/** 画布尺寸与圆半径；CSS 只负责整体缩放，几何都从这里算。 */
const SIZE = 132;
const CENTER = SIZE / 2;
const R = 52;
const INNER = R - 5;

/** 透明玻璃管水位环：水位=必做完成度，水面带缓慢起伏。 */
export function WaterRing({ pct, done, total }: Props) {
  const uid = useId().replace(/:/g, '');
  const clamped = Math.max(0, Math.min(100, pct));
  const waterHeight = INNER * 2 * (clamped / 100);
  const waterTop = CENTER + INNER - waterHeight;

  return (
    <div className="ring-wrap">
      <svg
        className="water-ring"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`必做完成 ${clamped}%`}
      >
        <defs>
          <clipPath id={`clip-${uid}`}>
            <circle cx={CENTER} cy={CENTER} r={INNER} />
          </clipPath>
          <linearGradient id={`water-${uid}`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#16452f" />
            <stop offset="50%" stopColor="#3c8a62" />
            <stop offset="100%" stopColor="#9ad6b4" />
          </linearGradient>
          <radialGradient id={`glass-${uid}`} cx="35%" cy="22%" r="75%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.9)" />
            <stop offset="60%" stopColor="rgba(255,255,255,0.45)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.12)" />
          </radialGradient>
        </defs>

        <circle cx={CENTER} cy={CENTER} r={R} className="ring-glass" />
        <circle cx={CENTER} cy={CENTER} r={R - 2} className="ring-track" />

        <g clipPath={`url(#clip-${uid})`}>
          <rect
            x={CENTER - INNER}
            y={CENTER - INNER}
            width={INNER * 2}
            height={INNER * 2}
            className="ring-base"
          />
          <rect
            x={CENTER - INNER}
            y={waterTop}
            width={INNER * 2}
            height={waterHeight}
            fill={`url(#water-${uid})`}
            className="ring-water"
          />
          {clamped > 0 && clamped < 100 && (
            <path
              className="ring-wave"
              d={`M ${CENTER - INNER} ${waterTop} q 10 -3 20 0 q 10 3 20 0 q 10 -3 20 0 q 10 3 20 0 q 10 -3 20 0 q 10 3 20 0`}
            />
          )}
          <rect
            x={CENTER - INNER}
            y={waterTop}
            width={INNER * 2}
            height={waterHeight}
            fill="rgba(255,255,255,0.08)"
          />
        </g>

        <circle cx={CENTER} cy={CENTER} r={INNER} fill={`url(#glass-${uid})`} className="ring-shine" />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={R}
          fill="none"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth={1.5}
        />
      </svg>

      <div className="ring-center">
        <strong>{clamped}%</strong>
        <span>
          必做 {done}/{total}
        </span>
      </div>
    </div>
  );
}

export default WaterRing;

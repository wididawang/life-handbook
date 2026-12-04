import { useId } from 'react';

interface Props {
  pct: number;
  done: number;
  total: number;
}

/** 透明玻璃管水位环：水位=必做完成度，水面带缓慢起伏。 */
export function WaterRing({ pct, done, total }: Props) {
  const uid = useId().replace(/:/g, '');
  const size = 132;
  const center = size / 2;
  const radius = 52;
  const inner = radius - 5;
  const clamped = Math.max(0, Math.min(100, pct));
  const waterHeight = (inner * 2) * (clamped / 100);
  const waterTop = center + inner - waterHeight;

  return (
    <div className="ring-wrap">
      <svg className="water-ring" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`必做完成 ${clamped}%`}>
        <defs>
          <clipPath id={`clip-${uid}`}>
            <circle cx={center} cy={center} r={inner} />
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

        <circle cx={center} cy={center} r={radius} className="ring-glass" />
        <circle cx={center} cy={center} r={radius - 2} className="ring-track" />

        <g clipPath={`url(#clip-${uid})`}>
          <rect
            x={center - inner}
            y={center - inner}
            width={inner * 2}
            height={inner * 2}
            className="ring-base"
          />
          <rect
            x={center - inner}
            y={waterTop}
            width={inner * 2}
            height={Math.max(waterHeight, 0)}
            fill={`url(#water-${uid})`}
            className="ring-water"
          />
          {clamped > 0 && clamped < 100 && (
            <path
              className="ring-wave"
              d={`M ${center - inner} ${waterTop} q 10 -3 20 0 q 10 3 20 0 q 10 -3 20 0 q 10 3 20 0 q 10 -3 20 0 q 10 3 20 0`}
            />
          )}
          <rect x={center - inner} y={waterTop} width={inner * 2} height={Math.max(waterHeight, 0)} fill="rgba(255,255,255,0.08)" />
        </g>

        <circle cx={center} cy={center} r={inner} fill={`url(#glass-${uid})`} className="ring-shine" />
        <circle cx={center} cy={center} r={radius} fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth={1.5} />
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

import type { WeatherIconKey } from '../../core/weather/types';

interface WeatherIconProps {
  icon: WeatherIconKey;
  className?: string;
}

/** 本地 SVG 天气图标：不请求远程图片，颜色跟随 currentColor / 主题变量。 */
export function WeatherIcon({ icon, className }: WeatherIconProps) {
  const cls = `weather-icon${className ? ` ${className}` : ''}`;
  const common = {
    viewBox: '0 0 48 48',
    className: cls,
    'aria-hidden': true,
    focusable: false,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  const cloud = 'M14 31h20a8 8 0 0 0 0-16 12 12 0 0 0-22 4 6 6 0 0 0 2 12Z';

  if (icon === 'clear') {
    return (
      <svg {...common}>
        <circle cx="24" cy="24" r="8.5" />
        <path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.6 10.6l3.5 3.5M33.9 33.9l3.5 3.5M37.4 10.6l-3.5 3.5M14.1 33.9l-3.5 3.5" />
      </svg>
    );
  }
  if (icon === 'partly-cloudy') {
    return (
      <svg {...common}>
        <circle cx="18" cy="17" r="6.5" />
        <path d="M18 5v3.5M5 17h3.5M8.8 7.8l2.5 2.5M27.2 7.8l-2.5 2.5" />
        <path d="M17 35h19a7 7 0 0 0 0-14 10.5 10.5 0 0 0-19.5 3.5A5.5 5.5 0 0 0 17 35Z" />
      </svg>
    );
  }
  if (icon === 'cloudy') {
    return (
      <svg {...common}>
        <path d={cloud} />
      </svg>
    );
  }
  if (icon === 'fog') {
    return (
      <svg {...common}>
        <path d="M13 26h22a7 7 0 0 0 0-14 10 10 0 0 0-19 3.5A5.5 5.5 0 0 0 13 26Z" />
        <path d="M9 32h30M12 38h24" />
      </svg>
    );
  }
  if (icon === 'drizzle' || icon === 'rain' || icon === 'freezing-rain' || icon === 'showers') {
    const drops =
      icon === 'drizzle'
        ? ['M17 35v3', 'M25 35v3', 'M33 35v3']
        : icon === 'showers'
          ? ['M15 34l-3 7', 'M23 34l-3 7', 'M31 34l-3 7', 'M39 34l-3 7']
          : ['M16 34l-3 7', 'M25 34l-3 7', 'M34 34l-3 7'];
    return (
      <svg {...common}>
        <path d={cloud} />
        {icon === 'freezing-rain' && <circle cx="18" cy="38" r="1.6" fill="currentColor" stroke="none" />}
        {drops.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </svg>
    );
  }
  if (icon === 'snow') {
    return (
      <svg {...common}>
        <path d={cloud} />
        <path d="M17 36v6M14 39h6M15 37l4 4M19 37l-4 4M31 36v6M28 39h6M29 37l4 4M33 37l-4 4" />
      </svg>
    );
  }
  if (icon === 'thunderstorm') {
    return (
      <svg {...common}>
        <path d={cloud} />
        <path d="M26 29l-5 9h6l-3 7 9-11h-6l4-5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d={cloud} />
      <path d="M21 36a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z" />
    </svg>
  );
}
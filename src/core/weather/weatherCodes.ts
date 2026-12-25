// WMO 天气代码 → 本地中文描述与本地图标标识（不请求远程图片）。
import type { WeatherIconKey } from './types';

export const WEATHER_CODE_MAP: Readonly<Record<number, { label: string; icon: WeatherIconKey }>> = {
  0: { label: '晴', icon: 'clear' },
  1: { label: '大致晴朗', icon: 'clear' },
  2: { label: '多云', icon: 'partly-cloudy' },
  3: { label: '阴', icon: 'cloudy' },
  45: { label: '雾', icon: 'fog' },
  48: { label: '雾凇', icon: 'fog' },
  51: { label: '小毛毛雨', icon: 'drizzle' },
  53: { label: '毛毛雨', icon: 'drizzle' },
  55: { label: '大毛毛雨', icon: 'drizzle' },
  56: { label: '轻冻毛毛雨', icon: 'freezing-rain' },
  57: { label: '强冻毛毛雨', icon: 'freezing-rain' },
  61: { label: '小雨', icon: 'rain' },
  63: { label: '中雨', icon: 'rain' },
  65: { label: '大雨', icon: 'rain' },
  66: { label: '轻冻雨', icon: 'freezing-rain' },
  67: { label: '强冻雨', icon: 'freezing-rain' },
  71: { label: '小雪', icon: 'snow' },
  73: { label: '中雪', icon: 'snow' },
  75: { label: '大雪', icon: 'snow' },
  77: { label: '雪粒', icon: 'snow' },
  80: { label: '小阵雨', icon: 'showers' },
  81: { label: '阵雨', icon: 'showers' },
  82: { label: '强阵雨', icon: 'showers' },
  85: { label: '小阵雪', icon: 'snow' },
  86: { label: '大阵雪', icon: 'snow' },
  95: { label: '雷阵雨', icon: 'thunderstorm' },
  96: { label: '雷阵雨伴冰雹', icon: 'thunderstorm' },
  99: { label: '强雷暴伴冰雹', icon: 'thunderstorm' },
};

const UNKNOWN_WEATHER = { label: '未知天气', icon: 'unknown' as const };

/** 未知/异常天气代码安全降级为「未知天气」，不抛异常。 */
export function weatherCodeInfo(code: number): { label: string; icon: WeatherIconKey } {
  if (!Number.isFinite(code)) return UNKNOWN_WEATHER;
  return WEATHER_CODE_MAP[Math.trunc(code)] ?? UNKNOWN_WEATHER;
}

export function weatherCodeLabel(code: number): string {
  return weatherCodeInfo(code).label;
}
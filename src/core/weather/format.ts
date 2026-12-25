// 天气展示纯函数：视图状态、更新时间、温度/降水与日期文案；不依赖远程资源。
import { weekdayShortOf } from '../v3/calendar';
import type { WeatherPlace, WeatherState } from './types';

export type WeatherUiMode = 'no-city' | 'loading' | 'error' | 'ready';

/** 首页天气展示状态：无城市 / 加载中 / 无缓存失败 / 有数据（含缓存/刷新失败）。 */
export function resolveWeatherUiMode(selectedPlace: WeatherPlace | null, weather: WeatherState): WeatherUiMode {
  if (!selectedPlace) return 'no-city';
  if (weather.place?.cityId !== selectedPlace.cityId) return 'loading';
  if (weather.snapshot) return 'ready';
  if (weather.status === 'error') return 'error';
  return 'loading';
}

export function formatWeatherUpdatedAt(fetchedAt: string): string {
  const date = new Date(fetchedAt);
  if (Number.isNaN(date.getTime())) return '--:--';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** 小时预报显示城市当地时间（API 返回的本地 ISO 字符串），不按设备时区重新解释。 */
export function formatWeatherHour(time: string): string {
  return time.length >= 16 ? time.slice(11, 16) : time;
}

/** 每日预报显示天气城市当地日期（YYYY-MM-DD），不经过 Date 时区换算。 */
export function formatWeatherDayDate(date: string): string {
  return date.length >= 10 ? date.slice(5, 10).replace('-', '/') : date;
}

export function formatWeatherDayLabel(date: string, index: number): string {
  if (index === 0) return '今天';
  if (index === 1) return '明天';
  return weekdayShortOf(date);
}

export function formatTemperatureC(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const rounded = Math.round(value);
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export function formatPrecipProbability(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${Math.round(Math.min(100, Math.max(0, value)))}%`;
}

/** 卡片底部状态：正常更新时间 / 更新中 / 更新失败保留旧数据 / 离线上次更新。 */
export function weatherStatusNote(weather: WeatherState, online: boolean): string {
  if (!weather.snapshot) return '';
  const updated = formatWeatherUpdatedAt(weather.snapshot.fetchedAt);
  if (!online) return `离线 · 上次更新 ${updated}`;
  if (weather.refreshing) return `更新中… · 上次更新 ${updated}`;
  if (weather.error) return `更新失败 · 上次更新 ${updated}`;
  return `更新于 ${updated}`;
}
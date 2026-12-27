// 天气核心类型：地点、当前/小时/每日预报、缓存快照与控制器状态。
// 日期使用 YYYY-MM-DD（天气城市当地日期），时间戳使用 UTC ISO 字符串。
import type { DateKey, Instant } from '../v3/types';

export type WeatherProviderId = 'open-meteo';

export type WeatherIconKey =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'freezing-rain'
  | 'snow'
  | 'showers'
  | 'thunderstorm'
  | 'unknown';

/**
 * 天气地点：内置目录城市（cityId 如 cn-shanghai），或手机定位地点
 * （cityId 如 geo:31.222,121.458，坐标只保留三位小数约百米精度）。
 */
export interface WeatherPlace {
  cityId: string;
  name: string;
  admin1?: string;
  /** ISO 国家代码（CN/JP 等）；定位地点逆地理编码失败时为 'XX'。 */
  countryCode: string;
  latitude: number;
  longitude: number;
  /** IANA 时区标识，例如 Asia/Shanghai / Asia/Tokyo。 */
  timezone: string;
}

export interface WeatherCurrent {
  /** API 返回的当地 ISO 时间（无时区后缀），不要用设备时区重新解释。 */
  time: string;
  temperatureC: number;
  apparentTemperatureC: number;
  weatherCode: number;
  precipitationProbability: number | null;
  relativeHumidity: number | null;
  windSpeedKmh: number | null;
}

export interface WeatherHourlyItem {
  /** API 返回的当地 ISO 时间（无时区后缀）。 */
  time: string;
  temperatureC: number;
  weatherCode: number;
  precipitationProbability: number | null;
}

export interface WeatherDailyItem {
  /** 天气城市当地的 YYYY-MM-DD，使用 API 返回的日期，不按设备时区换算。 */
  date: DateKey;
  weatherCode: number;
  temperatureMaxC: number;
  temperatureMinC: number;
  precipitationProbabilityMax: number | null;
}

export interface WeatherSnapshot {
  schemaVersion: 1;
  provider: WeatherProviderId;
  placeId: string;
  /** 天气数据所用城市的 IANA 时区。 */
  timezone: string;
  /** 最近一次成功获取时间（UTC ISO）。 */
  fetchedAt: Instant;
  current: WeatherCurrent;
  hourly: WeatherHourlyItem[];
  daily: WeatherDailyItem[];
}

export type WeatherErrorCode =
  | 'invalid-input'
  | 'network'
  | 'timeout'
  | 'http'
  | 'invalid-response'
  | 'aborted';

export interface WeatherErrorInfo {
  code: WeatherErrorCode;
  message: string;
  status?: number;
}

export type WeatherStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface WeatherState {
  status: WeatherStatus;
  place: WeatherPlace | null;
  snapshot: WeatherSnapshot | null;
  error: WeatherErrorInfo | null;
  /** 已有缓存时后台刷新中（status 仍为 ready）。 */
  refreshing: boolean;
}

export const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;
export const WEATHER_HOURLY_COUNT = 12;
export const WEATHER_DAILY_COUNT = 7;
export const WEATHER_SCHEMA_VERSION = 1;
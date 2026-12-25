// 天气快照缓存校验与 meta 键定义。
// 天气缓存存放在现有 IndexedDB meta store，不新增 object store、不升级数据库版本，也不进入用户备份。
import { isValidDateKey } from '../time';
import { isValidIanaTimezone } from './cities';
import {
  WEATHER_SCHEMA_VERSION,
  type WeatherCurrent,
  type WeatherDailyItem,
  type WeatherHourlyItem,
  type WeatherPlace,
  type WeatherSnapshot,
} from './types';

export const WEATHER_CACHE_META_KEY = 'weatherCache';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNullOrFiniteNumber(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

function isNullOrPercent(value: unknown): value is number | null {
  return value === null || (isFiniteNumber(value) && value >= 0 && value <= 100);
}

function readCurrent(raw: unknown): WeatherCurrent | null {
  if (!isObject(raw)) return null;
  if (!isNonEmptyString(raw.time)) return null;
  if (!isFiniteNumber(raw.temperatureC) || !isFiniteNumber(raw.apparentTemperatureC) || !isFiniteNumber(raw.weatherCode)) {
    return null;
  }
  if (
    !('precipitationProbability' in raw) ||
    !('relativeHumidity' in raw) ||
    !('windSpeedKmh' in raw)
  ) {
    return null;
  }
  if (!isNullOrPercent(raw.precipitationProbability) || !isNullOrFiniteNumber(raw.relativeHumidity) || !isNullOrFiniteNumber(raw.windSpeedKmh)) {
    return null;
  }
  return {
    time: raw.time,
    temperatureC: raw.temperatureC,
    apparentTemperatureC: raw.apparentTemperatureC,
    weatherCode: raw.weatherCode,
    precipitationProbability: raw.precipitationProbability,
    relativeHumidity: raw.relativeHumidity,
    windSpeedKmh: raw.windSpeedKmh,
  };
}

function readHourly(raw: unknown): WeatherHourlyItem[] | null {
  if (!Array.isArray(raw)) return null;
  const items: WeatherHourlyItem[] = [];
  for (const row of raw) {
    if (!isObject(row)) return null;
    if (!isNonEmptyString(row.time) || !isFiniteNumber(row.temperatureC) || !isFiniteNumber(row.weatherCode)) {
      return null;
    }
    if (!('precipitationProbability' in row) || !isNullOrPercent(row.precipitationProbability)) return null;
    items.push({
      time: row.time,
      temperatureC: row.temperatureC,
      weatherCode: row.weatherCode,
      precipitationProbability: row.precipitationProbability,
    });
  }
  return items;
}

function readDaily(raw: unknown): WeatherDailyItem[] | null {
  if (!Array.isArray(raw)) return null;
  const items: WeatherDailyItem[] = [];
  for (const row of raw) {
    if (!isObject(row)) return null;
    if (
      !isNonEmptyString(row.date) ||
      !isValidDateKey(row.date) ||
      !isFiniteNumber(row.weatherCode) ||
      !isFiniteNumber(row.temperatureMaxC) ||
      !isFiniteNumber(row.temperatureMinC)
    ) {
      return null;
    }
    if (!('precipitationProbabilityMax' in row) || !isNullOrPercent(row.precipitationProbabilityMax)) return null;
    items.push({
      date: row.date,
      weatherCode: row.weatherCode,
      temperatureMaxC: row.temperatureMaxC,
      temperatureMinC: row.temperatureMinC,
      precipitationProbabilityMax: row.precipitationProbabilityMax,
    });
  }
  return items;
}

/** 校验天气快照结构；损坏、旧版本或缺字段返回 null，绝不抛异常。 */
export function parseWeatherSnapshot(raw: unknown): WeatherSnapshot | null {
  if (!isObject(raw)) return null;
  if (raw.schemaVersion !== WEATHER_SCHEMA_VERSION) return null;
  if (raw.provider !== 'open-meteo') return null;
  if (!isNonEmptyString(raw.placeId) || !isNonEmptyString(raw.timezone) || !isValidIanaTimezone(raw.timezone)) {
    return null;
  }
  if (!isNonEmptyString(raw.fetchedAt) || !Number.isFinite(Date.parse(raw.fetchedAt))) return null;
  const current = readCurrent(raw.current);
  if (!current) return null;
  const hourly = readHourly(raw.hourly);
  if (!hourly) return null;
  const daily = readDaily(raw.daily);
  if (!daily) return null;
  return {
    schemaVersion: WEATHER_SCHEMA_VERSION,
    provider: 'open-meteo',
    placeId: raw.placeId,
    timezone: raw.timezone,
    fetchedAt: raw.fetchedAt,
    current,
    hourly,
    daily,
  };
}

/** 读取缓存并校验城市身份（cityId + timezone）；不匹配或损坏返回 null。是否过期由调用方结合时间判断。 */
export function parseWeatherCacheForPlace(
  raw: unknown,
  place: Pick<WeatherPlace, 'cityId' | 'timezone'>,
): WeatherSnapshot | null {
  const snapshot = parseWeatherSnapshot(raw);
  if (!snapshot) return null;
  if (snapshot.placeId !== place.cityId || snapshot.timezone !== place.timezone) return null;
  return snapshot;
}
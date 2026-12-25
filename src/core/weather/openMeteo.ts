// Open-Meteo Provider：无需 API Key，使用内置城市坐标 + IANA 时区请求当前/小时/7 天天气。
import { isValidDateKey } from '../time';
import { isValidIanaTimezone, isValidWeatherPlace } from './cities';
import { fetchJsonWithTimeoutRetry, WeatherRequestError, type WeatherProvider } from './provider';
import {
  WEATHER_DAILY_COUNT,
  WEATHER_HOURLY_COUNT,
  WEATHER_SCHEMA_VERSION,
  type WeatherCurrent,
  type WeatherDailyItem,
  type WeatherHourlyItem,
  type WeatherPlace,
  type WeatherSnapshot,
} from './types';

export const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const OPEN_METEO_CURRENT_FIELDS =
  'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,precipitation_probability,wind_speed_10m';
export const OPEN_METEO_HOURLY_FIELDS = 'temperature_2m,weather_code,precipitation_probability';
export const OPEN_METEO_DAILY_FIELDS =
  'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max';

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidResponse(message: string): WeatherRequestError {
  return new WeatherRequestError('invalid-response', message);
}

function readString(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw invalidResponse(`天气数据缺少有效字段：${field}`);
  return value;
}

function readRequiredNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw invalidResponse(`天气数据缺少有效字段：${field}`);
  }
  return value;
}

function readOptionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readOptionalPercent(value: unknown): number | null {
  const num = readOptionalNumber(value);
  return num === null ? null : Math.min(100, Math.max(0, num));
}

function readArray(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) throw invalidResponse(`天气数据缺少有效字段：${field}`);
  return value;
}

/** 构造 Open-Meteo 请求 URL：只发送城市坐标、所需天气字段与时区。 */
export function buildOpenMeteoUrl(place: WeatherPlace): string {
  const url = new URL(OPEN_METEO_FORECAST_URL);
  url.searchParams.set('latitude', String(place.latitude));
  url.searchParams.set('longitude', String(place.longitude));
  url.searchParams.set('current', OPEN_METEO_CURRENT_FIELDS);
  url.searchParams.set('hourly', OPEN_METEO_HOURLY_FIELDS);
  url.searchParams.set('daily', OPEN_METEO_DAILY_FIELDS);
  url.searchParams.set('timezone', place.timezone);
  url.searchParams.set('forecast_days', String(WEATHER_DAILY_COUNT));
  url.searchParams.set('forecast_hours', String(WEATHER_HOURLY_COUNT));
  return url.toString();
}

/** 解析并严格校验 Open-Meteo 响应；保留 API 返回的城市当地日期与时间字符串，不用设备时区换算。 */
export function parseOpenMeteoResponse(
  raw: unknown,
  place: WeatherPlace,
  fetchedAt: string,
): WeatherSnapshot {
  if (!isObject(raw)) throw invalidResponse('天气数据不是有效对象');

  const timezone = readString(raw.timezone, 'timezone');
  if (!isValidIanaTimezone(timezone)) throw invalidResponse(`天气数据时区无效：${timezone}`);

  if (!isObject(raw.current)) throw invalidResponse('天气数据缺少 current');
  if (!isObject(raw.hourly)) throw invalidResponse('天气数据缺少 hourly');
  if (!isObject(raw.daily)) throw invalidResponse('天气数据缺少 daily');

  const hourlyRaw = raw.hourly;
  const hourlyTime = readArray(hourlyRaw.time, 'hourly.time');
  const hourlyTemp = readArray(hourlyRaw.temperature_2m, 'hourly.temperature_2m');
  const hourlyCode = readArray(hourlyRaw.weather_code, 'hourly.weather_code');
  const hourlyPrecip = readArray(hourlyRaw.precipitation_probability, 'hourly.precipitation_probability');
  if (!hourlyTime.length) throw invalidResponse('天气数据 hourly 为空');
  if (
    hourlyTime.length !== hourlyTemp.length ||
    hourlyTime.length !== hourlyCode.length ||
    hourlyTime.length !== hourlyPrecip.length
  ) {
    throw invalidResponse('天气数据 hourly 字段长度不一致');
  }
  const hourly: WeatherHourlyItem[] = hourlyTime.map((time, index) => ({
    time: readString(time, `hourly.time[${index}]`),
    temperatureC: readRequiredNumber(hourlyTemp[index], `hourly.temperature_2m[${index}]`),
    weatherCode: readRequiredNumber(hourlyCode[index], `hourly.weather_code[${index}]`),
    precipitationProbability: readOptionalPercent(hourlyPrecip[index]),
  }));

  const dailyRaw = raw.daily;
  const dailyTime = readArray(dailyRaw.time, 'daily.time');
  const dailyCode = readArray(dailyRaw.weather_code, 'daily.weather_code');
  const dailyMax = readArray(dailyRaw.temperature_2m_max, 'daily.temperature_2m_max');
  const dailyMin = readArray(dailyRaw.temperature_2m_min, 'daily.temperature_2m_min');
  const dailyPrecip = readArray(dailyRaw.precipitation_probability_max, 'daily.precipitation_probability_max');
  if (!dailyTime.length) throw invalidResponse('天气数据 daily 为空');
  if (
    dailyTime.length !== dailyCode.length ||
    dailyTime.length !== dailyMax.length ||
    dailyTime.length !== dailyMin.length ||
    dailyTime.length !== dailyPrecip.length
  ) {
    throw invalidResponse('天气数据 daily 字段长度不一致');
  }
  const daily: WeatherDailyItem[] = dailyTime.map((date, index) => {
    const dateKey = readString(date, `daily.time[${index}]`);
    if (!DATE_KEY_RE.test(dateKey) || !isValidDateKey(dateKey)) {
      throw invalidResponse(`天气数据日期无效：${dateKey}`);
    }
    return {
      date: dateKey,
      weatherCode: readRequiredNumber(dailyCode[index], `daily.weather_code[${index}]`),
      temperatureMaxC: readRequiredNumber(dailyMax[index], `daily.temperature_2m_max[${index}]`),
      temperatureMinC: readRequiredNumber(dailyMin[index], `daily.temperature_2m_min[${index}]`),
      precipitationProbabilityMax: readOptionalPercent(dailyPrecip[index]),
    };
  });

  const currentRaw = raw.current;
  const currentTime = readString(currentRaw.time, 'current.time');
  let precipitationProbability = readOptionalPercent(currentRaw.precipitation_probability);
  if (precipitationProbability === null) {
    precipitationProbability =
      hourly.find((item) => item.time === currentTime)?.precipitationProbability ??
      daily[0]?.precipitationProbabilityMax ??
      null;
  }
  const current: WeatherCurrent = {
    time: currentTime,
    temperatureC: readRequiredNumber(currentRaw.temperature_2m, 'current.temperature_2m'),
    apparentTemperatureC: readRequiredNumber(currentRaw.apparent_temperature, 'current.apparent_temperature'),
    weatherCode: readRequiredNumber(currentRaw.weather_code, 'current.weather_code'),
    precipitationProbability,
    relativeHumidity: readOptionalNumber(currentRaw.relative_humidity_2m),
    windSpeedKmh: readOptionalNumber(currentRaw.wind_speed_10m),
  };

  return {
    schemaVersion: WEATHER_SCHEMA_VERSION,
    provider: 'open-meteo',
    placeId: place.cityId,
    timezone,
    fetchedAt,
    current,
    hourly,
    daily,
  };
}

export interface OpenMeteoProviderOptions {
  fetchImpl?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
}

export class OpenMeteoProvider implements WeatherProvider {
  readonly id = 'open-meteo';
  readonly name = 'Open-Meteo';
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => Date;
  private readonly timeoutMs: number;
  private readonly retries: number;
  private readonly retryDelayMs: number;

  constructor(options: OpenMeteoProviderOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.now = options.now ?? (() => new Date());
    this.timeoutMs = options.timeoutMs ?? 8000;
    this.retries = options.retries ?? 1;
    this.retryDelayMs = options.retryDelayMs ?? 400;
  }

  async fetch(place: WeatherPlace, signal: AbortSignal): Promise<WeatherSnapshot> {
    if (!isValidWeatherPlace(place)) {
      throw new WeatherRequestError('invalid-input', '天气城市信息无效');
    }
    const url = buildOpenMeteoUrl(place);
    const payload = await fetchJsonWithTimeoutRetry(
      url,
      {
        fetchImpl: this.fetchImpl,
        timeoutMs: this.timeoutMs,
        retries: this.retries,
        retryDelayMs: this.retryDelayMs,
      },
      signal,
    );
    return parseOpenMeteoResponse(payload, place, this.now().toISOString());
  }
}
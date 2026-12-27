import { describe, expect, it, vi } from 'vitest';
import {
  WEATHER_CITIES,
  WEATHER_CITY_CATALOG_META,
  findWeatherCity,
  isGeoWeatherPlace,
  isValidIanaTimezone,
  isValidWeatherPlace,
  normalizeWeatherPlace,
  weatherCitiesByCountry,
} from './cities';
import { buildGeoWeatherPlace, parseReverseGeocode } from './geolocation';
import { parseWeatherCacheForPlace, parseWeatherSnapshot } from './cache';
import {
  formatPrecipProbability,
  formatTemperatureC,
  formatWeatherDayDate,
  formatWeatherDayLabel,
  formatWeatherHour,
  formatWeatherUpdatedAt,
  resolveWeatherUiMode,
  weatherStatusNote,
} from './format';
import { WeatherController, isWeatherSnapshotStale, type WeatherCacheStore } from './controller';
import { OpenMeteoProvider, buildOpenMeteoUrl, parseOpenMeteoResponse } from './openMeteo';
import { WeatherRequestError, type WeatherProvider } from './provider';
import {
  WEATHER_CACHE_TTL_MS,
  WEATHER_SCHEMA_VERSION,
  type WeatherPlace,
  type WeatherSnapshot,
  type WeatherState,
} from './types';
import { weatherCodeInfo, weatherCodeLabel } from './weatherCodes';

function city(cityId: string): WeatherPlace {
  const found = findWeatherCity(cityId);
  if (!found) throw new Error(`测试城市不存在：${cityId}`);
  return found;
}

const TOKYO = city('jp-tokyo');
const OSAKA = city('jp-osaka');

function makePayload() {
  return {
    latitude: 35.6895,
    longitude: 139.69171,
    timezone: 'Asia/Tokyo',
    utc_offset_seconds: 32400,
    current: {
      time: '2026-12-25T14:00',
      interval: 900,
      temperature_2m: 5.6,
      relative_humidity_2m: 96,
      apparent_temperature: 3.6,
      weather_code: 61,
      precipitation_probability: 100,
      wind_speed_10m: 5.1,
    },
    hourly: {
      time: ['2026-12-25T14:00', '2026-12-25T15:00', '2026-12-25T16:00'],
      temperature_2m: [5.6, 5.4, 5.2],
      weather_code: [61, 3, 0],
      precipitation_probability: [100, 60, 10],
    },
    daily: {
      time: [
        '2026-12-25',
        '2026-12-26',
        '2026-12-27',
        '2026-12-28',
        '2026-12-29',
        '2026-12-30',
        '2026-12-31',
      ],
      weather_code: [61, 3, 0, 2, 3, 61, 0],
      temperature_2m_max: [8.1, 9.0, 10.8, 11.8, 11.7, 8.5, 9.2],
      temperature_2m_min: [1.0, 2.0, 3.3, 4.3, 4.0, 1.5, 1.2],
      precipitation_probability_max: [100, 20, 0, 10, 20, 80, 0],
    },
  };
}

function makeFetchResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response;
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (reason?: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeSnapshot(placeId: string, fetchedAt = '2026-12-25T05:00:00.000Z'): WeatherSnapshot {
  return {
    schemaVersion: WEATHER_SCHEMA_VERSION,
    provider: 'open-meteo',
    placeId,
    timezone: 'Asia/Tokyo',
    fetchedAt,
    current: {
      time: '2026-12-25T14:00',
      temperatureC: 5.6,
      apparentTemperatureC: 3.6,
      weatherCode: 61,
      precipitationProbability: 100,
      relativeHumidity: 96,
      windSpeedKmh: 5.1,
    },
    hourly: [],
    daily: [],
  };
}

interface FakeProvider extends WeatherProvider {
  calls: { place: WeatherPlace; signal: AbortSignal }[];
}

function makeProvider(impl: (place: WeatherPlace, signal: AbortSignal) => Promise<WeatherSnapshot>): FakeProvider {
  const calls: { place: WeatherPlace; signal: AbortSignal }[] = [];
  return {
    id: 'fake',
    name: 'Fake Weather',
    calls,
    fetch(place, signal) {
      calls.push({ place, signal });
      return impl(place, signal);
    },
  };
}

describe('天气城市目录与校验', () => {
  it('内置目录覆盖 20 个中国城市与 11 个日本城市，ID 唯一且全部合法', () => {
    expect(weatherCitiesByCountry('CN')).toHaveLength(20);
    expect(weatherCitiesByCountry('JP')).toHaveLength(11);
    expect(WEATHER_CITIES).toHaveLength(31);
    expect(new Set(WEATHER_CITIES.map((item) => item.cityId)).size).toBe(WEATHER_CITIES.length);
    expect(new Set(WEATHER_CITIES.map((item) => `${item.countryCode}:${item.name}`)).size).toBe(
      WEATHER_CITIES.length,
    );
    for (const item of WEATHER_CITIES) {
      expect(isValidWeatherPlace(item), `${item.cityId} 应合法`).toBe(true);
      expect(item.timezone).toBe(item.countryCode === 'CN' ? 'Asia/Shanghai' : 'Asia/Tokyo');
    }
    expect(findWeatherCity('cn-beijing')?.latitude).toBeCloseTo(39.9075, 3);
    expect(findWeatherCity('jp-tokyo')?.longitude).toBeCloseTo(139.69171, 4);
    expect(findWeatherCity('jp-okinawa')?.name).toBe('冲绳');
    expect(findWeatherCity('不存在')).toBeUndefined();
  });

  it('拒绝非法坐标、国家和非法时区', () => {
    expect(isValidWeatherPlace({ ...TOKYO, latitude: 91 })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, latitude: -91 })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, longitude: 181 })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, longitude: Number.NaN })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, timezone: 'Mars/Phobos' })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, countryCode: 'US' as WeatherPlace['countryCode'] })).toBe(false);
    expect(isValidIanaTimezone('Asia/Shanghai')).toBe(true);
    expect(isValidIanaTimezone('')).toBe(false);
  });

  it('目录原始对象与 31 个城市全部通过城市身份校验', () => {
    expect(isValidWeatherPlace(TOKYO)).toBe(true);
    expect(isValidWeatherPlace(OSAKA)).toBe(true);
    for (const item of WEATHER_CITIES) {
      expect(isValidWeatherPlace(item), `${item.cityId} 应通过目录校验`).toBe(true);
    }
  });

  it('拒绝未知 cityId 与目录字段不一致的城市数据（不靠坐标范围放宽）', () => {
    expect(isValidWeatherPlace({ ...TOKYO, cityId: 'unknown-city' })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, name: '上海' })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, countryCode: 'CN' })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, latitude: TOKYO.latitude + 0.0001 })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, longitude: TOKYO.longitude - 0.0001 })).toBe(false);
    expect(isValidWeatherPlace({ ...TOKYO, timezone: 'Asia/Shanghai' })).toBe(false);
    expect(
      isValidWeatherPlace({
        cityId: 'custom-shanghai',
        name: '上海',
        countryCode: 'CN',
        latitude: 31.22222,
        longitude: 121.45806,
        timezone: 'Asia/Shanghai',
      }),
    ).toBe(false);
  });

  it('手机定位地点：坐标取三位小数、逆地理编码出城市名、可规范化保存', () => {
    const geo = parseReverseGeocode({
      city: '上海',
      locality: '浦东新区',
      principalSubdivision: '上海市',
      countryCode: 'CN',
    });
    expect(geo).toEqual({ name: '上海', admin1: '上海市', countryCode: 'CN' });
    const place = buildGeoWeatherPlace(31.222219, 121.458061, geo, 'Asia/Shanghai');
    expect(place.cityId).toBe('geo:31.222,121.458');
    expect(place.latitude).toBe(31.222);
    expect(isGeoWeatherPlace(place)).toBe(true);
    expect(isValidWeatherPlace(place)).toBe(true);
    expect(normalizeWeatherPlace(place)).toEqual(place);
    // 逆地理编码失败时兜底「当前位置」
    expect(parseReverseGeocode(null)).toBeNull();
    expect(parseReverseGeocode({})).toBeNull();
    const fallback = buildGeoWeatherPlace(31.2222, 121.4581, null, 'Asia/Shanghai');
    expect(fallback.name).toBe('当前位置');
    expect(fallback.countryCode).toBe('XX');
    expect(isValidWeatherPlace(fallback)).toBe(true);
  });

  it('定位地点拒绝坐标与 cityId 不一致、越界坐标与非法时区', () => {
    const place = buildGeoWeatherPlace(
      31.2222,
      121.4581,
      { name: '上海', admin1: '上海市', countryCode: 'CN' },
      'Asia/Shanghai',
    );
    expect(isValidWeatherPlace({ ...place, latitude: 31.223 })).toBe(false);
    expect(isValidWeatherPlace({ ...place, cityId: 'geo:0.000,0.000' })).toBe(false);
    expect(isValidWeatherPlace({ ...place, latitude: 91, cityId: 'geo:91.000,121.458' })).toBe(false);
    expect(isValidWeatherPlace({ ...place, timezone: 'Mars/Phobos' })).toBe(false);
    expect(isValidWeatherPlace({ ...place, name: '' })).toBe(false);
    expect(normalizeWeatherPlace({ ...place, name: '上海' })).toEqual(place);
  });

  it('乌鲁木齐时区约定：目录使用 Asia/Shanghai 并明确记录 Asia/Urumqi 口径', () => {
    expect(findWeatherCity('cn-urumqi')?.timezone).toBe('Asia/Shanghai');
    expect(WEATHER_CITY_CATALOG_META.note).toContain('Asia/Urumqi');
    expect(WEATHER_CITY_CATALOG_META.note).toContain('UTC+6');
    expect(WEATHER_CITY_CATALOG_META.note).toContain('Asia/Shanghai');
  });
});

describe('WMO 天气代码本地映射', () => {
  it('常见天气码映射为中文与本地图标标识', () => {
    expect(weatherCodeInfo(0)).toEqual({ label: '晴', icon: 'clear' });
    expect(weatherCodeInfo(3)).toEqual({ label: '阴', icon: 'cloudy' });
    expect(weatherCodeInfo(61)).toEqual({ label: '小雨', icon: 'rain' });
    expect(weatherCodeInfo(95)).toEqual({ label: '雷阵雨', icon: 'thunderstorm' });
    expect(weatherCodeLabel(75)).toBe('大雪');
  });

  it('异常天气码安全降级为未知天气，不抛异常', () => {
    expect(weatherCodeInfo(999)).toEqual({ label: '未知天气', icon: 'unknown' });
    expect(weatherCodeInfo(-1)).toEqual({ label: '未知天气', icon: 'unknown' });
    expect(weatherCodeInfo(Number.NaN)).toEqual({ label: '未知天气', icon: 'unknown' });
  });
});

describe('Open-Meteo URL 与响应解析', () => {
  it('URL 只包含坐标、必要天气字段与城市时区，不包含 API Key', () => {
    const url = new URL(buildOpenMeteoUrl(TOKYO));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('latitude')).toBe('35.6895');
    expect(url.searchParams.get('longitude')).toBe('139.69171');
    expect(url.searchParams.get('timezone')).toBe('Asia/Tokyo');
    expect(url.searchParams.get('forecast_days')).toBe('7');
    expect(url.searchParams.get('forecast_hours')).toBe('12');
    expect(url.searchParams.get('current')).toContain('temperature_2m');
    expect(url.searchParams.get('current')).toContain('apparent_temperature');
    expect(url.searchParams.get('current')).toContain('weather_code');
    expect(url.searchParams.get('current')).toContain('precipitation_probability');
    expect(url.searchParams.get('hourly')).toContain('precipitation_probability');
    expect(url.searchParams.get('daily')).toContain('temperature_2m_max');
    expect(url.searchParams.has('apikey')).toBe(false);
  });

  it('解析完整响应并保留城市当地日期与时间字符串', () => {
    const snapshot = parseOpenMeteoResponse(makePayload(), TOKYO, '2026-12-25T05:00:00.000Z');
    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.provider).toBe('open-meteo');
    expect(snapshot.placeId).toBe('jp-tokyo');
    expect(snapshot.timezone).toBe('Asia/Tokyo');
    expect(snapshot.fetchedAt).toBe('2026-12-25T05:00:00.000Z');
    expect(snapshot.current.time).toBe('2026-12-25T14:00');
    expect(snapshot.current.temperatureC).toBe(5.6);
    expect(snapshot.current.apparentTemperatureC).toBe(3.6);
    expect(snapshot.current.precipitationProbability).toBe(100);
    expect(snapshot.hourly).toHaveLength(3);
    expect(snapshot.hourly[0].time).toBe('2026-12-25T14:00');
    expect(snapshot.daily).toHaveLength(7);
    expect(snapshot.daily[0].date).toBe('2026-12-25');
    expect(snapshot.daily[6].date).toBe('2026-12-31');
  });

  it('当前降水概率缺失时回退到对应小时值或当日最大值', () => {
    const payload = makePayload();
    delete (payload.current as Partial<typeof payload.current>).precipitation_probability;
    const fromHourly = parseOpenMeteoResponse(payload, TOKYO, '2026-12-25T05:00:00.000Z');
    expect(fromHourly.current.precipitationProbability).toBe(100);

    const noHourlyMatch = makePayload();
    delete (noHourlyMatch.current as Partial<typeof noHourlyMatch.current>).precipitation_probability;
    noHourlyMatch.current.time = '2026-12-25T23:00';
    const fromDaily = parseOpenMeteoResponse(noHourlyMatch, TOKYO, '2026-12-25T05:00:00.000Z');
    expect(fromDaily.current.precipitationProbability).toBe(100);
  });

  it('异常天气代码不导致解析失败', () => {
    const payload = makePayload();
    payload.current.weather_code = 999;
    const snapshot = parseOpenMeteoResponse(payload, TOKYO, '2026-12-25T05:00:00.000Z');
    expect(snapshot.current.weatherCode).toBe(999);
    expect(weatherCodeLabel(snapshot.current.weatherCode)).toBe('未知天气');
  });

  it('缺失字段、长度不一致、非法日期、非法时区都抛出 invalid-response', () => {
    const cases: unknown[] = [
      null,
      {},
      { ...makePayload(), current: undefined },
      { ...makePayload(), hourly: undefined },
      { ...makePayload(), daily: undefined },
      (() => {
        const p = makePayload();
        p.hourly.temperature_2m.pop();
        return p;
      })(),
      (() => {
        const p = makePayload();
        p.daily.time[0] = '2026-13-40';
        return p;
      })(),
      (() => {
        const p = makePayload();
        p.timezone = 'Mars/Phobos';
        return p;
      })(),
      (() => {
        const p = makePayload();
        p.current.temperature_2m = Number.NaN as unknown as number;
        return p;
      })(),
    ];
    for (const payload of cases) {
      expect(() => parseOpenMeteoResponse(payload, TOKYO, '2026-12-25T05:00:00.000Z')).toThrow(WeatherRequestError);
      try {
        parseOpenMeteoResponse(payload, TOKYO, '2026-12-25T05:00:00.000Z');
      } catch (error) {
        expect((error as WeatherRequestError).code).toBe('invalid-response');
      }
    }
  });
});

describe('Open-Meteo Provider 请求与错误处理', () => {
  it('正常请求返回快照并使用注入时钟', async () => {
    const fetchMock = vi.fn(async () => makeFetchResponse(makePayload()));
    const provider = new OpenMeteoProvider({
      fetchImpl: fetchMock as unknown as typeof fetch,
      now: () => new Date('2026-12-25T05:30:00.000Z'),
    });
    const controller = new AbortController();
    const snapshot = await provider.fetch(TOKYO, controller.signal);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(url)).toContain('api.open-meteo.com/v1/forecast');
    expect(init.method).toBe('GET');
    expect(init.cache).toBe('no-store');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect((init.signal as AbortSignal).aborted).toBe(false);
    expect(snapshot.fetchedAt).toBe('2026-12-25T05:30:00.000Z');
    expect(snapshot.current.temperatureC).toBe(5.6);
  });

  it('非法坐标在请求前被拒绝，不调用 fetch', async () => {
    const fetchMock = vi.fn(async () => makeFetchResponse(makePayload()));
    const provider = new OpenMeteoProvider({
      fetchImpl: fetchMock as unknown as typeof fetch,
      retries: 0,
    });
    await expect(provider.fetch({ ...TOKYO, latitude: 120 }, new AbortController().signal)).rejects.toMatchObject({
      code: 'invalid-input',
    });
    await expect(provider.fetch({ ...TOKYO, timezone: 'Invalid/Zone' }, new AbortController().signal)).rejects.toMatchObject({
      code: 'invalid-input',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('HTTP 500 自动重试一次后失败；HTTP 400 不重试', async () => {
    const fetch500 = vi.fn(async () => makeFetchResponse({ error: true }, 500));
    const provider500 = new OpenMeteoProvider({
      fetchImpl: fetch500 as unknown as typeof fetch,
      retries: 1,
      retryDelayMs: 1,
      timeoutMs: 100,
    });
    await expect(provider500.fetch(TOKYO, new AbortController().signal)).rejects.toMatchObject({
      code: 'http',
      status: 500,
    });
    expect(fetch500).toHaveBeenCalledTimes(2);

    const fetch400 = vi.fn(async () => makeFetchResponse({ error: true }, 400));
    const provider400 = new OpenMeteoProvider({
      fetchImpl: fetch400 as unknown as typeof fetch,
      retries: 1,
      retryDelayMs: 1,
    });
    await expect(provider400.fetch(TOKYO, new AbortController().signal)).rejects.toMatchObject({
      code: 'http',
      status: 400,
    });
    expect(fetch400).toHaveBeenCalledTimes(1);
  });

  it('网络失败重试一次后返回 network 错误', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('网络不可用');
    });
    const provider = new OpenMeteoProvider({
      fetchImpl: fetchMock as unknown as typeof fetch,
      retries: 1,
      retryDelayMs: 1,
    });
    await expect(provider.fetch(TOKYO, new AbortController().signal)).rejects.toMatchObject({
      code: 'network',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('请求超时返回 timeout 错误', async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    });
    const provider = new OpenMeteoProvider({
      fetchImpl: fetchMock as unknown as typeof fetch,
      timeoutMs: 10,
      retries: 0,
    });
    await expect(provider.fetch(TOKYO, new AbortController().signal)).rejects.toMatchObject({
      code: 'timeout',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('外部取消立即返回 aborted，不发起请求', async () => {
    const fetchMock = vi.fn(async () => makeFetchResponse(makePayload()));
    const provider = new OpenMeteoProvider({
      fetchImpl: fetchMock as unknown as typeof fetch,
      timeoutMs: 1000,
    });
    const controller = new AbortController();
    controller.abort();
    await expect(provider.fetch(TOKYO, controller.signal)).rejects.toMatchObject({ code: 'aborted' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('请求进行中取消立即返回 aborted，不重试', async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    });
    const provider = new OpenMeteoProvider({
      fetchImpl: fetchMock as unknown as typeof fetch,
      timeoutMs: 1000,
      retries: 1,
      retryDelayMs: 1,
    });
    const controller = new AbortController();
    const request = provider.fetch(TOKYO, controller.signal);
    controller.abort();
    await expect(request).rejects.toMatchObject({ code: 'aborted' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('响应不是有效 JSON 返回 invalid-response', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    }));
    const provider = new OpenMeteoProvider({
      fetchImpl: fetchMock as unknown as typeof fetch,
      retries: 0,
    });
    await expect(provider.fetch(TOKYO, new AbortController().signal)).rejects.toMatchObject({
      code: 'invalid-response',
    });
  });
});

describe('WeatherController 生命周期与竞态', () => {
  it('无城市保持 idle 且不请求；选择城市后 loading -> ready 并通知订阅者', async () => {
    const provider = makeProvider(async (place) => makeSnapshot(place.cityId));
    const controller = new WeatherController(provider, () => Date.parse('2026-12-25T05:00:10.000Z'));
    const states: string[] = [];
    const unsubscribe = controller.subscribe((state) => states.push(state.status));
    expect(controller.getState().status).toBe('idle');
    await controller.selectPlace(null);
    await controller.refresh();
    expect(provider.calls).toHaveLength(0);
    states.length = 0;
    await controller.selectPlace(TOKYO);
    expect(provider.calls).toHaveLength(1);
    expect(controller.getState().status).toBe('ready');
    expect(controller.getState().snapshot?.placeId).toBe('jp-tokyo');
    expect(states).toEqual(['loading', 'ready']);
    unsubscribe();
  });

  it('同一城市缓存未过期不重复请求，超过 30 分钟后后台刷新并保留旧数据', async () => {
    let now = Date.parse('2026-12-25T05:00:00.000Z');
    const secondCall = deferred<WeatherSnapshot>();
    let calls = 0;
    const provider = makeProvider(async (place) => {
      calls += 1;
      if (calls === 1) return makeSnapshot(place.cityId, '2026-12-25T05:00:00.000Z');
      return secondCall.promise;
    });
    const controller = new WeatherController(provider, () => now);
    await controller.selectPlace(TOKYO);
    await controller.selectPlace(TOKYO);
    expect(calls).toBe(1);

    now += 29 * 60 * 1000;
    await controller.selectPlace(TOKYO);
    expect(calls).toBe(1);

    now += 2 * 60 * 1000; // 超过 30 分钟
    const refreshPromise = controller.selectPlace(TOKYO);
    expect(calls).toBe(2);
    expect(controller.getState().status).toBe('ready');
    expect(controller.getState().refreshing).toBe(true);
    expect(controller.getState().snapshot?.fetchedAt).toBe('2026-12-25T05:00:00.000Z');
    secondCall.resolve(makeSnapshot(TOKYO.cityId, '2026-12-25T05:32:00.000Z'));
    await refreshPromise;
    expect(controller.getState().refreshing).toBe(false);
    expect(controller.getState().snapshot?.fetchedAt).toBe('2026-12-25T05:32:00.000Z');
  });

  it('refreshIfStale（3.2 重新进入/online）：缓存内不请求，过期才刷新，无城市不请求', async () => {
    let now = Date.parse('2026-12-25T05:00:00.000Z');
    const provider = makeProvider(async (place) =>
      makeSnapshot(place.cityId, new Date(now).toISOString()),
    );
    const controller = new WeatherController(provider, () => now);
    await controller.refreshIfStale();
    expect(provider.calls).toHaveLength(0);
    await controller.selectPlace(TOKYO);
    expect(provider.calls).toHaveLength(1);
    now += 10 * 60 * 1000;
    await controller.refreshIfStale();
    expect(provider.calls).toHaveLength(1);
    now += 21 * 60 * 1000; // 距上次抓取 31 分钟
    await controller.refreshIfStale();
    expect(provider.calls).toHaveLength(2);
    expect(controller.getState().status).toBe('ready');
  });

  it('快速切换城市时取消旧请求并丢弃迟到结果，不闪现旧城市数据', async () => {
    const first = deferred<WeatherSnapshot>();
    const second = deferred<WeatherSnapshot>();
    let calls = 0;
    const provider = makeProvider(async () => {
      calls += 1;
      return calls === 1 ? first.promise : second.promise;
    });
    const controller = new WeatherController(provider);
    const p1 = controller.selectPlace(TOKYO);
    expect(controller.getState().status).toBe('loading');
    expect(controller.getState().snapshot).toBeNull();
    const signalA = provider.calls[0].signal;
    const p2 = controller.selectPlace(OSAKA);
    expect(signalA.aborted).toBe(true);
    expect(controller.getState().place?.cityId).toBe('jp-osaka');
    expect(controller.getState().snapshot).toBeNull();
    second.resolve(makeSnapshot(OSAKA.cityId));
    await p2;
    expect(controller.getState().snapshot?.placeId).toBe('jp-osaka');
    first.resolve(makeSnapshot(TOKYO.cityId));
    await p1;
    expect(controller.getState().snapshot?.placeId).toBe('jp-osaka');
    expect(calls).toBe(2);
  });

  it('重复手动刷新复用进行中的请求，不重复并发', async () => {
    let calls = 0;
    const pending = deferred<WeatherSnapshot>();
    const provider = makeProvider(async (place) => {
      calls += 1;
      if (calls === 1) return makeSnapshot(place.cityId);
      return pending.promise;
    });
    const controller = new WeatherController(provider);
    await controller.selectPlace(TOKYO);
    const r1 = controller.refresh();
    const r2 = controller.refresh();
    expect(calls).toBe(2);
    pending.resolve(makeSnapshot(TOKYO.cityId, '2026-12-25T06:00:00.000Z'));
    await Promise.all([r1, r2]);
    expect(calls).toBe(2);
    expect(controller.getState().refreshing).toBe(false);
  });

  it('刷新失败保留上次成功快照并记录错误，不把页面置为无数据', async () => {
    let calls = 0;
    const provider = makeProvider(async (place) => {
      calls += 1;
      if (calls === 1) return makeSnapshot(place.cityId);
      throw new WeatherRequestError('network', '网络不可用');
    });
    const controller = new WeatherController(provider);
    await controller.selectPlace(TOKYO);
    await controller.refresh();
    const state = controller.getState();
    expect(state.status).toBe('ready');
    expect(state.snapshot?.placeId).toBe('jp-tokyo');
    expect(state.refreshing).toBe(false);
    expect(state.error?.code).toBe('network');
  });

  it('无快照时请求失败进入 error 状态；非法城市不调用 provider', async () => {
    const failing = makeProvider(async () => {
      throw new WeatherRequestError('http', '天气服务返回 503', 503);
    });
    const controller = new WeatherController(failing);
    await controller.selectPlace(TOKYO);
    expect(controller.getState().status).toBe('error');
    expect(controller.getState().snapshot).toBeNull();
    expect(controller.getState().error?.code).toBe('http');
    expect(controller.getState().error?.status).toBe(503);

    const validProvider = makeProvider(async (place) => makeSnapshot(place.cityId));
    const invalidController = new WeatherController(validProvider);
    await invalidController.selectPlace({ ...TOKYO, latitude: 999 });
    expect(validProvider.calls).toHaveLength(0);
    expect(invalidController.getState().status).toBe('error');
    expect(invalidController.getState().error?.code).toBe('invalid-input');
  });

  it('dispose 会取消进行中的请求', async () => {
    const pending = deferred<WeatherSnapshot>();
    const provider = makeProvider(async () => pending.promise);
    const controller = new WeatherController(provider);
    const load = controller.selectPlace(TOKYO);
    const signal = provider.calls[0].signal;
    controller.dispose();
    expect(signal.aborted).toBe(true);
    pending.resolve(makeSnapshot(TOKYO.cityId));
    await load;
  });
});

describe('缓存有效期纯函数', () => {
  it('30 分钟边界判断正确，非法时间视为过期', () => {
    const snapshot = makeSnapshot('jp-tokyo', '2026-12-25T05:00:00.000Z');
    const base = Date.parse('2026-12-25T05:00:00.000Z');
    expect(isWeatherSnapshotStale(snapshot, base)).toBe(false);
    expect(isWeatherSnapshotStale(snapshot, base + WEATHER_CACHE_TTL_MS - 1)).toBe(false);
    expect(isWeatherSnapshotStale(snapshot, base + WEATHER_CACHE_TTL_MS)).toBe(true);
    expect(isWeatherSnapshotStale(null, base)).toBe(true);
    expect(isWeatherSnapshotStale({ ...snapshot, fetchedAt: 'not-a-date' }, base)).toBe(true);
  });
});

describe('阶段 B：天气缓存结构校验与控制器缓存接入', () => {
  it('parseWeatherSnapshot 校验结构，损坏/旧版本/城市不匹配缓存降级为 null', () => {
    const snapshot = makeSnapshot('jp-tokyo', '2026-12-25T05:00:00.000Z');
    expect(parseWeatherSnapshot(snapshot)).not.toBeNull();
    expect(parseWeatherCacheForPlace(snapshot, TOKYO)).not.toBeNull();
    expect(parseWeatherCacheForPlace(snapshot, OSAKA)).toBeNull();
    expect(parseWeatherSnapshot({ ...snapshot, schemaVersion: 2 })).toBeNull();
    expect(parseWeatherSnapshot({ ...snapshot, placeId: '' })).toBeNull();
    expect(parseWeatherSnapshot({ ...snapshot, timezone: 'Invalid/Zone' })).toBeNull();
    expect(parseWeatherSnapshot({ ...snapshot, fetchedAt: 'not-a-date' })).toBeNull();
    expect(parseWeatherSnapshot({ ...snapshot, current: { ...snapshot.current, temperatureC: Number.NaN } })).toBeNull();
    expect(parseWeatherSnapshot({ ...snapshot, hourly: [{ time: 'x' }] })).toBeNull();
    expect(parseWeatherSnapshot({ ...snapshot, daily: [{ date: '2026-13-40' }] })).toBeNull();
    expect(parseWeatherSnapshot(null)).toBeNull();
  });

  it('无城市不请求也不读取缓存', async () => {
    const provider = makeProvider(async (place) => makeSnapshot(place.cityId));
    const load = vi.fn(async () => makeSnapshot(TOKYO.cityId));
    const save = vi.fn(async () => undefined);
    const controller = new WeatherController(provider, Date.now, WEATHER_CACHE_TTL_MS, { load, save });
    await controller.selectPlace(null);
    await controller.refresh();
    expect(load).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(provider.calls).toHaveLength(0);
    expect(controller.getState().status).toBe('idle');
  });

  it('有未过期缓存时优先显示缓存，不请求网络', async () => {
    const now = Date.parse('2026-12-25T05:10:00.000Z');
    const cached = makeSnapshot(TOKYO.cityId, '2026-12-25T05:00:00.000Z');
    const provider = makeProvider(async () => {
      throw new Error('缓存未过期不应请求网络');
    });
    const store: WeatherCacheStore = {
      load: vi.fn(async () => cached),
      save: vi.fn(async () => undefined),
    };
    const controller = new WeatherController(provider, () => now, WEATHER_CACHE_TTL_MS, store);
    await controller.selectPlace(TOKYO);
    expect(provider.calls).toHaveLength(0);
    expect(store.save).not.toHaveBeenCalled();
    expect(controller.getState().status).toBe('ready');
    expect(controller.getState().refreshing).toBe(false);
    expect(controller.getState().snapshot?.fetchedAt).toBe(cached.fetchedAt);
  });

  it('缓存过期时先显示缓存并后台刷新，成功后写回缓存', async () => {
    const now = Date.parse('2026-12-25T05:40:00.000Z');
    const cached = makeSnapshot(TOKYO.cityId, '2026-12-25T05:00:00.000Z');
    const fresh = makeSnapshot(TOKYO.cityId, '2026-12-25T05:40:00.000Z');
    const pending = deferred<WeatherSnapshot>();
    const provider = makeProvider(async () => pending.promise);
    const save = vi.fn(async () => undefined);
    const load = vi.fn(async () => cached);
    const controller = new WeatherController(provider, () => now, WEATHER_CACHE_TTL_MS, { load, save });
    const loadPromise = controller.selectPlace(TOKYO);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(provider.calls).toHaveLength(1);
    expect(controller.getState().status).toBe('ready');
    expect(controller.getState().refreshing).toBe(true);
    expect(controller.getState().snapshot?.fetchedAt).toBe(cached.fetchedAt);
    pending.resolve(fresh);
    await loadPromise;
    expect(controller.getState().refreshing).toBe(false);
    expect(controller.getState().snapshot?.fetchedAt).toBe(fresh.fetchedAt);
    expect(save).toHaveBeenCalledWith(fresh);
  });

  it('网络失败时保留过期缓存，不把旧天气清空', async () => {
    const now = Date.parse('2026-12-25T05:40:00.000Z');
    const cached = makeSnapshot(TOKYO.cityId, '2026-12-25T05:00:00.000Z');
    const provider = makeProvider(async () => {
      throw new WeatherRequestError('network', '网络不可用');
    });
    const save = vi.fn(async () => undefined);
    const controller = new WeatherController(provider, () => now, WEATHER_CACHE_TTL_MS, {
      load: async () => cached,
      save,
    });
    await controller.selectPlace(TOKYO);
    const state = controller.getState();
    expect(state.status).toBe('ready');
    expect(state.snapshot?.fetchedAt).toBe(cached.fetchedAt);
    expect(state.error?.code).toBe('network');
    expect(save).not.toHaveBeenCalled();
  });

  it('城市切换时不显示旧城市缓存，缓存加载完成后只显示新城市数据', async () => {
    const now = Date.parse('2026-12-25T05:10:00.000Z');
    const tokyoCached = makeSnapshot(TOKYO.cityId, '2026-12-25T05:00:00.000Z');
    const osakaSnapshot = makeSnapshot(OSAKA.cityId, '2026-12-25T05:40:00.000Z');
    const pendingOsaka = deferred<WeatherSnapshot>();
    const provider = makeProvider(async () => pendingOsaka.promise);
    const save = vi.fn(async () => undefined);
    const load = vi.fn(async () => tokyoCached);
    const controller = new WeatherController(provider, () => now, WEATHER_CACHE_TTL_MS, { load, save });
    await controller.selectPlace(TOKYO);
    expect(controller.getState().snapshot?.placeId).toBe('jp-tokyo');

    const switching = controller.selectPlace(OSAKA);
    expect(controller.getState().place?.cityId).toBe('jp-osaka');
    expect(controller.getState().snapshot).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(provider.calls).toHaveLength(1);
    expect(provider.calls[0].place.cityId).toBe('jp-osaka');
    expect(controller.getState().snapshot).toBeNull();
    pendingOsaka.resolve(osakaSnapshot);
    await switching;
    expect(controller.getState().snapshot?.placeId).toBe('jp-osaka');
    expect(save).toHaveBeenCalledWith(osakaSnapshot);
  });

  it('缓存读取异常或缓存损坏时降级为网络请求，不阻塞天气加载', async () => {
    const provider = makeProvider(async (place) => makeSnapshot(place.cityId, '2026-12-25T05:40:00.000Z'));
    const badStore: WeatherCacheStore = {
      load: vi.fn(async () => ({ broken: true } as unknown as WeatherSnapshot)),
      save: vi.fn(async () => undefined),
    };
    const controller = new WeatherController(provider, () => Date.parse('2026-12-25T05:40:00.000Z'), WEATHER_CACHE_TTL_MS, badStore);
    await controller.selectPlace(TOKYO);
    expect(provider.calls).toHaveLength(1);
    expect(controller.getState().status).toBe('ready');
    expect(controller.getState().snapshot?.placeId).toBe('jp-tokyo');

    const throwingProvider = makeProvider(async (place) => makeSnapshot(place.cityId, '2026-12-25T05:40:00.000Z'));
    const throwingStore: WeatherCacheStore = {
      load: vi.fn(async () => {
        throw new Error('IndexedDB 读取失败');
      }),
      save: vi.fn(async () => undefined),
    };
    const controller2 = new WeatherController(throwingProvider, () => Date.parse('2026-12-25T05:40:00.000Z'), WEATHER_CACHE_TTL_MS, throwingStore);
    await controller2.selectPlace(TOKYO);
    expect(throwingProvider.calls).toHaveLength(1);
    expect(controller2.getState().status).toBe('ready');
  });
});

describe('阶段 C：首页天气展示映射', () => {
  const snapshot = makeSnapshot('jp-tokyo', '2026-12-25T05:40:00.000Z');
  const state = (overrides: Partial<WeatherState> = {}): WeatherState => ({
    status: 'idle',
    place: null,
    snapshot: null,
    error: null,
    refreshing: false,
    ...overrides,
  });

  it('无城市、加载、无缓存失败、有数据与城市切换中状态互不混淆', () => {
    expect(resolveWeatherUiMode(null, state())).toBe('no-city');
    expect(resolveWeatherUiMode(TOKYO, state())).toBe('loading');
    expect(resolveWeatherUiMode(TOKYO, state({ status: 'loading', place: TOKYO }))).toBe('loading');
    expect(
      resolveWeatherUiMode(
        TOKYO,
        state({ status: 'error', place: TOKYO, error: { code: 'network', message: '网络失败' } }),
      ),
    ).toBe('error');
    expect(resolveWeatherUiMode(TOKYO, state({ status: 'ready', place: TOKYO, snapshot }))).toBe('ready');
    // 已选择新城市但控制器仍保留旧城市快照时，必须按加载中处理，不能闪现旧城市天气。
    expect(
      resolveWeatherUiMode(OSAKA, state({ status: 'ready', place: TOKYO, snapshot })),
    ).toBe('loading');
  });

  it('有缓存时正常/更新中/更新失败/离线状态文案正确', () => {
    const ready = state({ status: 'ready', place: TOKYO, snapshot });
    const updated = formatWeatherUpdatedAt(snapshot.fetchedAt);
    expect(updated).toMatch(/^\d{2}:\d{2}$/);
    expect(weatherStatusNote(ready, true)).toBe(`更新于 ${updated}`);
    expect(weatherStatusNote({ ...ready, refreshing: true }, true)).toBe(`更新中… · 上次更新 ${updated}`);
    expect(
      weatherStatusNote(
        { ...ready, error: { code: 'network', message: '网络失败' } },
        true,
      ),
    ).toBe(`更新失败 · 上次更新 ${updated}`);
    expect(weatherStatusNote(ready, false)).toBe(`离线 · 上次更新 ${updated}`);
    expect(weatherStatusNote(state({ status: 'error', place: TOKYO }), true)).toBe('');
  });

  it('小时、每日日期、温度与降水使用城市当地数据，不做设备时区换算', () => {
    expect(formatWeatherHour('2026-12-25T14:00')).toBe('14:00');
    expect(formatWeatherDayDate('2026-12-25')).toBe('12/25');
    expect(formatWeatherDayLabel('2026-12-25', 0)).toBe('今天');
    expect(formatWeatherDayLabel('2026-12-26', 1)).toBe('明天');
    expect(formatWeatherDayLabel('2026-12-27', 2)).toBe('周日');
    expect(formatTemperatureC(5.6)).toBe('6');
    expect(formatTemperatureC(-2.6)).toBe('-3');
    expect(formatTemperatureC(null)).toBe('—');
    expect(formatPrecipProbability(100)).toBe('100%');
    expect(formatPrecipProbability(12.6)).toBe('13%');
    expect(formatPrecipProbability(null)).toBe('—');
    expect(formatWeatherUpdatedAt('invalid-date')).toBe('--:--');
  });
});
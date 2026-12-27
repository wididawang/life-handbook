// 手机定位天气地点：用户点按钮时才获取 GPS 坐标（只保留三位小数约百米精度），
// 逆地理编码出城市名后存为 geo: 地点。
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { geoCityId, isValidIanaTimezone, normalizeWeatherPlace } from './cities';
import type { WeatherPlace } from './types';

/** BigDataCloud 免费客户端逆地理编码（无需 Key，支持 CORS）。 */
export const REVERSE_GEOCODE_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

export interface ReverseGeocodeResult {
  name: string;
  admin1?: string;
  countryCode: string;
}

function cleanLabel(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : undefined;
}

/** 解析逆地理编码响应；拿不到城市名时返回 null，调用方用「当前位置」兜底。 */
export function parseReverseGeocode(raw: unknown): ReverseGeocodeResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const name =
    cleanLabel(data.city, 40) ?? cleanLabel(data.locality, 40) ?? cleanLabel(data.principalSubdivision, 40);
  if (!name) return null;
  const admin1 = cleanLabel(data.principalSubdivision, 60);
  const countryCode =
    typeof data.countryCode === 'string' && /^[A-Z]{2}$/.test(data.countryCode)
      ? data.countryCode
      : 'XX';
  return { name, ...(admin1 && admin1 !== name ? { admin1 } : {}), countryCode };
}

/** 由坐标与地名组装定位地点；坐标取三位小数，时区用设备时区（定位地与设备同地）。 */
export function buildGeoWeatherPlace(
  latitude: number,
  longitude: number,
  geo: ReverseGeocodeResult | null,
  timezone: string,
): WeatherPlace {
  const lat = Math.round(latitude * 1000) / 1000;
  const lng = Math.round(longitude * 1000) / 1000;
  const place: WeatherPlace = {
    cityId: geoCityId(lat, lng),
    name: geo?.name ?? '当前位置',
    admin1: geo?.admin1 ?? '手机定位',
    countryCode: geo?.countryCode ?? 'XX',
    latitude: lat,
    longitude: lng,
    timezone: isValidIanaTimezone(timezone) ? timezone : 'Asia/Shanghai',
  };
  const normalized = normalizeWeatherPlace(place);
  if (!normalized) throw new Error('定位坐标无效，请重试');
  return normalized;
}

async function reverseGeocode(
  latitude: number,
  longitude: number,
  fetchImpl: typeof fetch,
): Promise<ReverseGeocodeResult | null> {
  const url = new URL(REVERSE_GEOCODE_URL);
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('localityLanguage', 'zh');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetchImpl(url.toString(), { signal: controller.signal });
    if (!response.ok) return null;
    return parseReverseGeocode(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function positionErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  if (/denied|permission/i.test(message)) {
    return '定位权限被拒绝，请在系统设置里允许定位后重试';
  }
  if (/timeout|timed out/i.test(message)) return '定位超时，请到开阔处重试';
  if (/unavailable|not available/i.test(message)) return '暂时拿不到定位，请稍后重试';
  return '定位失败，请稍后重试';
}

async function currentCoordinates(): Promise<{ latitude: number; longitude: number }> {
  if (Capacitor.isNativePlatform()) {
    const permission = await Geolocation.requestPermissions();
    if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
      throw new Error('定位权限被拒绝，请在系统设置里允许定位后重试');
    }
    const position = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 15000,
    });
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  }
  if (!('geolocation' in navigator)) {
    throw new Error('这台设备不支持定位');
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      (error) => reject(new Error(positionErrorMessage(error.message))),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

/** 获取手机定位并组装天气地点。只在用户主动点击时调用。 */
export async function locateWeatherPlace(
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): Promise<WeatherPlace> {
  let coords: { latitude: number; longitude: number };
  try {
    coords = await currentCoordinates();
  } catch (error) {
    throw error instanceof Error && /定位/.test(error.message)
      ? error
      : new Error(positionErrorMessage(error));
  }
  const geo = await reverseGeocode(coords.latitude, coords.longitude, fetchImpl);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return buildGeoWeatherPlace(coords.latitude, coords.longitude, geo, timezone);
}

// 内置中日常用城市目录（第一版手动选择，不使用定位、不做自由搜索）。
// 坐标来源：Open-Meteo Geocoding API（https://geocoding-api.open-meteo.com/v1/search），
// 逐城市人工核对并记录于 2026-12-25；中国大陆城市统一采用北京时间 Asia/Shanghai（含乌鲁木齐）。
// 时区约定：Geocoding API 对乌鲁木齐返回 Asia/Urumqi；IANA 同时存在 UTC+6 的 Asia/Urumqi 口径。
// Life Handbook 第一版统一使用 Asia/Shanghai（UTC+8），以保持中国日历、日程和法定节假日的时间口径一致。
import type { WeatherPlace } from './types';

export const WEATHER_CITY_CATALOG_META = {
  source: 'Open-Meteo Geocoding API',
  sourceUrl: 'https://geocoding-api.open-meteo.com/v1/search',
  verifiedAt: '2026-12-25',
  note: '中国城市统一使用北京时间 Asia/Shanghai（UTC+8，含乌鲁木齐）。Open-Meteo Geocoding 对乌鲁木齐返回 Asia/Urumqi，IANA 另有 UTC+6 的 Asia/Urumqi 口径；本应用为保持中国日历、日程和法定节假日时间口径一致，统一采用 Asia/Shanghai。日本城市使用 Asia/Tokyo。',
} as const;

export const WEATHER_CITIES: readonly WeatherPlace[] = [
  // 中国
  { cityId: 'cn-beijing', name: '北京', admin1: '北京市', countryCode: 'CN', latitude: 39.9075, longitude: 116.39723, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-shanghai', name: '上海', admin1: '上海市', countryCode: 'CN', latitude: 31.22222, longitude: 121.45806, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-guangzhou', name: '广州', admin1: '广东省', countryCode: 'CN', latitude: 23.11667, longitude: 113.25, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-shenzhen', name: '深圳', admin1: '广东省', countryCode: 'CN', latitude: 22.54554, longitude: 114.0683, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-hangzhou', name: '杭州', admin1: '浙江省', countryCode: 'CN', latitude: 30.29365, longitude: 120.16142, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-nanjing', name: '南京', admin1: '江苏省', countryCode: 'CN', latitude: 32.06167, longitude: 118.77778, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-chengdu', name: '成都', admin1: '四川省', countryCode: 'CN', latitude: 30.66667, longitude: 104.06667, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-chongqing', name: '重庆', admin1: '重庆市', countryCode: 'CN', latitude: 29.56026, longitude: 106.55771, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-wuhan', name: '武汉', admin1: '湖北省', countryCode: 'CN', latitude: 30.58333, longitude: 114.26667, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-xian', name: '西安', admin1: '陕西省', countryCode: 'CN', latitude: 34.25833, longitude: 108.92861, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-tianjin', name: '天津', admin1: '天津市', countryCode: 'CN', latitude: 39.14222, longitude: 117.17667, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-suzhou', name: '苏州', admin1: '江苏省', countryCode: 'CN', latitude: 31.30408, longitude: 120.59538, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-qingdao', name: '青岛', admin1: '山东省', countryCode: 'CN', latitude: 36.06488, longitude: 120.38042, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-xiamen', name: '厦门', admin1: '福建省', countryCode: 'CN', latitude: 24.47979, longitude: 118.08187, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-changsha', name: '长沙', admin1: '湖南省', countryCode: 'CN', latitude: 28.19874, longitude: 112.97087, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-zhengzhou', name: '郑州', admin1: '河南省', countryCode: 'CN', latitude: 34.75778, longitude: 113.64861, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-kunming', name: '昆明', admin1: '云南省', countryCode: 'CN', latitude: 25.03889, longitude: 102.71833, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-harbin', name: '哈尔滨', admin1: '黑龙江省', countryCode: 'CN', latitude: 45.75, longitude: 126.65, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-shenyang', name: '沈阳', admin1: '辽宁省', countryCode: 'CN', latitude: 41.79222, longitude: 123.43278, timezone: 'Asia/Shanghai' },
  { cityId: 'cn-urumqi', name: '乌鲁木齐', admin1: '新疆维吾尔自治区', countryCode: 'CN', latitude: 43.80096, longitude: 87.60046, timezone: 'Asia/Shanghai' },
  // 日本
  { cityId: 'jp-tokyo', name: '东京', admin1: '东京都', countryCode: 'JP', latitude: 35.6895, longitude: 139.69171, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-osaka', name: '大阪', admin1: '大阪府', countryCode: 'JP', latitude: 34.69379, longitude: 135.50107, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-kyoto', name: '京都', admin1: '京都府', countryCode: 'JP', latitude: 35.02107, longitude: 135.75385, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-yokohama', name: '横滨', admin1: '神奈川县', countryCode: 'JP', latitude: 35.43333, longitude: 139.65, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-nagoya', name: '名古屋', admin1: '爱知县', countryCode: 'JP', latitude: 35.18147, longitude: 136.9064, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-sapporo', name: '札幌', admin1: '北海道', countryCode: 'JP', latitude: 43.06667, longitude: 141.35, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-fukuoka', name: '福冈', admin1: '福冈县', countryCode: 'JP', latitude: 33.6, longitude: 130.41667, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-kobe', name: '神户', admin1: '兵库县', countryCode: 'JP', latitude: 34.6913, longitude: 135.183, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-hiroshima', name: '广岛', admin1: '广岛县', countryCode: 'JP', latitude: 34.4, longitude: 132.45, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-sendai', name: '仙台', admin1: '宫城县', countryCode: 'JP', latitude: 38.26667, longitude: 140.86667, timezone: 'Asia/Tokyo' },
  { cityId: 'jp-okinawa', name: '冲绳', admin1: '冲绳县', countryCode: 'JP', latitude: 26.213, longitude: 127.67851, timezone: 'Asia/Tokyo' },
];

const CITY_MAP = new Map(WEATHER_CITIES.map((city) => [city.cityId, city]));

export function findWeatherCity(cityId: string): WeatherPlace | undefined {
  return CITY_MAP.get(cityId);
}

/** 把任意输入规范化为内置目录中的城市副本；不在目录内或字段不一致时返回 null。 */
export function normalizeWeatherPlace(value: unknown): WeatherPlace | null {
  if (!value || typeof value !== 'object') return null;
  const place = value as WeatherPlace;
  if (!isValidWeatherPlace(place)) return null;
  const catalog = findWeatherCity(place.cityId);
  return catalog ? { ...catalog } : null;
}

export function weatherCitiesByCountry(countryCode: WeatherPlace['countryCode']): WeatherPlace[] {
  return WEATHER_CITIES.filter((city) => city.countryCode === countryCode);
}

/** 运行时校验 IANA 时区；依赖 Intl，不需要网络。 */
export function isValidIanaTimezone(value: string): boolean {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

/** 城市身份校验：必须命中内置目录，且名称、国家、坐标、时区与目录条目完全一致；不接受任意自造地点。 */
export function isValidWeatherPlace(place: WeatherPlace): boolean {
  if (!place || typeof place !== 'object') return false;
  if (typeof place.cityId !== 'string') return false;
  const catalog = findWeatherCity(place.cityId);
  if (!catalog) return false;
  return (
    place.name === catalog.name &&
    place.countryCode === catalog.countryCode &&
    place.latitude === catalog.latitude &&
    place.longitude === catalog.longitude &&
    place.timezone === catalog.timezone
  );
}
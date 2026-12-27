import type { WeatherPlace, WeatherState } from '../../core/weather/types';
import {
  formatPrecipProbability,
  formatTemperatureC,
  resolveWeatherUiMode,
  weatherStatusNote,
} from '../../core/weather/format';
import { weatherCodeInfo } from '../../core/weather/weatherCodes';
import { WeatherIcon } from './WeatherIcon';

interface WeatherCardProps {
  selectedPlace: WeatherPlace | null;
  weather: WeatherState;
  online: boolean;
  onRefresh: () => void;
  /** 获取手机定位设为天气地点。 */
  onLocate?: () => void;
  locating?: boolean;
}

/** 首页顶部当前天气卡片：无城市 / 加载 / 失败 / 缓存与实时数据状态。 */
export function WeatherCard({
  selectedPlace,
  weather,
  online,
  onRefresh,
  onLocate,
  locating,
}: WeatherCardProps) {
  if (!selectedPlace) {
    return (
      <div className="dash-weather is-empty" aria-label="天气未选择城市">
        <span className="dash-weather-kicker">天气</span>
        <strong>未选择城市</strong>
        <small>获取手机定位，显示你所在城市的天气</small>
        {onLocate && (
          <button type="button" className="weather-retry" disabled={locating} onClick={onLocate}>
            {locating ? '定位中…' : '获取手机定位'}
          </button>
        )}
      </div>
    );
  }

  const mode = resolveWeatherUiMode(selectedPlace, weather);
  const place = selectedPlace;
  if (mode === 'loading') {
    return (
      <div
        className="dash-weather is-loading"
        aria-label={`${place.name} 天气加载中`}
        role="status"
      >
        <span className="dash-weather-kicker">天气 · {place.name}</span>
        <strong>正在获取天气…</strong>
        <small>稍候显示当前天气与气温</small>
      </div>
    );
  }
  if (mode === 'error' || !weather.snapshot) {
    return (
      <div
        className="dash-weather is-error"
        aria-label={`${place.name} 天气获取失败`}
        role="status"
      >
        <span className="dash-weather-kicker">天气 · {place.name}</span>
        <strong>天气暂时获取失败</strong>
        <small>{online ? '无法连接天气服务，请稍后重试' : '当前离线，联网后再试'}</small>
        <button type="button" className="weather-retry" onClick={onRefresh}>
          重试
        </button>
      </div>
    );
  }

  const snapshot = weather.snapshot;
  const info = weatherCodeInfo(snapshot.current.weatherCode);
  const today = snapshot.daily[0];
  const precipitation =
    snapshot.current.precipitationProbability ?? today?.precipitationProbabilityMax ?? null;
  const note = weatherStatusNote(weather, online);

  return (
    <div className="dash-weather is-ready" aria-label={`${place.name} 当前天气`}>
      <div className="weather-head">
        <span className="dash-weather-kicker">天气 · {place.name}</span>
        <button
          type="button"
          className="weather-refresh"
          aria-label="刷新天气"
          title="刷新天气"
          disabled={weather.refreshing}
          onClick={onRefresh}
        >
          ↻
        </button>
      </div>
      <div className="weather-main">
        <WeatherIcon icon={info.icon} className="weather-main-icon" />
        <div className="weather-temp">
          <strong>{formatTemperatureC(snapshot.current.temperatureC)}</strong>
          <span>°</span>
        </div>
        <div className="weather-main-meta">
          <span className="weather-cond">{info.label}</span>
          <span>体感 {formatTemperatureC(snapshot.current.apparentTemperatureC)}°</span>
        </div>
      </div>
      <div className="weather-stats">
        <span>最高 {formatTemperatureC(today?.temperatureMaxC)}°</span>
        <span>最低 {formatTemperatureC(today?.temperatureMinC)}°</span>
        <span>降水 {formatPrecipProbability(precipitation)}</span>
      </div>
      <small className="weather-updated">{note}</small>
      <a className="weather-source" href="https://open-meteo.com/" target="_blank" rel="noreferrer">
        Weather data by Open-Meteo.com
      </a>
    </div>
  );
}
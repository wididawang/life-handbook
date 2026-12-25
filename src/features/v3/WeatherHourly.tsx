import type { WeatherSnapshot } from '../../core/weather/types';
import {
  formatPrecipProbability,
  formatTemperatureC,
  formatWeatherHour,
} from '../../core/weather/format';
import { weatherCodeInfo } from '../../core/weather/weatherCodes';
import { WeatherIcon } from './WeatherIcon';

interface WeatherHourlyProps {
  snapshot: WeatherSnapshot;
}

/** 未来 12 小时预报：横向滚动小卡片，保持首页紧凑。 */
export function WeatherHourly({ snapshot }: WeatherHourlyProps) {
  if (snapshot.hourly.length === 0) {
    return (
      <section className="weather-hourly" aria-label="未来小时天气">
        <div className="weather-subhead">
          <h3>未来几小时</h3>
          <span>暂无小时预报</span>
        </div>
      </section>
    );
  }
  return (
    <section className="weather-hourly" aria-label="未来小时天气">
      <div className="weather-subhead">
        <h3>未来几小时</h3>
        <span>逐小时 · {snapshot.hourly.length} 小时</span>
      </div>
      <div className="weather-hourly-scroll" role="list">
        {snapshot.hourly.map((item, index) => {
          const info = weatherCodeInfo(item.weatherCode);
          const timeLabel =
            item.time === snapshot.current.time ? '现在' : formatWeatherHour(item.time);
          const precip = formatPrecipProbability(item.precipitationProbability);
          return (
            <div
              key={`${item.time}-${index}`}
              className="weather-hour-item"
              role="listitem"
              aria-label={`${timeLabel} ${info.label} ${formatTemperatureC(item.temperatureC)}度 降水${precip}`}
              title={info.label}
            >
              <span className="weather-hour-time">{timeLabel}</span>
              <WeatherIcon icon={info.icon} className="weather-hour-icon" />
              <strong>{formatTemperatureC(item.temperatureC)}°</strong>
              <span className="weather-hour-cond">{info.label}</span>
              <small>{precip}</small>
            </div>
          );
        })}
      </div>
    </section>
  );
}
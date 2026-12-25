import type { WeatherSnapshot } from '../../core/weather/types';
import {
  formatPrecipProbability,
  formatTemperatureC,
  formatWeatherDayDate,
  formatWeatherDayLabel,
} from '../../core/weather/format';
import { weatherCodeInfo } from '../../core/weather/weatherCodes';
import { WeatherIcon } from './WeatherIcon';

interface WeatherFutureProps {
  snapshot: WeatherSnapshot;
}

/** 未来 7 天预报：日期/星期、天气现象、最高/最低温与降水概率。 */
export function WeatherFuture({ snapshot }: WeatherFutureProps) {
  if (snapshot.daily.length === 0) {
    return (
      <section className="weather-future" aria-label="未来 7 天天气">
        <div className="weather-subhead">
          <h3>未来 7 天</h3>
          <span>暂无每日预报</span>
        </div>
      </section>
    );
  }
  return (
    <section className="weather-future" aria-label="未来 7 天天气">
      <div className="weather-subhead">
        <h3>未来 {snapshot.daily.length} 天</h3>
        <span>{snapshot.timezone}</span>
      </div>
      <div className="weather-days" role="list">
        {snapshot.daily.map((day, index) => {
          const info = weatherCodeInfo(day.weatherCode);
          const dayLabel = formatWeatherDayLabel(day.date, index);
          const precip = formatPrecipProbability(day.precipitationProbabilityMax);
          const max = formatTemperatureC(day.temperatureMaxC);
          const min = formatTemperatureC(day.temperatureMinC);
          return (
            <div
              key={day.date}
              className="weather-day-item"
              role="listitem"
              aria-label={`${dayLabel} ${formatWeatherDayDate(day.date)} ${info.label} 最高${max}度 最低${min}度 降水${precip}`}
              title={info.label}
            >
              <span className="weather-day-name">{dayLabel}</span>
              <span className="weather-day-date">{formatWeatherDayDate(day.date)}</span>
              <WeatherIcon icon={info.icon} className="weather-day-icon" />
              <span className="weather-day-cond">{info.label}</span>
              <div className="weather-day-temps">
                <strong>{max}°</strong>
                <span>{min}°</span>
              </div>
              <small>{precip}</small>
            </div>
          );
        })}
      </div>
    </section>
  );
}
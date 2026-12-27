import { useState } from 'react';
import { locateWeatherPlace } from '../../core/weather/geolocation';
import { useLifeApp } from './app-context';

/** 「获取手机定位」共用动作：定位 → 存为天气地点 → 提示结果。 */
export function useLocateWeather() {
  const { service, toast } = useLifeApp();
  const [locating, setLocating] = useState(false);

  const locate = async () => {
    if (locating) return;
    setLocating(true);
    try {
      const place = await locateWeatherPlace();
      await service.updatePreferences({ weatherLocation: place });
      toast(`已定位到${place.name}，天气更新中`);
    } catch (error) {
      toast(error instanceof Error ? error.message : '定位失败，请稍后重试');
    } finally {
      setLocating(false);
    }
  };

  return { locating, locate: () => void locate() };
}

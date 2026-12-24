import { useEffect, useState } from 'react';
import { keyOf } from './time';

/**
 * 今天的日期 key（YYYY-MM-DD），跨过零点自动刷新。
 * 页面长时间开着时，打卡不会落到昨天。
 */
export function useTodayKey(): string {
  const [key, setKey] = useState(() => keyOf(new Date()));

  useEffect(() => {
    let timer = 0;

    function schedule(): void {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(
        () => {
          const next = keyOf(new Date());
          setKey((prev) => (prev === next ? prev : next));
          schedule();
        },
        nextMidnight.getTime() - now.getTime() + 1000,
      );
    }

    schedule();
    return () => window.clearTimeout(timer);
  }, []);

  return key;
}

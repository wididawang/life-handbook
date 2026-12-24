import { useEffect } from 'react';
import { dueForAutoDone } from './autoDone';
import { markAuto } from './mutations';
import type { LifeStore } from './store';
import { keyOf } from './time';

/**
 * 每分钟（以及切回前台时）把今天已过点、还没勾的块记成「到点自动」。
 * 这只是留痕，不算完成：复盘只认手动勾的 done / min，连续天数也不会被它撑起来。
 */
export function useAutoDone(store: LifeStore): void {
  const { update } = store;

  useEffect(() => {
    const tick = () =>
      update((prev) => {
        const now = new Date();
        const ids = dueForAutoDone(prev, now);
        return ids.length ? markAuto(prev, keyOf(now), ids) : prev;
      });

    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };

    tick();
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [update]);
}

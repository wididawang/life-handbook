import { useEffect } from 'react';
import { dueForAutoDone } from './autoDone';
import { markDone } from './mutations';
import type { LifeStore } from './store';
import { keyOf } from './time';

/**
 * 每分钟（以及切回前台时）把今天已过点、还没勾的块补成完成。
 * 补的只是默认值，事后手动改成「只做最低 / 跳过」不会被改回来。
 */
export function useAutoDone(store: LifeStore): void {
  const { update } = store;

  useEffect(() => {
    const tick = () =>
      update((prev) => {
        const now = new Date();
        const ids = dueForAutoDone(prev, now);
        return ids.length ? markDone(prev, keyOf(now), ids) : prev;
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
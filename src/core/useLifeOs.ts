import { useCallback, useEffect, useState } from 'react';
import {
  loadLifeOs,
  LIFEOS_KEY,
  type LifeOs,
} from './lifeos';
import { saveLifeOsPersisted } from './lifeosPersist';

const EVENT = 'lc-lifeos';

/** 所有页面共用一个 localStorage 键；任何一处改动后广播，其他页面自动跟上。 */
export function useLifeOs(): {
  os: LifeOs;
  update: (producer: (prev: LifeOs) => LifeOs) => LifeOs;
  saveFailed: boolean;
} {
  const [os, setOs] = useState<LifeOs>(loadLifeOs);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    const sync = (): void => setOs(loadLifeOs());
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === LIFEOS_KEY) sync();
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = useCallback((producer: (prev: LifeOs) => LifeOs): LifeOs => {
    const current = loadLifeOs();
    const next = producer(current);
    if (next === current) return current;
    const ok = saveLifeOsPersisted(next);
    setSaveFailed(!ok);
    setOs(loadLifeOs());
    return next;
  }, []);

  return { os, update, saveFailed };
}
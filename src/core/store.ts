import { useCallback, useEffect, useRef, useState } from 'react';
import { loadState, saveState } from './storage';
import type { DateKey, LifeState, TaskStatus } from './types';

export interface LifeStore {
  state: LifeState;
  /** 载入时修过的数据问题，只在本次显示。 */
  warnings: string[];
  saveFailed: boolean;
  /** 浏览器里之前是否有数据。 */
  loaded: boolean;
  /** 给某天某一块打卡；重复点同一个状态不会把状态清掉。 */
  setStatus: (dayKey: DateKey, itemId: string, status: TaskStatus) => void;
  /** 应用一个纯函数变更。 */
  update: (producer: (state: LifeState) => LifeState) => void;
  replaceState: (next: LifeState) => void;
}

export function useLifeState(): LifeStore {
  const [initial] = useState(loadState);
  const [state, setState] = useState<LifeState>(initial.state);
  const [saveFailed, setSaveFailed] = useState(false);
  const skipFirstSave = useRef(true);

  useEffect(() => {
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    setSaveFailed(!saveState(state));
  }, [state]);

  const setStatus = useCallback((dayKey: DateKey, itemId: string, status: TaskStatus) => {
    setState((prev) => {
      const day = prev.days[dayKey] ?? {};
      if (day.st?.[itemId] === status) return prev;

      const st = { ...(day.st ?? {}), [itemId]: status };
      const nextDay = { ...day, st };
      return { ...prev, days: { ...prev.days, [dayKey]: nextDay } };
    });
  }, []);

  const update = useCallback((producer: (state: LifeState) => LifeState) => {
    setState(producer);
  }, []);

  const replaceState = useCallback((next: LifeState) => setState(next), []);

  return {
    state,
    warnings: initial.warnings,
    saveFailed,
    loaded: initial.existed,
    setStatus,
    update,
    replaceState,
  };
}
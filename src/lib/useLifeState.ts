import { useCallback, useEffect, useRef, useState } from 'react';
import type { LifeState, TaskStatus } from '../data/types';
import { loadState, saveState } from './storage';

export interface LifeStore {
  state: LifeState;
  warnings: string[];
  saveFailed: boolean;
  loaded: boolean;
  setStatus: (dayKey: string, itemId: string, status: TaskStatus) => void;
  /** Apply a pure state transition. */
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

  const setStatus = useCallback((dayKey: string, itemId: string, status: TaskStatus) => {
    setState((prev) => {
      const day = prev.days[dayKey] ?? {};
      const st = { ...(day.st ?? {}) };
      if (st[itemId] === status) {
        delete st[itemId];
      } else {
        st[itemId] = status;
      }

      const nextDay = { ...day };
      if (Object.keys(st).length) {
        nextDay.st = st;
      } else {
        delete nextDay.st;
      }

      const days = { ...prev.days };
      if (Object.keys(nextDay).length) {
        days[dayKey] = nextDay;
      } else {
        delete days[dayKey];
      }

      return { ...prev, days };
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

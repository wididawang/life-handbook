import { useCallback, useEffect, useRef, useState } from 'react';
import { markStatus } from './mutations';
import { normalizeState } from './schema';
import { flushMirror, IS_NATIVE, retryMirror, subscribeMirror } from './native';
import { loadState, saveState } from './storage';
import { STORAGE_KEYS, type DateKey, type LifeState, type TaskStatus } from './types';

/** 写盘防抖：连打文字时不再每个键都整份序列化一次。 */
const SAVE_DELAY = 300;

export interface LifeStore {
  state: LifeState;
  /** 载入时修过的数据问题，只在本次显示。 */
  warnings: string[];
  saveFailed: boolean;
  /** App 里写私有目录失败的原因，空串表示正常。 */
  nativeError: string;
  /** 浏览器里之前是否有数据。 */
  loaded: boolean;
  /** 给某天某一块打卡；重复点同一个状态不会把状态清掉。 */
  setStatus: (dayKey: DateKey, itemId: string, status: TaskStatus) => void;
  /** 应用一个纯函数变更。 */
  update: (producer: (state: LifeState) => LifeState) => void;
  replaceState: (next: LifeState) => void;
  /** 保存失败后再试一次（配额腾出来了、换了浏览器权限）。 */
  retrySave: () => void;
}

export function useLifeState(): LifeStore {
  const [initial] = useState(loadState);
  const [state, setState] = useState<LifeState>(initial.state);
  const [saveFailed, setSaveFailed] = useState(false);
  const [nativeError, setNativeError] = useState('');
  /** 挂载时的那份状态：同一对象说明没人改过，不用写盘（也避开 StrictMode 的二次挂载）。 */
  const baseline = useRef(initial.state);
  const skipNextSave = useRef(false);
  const pending = useRef<LifeState | null>(null);
  const latest = useRef(state);
  latest.current = state;
  const timer = useRef<number | undefined>(undefined);
  const writing = useRef(false);

  /** 立刻把待写的数据落盘（关页、切后台、别的标签页来消息时用）。 */
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const next = pending.current;
    pending.current = null;
    if (!next) return;
    writing.current = true;
    const result = saveState(next);
    // 浏览器写失败时把这份留回去：下一次改动或关页还会再试一次。
    // 原生镜像失败由 native.ts 的队列自己重试，这里不重复排队。
    if (result.local !== 'saved') pending.current = next;
    else setSaveFailed(false);
    if (result.local === 'failed' || result.local === 'unavailable') setSaveFailed(true);
    writing.current = false;
  }, []);

  useEffect(() => {
    if (!IS_NATIVE) return;
    setNativeError('');
    return subscribeMirror((status) => setNativeError(status.error));
  }, []);

  useEffect(() => {
    if (state === baseline.current) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    pending.current = state;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY);
  }, [state, flush]);

  // 关页 / 切到后台时先把没写完的数据补上，避免最后 300ms 的改动丢掉。
  useEffect(() => {
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, [flush]);

  // 两个标签页同时开着时，谁写的就听谁的：另一边收到通知直接换成新数据。
  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== STORAGE_KEYS.life || writing.current) return;
      if (event.newValue == null) {
        skipNextSave.current = true;
        pending.current = null;
        setState(normalizeState({}).state);
        return;
      }
      if (pending.current) {
        flush();
        return;
      }
      try {
        const next = normalizeState(JSON.parse(event.newValue)).state;
        skipNextSave.current = true;
        setState(next);
      } catch {
        // 广播内容坏了就不采纳，本地数据不动。
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [flush]);

  const setStatus = useCallback((dayKey: DateKey, itemId: string, status: TaskStatus) => {
    skipNextSave.current = false;
    setState((prev) => markStatus(prev, dayKey, itemId, status));
  }, []);

  const update = useCallback((producer: (state: LifeState) => LifeState) => {
    skipNextSave.current = false;
    setState(producer);
  }, []);

  const replaceState = useCallback((next: LifeState) => {
    skipNextSave.current = false;
    setState(next);
  }, []);

  /** 用户点「重试」：没有待写的就拿当前这份重新试，原生镜像也一起重试。 */
  const retrySave = useCallback(() => {
    if (!pending.current) pending.current = latest.current;
    flush();
    if (IS_NATIVE) {
      void retryMirror().then((result) => {
        if (!result.ok) setNativeError(result.error ?? '写入失败');
      });
    } else {
      void flushMirror();
    }
  }, [flush]);

  return {
    state,
    warnings: initial.warnings,
    saveFailed,
    nativeError,
    loaded: initial.existed,
    setStatus,
    update,
    replaceState,
    retrySave,
  };
}
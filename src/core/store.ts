import { useCallback, useEffect, useRef, useState } from 'react';
import { markStatus } from './mutations';
import { normalizeState } from './schema';
import { flushMirror, IS_NATIVE, retryMirror, subscribeMirror } from './native';
import { loadState, safeStorage, saveState } from './storage';
import { resolveRemote } from './tabConflict';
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
  /** 另一标签有更新且你有未落盘改动时非 null：需要你选择。 */
  conflict: { localRaw: string; remoteRaw: string } | null;
  /** 保留本地（关闭提示）。 */
  keepLocal: () => void;
  /** 改用另一个标签的数据（它已落盘，不再重复写）。 */
  useRemote: () => void;
  /** 给某天某一块打卡；重复点同一个状态不会把状态清掉。 */
  setStatus: (dayKey: DateKey, itemId: string, status: TaskStatus) => void;
  /** 应用一个纯函数变更。 */
  update: (producer: (state: LifeState) => LifeState) => void;
  replaceState: (next: LifeState) => void;
  /** 保存失败后再试一次（配额腾出来了、换了浏览器权限）。 */
  retrySave: () => void;
  /** 数据已很大、可能接近存储上限（写盘仍可能成功）：给提示。 */
  sizeWarning: string | null;
}

export function useLifeState(): LifeStore {
  const [initial] = useState(loadState);
  const [state, setState] = useState<LifeState>(initial.state);
  const [saveFailed, setSaveFailed] = useState(false);
  const [nativeError, setNativeError] = useState('');
  const [conflict, setConflict] = useState<{ localRaw: string; remoteRaw: string } | null>(null);
  const [sizeWarning, setSizeWarning] = useState<string | null>(null);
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
    let text: string;
    try {
      text = JSON.stringify(next);
    } catch {
      text = '';
    }
    const WARN_CHARS = 2_200_000;
    setSizeWarning(
      text.length > WARN_CHARS
        ? `数据约 ${(text.length / 1048576).toFixed(1)}MB（UTF-16），可能接近存储上限，建议先导出备份。`
        : null,
    );
    const result = saveState(next, text || undefined);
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

  // 两标签同时开着：有未落盘改动时不覆盖对方，先存自己的，再给你选。
  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== STORAGE_KEYS.life || writing.current) return;
      if (event.newValue == null) {
        skipNextSave.current = true;
        pending.current = null;
        setConflict(null);
        setState(normalizeState({}).state);
        return;
      }
      const hasPending = pending.current !== null;
      const decision = resolveRemote({
        pending: hasPending,
        localRaw: hasPending ? JSON.stringify(pending.current) : null,
        remoteRaw: event.newValue,
      });
      if (decision === 'keep-local') {
        flush();
        const savedRaw = safeStorage()?.getItem(STORAGE_KEYS.life) ?? null;
        try {
          safeStorage()?.setItem(STORAGE_KEYS.conflict, event.newValue);
        } catch {
          // 快照存不下不影响本地数据。
        }
        setConflict({ localRaw: savedRaw ?? '', remoteRaw: event.newValue });
        return;
      }
      if (decision === 'clear') {
        skipNextSave.current = true;
        pending.current = null;
        setConflict(null);
        setState(normalizeState({}).state);
        return;
      }
      if (hasPending) {
        flush(); // 远程和本地一样，落盘即可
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

  const keepLocal = useCallback(() => setConflict(null), []);

  const useRemote = useCallback(() => {
    if (!conflict) return;
    setConflict(null);
    try {
      const next = normalizeState(JSON.parse(conflict.remoteRaw)).state;
      skipNextSave.current = true; // 远程已经落盘，不要再写一份
      setState(next);
    } catch {
      setConflict(null);
    }
  }, [conflict]);

  return {
    state,
    warnings: initial.warnings,
    saveFailed,
    nativeError,
    loaded: initial.existed,
    conflict,
    keepLocal,
    useRemote,
    setStatus,
    update,
    replaceState,
    retrySave,
    sizeWarning,
  };
}

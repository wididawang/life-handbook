import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastAction, ToastItem } from './Toast';

/**
 * 一摞会自己消失的提示。原来计划、饮食、记录、更多四页各写一份「设提示 + 定时清掉」，
 * 这里统一成一处，并且保留最近两条：连删两个东西时，两次「撤销」都还在。
 */
export function useFlash(
  ms = 4000,
): {
  items: ToastItem[];
  say: (text: string, action?: ToastAction) => void;
} {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const timers = useRef(new Map<number, number>());

  useEffect(
    () => () => {
      for (const timer of timers.current.values()) window.clearTimeout(timer);
      timers.current.clear();
    },
    [],
  );

  const say = useCallback(
    (text: string, action?: ToastAction) => {
      const id = (seq.current += 1);
      // 最多留两条，再来的把最旧那条挤掉。
      setItems((prev) => [...prev.slice(-1), { id, text, action: action ?? null }]);
      timers.current.set(
        id,
        window.setTimeout(() => {
          setItems((prev) => prev.filter((item) => item.id !== id));
          timers.current.delete(id);
        }, ms),
      );
    },
    [ms],
  );

  return { items, say };
}

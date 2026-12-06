import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 一句会自己消失的提示。原来计划、饮食、记录、更多四页各写一份「设提示 + 定时清掉」，
 * 时长和清 timer 的时机略有出入，这里统一成一处。
 */
export function useFlash(ms = 4000): { message: string; say: (text: string) => void } {
  const [message, setMessage] = useState('');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const say = useCallback(
    (text: string) => {
      setMessage(text);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setMessage(''), ms);
    },
    [ms],
  );

  return { message, say };
}

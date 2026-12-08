/**
 * 卡片折叠状态。
 *
 * 手机上一屏就这么高，卡一多整页就拉成老长。默认收起，展开过的记住。
 */
import { useState } from 'react';

const KEY = 'lh-card-fold';

function read(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

/** 各页各存各的键，合并写入，别互相盖掉。 */
function write(patch: Record<string, boolean>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
  } catch {
    // 存不下就算了，不影响当次使用
  }
}

export interface CardFold {
  folded: Record<string, boolean>;
  toggle: (id: string) => void;
  /** 折着的时候点空白处也能展开，不用专门去点那个小箭头。 */
  openOnClick: (id: string) => (() => void) | undefined;
}

/** `defaultOpen` 里给的这几张默认展开，其余收起。 */
export function useCardFold(ids: string[], defaultOpen: string[] = []): CardFold {
  const [folded, setFolded] = useState<Record<string, boolean>>(() => {
    const saved = read();
    const next: Record<string, boolean> = {};
    for (const id of ids) {
      next[id] = saved[id] === undefined ? !defaultOpen.includes(id) : saved[id];
    }
    return next;
  });

  const toggle = (id: string): void => {
    setFolded((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      write({ [id]: next[id] });
      return next;
    });
  };

  const openOnClick = (id: string) => (folded[id] ? () => toggle(id) : undefined);

  return { folded, toggle, openOnClick };
}

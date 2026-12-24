// 到点没勾的块，记一笔「到点自动」留痕，不算完成；复盘只认手动勾的状态。
// 只补「今天」：昨天及更早的空白保持原样，否则一打开应用过去的记录就全变成 100%，复盘没法看。

import { isLive, planFor, statusOf } from './plan';
import { keyOf, nowMinutes, toMin } from './time';
import type { LifeState } from './types';

/** 今天已过结束时间、还没勾、且今天有效的块 id。 */
export function dueForAutoDone(state: LifeState, now: Date): string[] {
  const key = keyOf(now);
  const minutes = nowMinutes(now);
  const due: string[] = [];

  for (const item of planFor(state, now)) {
    if (!isLive(item, now)) continue;
    if (statusOf(state, key, item.id) !== undefined) continue;

    const start = toMin(item.s);
    const end = toMin(item.e || item.s);
    if (end < start) continue; // 23:30–00:30 这种跨零点的块，留到明天再说
    if (end <= minutes) due.push(item.id);
  }

  return due;
}

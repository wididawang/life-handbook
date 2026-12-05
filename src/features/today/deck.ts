import type { TaskStatus } from '../../core/types';

/** 第一张还没定（没打卡 / 没跳）的卡片；全定完返回 -1。 */
export function firstPending(statuses: Array<TaskStatus | undefined>): number {
  return statuses.findIndex((status) => status === undefined);
}

/**
 * 当前该展示哪一张：
 * - 没手动回看时，停在第一张待办；
 * - 全定完则停在最后一张；
 * - 回看时停在被点的那张（越界自动夹住）。
 */
export function resolveIndex(
  statuses: Array<TaskStatus | undefined>,
  peek: number | null,
): number {
  if (statuses.length === 0) return -1;
  if (peek !== null) return Math.min(Math.max(peek, 0), statuses.length - 1);
  const first = firstPending(statuses);
  return first === -1 ? statuses.length - 1 : first;
}

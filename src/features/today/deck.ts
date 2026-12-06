import type { TaskStatus } from '../../core/types';

/** 还没定，或只是「到点自动」留了一笔、等着人确认的卡片。 */
export const isPending = (status: TaskStatus | undefined): boolean =>
  status === undefined || status === 'auto';

/** 已经由人定过：完成 / 只做最低 / 跳过。 */
export const isSettled = (status: TaskStatus | undefined): boolean =>
  status === 'done' || status === 'min' || status === 'skip';

/** 第一张待办；全定完返回 -1。 */
export function firstPending(statuses: Array<TaskStatus | undefined>): number {
  return statuses.findIndex(isPending);
}

/**
 * 当前该展示哪一张：
 * - 没手动回看时，停在第一张待办（含等着确认的自动卡）；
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

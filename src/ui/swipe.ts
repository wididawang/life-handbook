// 左右滑切页的判定：只做「是不是一次横滑」和「下一站在哪」两件纯事，方便单测。
export type SwipeDir = 'next' | 'prev';

/** 手指至少要走这么远，才当切页，免得点按时轻微抖一下也翻页。 */
const MIN_DX = 64;
/** 横向位移要压过纵向这么多倍，否则八成是在上下滚页面。 */
const RATIO = 1.8;
/** 超过这个时长算拖拽或长按，不切页。 */
const MAX_MS = 900;

/**
 * 一次触摸够不够格切页。dx < 0（往左划）去下一页，dx > 0 回上一页。
 * 竖着划、划得太慢、划得太短都返回 null，交给页面自己处理。
 */
export function swipeDir(dx: number, dy: number, ms: number): SwipeDir | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(ms)) return null;
  if (ms < 0 || ms > MAX_MS) return null;
  if (Math.abs(dx) < MIN_DX) return null;
  if (Math.abs(dx) < Math.abs(dy) * RATIO) return null;
  return dx < 0 ? 'next' : 'prev';
}

/** 在页面清单里往前走一格；到头了返回 null，不绕回去。 */
export function stepTab<T extends string>(list: readonly T[], current: T, dir: SwipeDir): T | null {
  const at = list.indexOf(current);
  if (at < 0) return null;
  const index = dir === 'next' ? at + 1 : at - 1;
  return list[index] ?? null;
}

const BLOCK_SELECTOR = 'input, textarea, select, [contenteditable="true"], [data-no-swipe]';

/**
 * 手指落在输入框、或落在能横向滚动的容器（标签行、日期条）里时，不抢手势：
 * 那些地方自己会横着滚，抢过来只会让人划不动。
 */
export function blocksSwipe(from: Element | null, stop: Element | null): boolean {
  let node = from;
  while (node && node !== stop) {
    if (node.matches(BLOCK_SELECTOR)) return true;
    const style = getComputedStyle(node);
    if (
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      node.scrollWidth > node.clientWidth + 4
    ) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

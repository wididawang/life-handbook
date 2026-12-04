// 移动端禁止缩放：iOS Safari 会忽略 user-scalable=no，
// 所以除了 index.html 的 viewport，还要拦掉手势事件和双指触摸。

let locked = false;

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

/** 拦掉双指缩放、双击放大和 iOS 的 gesture 事件；返回解绑函数。 */
export function lockViewportZoom(): () => void {
  if (typeof document === 'undefined' || locked) return () => undefined;
  if (!isTouchDevice()) return () => undefined;
  locked = true;

  const stopGesture = (event: Event): void => {
    event.preventDefault();
  };

  const stopMultiTouch = (event: TouchEvent): void => {
    if (event.touches.length > 1) event.preventDefault();
  };

  let lastTouchEnd = 0;
  const stopDoubleTap = (event: TouchEvent): void => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) event.preventDefault();
    lastTouchEnd = now;
  };

  document.addEventListener('gesturestart', stopGesture, { passive: false });
  document.addEventListener('gesturechange', stopGesture, { passive: false });
  document.addEventListener('gestureend', stopGesture, { passive: false });
  document.addEventListener('touchstart', stopMultiTouch, { passive: false });
  document.addEventListener('touchmove', stopMultiTouch, { passive: false });
  document.addEventListener('touchend', stopDoubleTap, { passive: false });

  return () => {
    document.removeEventListener('gesturestart', stopGesture);
    document.removeEventListener('gesturechange', stopGesture);
    document.removeEventListener('gestureend', stopGesture);
    document.removeEventListener('touchstart', stopMultiTouch);
    document.removeEventListener('touchmove', stopMultiTouch);
    document.removeEventListener('touchend', stopDoubleTap);
    locked = false;
  };
}

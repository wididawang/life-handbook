// 首次进入的「排一张自己的表」和「上手三步」。都只出现一次，之后可在「更多」里重来。

export const BUILD_KEY = 'lc_build_v1';
const TIPS_KEY = 'lc_tips_v1';
const TIPS_EVENT = 'lh-tips';

export function shouldBuild(): boolean {
  try {
    return window.localStorage.getItem(BUILD_KEY) !== '1';
  } catch {
    return false;
  }
}

export function markBuilt(): void {
  try {
    window.localStorage.setItem(BUILD_KEY, '1');
  } catch {
    // 存不下就下次再问，不挡使用。
  }
}

export function tipsSeen(): boolean {
  try {
    return window.localStorage.getItem(TIPS_KEY) === '1';
  } catch {
    return true;
  }
}

export function markTipsSeen(): void {
  try {
    window.localStorage.setItem(TIPS_KEY, '1');
  } catch {
    // 同上，不影响使用。
  }
}

/** 「更多」里点「再看一次上手」：清掉标记，通知应用层重弹。 */
export function askTipsAgain(): void {
  try {
    window.localStorage.removeItem(TIPS_KEY);
  } catch {
    // 清不掉也照样弹，只是下次开可能再弹一次。
  }
  window.dispatchEvent(new Event(TIPS_EVENT));
}

export function onTipsAgain(cb: () => void): () => void {
  window.addEventListener(TIPS_EVENT, cb);
  return () => window.removeEventListener(TIPS_EVENT, cb);
}

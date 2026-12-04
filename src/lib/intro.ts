// 开场页的显示规则：每天第一次打开出现一次，当天再进不再打扰。

import { todayKey } from './time';

export const INTRO_KEY = 'lc_intro_v1';

/** 纯粹判断，方便测试。 */
export function introDue(stored: string | null, dayKey: string): boolean {
  return stored !== dayKey;
}

export function shouldShowIntro(dayKey: string = todayKey()): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return introDue(window.localStorage.getItem(INTRO_KEY), dayKey);
  } catch {
    return false;
  }
}

export function markIntroSeen(dayKey: string = todayKey()): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(INTRO_KEY, dayKey);
  } catch {
    // 存不下就下次再出现，不影响使用。
  }
}

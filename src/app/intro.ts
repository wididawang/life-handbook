// 开场只在首次安装或版本升级后出现一次。把版本号改掉，就等于让所有
// 老用户再看一遍新开场；日常冷启动不再挡路。

export const INTRO_KEY = 'lc_intro_seen_v1';
export const INTRO_VERSION = 'v1';

export function shouldShowIntro(seen: string | null): boolean {
  return seen !== INTRO_VERSION;
}

export function readIntroSeen(): string | null {
  try {
    return window.localStorage.getItem(INTRO_KEY);
  } catch {
    return null;
  }
}

export function markIntroSeen(): void {
  try {
    window.localStorage.setItem(INTRO_KEY, INTRO_VERSION);
  } catch {
    // 存不下就当作没看过，下次再显示，不阻断使用。
  }
}

// 首次进入的「排一张自己的表」。只出现一次，可以跳过，之后在「更多」里也能重来。

export const BUILD_KEY = 'lc_build_v1';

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
    // 存不下就下次再问一遍，不阻断使用。
  }
}

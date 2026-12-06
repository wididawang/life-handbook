/**
 * 从地址栏里认页面：`?tab=note` 或 `#note`。
 * 桌面收藏、manifest 快捷方式都靠它直接落到某一页；认不出来就回「今天」。
 */
export const pickTab = (
  search: string,
  hash: string,
  ids: readonly string[],
): string | null => {
  const candidates = [new URLSearchParams(search).get('tab'), hash.replace(/^#/, '')];
  for (const raw of candidates) {
    if (raw && ids.includes(raw)) return raw;
  }
  return null;
};

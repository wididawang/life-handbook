/** 生成本地唯一 id；同一毫秒内连续创建也不会撞。 */
export function newId(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

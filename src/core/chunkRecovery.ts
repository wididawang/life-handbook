// 懒加载分包取不到时的处理判断。纯函数，方便单测。

export type ChunkRecovery = 'reload' | 'offline' | 'give-up';

/**
 * 在线且这个版本还没刷新过：刷新一次；离线：提示联网；同一版本已经刷过还失败：不再循环。
 */
export function decideChunkRecovery(
  online: boolean,
  version: string,
  lastReloadVersion: string | null,
): ChunkRecovery {
  if (!online) return 'offline';
  if (lastReloadVersion === version) return 'give-up';
  return 'reload';
}

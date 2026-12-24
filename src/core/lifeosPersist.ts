// 保存 LifeOS 并同步更新原生镜像；单独一层，避免 lifeos.ts 与 native.ts 互相依赖。
import { saveLifeOs, type LifeOs } from './lifeos';
import { packOsMirror } from './lifeosMirror';
import { IS_NATIVE, mirrorOsState } from './native';

export function saveLifeOsPersisted(next: LifeOs): boolean {
  const ok = saveLifeOs(next);
  if (ok && IS_NATIVE) {
    try {
      mirrorOsState(packOsMirror(next, Date.now()));
    } catch {
      // 镜像失败由 native 队列重试，不影响 localStorage 已保存。
    }
  }
  return ok;
}

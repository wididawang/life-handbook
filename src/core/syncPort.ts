// 未来接入跨设备同步的边界接口：本轮只实现 localOnly，不引入任何网络请求。
// 同步适配器只交换这一份带版本的快照；业务代码不直接依赖同步实现。
import type { LifeOs } from './lifeos';
import type { Preferences } from './preferences';
import type { LifeState } from './types';

export interface LocalSnapshot {
  schemaVersion: 2;
  exportedAt: string;
  state: LifeState;
  lifeOs: LifeOs;
  preferences: Partial<Preferences>;
}

export interface SnapshotMeta {
  schemaVersion: number;
  exportedAt: string;
}

/** 预留的同步端口：未来云同步实现 push/pull 时复用同一份快照结构。 */
export interface SyncPort {
  readonly id: string;
  readonly kind: 'local-only' | 'remote';
  status(): { state: 'local-only' | 'idle' | 'syncing' | 'error'; lastSyncAt?: string; message: string };
  push(snapshot: LocalSnapshot): Promise<{ ok: boolean; message: string }>;
  pull(since?: string): Promise<{ ok: boolean; snapshot?: LocalSnapshot; message: string }>;
}

/** 本轮唯一实现：明确告知只在本机，不上传任何数据。 */
export function createLocalOnlySyncPort(): SyncPort {
  return {
    id: 'local-only',
    kind: 'local-only',
    status: () => ({
      state: 'local-only',
      message: '本地优先模式：数据只存在这台设备，未启用跨设备同步。',
    }),
    push: async () => ({
      ok: false,
      message: '当前为本地优先模式，未配置同步服务；请使用「数据 → 下载备份」迁移。',
    }),
    pull: async () => ({
      ok: false,
      message: '当前为本地优先模式，没有可拉取的远端数据。',
    }),
  };
}
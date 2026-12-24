// 健康知识包的读取与更新：先用手上这份，联网时换新版。
// 和「AI 生活规划师」那套同构，只是换了地址和存储键。

import { normalizePack, type KnowledgePack } from '../../data/planKnowledge';
import { OFFLINE_HEALTH_KB } from '../../data/healthKnowledge';
import { HEALTH_KB_URL } from '../../core/native';
import { safeStorage } from '../../core/storage';
import { pad2 } from '../../core/time';
import { STORAGE_KEYS } from '../../core/types';

export interface HealthKbState {
  pack: KnowledgePack;
  source: 'offline' | 'cached' | 'updated' | 'current';
  checkedAt: string;
}

const listeners = new Set<(state: HealthKbState) => void>();

export function onHealthKbChange(fn: (state: HealthKbState) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

interface Cached {
  pack: KnowledgePack;
  checkedAt: string;
}

function readCache(): Cached | null {
  const store = safeStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEYS.health);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const shape = parsed as Partial<Cached>;
    const pack = normalizePack(shape.pack);
    if (!pack) return null;
    return { pack, checkedAt: typeof shape.checkedAt === 'string' ? shape.checkedAt : '' };
  } catch {
    return null;
  }
}

function stamp(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

function writeCache(pack: KnowledgePack): string {
  const checkedAt = stamp();
  try {
    safeStorage()?.setItem(
      STORAGE_KEYS.health,
      JSON.stringify({ pack, checkedAt } satisfies Cached),
    );
  } catch {
    // 存不下不影响这次使用。
  }
  return checkedAt;
}

export function loadHealthKb(): HealthKbState {
  const cached = readCache();
  if (cached) return { pack: cached.pack, source: 'cached', checkedAt: cached.checkedAt };
  return { pack: OFFLINE_HEALTH_KB, source: 'offline', checkedAt: '' };
}

export function healthCheckedMs(checkedAt: string): number {
  if (!checkedAt) return 0;
  const ms = new Date(checkedAt.replace(' ', 'T')).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export async function refreshHealthKb(
  url = HEALTH_KB_URL,
): Promise<HealthKbState & { message: string }> {
  const current = loadHealthKb();
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 8000);
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller?.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: unknown = await response.json();
    const pack = normalizePack(data);
    if (!pack) throw new Error('知识包格式不对');
    if (pack.version === current.pack.version) {
      const checkedAt = writeCache(pack);
      return {
        pack,
        source: 'current',
        checkedAt,
        message: `健康知识包已是最新（${pack.version}）`,
      };
    }
    const checkedAt = writeCache(pack);
    const state: HealthKbState = { pack, source: 'updated', checkedAt };
    listeners.forEach((fn) => {
      try {
        fn(state);
      } catch {
        // 单个订阅者出错不影响别人。
      }
    });
    return { ...state, message: `健康知识包已更新到 ${pack.version}` };
  } catch {
    return {
      ...current,
      message:
        current.source === 'offline'
          ? '没有网络，正在用离线健康知识包'
          : '没连上，继续用上次同步的版本',
    };
  } finally {
    clearTimeout(timer);
  }
}

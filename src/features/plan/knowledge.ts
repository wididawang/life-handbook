// 知识包加载：优先用上次联网存下来的版本，其次用离线内置版；
// 联网时再尝试拉一次 /plan-kb.json，拿到更新的版本就覆盖缓存。
// 没有网络不会报错，只是标记为“离线知识包”。

import { OFFLINE_KB, normalizePack } from '../../data/planKnowledge';
import type { KnowledgePack } from '../../data/planKnowledge';
import { KNOWLEDGE_URL } from '../../core/native';
import { safeStorage } from '../../core/storage';
import { pad2 } from '../../core/time';
import { STORAGE_KEYS } from '../../core/types';

export type KnowledgeSource = 'offline' | 'cached' | 'updated' | 'current';

export interface KnowledgeState {
  pack: KnowledgePack;
  source: KnowledgeSource;
  checkedAt: string;
}

/** 知识包换了以后通知界面，避免它一直用挂载时读到的那份。 */
const listeners = new Set<(state: KnowledgeState) => void>();

export function onKnowledgeChange(fn: (state: KnowledgeState) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function publish(state: KnowledgeState, changed: boolean): void {
  // 没有变化就不用惊动界面，省掉一次重算建议。
  if (!changed) return;
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch {
      // 单个订阅者出错不该影响别人。
    }
  });
}

interface CachedShape {
  pack: KnowledgePack;
  checkedAt: string;
}

function readCache(): CachedShape | null {
  const store = safeStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEYS.knowledge);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const shape = parsed as Partial<CachedShape>;
    const pack = normalizePack(shape.pack);
    if (!pack) return null;
    return { pack, checkedAt: typeof shape.checkedAt === 'string' ? shape.checkedAt : '' };
  } catch {
    return null;
  }
}

function writeCache(pack: KnowledgePack): string {
  const now = new Date();
  const checkedAt = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(
    now.getHours(),
  )}:${pad2(now.getMinutes())}`;
  const store = safeStorage();
  if (store) {
    try {
      store.setItem(
        STORAGE_KEYS.knowledge,
        JSON.stringify({ pack, checkedAt } satisfies CachedShape),
      );
    } catch {
      // 存不下也不影响这一次使用。
    }
  }
  return checkedAt;
}

/** 启动时同步读取，保证首屏就能给建议。 */
export function loadKnowledge(): KnowledgeState {
  const cached = readCache();
  if (cached) {
    return { pack: cached.pack, source: 'cached', checkedAt: cached.checkedAt };
  }
  return { pack: OFFLINE_KB, source: 'offline', checkedAt: '' };
}

/** 上次同步的毫秒时间戳；`checkedAt` 是「2026-12-06 08:01」这种本地时间。 */
export function checkedAtMs(checkedAt: string): number {
  if (!checkedAt) return 0;
  const ms = new Date(checkedAt.replace(' ', 'T')).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

/** 联网刷新；失败时保留当前可用版本。 */
export async function refreshKnowledge(
  url = KNOWLEDGE_URL,
): Promise<KnowledgeState & { message: string }> {
  const current = loadKnowledge();
  // 网络卡住时 fetch 会一直挂着，按钮也就一直「同步中…」，给它一个上限。
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 8000);
  try {
    // 知识包不走缓存：sw.js 对 plan-kb.json 直接放行到网络。
    const response = await fetch(url, { cache: 'no-store', signal: controller?.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: unknown = await response.json();
    const pack = normalizePack(data);
    if (!pack) throw new Error('知识包格式不对');
    if (pack.version === current.pack.version) {
      const checkedAt = writeCache(pack);
      publish({ pack, source: 'current', checkedAt }, false);
      return { pack, source: 'current', checkedAt, message: `知识包已是最新（${pack.version}）` };
    }
    const checkedAt = writeCache(pack);
    const state: KnowledgeState = { pack, source: 'updated', checkedAt };
    publish(state, true);
    return { ...state, message: `已更新到 ${pack.version}` };
  } catch {
    return {
      ...current,
      message:
        current.source === 'offline'
          ? '没有网络，正在用离线知识包'
          : '没连上，继续用上次同步的版本',
    };
  } finally {
    clearTimeout(timer);
  }
}

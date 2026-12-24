// 3.0 网络内容 Provider：统一数据模型、来源识别、超时/重试、去重与缓存失效。
// 默认读取同源静态 JSON feed（自有内容源），不需要前端密钥，也不抓取受限制网站。
import type {
  CategoryId,
  ContentCacheRecord,
  ContentSource,
  LifestyleContent,
} from './types';
import { CATEGORY_IDS } from './types';

export const FEED_CACHE_DAYS = 7;
export const DEFAULT_FEED_PATH = 'content/feed.json';

export interface ContentProvider {
  id: string;
  name: string;
  fetch(signal: AbortSignal): Promise<LifestyleContent[]>;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isCategory(v: unknown): v is CategoryId {
  return typeof v === 'string' && (CATEGORY_IDS as string[]).includes(v);
}

function normalizeUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value, 'https://wididawang.github.io/life-handbook/');
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function normalizeIso(value: unknown, fallback: string): string {
  if (typeof value === 'string') {
    const t = new Date(value).getTime();
    if (!Number.isNaN(t)) return new Date(t).toISOString();
  }
  return fallback;
}

/** 把 feed JSON 解析为统一内容模型；缺少来源/正文的条目直接丢弃，避免把摘要冒充全文。 */
export function parseFeedPayload(
  payload: unknown,
  feedUrl: string,
  fetchedAt: string,
): LifestyleContent[] {
  if (!isObject(payload) || !Array.isArray(payload.items)) {
    throw new Error('内容源格式不正确');
  }
  const out: LifestyleContent[] = [];
  for (const raw of payload.items) {
    if (!isObject(raw)) continue;
    if (typeof raw.id !== 'string' || !raw.id.trim()) continue;
    if (!isCategory(raw.category)) continue;
    if (typeof raw.title !== 'string' || typeof raw.summary !== 'string' || typeof raw.body !== 'string') continue;
    if (!raw.title.trim() || !raw.summary.trim() || !raw.body.trim()) continue;
    if (raw.status === 'hidden') continue;
    const rawSource = isObject(raw.source) ? raw.source : null;
    const sourceName = rawSource && typeof rawSource.name === 'string' ? rawSource.name.trim() : '';
    const sourceUrl = rawSource ? normalizeUrl(rawSource.url) : undefined;
    // 网络内容必须有明确来源名称和来源链接，不能伪造或省略。
    if (!sourceName || !sourceUrl) continue;
    const publishedAt = rawSource
      ? normalizeIso(rawSource.publishedAt, fetchedAt)
      : fetchedAt;
    const updatedAt = rawSource ? normalizeIso(rawSource.updatedAt, publishedAt) : publishedAt;
    const source: ContentSource = {
      kind: 'network',
      name: sourceName,
      url: sourceUrl,
      publishedAt,
      updatedAt,
      fetchedAt,
    };
    const tags = Array.isArray(raw.tags)
      ? raw.tags.filter((t): t is string => typeof t === 'string' && Boolean(t.trim())).map((t) => t.trim())
      : [];
    out.push({
      id: `net:${raw.id.trim()}`,
      category: raw.category,
      title: raw.title.trim(),
      summary: raw.summary.trim(),
      body: raw.body.trim(),
      cover: typeof raw.cover === 'string' && raw.cover.trim() ? raw.cover.trim() : `covers/${raw.category}.svg`,
      tags,
      source,
      status: 'published',
      dailySuitable: raw.dailySuitable === true,
    });
  }
  // 同一 feed 内按 id 与标题去重；保留先出现的条目。
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  return out.filter((item) => {
    const titleKey = item.title.replace(/\s+/g, '').toLowerCase();
    if (seenIds.has(item.id) || seenTitles.has(titleKey)) return false;
    seenIds.add(item.id);
    seenTitles.add(titleKey);
    return true;
  }).map((item) => ({
    ...item,
    source: { ...item.source, url: item.source.url ?? feedUrl },
  }));
}

export class JsonFeedProvider implements ContentProvider {
  id = 'json-feed';
  name = '静态 JSON 内容源';
  private fetcher: typeof fetch;

  constructor(
    private url: string = DEFAULT_FEED_PATH,
    fetcher?: typeof fetch,
  ) {
    this.fetcher = fetcher ?? ((input, init) => fetch(input, init));
  }

  async fetch(signal: AbortSignal): Promise<LifestyleContent[]> {
    const response = await this.fetcher(this.url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    if (!response.ok) throw new Error(`内容源返回 ${response.status}`);
    const payload: unknown = await response.json();
    return parseFeedPayload(payload, this.url, new Date().toISOString());
  }
}

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
}

/** 带超时与重试的拉取：一次失败自动重试一次，不阻塞本地内容。 */
export async function fetchWithTimeoutRetry(
  provider: ContentProvider,
  options: FetchOptions = {},
): Promise<LifestyleContent[]> {
  const { timeoutMs = 6000, retries = 1, retryDelayMs = 400 } = options;
  let lastError: unknown = new Error('内容拉取失败');
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const items = await provider.fetch(controller.signal);
      clearTimeout(timer);
      return items;
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }
  if (lastError instanceof DOMException && lastError.name === 'AbortError') {
    throw new Error('内容源响应超时');
  }
  throw lastError instanceof Error ? lastError : new Error('内容拉取失败');
}

export function buildCacheRecords(
  items: LifestyleContent[],
  nowMs = Date.now(),
  days = FEED_CACHE_DAYS,
): ContentCacheRecord[] {
  const fetchedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + days * 86_400_000).toISOString();
  return items.map((item) => ({
    id: item.id,
    item: { ...item, source: { ...item.source, fetchedAt } },
    fetchedAt,
    expiresAt,
  }));
}

/** 只展示仍在有效期内的网络缓存；过期条目不进入推荐，但用户收藏快照不受影响。 */
export function activeCachedItems(records: ContentCacheRecord[], nowMs = Date.now()): LifestyleContent[] {
  return records
    .filter((rec) => rec.item.status === 'published' && new Date(rec.expiresAt).getTime() > nowMs)
    .sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))
    .map((rec) => rec.item);
}

/** 校验缓存记录结构，损坏的记录直接丢弃。 */
export function normalizeCacheRecords(raw: unknown[]): ContentCacheRecord[] {
  const out: ContentCacheRecord[] = [];
  for (const value of raw) {
    if (!isObject(value) || typeof value.id !== 'string') continue;
    if (typeof value.fetchedAt !== 'string' || typeof value.expiresAt !== 'string') continue;
    if (!isObject(value.item) || typeof value.item.id !== 'string') continue;
    if (!isCategory(value.item.category)) continue;
    const item = value.item as unknown as LifestyleContent;
    if (typeof item.title !== 'string' || typeof item.summary !== 'string' || typeof item.body !== 'string') continue;
    out.push({ id: value.id, fetchedAt: value.fetchedAt, expiresAt: value.expiresAt, item });
  }
  return out;
}
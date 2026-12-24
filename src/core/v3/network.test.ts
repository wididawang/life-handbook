import { describe, expect, it } from 'vitest';
import {
  activeCachedItems,
  buildCacheRecords,
  fetchWithTimeoutRetry,
  parseFeedPayload,
  type ContentProvider,
} from './network';
import type { LifestyleContent } from './types';

const validRaw = {
  items: [
    {
      id: 'a1',
      category: 'style',
      title: '一条网络内容',
      summary: '摘要',
      body: '第一段\n\n第二段',
      tags: ['通勤'],
      status: 'published',
      dailySuitable: true,
      source: {
        name: '测试来源',
        url: 'https://example.com/feed',
        publishedAt: '2026-12-20T00:00:00.000Z',
        updatedAt: '2026-12-21T00:00:00.000Z',
      },
    },
    // 缺来源：丢弃
    {
      id: 'a2',
      category: 'food',
      title: '没有来源',
      summary: '摘要',
      body: '正文',
      source: {},
    },
    // 缺正文：丢弃
    {
      id: 'a3',
      category: 'food',
      title: '没有正文',
      summary: '摘要',
      body: '',
      source: { name: '测试来源', url: 'https://example.com/feed' },
    },
    // 标题重复：去重
    {
      id: 'a4',
      category: 'style',
      title: '一条网络内容',
      summary: '摘要2',
      body: '正文2',
      source: { name: '测试来源', url: 'https://example.com/feed' },
    },
  ],
};

describe('3.0 网络内容 Provider 与缓存', () => {
  it('只接受有来源、有正文、有明确分类的内容，并做 id/标题去重', () => {
    const items = parseFeedPayload(validRaw, 'https://example.com/feed', '2026-12-24T00:00:00.000Z');
    expect(items).toHaveLength(1);
    const item = items[0];
    expect(item.id).toBe('net:a1');
    expect(item.source.kind).toBe('network');
    expect(item.source.name).toBe('测试来源');
    expect(item.source.url).toBe('https://example.com/feed');
    expect(item.source.publishedAt).toBe('2026-12-20T00:00:00.000Z');
    expect(item.source.updatedAt).toBe('2026-12-21T00:00:00.000Z');
    expect(item.source.fetchedAt).toBe('2026-12-24T00:00:00.000Z');
    expect(item.dailySuitable).toBe(true);
  });

  it('非法 feed 载荷直接报错，不让页面崩掉', () => {
    expect(() => parseFeedPayload({ foo: 1 }, 'https://example.com/feed', 'now')).toThrow();
    expect(() => parseFeedPayload(null, 'https://example.com/feed', 'now')).toThrow();
  });

  it('缓存记录按过期时间失效，过期内容不进入有效池', () => {
    const item = parseFeedPayload(validRaw, 'https://example.com/feed', '2026-12-24T00:00:00.000Z')[0];
    const now = new Date('2026-12-24T00:00:00.000Z').getTime();
    const records = buildCacheRecords([item], now, 7);
    expect(activeCachedItems(records, now + 86_400_000)).toHaveLength(1);
    expect(activeCachedItems(records, now + 8 * 86_400_000)).toHaveLength(0);
    expect(records[0].expiresAt).toBe('2026-12-31T00:00:00.000Z');
  });

  it('网络请求失败后自动重试一次', async () => {
    let calls = 0;
    const item = parseFeedPayload(validRaw, 'https://example.com/feed', '2026-12-24T00:00:00.000Z')[0];
    const provider: ContentProvider = {
      id: 'fake',
      name: 'fake',
      async fetch() {
        calls += 1;
        if (calls === 1) throw new Error('network down');
        return [item];
      },
    };
    const result = await fetchWithTimeoutRetry(provider, { timeoutMs: 200, retries: 1, retryDelayMs: 1 });
    expect(calls).toBe(2);
    expect(result).toHaveLength(1);
  });

  it('超时会被中止并返回超时错误', async () => {
    const provider: ContentProvider = {
      id: 'slow',
      name: 'slow',
      fetch(signal: AbortSignal) {
        return new Promise<LifestyleContent[]>((_, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        });
      },
    };
    await expect(
      fetchWithTimeoutRetry(provider, { timeoutMs: 20, retries: 0 }),
    ).rejects.toThrow(/超时/);
  });

  it('全部重试失败会抛出最后一次错误', async () => {
    const provider: ContentProvider = {
      id: 'bad',
      name: 'bad',
      async fetch() {
        throw new Error('502');
      },
    };
    await expect(
      fetchWithTimeoutRetry(provider, { timeoutMs: 200, retries: 1, retryDelayMs: 1 }),
    ).rejects.toThrow('502');
  });
});
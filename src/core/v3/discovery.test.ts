import { describe, expect, it } from 'vitest';
import { BUILTIN_CONTENT } from '../../content/items';
import { LIFE_ADVICE } from '../../content/dailyWisdom';
import {
  buildDailyContext,
  buildFootprintEvents,
  mergeContentPool,
  onThisDay,
  pickAdvice,
  pickDailyContent,
  pickWeeklyTheme,
  recommendContents,
  relatedContents,
  searchContent,
} from './discovery';
import type { CategoryId, ContentCollection, LifestyleContent } from './types';

const BASE_CTX: {
  dateKey: string;
  interests: CategoryId[];
  favorites: ContentCollection[];
  history: { contentId: string; viewedAt: string }[];
} = {
  dateKey: '2026-12-24',
  interests: [],
  favorites: [],
  history: [],
};

describe('3.0 内容发现与每日编排', () => {
  it('同一天的每日灵感、短句和建议完全确定，刷新不会跳变', () => {
    const a = buildDailyContext(BUILTIN_CONTENT, BASE_CTX, []);
    const b = buildDailyContext([...BUILTIN_CONTENT].reverse(), BASE_CTX, []);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(a?.content.id).toBe(b?.content.id);
    expect(a?.quote.id).toBe(b?.quote.id);
    expect(a?.advice.id).toBe(b?.advice.id);
    expect(a?.theme.id).toBe(b?.theme.id);
    expect(a?.challenge.id).toBe(b?.challenge.id);
  });

  it('跳过一条内容后换下一条，并保留今日跳过记录', () => {
    const first = pickDailyContent(BUILTIN_CONTENT, BASE_CTX, []);
    expect(first).not.toBeNull();
    const second = pickDailyContent(BUILTIN_CONTENT, BASE_CTX, [first!.id]);
    expect(second).not.toBeNull();
    expect(second!.id).not.toBe(first!.id);
  });

  it('网络内容加入或失效时，首页每日灵感仍固定来自内置精选', () => {
    const base = pickDailyContent(BUILTIN_CONTENT, BASE_CTX, []);
    const network: LifestyleContent = {
      id: 'net:fake',
      category: 'style',
      title: '网络每日灵感',
      summary: '一条来自网络的内容',
      body: '正文一\n\n正文二',
      cover: 'covers/style.svg',
      tags: ['网络'],
      source: {
        kind: 'network',
        name: '测试源',
        url: 'https://example.com/feed',
        publishedAt: '2026-12-24T00:00:00.000Z',
        updatedAt: '2026-12-24T00:00:00.000Z',
        fetchedAt: '2026-12-24T00:00:00.000Z',
      },
      status: 'published',
      dailySuitable: true,
    };
    const merged = mergeContentPool(BUILTIN_CONTENT, [network]);
    expect(merged.some((item) => item.id === network.id)).toBe(true);
    expect(pickDailyContent(merged, BASE_CTX, [])?.id).toBe(base?.id);
  });

  it('合并内容池按 id 和标题去重，内置优先', () => {
    const dup: LifestyleContent = {
      ...BUILTIN_CONTENT[0],
      id: 'net:dup',
      source: { ...BUILTIN_CONTENT[0].source, kind: 'network', name: '网络源' },
    };
    const merged = mergeContentPool(BUILTIN_CONTENT, [dup]);
    expect(merged.length).toBe(BUILTIN_CONTENT.length);
    expect(merged.find((item) => item.title === dup.title)?.source.kind).toBe('builtin');
  });

  it('搜索支持标题、标签和分类，分类筛选准确', () => {
    const byTag = searchContent(BUILTIN_CONTENT, '通勤', 'style');
    expect(byTag.length).toBeGreaterThan(0);
    expect(byTag.every((item) => item.category === 'style')).toBe(true);
    const byCategory = searchContent(BUILTIN_CONTENT, '', 'food');
    expect(byCategory.length).toBeGreaterThanOrEqual(20);
    expect(byCategory.every((item) => item.category === 'food')).toBe(true);
    expect(searchContent(BUILTIN_CONTENT, '不存在的关键词xyz')).toHaveLength(0);
  });

  it('相关推荐不包含当前内容，同分类优先', () => {
    const item = BUILTIN_CONTENT[0];
    const related = relatedContents(BUILTIN_CONTENT, item, 4);
    expect(related).toHaveLength(4);
    expect(related.some((x) => x.id === item.id)).toBe(false);
    expect(related[0].category).toBe(item.category);
  });

  it('兴趣偏好会影响推荐排序，且推荐不重复当前内容', () => {
    const styleItems = BUILTIN_CONTENT.filter((i) => i.category === 'style');
    const foodItems = BUILTIN_CONTENT.filter((i) => i.category === 'food');
    const pool = [...styleItems, ...foodItems];
    let styleCount = 0;
    for (let day = 1; day <= 12; day += 1) {
      const dateKey = `2026-12-${String(day).padStart(2, '0')}`;
      const rec = recommendContents(
        pool,
        { dateKey, interests: ['style'], favorites: [], history: [] },
        { limit: 4 },
      );
      styleCount += rec.filter((i) => i.category === 'style').length;
    }
    expect(styleCount).toBeGreaterThan(24);
    const noRepeat = recommendContents(BUILTIN_CONTENT, BASE_CTX, { limit: 4, excludeIds: [BUILTIN_CONTENT[0].id] });
    expect(noRepeat.some((i) => i.id === BUILTIN_CONTENT[0].id)).toBe(false);
  });

  it('每周主题在同一周保持稳定，跳过会换下一个', () => {
    const mon = pickWeeklyTheme('2026-12-21');
    const wed = pickWeeklyTheme('2026-12-23');
    const nextMon = pickWeeklyTheme('2026-12-28');
    expect(mon.id).toBe(wed.id);
    expect(nextMon.id).not.toBe(mon.id);
    const skipped = pickWeeklyTheme('2026-12-21', [mon.id]);
    expect(skipped.id).not.toBe(mon.id);
  });

  it('每日建议跳过会换下一条', () => {
    const first = pickAdvice('2026-12-24');
    const second = pickAdvice('2026-12-24', [first.id]);
    expect(second.id).not.toBe(first.id);
    expect(LIFE_ADVICE.some((x) => x.id === second.id)).toBe(true);
  });

  it('历史上的今天只返回真实存在的往年同月同日记录', () => {
    const events = buildFootprintEvents(
      [
        {
          id: 'm1',
          text: '去年今天散步',
          imageIds: [],
          mood: null,
          tags: [],
          date: '2025-12-24',
          createdAt: '2025-12-24T10:00:00.000Z',
          updatedAt: '2025-12-24T10:00:00.000Z',
        },
        {
          id: 'm2',
          text: '今年今天',
          imageIds: [],
          mood: null,
          tags: [],
          date: '2026-12-24',
          createdAt: '2026-12-24T10:00:00.000Z',
          updatedAt: '2026-12-24T10:00:00.000Z',
        },
      ],
      [],
      [],
      [],
    );
    expect(onThisDay(events, '2026-12-24').map((e) => e.refId)).toEqual(['m1']);
    expect(onThisDay(events, '2026-12-25')).toEqual([]);
  });

  it('足迹包含完成的真实心愿与收藏，不生成虚假记录', () => {
    const events = buildFootprintEvents(
      [],
      [
        {
          id: 'w1',
          title: '去海边',
          category: 'place',
          imageId: null,
          note: '',
          targetDate: null,
          done: true,
          completedAt: '2026-12-20T04:00:00.000Z',
          linkedFavoriteId: null,
          createdAt: '2026-11-01T00:00:00.000Z',
          updatedAt: '2026-12-20T04:00:00.000Z',
        },
      ],
      [
        {
          id: 'content:style-01',
          sourceType: 'content',
          sourceId: 'style-01',
          savedAt: '2026-12-21T04:00:00.000Z',
          snapshot: {
            title: '通勤衣橱的三色公式',
            summary: '',
            body: '',
            tags: [],
            sourceName: '生活手帐编辑部',
          },
        },
      ],
      [],
    );
    expect(events.some((e) => e.type === 'wish' && e.detail === '去海边')).toBe(true);
    expect(events.some((e) => e.type === 'favorite')).toBe(true);
  });
});
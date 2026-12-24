import { describe, expect, it } from 'vitest';
import feedRaw from '../../public/content/feed.json?raw';
import { CHALLENGES } from './challenges';
import { CATEGORIES, CATEGORY_MAP } from './categories';
import { DAILY_QUOTES, LIFE_ADVICE } from './dailyWisdom';
import { BUILTIN_CONTENT } from './items';
import { WEEKLY_THEMES } from './weeklyThemes';
import { parseFeedPayload } from '../core/v3/network';
import { CATEGORY_IDS } from '../core/v3/types';

describe('3.0 内置内容库', () => {
  it('六个分类每类至少 20 条，总数不少于 120 条，字段完整且不重复', () => {
    expect(CATEGORIES).toHaveLength(6);
    expect(BUILTIN_CONTENT.length).toBeGreaterThanOrEqual(120);
    const ids = new Set<string>();
    const titles = new Set<string>();
    const bodies = new Set<string>();
    for (const cat of CATEGORY_IDS) {
      const list = BUILTIN_CONTENT.filter((item) => item.category === cat);
      expect(list.length, cat).toBeGreaterThanOrEqual(20);
    }
    for (const item of BUILTIN_CONTENT) {
      expect(item.id).toBeTruthy();
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(titles.has(item.title)).toBe(false);
      titles.add(item.title);
      expect(item.title.length).toBeGreaterThanOrEqual(4);
      expect(item.summary.length).toBeGreaterThanOrEqual(12);
      expect(item.body.length).toBeGreaterThanOrEqual(60);
      expect(bodies.has(item.body)).toBe(false);
      bodies.add(item.body);
      expect(item.body.split('\n').filter(Boolean).length).toBeGreaterThanOrEqual(2);
      expect(item.tags.length).toBeGreaterThanOrEqual(2);
      expect(item.cover).toBe(`covers/${item.category}.svg`);
      expect(item.source.kind).toBe('builtin');
      expect(item.source.name).toBeTruthy();
      expect(item.source.updatedAt).toBeTruthy();
      expect(item.status).toBe('published');
      expect(CATEGORY_MAP[item.category]).toBeTruthy();
    }
  });

  it('适合每日首页的内置灵感不少于 60 条', () => {
    const daily = BUILTIN_CONTENT.filter((item) => item.dailySuitable && item.source.kind === 'builtin');
    expect(daily.length).toBeGreaterThanOrEqual(60);
  });

  it('每周生活主题不少于 12 个，关联内容真实存在', () => {
    expect(WEEKLY_THEMES.length).toBeGreaterThanOrEqual(12);
    const ids = new Set(BUILTIN_CONTENT.map((item) => item.id));
    const themeIds = new Set<string>();
    for (const theme of WEEKLY_THEMES) {
      expect(themeIds.has(theme.id)).toBe(false);
      themeIds.add(theme.id);
      expect(theme.title.length).toBeGreaterThanOrEqual(4);
      expect(theme.description.length).toBeGreaterThanOrEqual(20);
      expect(theme.relatedContentIds.length).toBeGreaterThanOrEqual(2);
      for (const id of theme.relatedContentIds) expect(ids.has(id), `${theme.id} → ${id}`).toBe(true);
    }
  });

  it('轻量生活挑战不少于 30 个且分类合法', () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(30);
    const ids = new Set<string>();
    for (const ch of CHALLENGES) {
      expect(ids.has(ch.id)).toBe(false);
      ids.add(ch.id);
      expect(ch.title.length).toBeGreaterThanOrEqual(4);
      expect(ch.description.length).toBeGreaterThanOrEqual(12);
      expect(CATEGORY_IDS).toContain(ch.category);
      expect(ch.durationLabel).toBeTruthy();
    }
  });

  it('每日短句和生活建议合计不少于 100 条，内容不重复', () => {
    expect(DAILY_QUOTES.length + LIFE_ADVICE.length).toBeGreaterThanOrEqual(100);
    expect(DAILY_QUOTES.length).toBeGreaterThanOrEqual(60);
    expect(LIFE_ADVICE.length).toBeGreaterThanOrEqual(40);
    const texts = new Set<string>();
    for (const q of [...DAILY_QUOTES.map((x) => x.text), ...LIFE_ADVICE.map((x) => x.text)]) {
      expect(texts.has(q)).toBe(false);
      texts.add(q);
      expect(q.length).toBeGreaterThanOrEqual(8);
    }
    for (const a of LIFE_ADVICE) expect(CATEGORY_IDS).toContain(a.category);
  });

  it('内置网络内容源 JSON 合法、来源可追溯、正文完整', () => {
    const parsed = JSON.parse(feedRaw) as unknown;
    const items = parseFeedPayload(parsed, 'content/feed.json', '2026-12-24T00:00:00.000Z');
    expect(items.length).toBeGreaterThanOrEqual(10);
    const ids = new Set<string>();
    for (const item of items) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(item.source.kind).toBe('network');
      expect(item.source.name).toBe('生活手帐 · 周末刊');
      expect(item.source.url).toMatch(/^https:\/\//);
      expect(item.source.publishedAt).toBeTruthy();
      expect(item.source.updatedAt).toBeTruthy();
      expect(item.source.fetchedAt).toBe('2026-12-24T00:00:00.000Z');
      expect(item.body.split('\n').filter(Boolean).length).toBeGreaterThanOrEqual(2);
      expect(CATEGORY_IDS).toContain(item.category);
    }
  });
});
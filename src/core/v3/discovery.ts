// 3.0 内容发现与每日编排：纯函数、按日期确定性选取，同一天刷新不会跳变。
import { CHALLENGES } from '../../content/challenges';
import { CATEGORY_MAP } from '../../content/categories';
import { DAILY_QUOTES, LIFE_ADVICE, type DailyQuote, type LifeAdvice } from '../../content/dailyWisdom';
import { WEEKLY_THEMES } from '../../content/weeklyThemes';
import type {
  CategoryId,
  ContentCollection,
  DailySkip,
  LifestyleChallenge,
  LifestyleContent,
  LifeMoment,
  WeeklyTheme,
  Wishlist,
} from './types';
import { CATEGORY_IDS } from './types';
import { localDateKeyOf, parseKey } from '../time';

export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function dayNumber(dateKey: string): number {
  const d = parseKey(dateKey);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

function normalizeTitle(text: string): string {
  return text.replace(/\s+/g, '').replace(/[，。！？、,.!?：:；;"'“”‘’（）()《》【】\-—]/g, '').toLowerCase();
}

/** 内置内容 + 可用网络内容合并，按 id 与标题去重；内置优先。 */
export function mergeContentPool(
  builtin: LifestyleContent[],
  network: LifestyleContent[],
): LifestyleContent[] {
  const ids = new Set<string>();
  const titles = new Set<string>();
  const out: LifestyleContent[] = [];
  for (const item of [...builtin, ...network]) {
    if (item.status !== 'published') continue;
    const key = `${item.category}:${normalizeTitle(item.title)}`;
    if (ids.has(item.id) || titles.has(key)) continue;
    ids.add(item.id);
    titles.add(key);
    out.push(item);
  }
  return out;
}

export function searchContent(
  pool: LifestyleContent[],
  query: string,
  category: CategoryId | 'all' = 'all',
): LifestyleContent[] {
  const q = query.trim().toLowerCase();
  return pool.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    const cat = CATEGORY_MAP[item.category]?.name ?? '';
    return [item.title, item.summary, item.body, item.tags.join(' '), cat]
      .join('\n')
      .toLowerCase()
      .includes(q);
  });
}

export function favoriteCategoryCounts(favorites: ContentCollection[]): Record<CategoryId, number> {
  const counts = Object.fromEntries(CATEGORY_IDS.map((id) => [id, 0])) as Record<CategoryId, number>;
  for (const fav of favorites) {
    if (fav.sourceType === 'content' && fav.snapshot.category) counts[fav.snapshot.category] += 1;
  }
  return counts;
}

export function recentContentIds(history: { contentId: string; viewedAt: string }[], limit = 8): string[] {
  return [...history]
    .sort((a, b) => b.viewedAt.localeCompare(a.viewedAt))
    .map((h) => h.contentId)
    .filter((id, index, arr) => arr.indexOf(id) === index)
    .slice(0, limit);
}

interface PickContext {
  dateKey: string;
  interests: CategoryId[];
  favorites: ContentCollection[];
  history: { contentId: string; viewedAt: string }[];
}

function scoreOf(ctx: PickContext, seed: string, item: LifestyleContent): number {
  const base = (hashString(`${seed}:${item.id}`) % 1000) / 1000;
  const favCounts = favoriteCategoryCounts(ctx.favorites);
  let score = base * 1.6;
  if (ctx.interests.includes(item.category)) score += 1.5;
  score += Math.min(1.2, favCounts[item.category] * 0.35);
  const recent = recentContentIds(ctx.history, 5);
  if (recent.includes(item.id)) score -= 1.4;
  if (item.source.kind === 'network') score += 0.18;
  if (item.source.publishedAt) {
    const ageDays = Math.max(0, (Date.now() - new Date(item.source.publishedAt).getTime()) / 86_400_000);
    if (ageDays < 30) score += 0.25;
  }
  return score;
}

function skippedIdsOf(skips: DailySkip[], dateKey: string, kind: DailySkip['kind']): string[] {
  return skips.find((s) => s.date === dateKey && s.kind === kind)?.skippedIds ?? [];
}

export interface DailyContext {
  dateKey: string;
  content: LifestyleContent;
  quote: DailyQuote;
  advice: LifeAdvice;
  theme: WeeklyTheme;
  challenge: LifestyleChallenge;
  recommendations: LifestyleContent[];
}

export function pickDailyContent(
  pool: LifestyleContent[],
  ctx: PickContext,
  skipped: string[] = [],
): LifestyleContent | null {
  // 今日灵感固定从内置精选里挑：网络内容更新或失效时，首页当天内容也不会跳变。
  const builtinDaily = pool.filter((item) => item.source.kind === 'builtin' && item.dailySuitable);
  const candidates = builtinDaily.length ? builtinDaily : pool.filter((item) => item.dailySuitable);
  const source = candidates.length ? candidates : pool;
  if (!source.length) return null;
  const scored = [...source].sort(
    (a, b) => scoreOf(ctx, `${ctx.dateKey}:daily`, b) - scoreOf(ctx, `${ctx.dateKey}:daily`, a) || a.id.localeCompare(b.id),
  );
  const fresh = scored.filter((item) => !skipped.includes(item.id));
  return fresh[0] ?? scored[0];
}

export function recommendContents(
  pool: LifestyleContent[],
  ctx: PickContext,
  options: { limit?: number; excludeIds?: string[] } = {},
): LifestyleContent[] {
  const { limit = 4, excludeIds = [] } = options;
  const exclude = new Set(excludeIds);
  return [...pool]
    .filter((item) => !exclude.has(item.id))
    .sort(
      (a, b) =>
        scoreOf(ctx, `${ctx.dateKey}:recommend`, b) - scoreOf(ctx, `${ctx.dateKey}:recommend`, a) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, limit);
}

export function pickAdvice(dateKey: string, skipped: string[] = []): LifeAdvice {
  const len = LIFE_ADVICE.length;
  const start = Math.abs(dayNumber(dateKey)) % len;
  for (let i = 0; i < len; i += 1) {
    const item = LIFE_ADVICE[(start + i) % len];
    if (!skipped.includes(item.id)) return item;
  }
  return LIFE_ADVICE[start];
}

export function pickQuote(dateKey: string): DailyQuote {
  const len = DAILY_QUOTES.length;
  return DAILY_QUOTES[Math.abs(dayNumber(dateKey) + 7) % len];
}

/** 每周一换主题：按自然周序号映射，周一 00:00 后自动更新。 */
export function pickWeeklyTheme(dateKey: string, skipped: string[] = []): WeeklyTheme {
  const n = Math.abs(Math.floor((dayNumber(dateKey) + 3) / 7));
  const len = WEEKLY_THEMES.length;
  for (let i = 0; i < len; i += 1) {
    const theme = WEEKLY_THEMES[(n + i) % len];
    if (!skipped.includes(theme.id)) return theme;
  }
  return WEEKLY_THEMES[n % len];
}

export function pickChallenge(dateKey: string): LifestyleChallenge {
  const len = CHALLENGES.length;
  return CHALLENGES[Math.abs(dayNumber(dateKey) + 11) % len];
}

export function buildDailyContext(
  pool: LifestyleContent[],
  ctx: PickContext,
  skips: DailySkip[],
  options: { excludeRecommendIds?: string[] } = {},
): DailyContext | null {
  const content = pickDailyContent(pool, ctx, skippedIdsOf(skips, ctx.dateKey, 'content'));
  if (!content) return null;
  const advice = pickAdvice(ctx.dateKey, skippedIdsOf(skips, ctx.dateKey, 'advice'));
  const theme = pickWeeklyTheme(ctx.dateKey, skippedIdsOf(skips, ctx.dateKey, 'theme'));
  return {
    dateKey: ctx.dateKey,
    content,
    quote: pickQuote(ctx.dateKey),
    advice,
    theme,
    challenge: pickChallenge(ctx.dateKey),
    recommendations: recommendContents(pool, ctx, {
      limit: 4,
      excludeIds: [content.id, ...(options.excludeRecommendIds ?? [])],
    }),
  };
}

export function relatedContents(
  pool: LifestyleContent[],
  content: LifestyleContent,
  limit = 4,
): LifestyleContent[] {
  const tags = new Set(content.tags);
  return pool
    .filter((item) => item.id !== content.id)
    .map((item) => {
      let score = 0;
      if (item.category === content.category) score += 3;
      for (const tag of item.tags) if (tags.has(tag)) score += 1;
      score += (hashString(`${content.id}:${item.id}`) % 100) / 100;
      return { item, score };
    })
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
    .slice(0, limit)
    .map((entry) => entry.item);
}

/** 最近浏览排序。 */
export function sortHistory<T extends { viewedAt: string }>(history: T[]): T[] {
  return [...history].sort((a, b) => b.viewedAt.localeCompare(a.viewedAt));
}

export interface FootprintEvent {
  id: string;
  type: 'moment' | 'wish' | 'favorite' | 'challenge';
  date: string;
  title: string;
  detail: string;
  at: string;
  refId: string;
}

export function buildFootprintEvents(
  moments: LifeMoment[],
  wishes: Wishlist[],
  favorites: ContentCollection[],
  challengeRecords: { challengeId: string; date: string; title: string }[],
): FootprintEvent[] {
  const events: FootprintEvent[] = [];
  for (const moment of moments) {
    events.push({
      id: `moment:${moment.id}`,
      type: 'moment',
      date: moment.date,
      title: '记录了一个生活片段',
      detail: moment.text || `保存了 ${moment.imageIds.length} 张照片`,
      at: moment.createdAt,
      refId: moment.id,
    });
  }
  for (const wish of wishes) {
    if (!wish.done || !wish.completedAt) continue;
    const date = localDateKeyOf(wish.completedAt) || wish.targetDate || '';
    if (!date) continue;
    events.push({
      id: `wish:${wish.id}`,
      type: 'wish',
      date,
      title: '完成了一个心愿',
      detail: wish.title,
      at: wish.completedAt,
      refId: wish.id,
    });
  }
  for (const fav of favorites) {
    const date = localDateKeyOf(fav.savedAt);
    if (!date) continue;
    events.push({
      id: `favorite:${fav.id}`,
      type: 'favorite',
      date,
      title: '收藏了一条灵感',
      detail: fav.snapshot.title,
      at: fav.savedAt,
      refId: fav.sourceId,
    });
  }
  for (const rec of challengeRecords) {
    events.push({
      id: `challenge:${rec.challengeId}:${rec.date}`,
      type: 'challenge',
      date: rec.date,
      title: '完成了一次生活挑战',
      detail: rec.title,
      at: `${rec.date}T12:00:00.000Z`,
      refId: rec.challengeId,
    });
  }
  return events.sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
}

/** 只返回真实存在的往年同月同日记录，不生成虚假历史。 */
export function onThisDay(events: FootprintEvent[], dateKey: string): FootprintEvent[] {
  const [, month, day] = dateKey.split('-');
  const currentYear = dateKey.slice(0, 4);
  return events.filter((event) => {
    const [y, m, d] = event.date.split('-');
    return m === month && d === day && y !== currentYear && Number(y) < Number(currentYear);
  });
}
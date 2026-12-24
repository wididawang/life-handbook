import type { CategoryId, MoodId, WishCategory, ListCategory } from '../core/v3/types';
import { WISH_CATEGORIES, LIST_CATEGORIES } from '../core/v3/types';

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  short: string;
  tagline: string;
  accent: string;
  soft: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'style',
    name: '穿搭与形象',
    short: '穿搭',
    tagline: '穿得舒服，也穿得像自己',
    accent: '#c26b7a',
    soft: 'rgba(194, 107, 122, 0.14)',
  },
  {
    id: 'food',
    name: '美食与日常',
    short: '美食',
    tagline: '好好吃饭，是日常的小事',
    accent: '#c58a3a',
    soft: 'rgba(197, 138, 58, 0.15)',
  },
  {
    id: 'city',
    name: '城市与旅行',
    short: '城市',
    tagline: '在熟悉的城市里，也能出发',
    accent: '#4f88a8',
    soft: 'rgba(79, 136, 168, 0.15)',
  },
  {
    id: 'home',
    name: '居家与生活',
    short: '居家',
    tagline: '把住的地方，过成喜欢的样子',
    accent: '#5d9b7d',
    soft: 'rgba(93, 155, 125, 0.15)',
  },
  {
    id: 'growth',
    name: '兴趣与成长',
    short: '兴趣',
    tagline: '工作之外，也留一块自己的时间',
    accent: '#7a6fc4',
    soft: 'rgba(122, 111, 196, 0.15)',
  },
  {
    id: 'emotion',
    name: '情绪与关系',
    short: '情绪',
    tagline: '照顾心情，也照顾身边的人',
    accent: '#b27a9e',
    soft: 'rgba(178, 122, 158, 0.15)',
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>,
);

export const MOODS: { id: MoodId; label: string; glyph: string }[] = [
  { id: 'happy', label: '开心', glyph: '☀' },
  { id: 'calm', label: '平静', glyph: '○' },
  { id: 'full', label: '充实', glyph: '◆' },
  { id: 'tired', label: '疲惫', glyph: '~' },
  { id: 'low', label: '低落', glyph: '·' },
  { id: 'anxious', label: '焦虑', glyph: '≈' },
];

export const MOOD_MAP = Object.fromEntries(MOODS.map((m) => [m.id, m])) as Record<
  MoodId,
  (typeof MOODS)[number]
>;

export const WISH_CATEGORY_MAP = Object.fromEntries(WISH_CATEGORIES.map((c) => [c.id, c.label])) as Record<
  WishCategory,
  string
>;

export const LIST_CATEGORY_MAP = Object.fromEntries(LIST_CATEGORIES.map((c) => [c.id, c.label])) as Record<
  ListCategory,
  string
>;

/** 内容封面/本地资源路径解析：兼容 Vite base './' 与开发模式。 */
export function assetUrl(path: string): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  const base = import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/?$/, '/')}${path.replace(/^\.?\//, '')}`;
}

export const SERIOUS_NOTE =
  '内容为生活灵感与经验分享，不构成医疗、心理诊断或投资建议；身体或情绪持续不适时，请寻求专业帮助。';
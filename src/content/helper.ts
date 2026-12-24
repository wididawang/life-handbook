import type { CategoryId, LifestyleContent } from '../core/v3/types';

export const BUILTIN_SOURCE = {
  kind: 'builtin' as const,
  name: '生活手帐编辑部',
  url: 'https://wididawang.github.io/life-handbook/',
  updatedAt: '2026-12-20T00:00:00.000Z',
};

/** 统一生成内置精选内容，保证封面、来源和状态字段一致。 */
export function item(
  id: string,
  category: CategoryId,
  title: string,
  summary: string,
  body: string,
  tags: string[],
  daily = false,
): LifestyleContent {
  return {
    id,
    category,
    title,
    summary,
    body,
    cover: `covers/${category}.svg`,
    tags,
    source: BUILTIN_SOURCE,
    status: 'published',
    dailySuitable: daily,
  };
}
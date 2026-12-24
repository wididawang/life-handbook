import { MOOD_MAP } from '../../content/categories';
import { formatDateLabel, localDateKeyOf } from '../../core/time';
import { WISH_CATEGORIES } from '../../core/v3/types';
import type { MoodId, Wishlist } from '../../core/v3/types';

export function MoodChip({ mood }: { mood: MoodId }) {
  const meta = MOOD_MAP[mood];
  return (
    <span className={`v3-mood-chip mood-${mood}`}>
      <span aria-hidden="true">{meta.glyph}</span> {meta.label}
    </span>
  );
}

export function wishCategoryLabel(wish: Wishlist): string {
  if (wish.category === 'other' && wish.customCategory?.trim()) return wish.customCategory.trim();
  return WISH_CATEGORIES.find((c) => c.id === wish.category)?.label ?? '心愿';
}

export function formatWishMeta(wish: Wishlist): string {
  const parts = [wishCategoryLabel(wish)];
  if (wish.targetDate) parts.push(`目标 ${formatDateLabel(wish.targetDate)}`);
  else {
    const added = localDateKeyOf(wish.createdAt);
    if (added) parts.push(`添加于 ${formatDateLabel(added)}`);
  }
  if (wish.done && wish.completedAt) {
    const date = localDateKeyOf(wish.completedAt);
    if (date) parts.push(`完成于 ${formatDateLabel(date)}`);
  }
  return parts.join(' · ');
}
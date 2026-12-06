// 记录页的时间筛选：只做「最近几天」这一档，够用又不啰嗦。
import { addDays, keyOf, parseKey } from '../../core/time';
import type { DateKey } from '../../core/types';

export type NoteSpan = 'all' | 'week' | 'month';

export const NOTE_SPANS: { id: NoteSpan; label: string; days: number }[] = [
  { id: 'all', label: '全部', days: 0 },
  { id: 'week', label: '近 7 天', days: 7 },
  { id: 'month', label: '近 30 天', days: 30 },
];

/**
 * 出筛选起点（含当天）。选「全部」时返回 null，调用方就不用再比日期。
 * 只算日期字符串，跨月跨年交给 addDays。
 */
export function spanStart(today: DateKey, span: NoteSpan): DateKey | null {
  const days = NOTE_SPANS.find((item) => item.id === span)?.days ?? 0;
  if (!days) return null;
  return keyOf(addDays(parseKey(today), -(days - 1)));
}

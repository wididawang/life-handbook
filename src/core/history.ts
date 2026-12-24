// 历史上的今天：只从用户真实记录与纪念日里找，没有就返回空，不编内容。
import type { Anniversary, DateKey, LifeState, Note } from './types';

export interface HistoryNoteItem {
  date: DateKey;
  yearsAgo: number;
  note: Note;
}

export interface HistoryAnniversaryItem {
  anniversary: Anniversary;
  yearsAgo: number;
}

export interface HistoryToday {
  notes: HistoryNoteItem[];
  anniversaries: HistoryAnniversaryItem[];
}

/** 给定日期 key 在往年同月同日的年份差（只算严格早于今年的记录）。 */
export function yearsAgoOn(date: DateKey, today: DateKey): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const [y, m, d] = date.split('-');
  const [ty, tm, td] = today.split('-');
  if (m !== tm || d !== td) return null;
  const diff = Number(ty) - Number(y);
  return diff > 0 ? diff : null;
}

export function historyOnThisDay(state: LifeState, today: DateKey): HistoryToday {
  const notes: HistoryNoteItem[] = [];
  for (const [date, list] of Object.entries(state.notes)) {
    const yearsAgo = yearsAgoOn(date, today);
    if (yearsAgo === null) continue;
    for (const note of list) notes.push({ date, yearsAgo, note });
  }
  notes.sort((a, b) => b.yearsAgo - a.yearsAgo || a.note.hm.localeCompare(b.note.hm));

  const anniversaries: HistoryAnniversaryItem[] = [];
  const [, tm, td] = today.split('-');
  for (const a of state.anni) {
    if (!a.repeat) continue;
    const parts = a.date.split('-');
    if (parts[1] !== tm || parts[2] !== td) continue;
    const yearsAgo = Number(today.slice(0, 4)) - Number(parts[0]);
    if (yearsAgo > 0) anniversaries.push({ anniversary: a, yearsAgo });
  }
  anniversaries.sort((a, b) => b.yearsAgo - a.yearsAgo);
  return { notes, anniversaries };
}
import type { LifeState } from '../../core/types';
import { todayKey } from '../../core/time';

/** 把全部记录导出成一份 Markdown，方便贴进笔记软件或打印。 */
export function buildNotesMarkdown(state: LifeState): { fileName: string; text: string } {
  const keys = Object.keys(state.notes)
    .filter((key) => state.notes[key].length)
    .sort((a, b) => b.localeCompare(a));

  const lines: string[] = ['# 生活手帐 · 记录', ''];
  for (const key of keys) {
    lines.push(`## ${key}`);
    for (const note of [...state.notes[key]].reverse()) {
      const tag = note.tag ? ` [${note.tag}]` : '';
      lines.push(`- ${note.hm}${tag} ${note.text.replace(/\n/g, ' ')}`);
    }
    lines.push('');
  }
  if (keys.length === 0) lines.push('（还没有记录）');

  return { fileName: `生活手帐-记录-${todayKey()}.md`, text: lines.join('\n') };
}

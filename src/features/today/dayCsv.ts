import { isLive, minOf, planFor, statusOf } from '../../core/plan';
import type { LifeState, TaskStatus } from '../../core/types';
import { keyOf } from '../../core/time';
import { KIND } from '../../data/builtin';
import { toCsv } from '../more/exportCsv';

const STATUS_TEXT: Record<TaskStatus, string> = {
  done: '完成',
  min: '只做最低',
  skip: '跳过',
  auto: '到点自动',
};

/** 导出某一天：时间块 + 当天的打卡状态 + 这一天的记录。 */
export function buildDayCsv(state: LifeState, date: Date): { fileName: string; csv: string } {
  const key = keyOf(date);
  const rows: string[][] = [['时间', '任务', '模块', '类型', '最低线', '状态', '内容']];

  for (const item of planFor(state, date)) {
    if (!isLive(item, date)) continue;
    const status = statusOf(state, key, item.id);
    rows.push([
      `${item.s}-${item.e}`,
      item.t,
      item.m,
      KIND[item.k],
      minOf(state, item),
      status ? STATUS_TEXT[status] : '未定',
      '',
    ]);
  }

  for (const note of state.notes[key] ?? []) {
    rows.push([note.hm, '', '', '记录', note.tag ? `#${note.tag}` : '', '', note.text]);
  }

  if (rows.length === 1) rows.push(['', '', '', '', '', '', '这天没有安排']);

  return { fileName: `生活手帐-${key}.csv`, csv: toCsv(rows) };
}

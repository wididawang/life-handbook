/**
 * 本机诊断日志。
 *
 * 出问题时用户只会说「点了没反应」，光靠这一句没法定位。这里把关键时刻记下来：
 * 查版本、探源、下载、校验、安装，每一步都留一条，用户在「更多 → 数据」里能一键导出。
 *
 * 只留最近 200 条，只存在本机，不外传，也不在界面上显示。
 * 不 import native 模块，避免和它互相引用（这里自己判断是不是原生）。
 */
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { APP_VERSION } from './version';

const NATIVE = Capacitor.isNativePlatform();
const KEY = 'lc_diag_v1';
/** 私有目录里的同一份，localStorage 被清掉时还能拿回来。 */
const FILE = 'diagnostics.log';
const MAX = 200;

export type DiagLevel = 'info' | 'warn' | 'error';

interface Entry {
  t: string;
  lv: DiagLevel;
  m: string;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function stamp(date: Date): string {
  return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(
    date.getMinutes(),
  )}:${pad2(date.getSeconds())}`;
}

function read(): Entry[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Entry[]) : [];
  } catch {
    return [];
  }
}

function format(list: Entry[]): string {
  const head = `# 生活手帐 v${APP_VERSION} · ${NATIVE ? 'Android' : '网页'} · ${stamp(new Date())}`;
  return [head, ...list.map((item) => `[${item.lv}] ${item.t} ${item.m}`)].join('\n');
}

let timer: number | undefined;
let queued: Entry[] | null = null;

/** 攒一秒再写磁盘：下载时每 400ms 一条，逐条写文件太碎。 */
function mirrorToDisk(list: Entry[]): void {
  if (!NATIVE) return;
  queued = list;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    const pending = queued;
    queued = null;
    if (!pending) return;
    void Filesystem.writeFile({
      path: FILE,
      directory: Directory.Data,
      data: format(pending),
      encoding: Encoding.UTF8,
    }).catch(() => {
      // 写不进去不影响主流程，localStorage 那份还在
    });
  }, 1200);
}

export function logDiag(level: DiagLevel, message: string, detail?: unknown): void {
  const text =
    message.slice(0, 120) +
    (detail == null || detail === '' ? '' : ` · ${String(detail).slice(0, 160)}`);
  const entry: Entry = { t: stamp(new Date()), lv: level, m: text };
  const list = [...read().slice(-(MAX - 1)), entry];
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 存不下就只在磁盘那份里体现
  }
  mirrorToDisk(list);
}

/** 导出用：优先拿磁盘那份（条数更全），没有就拼 localStorage 里的。 */
export async function readDiag(): Promise<string> {
  const local = format(read());
  if (NATIVE) {
    try {
      const file = await Filesystem.readFile({
        path: FILE,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      if (typeof file.data === 'string' && file.data.length > local.length) return file.data;
    } catch {
      // 还没写过文件，就用内存里的
    }
  }
  return local;
}

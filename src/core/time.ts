// 3.0 日期工具：统一本地日历键与常用日期计算。

export const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** 本地日期键 YYYY-MM-DD。 */
export const keyOf = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** YYYY-MM-DD → 本地当天零点。 */
export const parseKey = (k: string): Date => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const todayKey = (): string => keyOf(new Date());

export const isValidDateKey = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(parseKey(value).getTime()) &&
  keyOf(parseKey(value)) === value;

export const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const addDays = (d: Date, days: number): Date => {
  const next = new Date(d.getTime());
  next.setDate(next.getDate() + days);
  return next;
};

export const startOfDay = (d: Date): Date => {
  const next = new Date(d.getTime());
  next.setHours(0, 0, 0, 0);
  return next;
};

export const startOfWeek = (d: Date): Date => {
  const next = new Date(d.getTime());
  next.setDate(next.getDate() + (next.getDay() === 0 ? -6 : 1 - next.getDay()));
  next.setHours(0, 0, 0, 0);
  return next;
};

/** UTC 时间戳 → 本地日期键。 */
export const localDateKeyOf = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : keyOf(d);
};

/** 按本地日历加减天数（不依赖毫秒时间戳，跨月/跨年/夏令时安全）。 */
export const addDaysToKey = (dateKey: string, delta: number): string => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const next = new Date(y, m - 1, d + delta);
  return keyOf(next);
};

/** 日历序号：纯整数公历算法，不含时区/UTC/毫秒换算，仅用于日期键相差天数。 */
const civilDayNumber = (dateKey: string): number => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  return (
    d +
    Math.floor((153 * m2 + 2) / 5) +
    365 * y2 +
    Math.floor(y2 / 4) -
    Math.floor(y2 / 100) +
    Math.floor(y2 / 400) -
    32045
  );
};

/** 两个日期键相差的天数（b - a）；按日历日序号计算，不拿毫秒时间戳直接相减。 */
export const daysBetween = (a: string, b: string): number => {
  if (!isValidDateKey(a) || !isValidDateKey(b)) return Number.NaN;
  return civilDayNumber(b) - civilDayNumber(a);
};

/** 相对今天的自然描述，用于来源更新时间等。 */
export const formatDateTime = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

export const formatDateLabel = (dateKey: string): string => {
  const d = parseKey(dateKey);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
};

export const formatMonthLabel = (ym: string): string => {
  const [y, m] = ym.split('-');
  return `${y}年${Number(m)}月`;
};

export const seasonOf = (d: Date): string => {
  const m = d.getMonth() + 1;
  if (m >= 3 && m <= 5) return '春';
  if (m >= 6 && m <= 8) return '夏';
  if (m >= 9 && m <= 11) return '秋';
  return '冬';
};

export const greetingOf = (d: Date, nickname: string): string => {
  const h = d.getHours();
  const base = h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
  const who = nickname.trim();
  return who ? `${base}，${who}` : base;
};
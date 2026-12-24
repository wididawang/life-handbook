// 本地优先 V2 财务账本：金额一律用「分」的整数保存，避免浮点误差。
// 独立于旧版 LifeLog.spend（旧记录原样保留），新账本数据随 LifeOs 一起导出/导入。
import { newId } from './ids';
import { isValidDateKey } from './schema';
import type { DateKey } from './types';

export type TxType = 'income' | 'expense';

export interface FinanceTx {
  id: string;
  type: TxType;
  /** 金额，单位：分（正整数）。 */
  amountCents: number;
  date: DateKey;
  category: string;
  note?: string;
  method?: string;
  account?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FinanceCategory {
  id: string;
  name: string;
  type: TxType;
  builtin?: boolean;
}

export interface FinanceBudget {
  /** YYYY-MM */
  month: string;
  /** 空串表示整月总预算，否则为某个支出分类预算。 */
  category: string;
  amountCents: number;
}

export interface FinanceData {
  version: 1;
  transactions: FinanceTx[];
  categories: FinanceCategory[];
  budgets: FinanceBudget[];
  accounts: string[];
  methods: string[];
}

export const DEFAULT_INCOME_CATEGORIES = ['工资', '奖金', '兼职', '投资收益', '其他收入'];
export const DEFAULT_EXPENSE_CATEGORIES = [
  '餐饮',
  '交通',
  '购物',
  '住房',
  '娱乐',
  '医疗',
  '学习',
  '其他支出',
];
export const DEFAULT_ACCOUNTS = ['现金', '银行卡', '支付宝', '微信', '其他'];
export const DEFAULT_METHODS = ['现金', '银行卡', '支付宝', '微信', '其他'];

const MAX_CENTS = 999_999_999_99; // 约 100 亿元，足够个人账本

function builtinCategories(type: TxType): FinanceCategory[] {
  const names = type === 'income' ? DEFAULT_INCOME_CATEGORIES : DEFAULT_EXPENSE_CATEGORIES;
  return names.map((name) => ({ id: `${type}:${name}`, name, type, builtin: true }));
}

export function emptyFinance(): FinanceData {
  return {
    version: 1,
    transactions: [],
    categories: [...builtinCategories('income'), ...builtinCategories('expense')],
    budgets: [],
    accounts: [...DEFAULT_ACCOUNTS],
    methods: [...DEFAULT_METHODS],
  };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const clean = (v: unknown, max: number): string => str(v, max).trim();

export function isTxType(v: unknown): v is TxType {
  return v === 'income' || v === 'expense';
}

export function normalizeMonth(v: unknown): string | null {
  return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : null;
}

/** 把「12.5」「1,234.56」这样的输入精确转换成整数分；不合法返回 null，绝不经过浮点乘法。 */
export function parseAmountToCents(input: string): number | null {
  const raw = input.trim().replace(/,/g, '');
  if (!raw) return null;
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, frac = ''] = raw.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > MAX_CENTS) return null;
  return cents;
}

/** 显示用：分 → 两位小数的元字符串，例如 1234 → "12.34"。 */
export function formatCents(cents: number): string {
  if (!Number.isFinite(cents)) return '0.00';
  const rounded = Math.round(cents);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export function formatYuan(cents: number): string {
  return `¥${formatCents(cents)}`;
}

/** 从原始值构造一条合法交易；不合法返回 null。 */
export function makeTx(input: {
  type: TxType;
  amountCents: number;
  date: DateKey;
  category: string;
  note?: string;
  method?: string;
  account?: string;
}): FinanceTx | null {
  if (!isTxType(input.type) || !isValidDateKey(input.date)) return null;
  const amountCents = Math.round(input.amountCents);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > MAX_CENTS) return null;
  const category = input.category.trim().slice(0, 40) || '未分类';
  const now = Date.now();
  return {
    id: newId('ft'),
    type: input.type,
    amountCents,
    date: input.date,
    category,
    note: input.note?.trim().slice(0, 200) || undefined,
    method: input.method?.trim().slice(0, 30) || undefined,
    account: input.account?.trim().slice(0, 30) || undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeFinance(raw: unknown): FinanceData {
  const base = emptyFinance();
  if (!isObj(raw)) return base;

  const categories: FinanceCategory[] = [];
  const seenCat = new Set<string>();
  if (Array.isArray(raw.categories)) {
    for (const item of raw.categories) {
      if (!isObj(item) || !isTxType(item.type)) continue;
      const name = clean(item.name, 40);
      if (!name) continue;
      const key = `${item.type}:${name}`;
      if (seenCat.has(key)) continue;
      seenCat.add(key);
      categories.push({
        id: clean(item.id, 64) || key,
        name,
        type: item.type,
        builtin: item.builtin === true ? true : undefined,
      });
    }
  }
  // 保证内置分类始终存在，旧数据新增分类不会丢，也不允许默认分类被删空。
  for (const fallback of [...builtinCategories('income'), ...builtinCategories('expense')]) {
    const key = `${fallback.type}:${fallback.name}`;
    if (!seenCat.has(key)) {
      categories.push(fallback);
      seenCat.add(key);
    }
  }

  const transactions: FinanceTx[] = [];
  const seenTx = new Set<string>();
  if (Array.isArray(raw.transactions)) {
    for (const item of raw.transactions) {
      if (!isObj(item) || !isTxType(item.type) || !isValidDateKey(item.date)) continue;
      const amount = typeof item.amountCents === 'number' ? Math.round(item.amountCents) : NaN;
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_CENTS) continue;
      const id = clean(item.id, 64) || newId('ft');
      if (seenTx.has(id)) continue;
      seenTx.add(id);
      const createdAt = typeof item.createdAt === 'number' ? item.createdAt : Date.now();
      transactions.push({
        id,
        type: item.type,
        amountCents: amount,
        date: item.date,
        category: clean(item.category, 40) || '未分类',
        note: clean(item.note, 200) || undefined,
        method: clean(item.method, 30) || undefined,
        account: clean(item.account, 30) || undefined,
        createdAt,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : createdAt,
      });
    }
  }

  const budgets: FinanceBudget[] = [];
  const seenBudget = new Set<string>();
  if (Array.isArray(raw.budgets)) {
    for (const item of raw.budgets) {
      if (!isObj(item)) continue;
      const month = normalizeMonth(item.month);
      if (!month) continue;
      const amount = typeof item.amountCents === 'number' ? Math.round(item.amountCents) : NaN;
      if (!Number.isSafeInteger(amount) || amount < 0 || amount > MAX_CENTS) continue;
      const category = clean(item.category, 40);
      const key = `${month}:${category}`;
      if (seenBudget.has(key)) continue;
      seenBudget.add(key);
      budgets.push({ month, category, amountCents: amount });
    }
  }

  const accounts = Array.isArray(raw.accounts)
    ? raw.accounts.map((x) => clean(x, 30)).filter(Boolean).slice(0, 30)
    : [...DEFAULT_ACCOUNTS];
  const methods = Array.isArray(raw.methods)
    ? raw.methods.map((x) => clean(x, 30)).filter(Boolean).slice(0, 30)
    : [...DEFAULT_METHODS];

  return {
    version: 1,
    transactions,
    categories,
    budgets,
    accounts: accounts.length ? [...new Set(accounts)] : [...DEFAULT_ACCOUNTS],
    methods: methods.length ? [...new Set(methods)] : [...DEFAULT_METHODS],
  };
}

export function categoryNames(finance: FinanceData, type: TxType): string[] {
  return finance.categories.filter((c) => c.type === type).map((c) => c.name);
}

export function addTransaction(
  finance: FinanceData,
  input: Parameters<typeof makeTx>[0],
): FinanceData {
  const tx = makeTx(input);
  if (!tx) return finance;
  // 如果分类不在当前列表里（例如导入的旧自定义分类），自动补进分类表，保证以后还能选。
  const categories = ensureCategory(finance.categories, tx.type, tx.category);
  return { ...finance, transactions: [tx, ...finance.transactions], categories };
}

export function updateTransaction(
  finance: FinanceData,
  id: string,
  patch: {
    type?: TxType;
    amountCents?: number;
    date?: DateKey;
    category?: string;
    note?: string;
    method?: string;
    account?: string;
  },
): FinanceData {
  let changed = false;
  const transactions = finance.transactions.map((tx) => {
    if (tx.id !== id) return tx;
    const type = isTxType(patch.type) ? patch.type : tx.type;
    const amountCents =
      patch.amountCents === undefined ? tx.amountCents : Math.round(patch.amountCents);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > MAX_CENTS) return tx;
    const date = patch.date && isValidDateKey(patch.date) ? patch.date : tx.date;
    const category = patch.category !== undefined ? clean(patch.category, 40) || '未分类' : tx.category;
    changed = true;
    return {
      ...tx,
      type,
      amountCents,
      date,
      category,
      note: patch.note !== undefined ? clean(patch.note, 200) || undefined : tx.note,
      method: patch.method !== undefined ? clean(patch.method, 30) || undefined : tx.method,
      account: patch.account !== undefined ? clean(patch.account, 30) || undefined : tx.account,
      updatedAt: Date.now(),
    };
  });
  if (!changed) return finance;
  const edited = transactions.find((t) => t.id === id);
  const categories = edited
    ? ensureCategory(finance.categories, edited.type, edited.category)
    : finance.categories;
  return { ...finance, transactions, categories };
}

export function deleteTransaction(finance: FinanceData, id: string): FinanceData {
  const transactions = finance.transactions.filter((t) => t.id !== id);
  return transactions.length === finance.transactions.length
    ? finance
    : { ...finance, transactions };
}

function ensureCategory(
  categories: FinanceCategory[],
  type: TxType,
  name: string,
): FinanceCategory[] {
  if (!name || categories.some((c) => c.type === type && c.name === name)) return categories;
  return [...categories, { id: newId('fc'), name, type }];
}

export function addCategory(finance: FinanceData, type: TxType, nameInput: string): FinanceData {
  const name = nameInput.trim().slice(0, 40);
  if (!name) return finance;
  if (finance.categories.some((c) => c.type === type && c.name === name)) return finance;
  return { ...finance, categories: [...finance.categories, { id: newId('fc'), name, type }] };
}

/** 改名会同步更新已有账目的分类名，避免历史账目掉到「已删除分类」里。 */
export function renameCategory(
  finance: FinanceData,
  id: string,
  nameInput: string,
): FinanceData {
  const name = nameInput.trim().slice(0, 40);
  if (!name) return finance;
  const target = finance.categories.find((c) => c.id === id);
  if (!target) return finance;
  if (target.name === name) return finance;
  if (finance.categories.some((c) => c.type === target.type && c.name === name)) return finance;
  const categories = finance.categories.map((c) => (c.id === id ? { ...c, name } : c));
  const transactions = finance.transactions.map((t) =>
    t.type === target.type && t.category === target.name ? { ...t, category: name } : t,
  );
  const budgets = finance.budgets.map((b) =>
    b.category === target.name ? { ...b, category: name } : b,
  );
  return { ...finance, categories, transactions, budgets };
}

/** 只允许删除非内置且没有被账目/预算引用的自定义分类；内置分类保护起来，防止历史账目失真。 */
export function deleteCategory(finance: FinanceData, id: string): FinanceData {
  const target = finance.categories.find((c) => c.id === id);
  if (!target || target.builtin) return finance;
  const used = finance.transactions.some(
    (t) => t.type === target.type && t.category === target.name,
  );
  const budgeted = finance.budgets.some((b) => b.category === target.name);
  if (used || budgeted) return finance;
  return { ...finance, categories: finance.categories.filter((c) => c.id !== id) };
}

export function setBudget(
  finance: FinanceData,
  month: string,
  category: string,
  amountCents: number,
): FinanceData {
  const m = normalizeMonth(month);
  if (!m) return finance;
  const amount = Math.round(amountCents);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > MAX_CENTS) return finance;
  const cat = category.trim().slice(0, 40);
  const budgets = finance.budgets.filter((b) => !(b.month === m && b.category === cat));
  if (amount > 0) budgets.push({ month: m, category: cat, amountCents: amount });
  return { ...finance, budgets };
}

export function monthKeyOf(date: DateKey): string {
  return date.slice(0, 7);
}

export function transactionsInRange(finance: FinanceData, from: DateKey, to: DateKey): FinanceTx[] {
  return finance.transactions.filter((t) => t.date >= from && t.date <= to);
}

export function sumType(txs: FinanceTx[], type: TxType): number {
  return txs.reduce((sum, t) => (t.type === type ? sum + t.amountCents : sum), 0);
}

export function monthTransactions(finance: FinanceData, month: string): FinanceTx[] {
  const m = normalizeMonth(month);
  if (!m) return [];
  return finance.transactions.filter((t) => t.date.startsWith(`${m}-`));
}

export interface CategoryTotal {
  category: string;
  cents: number;
  share: number;
}

export function categoryTotals(txs: FinanceTx[], type: TxType): CategoryTotal[] {
  const map = new Map<string, number>();
  let total = 0;
  for (const t of txs) {
    if (t.type !== type) continue;
    map.set(t.category, (map.get(t.category) ?? 0) + t.amountCents);
    total += t.amountCents;
  }
  return [...map.entries()]
    .map(([category, cents]) => ({
      category,
      cents,
      share: total > 0 ? Math.round((cents / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.cents - a.cents);
}

export interface BudgetProgress {
  category: string;
  budgetCents: number;
  spentCents: number;
  remainingCents: number;
  pct: number;
  over: boolean;
}

export function budgetProgress(finance: FinanceData, month: string): BudgetProgress[] {
  const txs = monthTransactions(finance, month).filter((t) => t.type === 'expense');
  const list: BudgetProgress[] = [];
  for (const b of finance.budgets.filter((x) => x.month === month)) {
    const spentCents = b.category
      ? txs.filter((t) => t.category === b.category).reduce((s, t) => s + t.amountCents, 0)
      : txs.reduce((s, t) => s + t.amountCents, 0);
    const pct = b.amountCents > 0 ? Math.round((spentCents / b.amountCents) * 100) : 0;
    list.push({
      category: b.category || '整月总预算',
      budgetCents: b.amountCents,
      spentCents,
      remainingCents: b.amountCents - spentCents,
      pct,
      over: spentCents > b.amountCents,
    });
  }
  return list.sort((a, b) => (a.category === '整月总预算' ? -1 : b.category === '整月总预算' ? 1 : 0));
}

export interface FinanceSummary {
  incomeCents: number;
  expenseCents: number;
  balanceCents: number;
  count: number;
}

export function summarize(txs: FinanceTx[]): FinanceSummary {
  const incomeCents = sumType(txs, 'income');
  const expenseCents = sumType(txs, 'expense');
  return {
    incomeCents,
    expenseCents,
    balanceCents: incomeCents - expenseCents,
    count: txs.length,
  };
}

export function monthSummary(finance: FinanceData, month: string): FinanceSummary {
  return summarize(monthTransactions(finance, month));
}

export function filterTransactions(
  finance: FinanceData,
  filter: {
    month?: string;
    type?: TxType | 'all';
    category?: string;
    keyword?: string;
  },
): FinanceTx[] {
  const keyword = filter.keyword?.trim().toLowerCase() ?? '';
  return finance.transactions
    .filter((t) => {
      if (filter.month && !t.date.startsWith(`${filter.month}-`)) return false;
      if (filter.type && filter.type !== 'all' && t.type !== filter.type) return false;
      if (filter.category && t.category !== filter.category) return false;
      if (keyword) {
        const hay = `${t.category} ${t.note ?? ''} ${t.account ?? ''} ${t.method ?? ''}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}
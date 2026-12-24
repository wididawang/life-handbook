import { describe, expect, it } from 'vitest';
import {
  addCategory,
  addTransaction,
  budgetProgress,
  categoryTotals,
  deleteCategory,
  deleteTransaction,
  emptyFinance,
  filterTransactions,
  formatCents,
  formatYuan,
  monthSummary,
  normalizeFinance,
  parseAmountToCents,
  renameCategory,
  setBudget,
  summarize,
  updateTransaction,
} from './finance';

describe('finance amount precision', () => {
  it('parses decimal yuan into integer cents without float multiplication', () => {
    expect(parseAmountToCents('0.1')).toBe(10);
    expect(parseAmountToCents('19.99')).toBe(1999);
    expect(parseAmountToCents('1,234.5')).toBe(123450);
    expect(parseAmountToCents('100')).toBe(10000);
    expect(parseAmountToCents('0')).toBeNull();
    expect(parseAmountToCents('-3')).toBeNull();
    expect(parseAmountToCents('1.234')).toBeNull();
    expect(parseAmountToCents('abc')).toBeNull();
    expect(parseAmountToCents('')).toBeNull();
  });

  it('formats cents back to yuan strings', () => {
    expect(formatCents(0)).toBe('0.00');
    expect(formatCents(5)).toBe('0.05');
    expect(formatCents(1999)).toBe('19.99');
    expect(formatCents(-5)).toBe('-0.05');
    expect(formatYuan(123450)).toBe('¥1234.50');
  });

  it('adds 0.1 + 0.2 exactly with integer cents', () => {
    let fin = emptyFinance();
    fin = addTransaction(fin, {
      type: 'expense',
      amountCents: parseAmountToCents('0.1')!,
      date: '2026-12-01',
      category: '餐饮',
    });
    fin = addTransaction(fin, {
      type: 'expense',
      amountCents: parseAmountToCents('0.2')!,
      date: '2026-12-01',
      category: '餐饮',
    });
    expect(monthSummary(fin, '2026-12').expenseCents).toBe(30);
  });
});

describe('finance transactions, categories and budgets', () => {
  it('adds, updates and deletes transactions and keeps category list in sync', () => {
    let fin = emptyFinance();
    fin = addTransaction(fin, {
      type: 'expense',
      amountCents: 2000,
      date: '2026-12-02',
      category: '餐饮',
      note: '午饭',
      account: '支付宝',
      method: '支付宝',
    });
    fin = addTransaction(fin, {
      type: 'income',
      amountCents: 500000,
      date: '2026-12-05',
      category: '工资',
    });
    expect(fin.transactions).toHaveLength(2);
    const expense = fin.transactions.find((t) => t.type === 'expense')!;
    fin = updateTransaction(fin, expense.id, { amountCents: 3500, note: '加了个菜' });
    expect(fin.transactions.find((t) => t.id === expense.id)?.amountCents).toBe(3500);
    fin = deleteTransaction(fin, expense.id);
    expect(fin.transactions).toHaveLength(1);
    expect(monthSummary(fin, '2026-12').incomeCents).toBe(500000);
    expect(monthSummary(fin, '2026-12').balanceCents).toBe(500000);
  });

  it('adds, renames (with data), protects builtin / used categories, deletes unused custom', () => {
    let fin = emptyFinance();
    fin = addCategory(fin, 'expense', '宠物');
    const custom = fin.categories.find((c) => c.name === '宠物')!;
    fin = addTransaction(fin, {
      type: 'expense',
      amountCents: 1200,
      date: '2026-12-03',
      category: '宠物',
    });
    expect(deleteCategory(fin, custom.id)).toBe(fin); // used -> protected
    fin = renameCategory(fin, custom.id, '猫粮');
    expect(fin.transactions[0].category).toBe('猫粮');
    expect(categoryTotals(fin.transactions, 'expense')[0]).toMatchObject({ category: '猫粮', cents: 1200 });
    const builtin = fin.categories.find((c) => c.builtin)!;
    expect(deleteCategory(fin, builtin.id)).toBe(fin);
    fin = addCategory(fin, 'expense', '临时');
    const temp = fin.categories.find((c) => c.name === '临时')!;
    fin = deleteCategory(fin, temp.id);
    expect(fin.categories.some((c) => c.name === '临时')).toBe(false);
  });

  it('tracks monthly total/category budgets and detects overspend', () => {
    let fin = emptyFinance();
    fin = setBudget(fin, '2026-12', '', 100000);
    fin = setBudget(fin, '2026-12', '餐饮', 3000);
    fin = addTransaction(fin, {
      type: 'expense',
      amountCents: 2500,
      date: '2026-12-03',
      category: '餐饮',
    });
    fin = addTransaction(fin, {
      type: 'expense',
      amountCents: 1000,
      date: '2026-12-04',
      category: '交通',
    });
    const progress = budgetProgress(fin, '2026-12');
    const total = progress.find((p) => p.category === '整月总预算')!;
    const food = progress.find((p) => p.category === '餐饮')!;
    expect(total).toMatchObject({ budgetCents: 100000, spentCents: 3500, pct: 4, over: false });
    expect(food).toMatchObject({ budgetCents: 3000, spentCents: 2500, remainingCents: 500, over: false });
    fin = addTransaction(fin, {
      type: 'expense',
      amountCents: 600,
      date: '2026-12-05',
      category: '餐饮',
    });
    const food2 = budgetProgress(fin, '2026-12').find((p) => p.category === '餐饮')!;
    expect(food2.over).toBe(true);
    expect(food2.remainingCents).toBe(-100);
  });

  it('filters by month/type/category/keyword and normalizes corrupted imports', () => {
    let fin = emptyFinance();
    fin = addTransaction(fin, { type: 'expense', amountCents: 100, date: '2026-12-01', category: '餐饮', note: '豆浆' });
    fin = addTransaction(fin, { type: 'income', amountCents: 900, date: '2026-11-30', category: '兼职' });
    expect(filterTransactions(fin, { month: '2026-12' })).toHaveLength(1);
    expect(filterTransactions(fin, { type: 'income' })).toHaveLength(1);
    expect(filterTransactions(fin, { keyword: '豆浆' })).toHaveLength(1);
    expect(summarize(fin.transactions)).toMatchObject({ incomeCents: 900, expenseCents: 100, count: 2 });

    const dirty = normalizeFinance({
      transactions: [
        { id: 'a', type: 'expense', amountCents: 12.7, date: '2026-12-01', category: '餐饮' },
        { id: 'b', type: 'bad', amountCents: 10, date: '2026-12-01' },
        { id: 'c', type: 'income', amountCents: -5, date: '2026-12-01' },
        { id: 'd', type: 'income', amountCents: 100, date: 'not-a-date' },
      ],
      budgets: [{ month: 'bad', amountCents: 100 }, { month: '2026-12', category: '', amountCents: -1 }],
    });
    expect(dirty.transactions).toHaveLength(1);
    expect(dirty.transactions[0].amountCents).toBe(13);
    expect(dirty.budgets).toHaveLength(0);
    expect(dirty.categories.some((c) => c.name === '工资')).toBe(true);
  });
});
// 财务账本：本地收支记录、分类、预算与统计；金额全程以「分」的整数计算。
import { useMemo, useState } from 'react';
import {
  addCategory,
  addTransaction,
  budgetProgress,
  categoryTotals,
  deleteCategory,
  deleteTransaction,
  filterTransactions,
  formatCents,
  formatYuan,
  monthSummary,
  normalizeMonth,
  parseAmountToCents,
  renameCategory,
  setBudget,
  summarize,
  transactionsInRange,
  updateTransaction,
  type FinanceTx,
  type TxType,
} from '../../core/finance';
import { updateFinance } from '../../core/lifeos';
import { pad2, todayKey } from '../../core/time';
import { useLifeOs } from '../../core/useLifeOs';
import { EmptyState } from '../../ui/kit';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import './finance.css';

const currentMonth = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
};

interface Props {
  onClose: () => void;
}

export default function FinancePanel({ onClose }: Props) {
  const { os, update } = useLifeOs();
  const finance = os.finance;
  const today = todayKey();
  const [month, setMonth] = useState(currentMonth());
  const [type, setType] = useState<TxType>('expense');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [account, setAccount] = useState(finance.accounts[0] ?? '');
  const [method, setMethod] = useState(finance.methods[0] ?? '');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<TxType | 'all'>('all');
  const [filterCategory, setFilterCategory] = useState('');
  const [keyword, setKeyword] = useState('');
  const [budgetCategory, setBudgetCategory] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [catType, setCatType] = useState<TxType>('expense');
  const [newCat, setNewCat] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [showManage, setShowManage] = useState(false);
  const { items: notices, say } = useFlash(3500);

  const cats = useMemo(
    () => finance.categories.filter((c) => c.type === type).map((c) => c.name),
    [finance.categories, type],
  );

  const monthTxs = useMemo(() => filterTransactions(finance, { month }), [finance, month]);
  const list = useMemo(
    () =>
      filterTransactions(finance, {
        month,
        type: filterType,
        category: filterCategory || undefined,
        keyword: keyword.trim() || undefined,
      }),
    [finance, month, filterType, filterCategory, keyword],
  );
  const summary = useMemo(() => monthSummary(finance, month), [finance, month]);
  const year = month.slice(0, 4);
  const yearSummary = useMemo(
    () => summarize(transactionsInRange(finance, `${year}-01-01`, `${year}-12-31`)),
    [finance, year],
  );
  const expenseCats = useMemo(() => categoryTotals(monthTxs, 'expense'), [monthTxs]);
  const incomeCats = useMemo(() => categoryTotals(monthTxs, 'income'), [monthTxs]);
  const budgets = useMemo(() => budgetProgress(finance, month), [finance, month]);

  const resetForm = (): void => {
    setAmount('');
    setNote('');
    setEditingId(null);
  };

  const submit = (): void => {
    const cents = parseAmountToCents(amount);
    if (cents === null) {
      say('金额写清楚一点，例如 12.50');
      return;
    }
    if (!normalizeMonth(month) || !date) {
      say('先选一个日期');
      return;
    }
    const cat = category.trim() || (type === 'expense' ? '其他支出' : '其他收入');
    if (editingId) {
      update((prev) =>
        updateFinance(prev, (f) =>
          updateTransaction(f, editingId, {
            type,
            amountCents: cents,
            date,
            category: cat,
            note,
            method,
            account,
          }),
        ),
      );
      say('账目改好了');
    } else {
      update((prev) =>
        updateFinance(prev, (f) =>
          addTransaction(f, {
            type,
            amountCents: cents,
            date,
            category: cat,
            note,
            method,
            account,
          }),
        ),
      );
      say(type === 'expense' ? '支出记下了' : '收入记下了');
    }
    resetForm();
  };

  const startEdit = (tx: FinanceTx): void => {
    setEditingId(tx.id);
    setType(tx.type);
    setAmount(formatCents(tx.amountCents));
    setDate(tx.date);
    setCategory(tx.category);
    setNote(tx.note ?? '');
    setAccount(tx.account ?? '');
    setMethod(tx.method ?? '');
  };

  const saveBudget = (): void => {
    const cents = parseAmountToCents(budgetAmount);
    if (cents === null) {
      say('预算金额要大于 0');
      return;
    }
    update((prev) =>
      updateFinance(prev, (f) =>
        setBudget(f, month, budgetCategory.trim(), cents),
      ),
    );
    setBudgetAmount('');
    setBudgetCategory('');
    say('预算已更新');
  };

  const addCat = (): void => {
    const name = newCat.trim();
    if (!name) return;
    if (finance.categories.some((c) => c.type === catType && c.name === name)) {
      say('这个分类已经存在');
      return;
    }
    update((prev) => updateFinance(prev, (f) => addCategory(f, catType, name)));
    setNewCat('');
    say('分类已添加');
  };

  const saveRename = (id: string): void => {
    const name = renameText.trim();
    if (!name) return;
    update((prev) => updateFinance(prev, (f) => renameCategory(f, id, name)));
    setRenamingId(null);
    setRenameText('');
    say('分类已改名');
  };

  const removeCat = (id: string, name: string): void => {
    const target = finance.categories.find((c) => c.id === id);
    if (!target || target.builtin) {
      say('内置分类保留着，防止旧账目对不上');
      return;
    }
    const used =
      finance.transactions.some((t) => t.type === target.type && t.category === name) ||
      finance.budgets.some((b) => b.category === name);
    if (used) {
      say('这个分类还有账目或预算，先改掉再删');
      return;
    }
    update((prev) => updateFinance(prev, (f) => deleteCategory(f, id)));
    say('分类已删除');
  };

  const removeTx = (tx: FinanceTx): void => {
    if (!window.confirm(`删除这笔${tx.type === 'income' ? '收入' : '支出'} ${formatYuan(tx.amountCents)}？`))
      return;
    update((prev) => updateFinance(prev, (f) => deleteTransaction(f, tx.id)));
    if (editingId === tx.id) resetForm();
    say('删掉了');
  };

  const switchType = (next: TxType): void => {
    setType(next);
    setCategory('');
  };

  return (
    <>
      <div className="section-head finance-head">
        <div>
          <p className="os-kicker">财务账本</p>
          <h2>把每一笔放回它该在的位置</h2>
          <p className="hint">数据只存在本机；金额按分计算，不会出现小数点对不上。</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={onClose}>
          返回更多
        </button>
      </div>

      <section className="card finance-summary" aria-label="财务概览">
        <div className="finance-month-row">
          <label className="os-field">
            <span>月份</span>
            <input
              type="month"
              value={month}
              aria-label="账本月份"
              onChange={(e) => {
                if (normalizeMonth(e.target.value)) setMonth(e.target.value);
              }}
            />
          </label>
          <p className="hint">
            {year} 年累计：收入 {formatYuan(yearSummary.incomeCents)} · 支出{' '}
            {formatYuan(yearSummary.expenseCents)} · 结余 {formatYuan(yearSummary.balanceCents)}
          </p>
        </div>
        <div className="os-grid-2 finance-stats">
          <div className="os-stat">
            <b>{formatYuan(summary.incomeCents)}</b>
            <span>本月收入</span>
          </div>
          <div className="os-stat">
            <b>{formatYuan(summary.expenseCents)}</b>
            <span>本月支出</span>
          </div>
          <div className="os-stat">
            <b>{formatYuan(summary.balanceCents)}</b>
            <span>本月结余</span>
          </div>
          <div className="os-stat">
            <b>{summary.count} 笔</b>
            <span>本月账目</span>
          </div>
        </div>
      </section>

      <section className="card finance-add" aria-label="记一笔">
        <div className="os-card-head">
          <div>
            <p className="os-kicker">{editingId ? '修改账目' : '记一笔'}</p>
            <h3>{editingId ? '把这一笔改对' : type === 'expense' ? '花了多少' : '进账多少'}</h3>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setShowManage((v) => !v);
            }}
          >
            {showManage ? '收起分类管理' : '分类管理'}
          </button>
        </div>

        <div className="os-chip-row" role="group" aria-label="收支类型">
          <button
            type="button"
            className={`os-chip${type === 'expense' ? ' on' : ''}`}
            aria-pressed={type === 'expense'}
            onClick={() => switchType('expense')}
          >
            支出
          </button>
          <button
            type="button"
            className={`os-chip${type === 'income' ? ' on' : ''}`}
            aria-pressed={type === 'income'}
            onClick={() => switchType('income')}
          >
            收入
          </button>
        </div>

        {showManage && (
          <div className="finance-manage">
            <div className="os-chip-row" role="group" aria-label="管理哪类分类">
              <button
                type="button"
                className={`os-chip${catType === 'expense' ? ' on' : ''}`}
                aria-pressed={catType === 'expense'}
                onClick={() => setCatType('expense')}
              >
                支出分类
              </button>
              <button
                type="button"
                className={`os-chip${catType === 'income' ? ' on' : ''}`}
                aria-pressed={catType === 'income'}
                onClick={() => setCatType('income')}
              >
                收入分类
              </button>
            </div>
            <ul className="finance-cat-list">
              {finance.categories
                .filter((c) => c.type === catType)
                .map((c) => (
                  <li key={c.id}>
                    {renamingId === c.id ? (
                      <>
                        <input
                          value={renameText}
                          maxLength={40}
                          aria-label={`把分类 ${c.name} 改成`}
                          onChange={(e) => setRenameText(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => saveRename(c.id)}
                        >
                          保存
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setRenamingId(null)}
                        >
                          取消
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="tag tag-custom">
                          {c.name}
                          {c.builtin ? ' · 内置' : ''}
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            setRenamingId(c.id);
                            setRenameText(c.name);
                          }}
                        >
                          改名
                        </button>
                        {!c.builtin && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => removeCat(c.id, c.name)}
                          >
                            删
                          </button>
                        )}
                      </>
                    )}
                  </li>
                ))}
            </ul>
            <div className="os-row finance-inline">
              <input
                value={newCat}
                maxLength={40}
                placeholder="新分类名称"
                aria-label="新分类名称"
                onChange={(e) => setNewCat(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!newCat.trim()}
                onClick={addCat}
              >
                添加分类
              </button>
            </div>
          </div>
        )}

        <form
          className="finance-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="finance-form-grid">
            <label className="os-field">
              <span>金额（元）</span>
              <input
                inputMode="decimal"
                value={amount}
                placeholder="例如 12.50"
                aria-label="金额"
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <label className="os-field">
              <span>日期</span>
              <input
                type="date"
                value={date}
                aria-label="账目日期"
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className="os-field">
              <span>分类</span>
              <select value={category} aria-label="账目分类" onChange={(e) => setCategory(e.target.value)}>
                <option value="">未分类（默认）</option>
                {cats.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="os-field">
              <span>账户</span>
              <select value={account} aria-label="账户" onChange={(e) => setAccount(e.target.value)}>
                {finance.accounts.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="os-field">
              <span>支付方式</span>
              <select value={method} aria-label="支付方式" onChange={(e) => setMethod(e.target.value)}>
                {finance.methods.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="os-field finance-note-field">
              <span>备注（可不填）</span>
              <input
                value={note}
                maxLength={200}
                placeholder="买了什么、和谁有关"
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>
          <div className="os-actions">
            <button type="submit" className="btn btn-primary" disabled={!amount.trim()}>
              {editingId ? '保存修改' : '记下这笔'}
            </button>
            {editingId && (
              <button type="button" className="btn" onClick={resetForm}>
                取消修改
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="card finance-budget" aria-label="预算">
        <div className="os-card-head">
          <div>
            <p className="os-kicker">预算</p>
            <h3>{month} 的预算进度</h3>
          </div>
        </div>
        {budgets.length === 0 ? (
          <p className="hint">还没设预算。可以先设整月总预算，或给某个支出分类单独设。</p>
        ) : (
          <ul className="finance-budget-list">
            {budgets.map((b) => (
              <li key={b.category}>
                <div className="finance-budget-line">
                  <span>{b.category}</span>
                  <span className={b.over ? 'finance-over' : ''}>
                    {formatYuan(b.spentCents)} / {formatYuan(b.budgetCents)} · {b.pct}%
                  </span>
                </div>
                <div className="progress">
                  <div
                    className={`progress-fill${b.over ? ' finance-bar-over' : ''}`}
                    style={{ width: `${Math.min(100, b.pct)}%` }}
                  />
                </div>
                <p className="hint">
                  {b.over
                    ? `超出 ${formatYuan(-b.remainingCents)}`
                    : `还剩 ${formatYuan(b.remainingCents)}`}
                  {' · '}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      update((prev) =>
                        updateFinance(prev, (f) =>
                          setBudget(f, month, b.category === '整月总预算' ? '' : b.category, 0),
                        ),
                      );
                      say('预算已移除');
                    }}
                  >
                    移除
                  </button>
                </p>
              </li>
            ))}
          </ul>
        )}
        <div className="os-row finance-inline finance-budget-add">
          <label className="os-field">
            <span>预算对象</span>
            <select
              value={budgetCategory}
              aria-label="预算对象"
              onChange={(e) => setBudgetCategory(e.target.value)}
            >
              <option value="">整月总预算</option>
              {finance.categories
                .filter((c) => c.type === 'expense')
                .map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="os-field">
            <span>预算金额（元）</span>
            <input
              inputMode="decimal"
              value={budgetAmount}
              placeholder="例如 2000"
              aria-label="预算金额"
              onChange={(e) => setBudgetAmount(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={!budgetAmount.trim()}
            onClick={saveBudget}
          >
            保存预算
          </button>
        </div>
      </section>

      <section className="card finance-charts" aria-label="分类统计">
        <div className="os-card-head">
          <div>
            <p className="os-kicker">分类统计</p>
            <h3>{month} 花在哪了</h3>
          </div>
          <span className="hint">共 {summary.count} 笔</span>
        </div>
        {expenseCats.length === 0 ? (
          <EmptyState title="本月还没有支出" hint="记下第一笔，这里就有样子了。" />
        ) : (
          <div className="finance-bars">
            {expenseCats.map((c) => (
              <div key={c.category} className="finance-bar-row">
                <span className="finance-bar-label">{c.category}</span>
                <div className="progress finance-bar-track">
                  <div className="progress-fill" style={{ width: `${Math.max(2, c.share)}%` }} />
                </div>
                <span className="finance-bar-num">
                  {formatYuan(c.cents)} · {c.share}%
                </span>
              </div>
            ))}
          </div>
        )}
        {incomeCats.length > 0 && (
          <>
            <p className="hint finance-income-head">收入构成：</p>
            <div className="finance-bars">
              {incomeCats.map((c) => (
                <div key={c.category} className="finance-bar-row">
                  <span className="finance-bar-label">{c.category}</span>
                  <div className="progress finance-bar-track">
                    <div className="progress-fill" style={{ width: `${Math.max(2, c.share)}%` }} />
                  </div>
                  <span className="finance-bar-num">
                    {formatYuan(c.cents)} · {c.share}%
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="card finance-list" aria-label="账目明细">
        <div className="os-card-head">
          <div>
            <p className="os-kicker">账目明细</p>
            <h3>{month} 共 {list.length} 笔</h3>
          </div>
        </div>
        <div className="finance-filters">
          <input
            type="search"
            value={keyword}
            placeholder="搜分类、备注、账户"
            aria-label="搜索账目"
            onChange={(e) => setKeyword(e.target.value)}
          />
          <div className="os-chip-row" role="group" aria-label="按收支筛选">
            {(
              [
                ['all', '全部'],
                ['income', '收入'],
                ['expense', '支出'],
              ] as [typeof filterType, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`os-chip${filterType === id ? ' on' : ''}`}
                aria-pressed={filterType === id}
                onClick={() => setFilterType(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <select
            value={filterCategory}
            aria-label="按分类筛选"
            onChange={(e) => setFilterCategory(e.target.value)}
          >
            <option value="">所有分类</option>
            {finance.categories
              .filter((c) => filterType === 'all' || c.type === filterType)
              .map((c) => (
                <option key={c.id} value={c.name}>
                  {c.type === 'income' ? '收 · ' : '支 · '}
                  {c.name}
                </option>
              ))}
          </select>
        </div>
        {list.length === 0 ? (
          <p className="empty">这个范围里还没有账目。</p>
        ) : (
          <ul className="finance-tx-list">
            {list.map((tx) => (
              <li key={tx.id} className="finance-tx">
                <div className="finance-tx-main">
                  <div>
                    <b>{tx.category}</b>
                    {tx.note ? <span className="hint"> · {tx.note}</span> : null}
                  </div>
                  <p className="hint">
                    {tx.date} · {tx.account || '未选账户'} · {tx.method || '未选方式'}
                  </p>
                </div>
                <span className={`finance-tx-amount ${tx.type}`}>
                  {tx.type === 'income' ? '+' : '-'}
                  {formatYuan(tx.amountCents)}
                </span>
                <div className="finance-tx-actions">
                  <button type="button" className="btn btn-sm" onClick={() => startEdit(tx)}>
                    改
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => removeTx(tx)}>
                    删
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Toast items={notices} />
    </>
  );
}
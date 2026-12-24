// 周报 / 月报：只汇总真实记录，周期写得明明白白。
import { useMemo, useState } from 'react';
import {
  buildPeriodReport,
  monthRange,
  reportMonthBudgets,
  weekRange,
} from '../../core/reports';
import { formatYuan } from '../../core/finance';
import type { LifeStore } from '../../core/store';
import { addDays, keyOf, parseKey } from '../../core/time';
import { useLifeOs } from '../../core/useLifeOs';
import { useTodayKey } from '../../core/useToday';
import { EmptyState } from '../../ui/kit';
import './report.css';

export default function ReportPanel({ store }: { store: LifeStore }) {
  const { state } = store;
  const { os } = useLifeOs();
  const today = useTodayKey();
  const [kind, setKind] = useState<'week' | 'month'>('week');
  const [weekOffset, setWeekOffset] = useState(0);
  const [month, setMonth] = useState(today.slice(0, 7));

  const range = useMemo(() => {
    if (kind === 'week') {
      return weekRange(keyOf(addDays(parseKey(today), weekOffset * 7)));
    }
    return monthRange(month);
  }, [kind, today, weekOffset, month]);

  const [report, setReport] = useState(() => buildPeriodReport(state, os, range));
  // 只有点「生成报告」才更新画面，日期切换不会悄悄改变上一份报告的范围。
  const generate = (): void => {
    setReport(buildPeriodReport(state, os, range));
  };

  const budgets =
    report.range.kind === 'month' ? reportMonthBudgets(os, report.range.from.slice(0, 7)) : [];
  const hasAny =
    report.tasks.total > 0 ||
    report.habits.rows.length > 0 ||
    report.diary.notes > 0 ||
    report.finance.summary.count > 0 ||
    report.events.length > 0;

  return (
    <div className="report-panel">
      <section className="card report-controls">
        <div className="os-card-head">
          <div>
            <p className="os-kicker">周期报告</p>
            <h3>周报 / 月报</h3>
          </div>
        </div>
        <div className="os-chip-row" role="group" aria-label="报告周期类型">
          <button
            type="button"
            className={`os-chip${kind === 'week' ? ' on' : ''}`}
            aria-pressed={kind === 'week'}
            onClick={() => setKind('week')}
          >
            周报
          </button>
          <button
            type="button"
            className={`os-chip${kind === 'month' ? ' on' : ''}`}
            aria-pressed={kind === 'month'}
            onClick={() => setKind('month')}
          >
            月报
          </button>
        </div>
        {kind === 'week' ? (
          <div className="report-period">
            <button
              type="button"
              className="os-icon-btn"
              aria-label="上一周"
              onClick={() => setWeekOffset((v) => v - 1)}
            >
              ‹
            </button>
            <span>
              {range.from} 至 {range.to}
              {weekOffset === 0 ? '（本周）' : `（${-weekOffset} 周前）`}
            </span>
            <button
              type="button"
              className="os-icon-btn"
              aria-label="下一周"
              disabled={weekOffset >= 0}
              onClick={() => setWeekOffset((v) => Math.min(0, v + 1))}
            >
              ›
            </button>
          </div>
        ) : (
          <label className="os-field">
            <span>月份</span>
            <input
              type="month"
              value={month}
              aria-label="报告月份"
              onChange={(e) => {
                if (/^\d{4}-\d{2}$/.test(e.target.value)) setMonth(e.target.value);
              }}
            />
          </label>
        )}
        <div className="os-actions">
          <button type="button" className="btn btn-primary" onClick={generate}>
            生成{kind === 'week' ? '周报' : '月报'}
          </button>
          <span className="hint">
            当前展示：{report.range.label}（{report.range.from} 至 {report.range.to}）
          </span>
        </div>
      </section>

      {!hasAny ? (
        <EmptyState
          title="这个周期还没有足够的数据"
          hint="有任务、习惯、日记或账目之后，再回来生成报告。"
        />
      ) : (
        <>
          <section className="card report-section" aria-label="任务完成情况">
            <p className="os-kicker">任务</p>
            <div className="os-grid-2">
              <div className="os-stat">
                <b>
                  {report.tasks.done} / {report.tasks.total}
                </b>
                <span>完成 / 任务总数</span>
              </div>
              <div className="os-stat">
                <b>{report.tasks.rate}%</b>
                <span>完成率</span>
              </div>
              <div className="os-stat">
                <b>{report.tasks.overdue}</b>
                <span>周期内逾期未完成</span>
              </div>
              <div className="os-stat">
                <b>{report.reviews}</b>
                <span>天写了每日回顾</span>
              </div>
            </div>
            {report.tasks.total === 0 && <p className="hint">周期内没有安排任务。</p>}
          </section>

          <section className="card report-section" aria-label="习惯完成情况">
            <p className="os-kicker">习惯</p>
            {report.habits.rows.length === 0 ? (
              <p className="hint">还没有建立习惯。</p>
            ) : (
              <>
                <p className="hint">
                  总体完成率 {report.habits.rate}%（周频按达标周 / 统计周，不完整周目标按有效天数封顶；日频按打卡天 / 有效天；均不统计创建日前）
                </p>
                <ul className="report-list">
                  {report.habits.rows.map((row) => (
                    <li key={row.id}>
                      <span>{row.title}</span>
                      <span>
                        {row.done} / {row.total} {row.unit === 'week' ? '周' : '天'} · {row.rate}%
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="card report-section" aria-label="日记与生活记录">
            <p className="os-kicker">生活记录</p>
            <div className="os-grid-2">
              <div className="os-stat">
                <b>{report.diary.notes} 条</b>
                <span>日记 / 记录</span>
              </div>
              <div className="os-stat">
                <b>{report.diary.days} 天</b>
                <span>有记录的天数</span>
              </div>
              <div className="os-stat">
                <b>{report.diary.photos} 张</b>
                <span>配图</span>
              </div>
              <div className="os-stat">
                <b>{report.events.length} 个</b>
                <span>日程事件</span>
              </div>
            </div>
            {report.events.length > 0 && (
              <ul className="report-list">
                {report.events.map((e, i) => (
                  <li key={`${e.date}-${i}`}>
                    <span>{e.title}</span>
                    <span>{e.date}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card report-section" aria-label="财务统计">
            <p className="os-kicker">财务账本</p>
            <div className="os-grid-2">
              <div className="os-stat">
                <b>{formatYuan(report.finance.summary.incomeCents)}</b>
                <span>收入</span>
              </div>
              <div className="os-stat">
                <b>{formatYuan(report.finance.summary.expenseCents)}</b>
                <span>支出</span>
              </div>
              <div className="os-stat">
                <b>{formatYuan(report.finance.summary.balanceCents)}</b>
                <span>结余</span>
              </div>
              <div className="os-stat">
                <b>{report.finance.summary.count} 笔</b>
                <span>账目数</span>
              </div>
            </div>
            {report.finance.expenseByCategory.length > 0 && (
              <ul className="report-list">
                {report.finance.expenseByCategory.map((c) => (
                  <li key={c.category}>
                    <span>支出 · {c.category}</span>
                    <span>
                      {formatYuan(c.cents)} · {c.share}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {budgets.length > 0 && (
              <ul className="report-list">
                {budgets.map((b) => (
                  <li key={b.category}>
                    <span>预算 · {b.category}</span>
                    <span className={b.over ? 'report-over' : ''}>
                      {formatYuan(b.spentCents)} / {formatYuan(b.budgetCents)} · {b.pct}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {report.finance.summary.count === 0 && (
              <p className="hint">周期内账本没有记录；旧版「生活日志 · 消费小记」仍在生活状态里单独保留。</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
// 日回顾与趋势：只汇总用户自己记下的数据；样本少就直说，不编结论。
import { useEffect, useMemo, useState } from 'react';
import { calc, planFor, statusOf } from '../../core/plan';
import {
  focusMinutesOn,
  habitDone,
  isRepeatingTask,
  isTaskDoneOn,
  saveDailyReview,
  saveReview,
  taskOccursOn,
  type LifeLog,
} from '../../core/lifeos';
import { formatYuan, summarize } from '../../core/finance';
import type { LifeStore } from '../../core/store';
import { addDays, keyOf, parseKey, pct } from '../../core/time';
import { useLifeOs } from '../../core/useLifeOs';
import { useTodayKey } from '../../core/useToday';
import { EmptyState, Segmented } from '../../ui/kit';
import './insight.css';

const MOOD_WORDS = ['', '很低', '偏低', '一般', '不错', '很好'];
const WEEK_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const DAILY_MOODS = ['开心', '平静', '充实', '疲惫', '低落', '焦虑'];

function DayReviewPanel({ store }: { store: LifeStore }) {
  const { state } = store;
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const [date, setDate] = useState(today);
  const entry = os.reviews[`day:${date}`];
  const [mood, setMood] = useState(entry?.mood ?? '');
  const [summary, setSummary] = useState(entry?.summary ?? '');
  const [important, setImportant] = useState(entry?.important ?? entry?.answers[0] ?? '');
  const [memory, setMemory] = useState(entry?.memory ?? entry?.answers[1] ?? '');
  const [tomorrow, setTomorrow] = useState(entry?.tomorrow ?? entry?.answers[2] ?? '');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const e = os.reviews[`day:${date}`];
    setMood(e?.mood ?? '');
    setSummary(e?.summary ?? '');
    setImportant(e?.important ?? e?.answers[0] ?? '');
    setMemory(e?.memory ?? e?.answers[1] ?? '');
    setTomorrow(e?.tomorrow ?? e?.answers[2] ?? '');
    setSaved(false);
    // 只在切换日期时灌入已有内容，不跟着每次输入重写。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const d = parseKey(date);
  const items = useMemo(() => planFor(state, d), [state, date]);
  const progress = useMemo(() => calc(state, date, d), [state, date]);
  const notes = state.notes[date] ?? [];
  const log: LifeLog = os.logs[date] ?? {};
  const habitsDone = os.habits.filter((h) => habitDone(h, date)).length;
  const dayTasks = os.tasks.filter((t) => taskOccursOn(t, date));
  const dayFin = summarize(os.finance.transactions.filter((t) => t.date === date));
  const isToday = date === today;

  const save = (): void => {
    update((prev) =>
      saveDailyReview(prev, date, {
        mood,
        summary,
        important,
        memory,
        tomorrow,
        answers: [important, memory, tomorrow],
      }),
    );
    setSaved(true);
  };

  const skip = (): void => {
    if (!isToday) setDate(keyOf(addDays(d, 1)));
    setSaved(false);
  };

  return (
    <div className="insight">
      <div className="lifepanel-date">
        <button
          type="button"
          className="os-icon-btn"
          aria-label="前一天"
          onClick={() => setDate(keyOf(addDays(d, -1)))}
        >
          ‹
        </button>
        <input
          type="date"
          aria-label="回看日期"
          value={date}
          max={today}
          onChange={(e) => {
            if (e.target.value) setDate(e.target.value);
          }}
        />
        <button
          type="button"
          className="os-icon-btn"
          aria-label="后一天"
          disabled={isToday}
          onClick={() => setDate(keyOf(addDays(d, 1)))}
        >
          ›
        </button>
        <span className="hint">
          {isToday ? '今天' : `${d.getMonth() + 1}月${d.getDate()}日 ${WEEK_LABELS[d.getDay()]}`}
        </span>
      </div>

      <section className="card insight-summary">
        <p className="os-kicker">这一天留下了什么</p>
        <div className="os-grid-2">
          <div className="os-stat">
            <b>
              {progress.mustDone} / {progress.mustTotal}
            </b>
            <span>核心时间块完成</span>
          </div>
          <div className="os-stat">
            <b>{notes.length} 条</b>
            <span>记录</span>
          </div>
          <div className="os-stat">
            <b>
              {habitsDone} / {os.habits.length}
            </b>
            <span>习惯做到</span>
          </div>
          <div className="os-stat">
            <b>{focusMinutesOn(os, date)} 分钟</b>
            <span>专注</span>
          </div>
        </div>
        {items.length > 0 && (
          <details className="insight-details">
            <summary>看这一天的时间块（{items.length}）</summary>
            <ul className="insight-plan-list">
              {items.map((it) => {
                const st = statusOf(state, date, it.id);
                return (
                  <li key={it.id}>
                    <span className="hint">{it.s}</span>
                    <span>{it.t}</span>
                    <span className="os-pill">
                      {st === 'done'
                        ? '完成'
                        : st === 'min'
                          ? '最低'
                          : st === 'skip'
                            ? '跳过'
                            : '未定'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
        {(log.mood ||
          log.sleepHours !== undefined ||
          log.exerciseMin !== undefined ||
          log.studyMin !== undefined) && (
          <p className="hint insight-log-line">
            {log.mood ? `心情${MOOD_WORDS[log.mood]} ` : ''}
            {log.sleepHours !== undefined ? `睡了 ${log.sleepHours} 小时 ` : ''}
            {log.exerciseMin !== undefined ? `运动 ${log.exerciseMin} 分钟 ` : ''}
            {log.studyMin !== undefined ? `学习 ${log.studyMin} 分钟` : ''}
          </p>
        )}
        <p className="hint insight-log-line">
          自动关联：待办 {dayTasks.filter((t) => isTaskDoneOn(t, date)).length} / {dayTasks.length} 完成
          {dayTasks.length ? `（${dayTasks.map((t) => t.title).slice(0, 3).join('、')}${dayTasks.length > 3 ? '…' : ''}）` : ''}
          {' · '}习惯 {habitsDone}/{os.habits.length}
          {' · '}当天账本 {dayFin.count} 笔（收 {formatYuan(dayFin.incomeCents)} / 支{' '}
          {formatYuan(dayFin.expenseCents)}）
        </p>
        {notes.length > 0 && (
          <blockquote className="insight-quote">
            「{notes[0].text.slice(0, 80)}
            {notes[0].text.length > 80 ? '…' : ''}」
          </blockquote>
        )}
      </section>

      <section className="card insight-form">
        <div className="os-card-head">
          <div>
            <p className="os-kicker">每日回顾</p>
            <h3>两分钟，把这一天放下</h3>
            <p className="hint">只选一个心情也能保存；不想写就跳过，不强制填满。</p>
          </div>
        </div>
        <div className="os-chip-row" role="group" aria-label="今日心情">
          {DAILY_MOODS.map((item) => (
            <button
              key={item}
              type="button"
              className={`os-chip${mood === item ? ' on' : ''}`}
              aria-pressed={mood === item}
              onClick={() => setMood(mood === item ? '' : item)}
            >
              {item}
            </button>
          ))}
        </div>
        <label className="os-field">
          <span>今日总结</span>
          <textarea
            rows={2}
            maxLength={1000}
            value={summary}
            placeholder="今天整体怎么样，用一两句说清就行"
            onChange={(e) => setSummary(e.target.value)}
          />
        </label>
        <label className="os-field">
          <span>今天完成的重要事情</span>
          <textarea
            rows={2}
            maxLength={1000}
            value={important}
            placeholder="再小也算"
            onChange={(e) => setImportant(e.target.value)}
          />
        </label>
        <label className="os-field">
          <span>今天值得记住的事情</span>
          <textarea
            rows={2}
            maxLength={1000}
            value={memory}
            placeholder="一句话、一个画面都可以"
            onChange={(e) => setMemory(e.target.value)}
          />
        </label>
        <label className="os-field">
          <span>明日计划</span>
          <textarea
            rows={2}
            maxLength={1000}
            value={tomorrow}
            placeholder="明天醒来先做什么"
            onChange={(e) => setTomorrow(e.target.value)}
          />
        </label>
        <div className="os-actions">
          <button type="button" className="btn btn-primary" onClick={save}>
            保存每日回顾
          </button>
          {!isToday ? (
            <button type="button" className="btn" onClick={skip}>
              跳过这一天
            </button>
          ) : (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setMood('');
                setSummary('');
                setImportant('');
                setMemory('');
                setTomorrow('');
                setSaved(false);
              }}
            >
              清空 / 今天先不写
            </button>
          )}
          {saved && (
            <span className="os-pill ok" role="status">
              已保存
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

function datesBack(endKey: string, n: number): string[] {
  const end = parseKey(endKey);
  return Array.from({ length: n }, (_, i) => keyOf(addDays(end, -(n - 1 - i))));
}

interface Metric {
  id: string;
  label: string;
  unit: string;
  value: string;
  delta: string;
  hint: string;
}

function avgField(
  logs: Record<string, LifeLog>,
  days: string[],
  field: keyof LifeLog,
): { avg: number; n: number } {
  let sum = 0;
  let n = 0;
  for (const day of days) {
    const v = logs[day]?.[field];
    if (typeof v === 'number') {
      sum += v;
      n += 1;
    }
  }
  return { avg: n ? sum / n : 0, n };
}

function sumField(logs: Record<string, LifeLog>, days: string[], field: keyof LifeLog): number {
  let sum = 0;
  for (const day of days) {
    const v = logs[day]?.[field];
    if (typeof v === 'number') sum += v;
  }
  return sum;
}

function spendSum(logs: Record<string, LifeLog>, days: string[]): number {
  let sum = 0;
  for (const day of days) {
    for (const s of logs[day]?.spend ?? []) sum += s.amount;
  }
  return sum;
}

function fmtNum(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return '—';
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

function deltaText(now: number, prev: number, unit: string, lowerIsBetter = false): string {
  const diff = now - prev;
  if (Math.abs(diff) < 0.05) return '和上段差不多';
  const arrow = diff > 0 ? '↑' : '↓';
  const better = lowerIsBetter ? diff < 0 : diff > 0;
  return `${arrow} ${fmtNum(Math.abs(diff))}${unit} · ${better ? '在变好' : '值得留意'}`;
}

function TrendPanel() {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const [range, setRange] = useState<'month' | 'year'>('month');
  const [reviewTab, setReviewTab] = useState<'month' | 'year'>('month');

  const days = range === 'month' ? 30 : 365;
  const allDays = useMemo(() => datesBack(today, days), [today, days]);
  const recent = allDays.slice(-7);
  const previous = allDays.slice(-14, -7);

  const metrics: Metric[] = useMemo(() => {
    const list: Metric[] = [];
    const moodAll = avgField(os.logs, allDays, 'mood');
    const moodNow = avgField(os.logs, recent, 'mood');
    const moodPrev = avgField(os.logs, previous, 'mood');
    if (moodAll.n > 0) {
      list.push({
        id: 'mood',
        label: '心情',
        unit: '/5',
        value: fmtNum(moodAll.avg),
        delta:
          moodNow.n && moodPrev.n ? deltaText(moodNow.avg, moodPrev.avg, '') : '记录还不够两周',
        hint: `${moodAll.n} 天有记录`,
      });
    }
    const energyAll = avgField(os.logs, allDays, 'energy');
    if (energyAll.n > 0)
      list.push({
        id: 'energy',
        label: '精力',
        unit: '/5',
        value: fmtNum(energyAll.avg),
        delta: '只做自我观察',
        hint: `${energyAll.n} 天有记录`,
      });
    const sleepAll = avgField(os.logs, allDays, 'sleepHours');
    const sleepNow = avgField(os.logs, recent, 'sleepHours');
    const sleepPrev = avgField(os.logs, previous, 'sleepHours');
    if (sleepAll.n > 0) {
      list.push({
        id: 'sleep',
        label: '睡眠',
        unit: '小时',
        value: fmtNum(sleepAll.avg),
        delta:
          sleepNow.n && sleepPrev.n
            ? deltaText(sleepNow.avg, sleepPrev.avg, ' 小时')
            : '记录还不够两周',
        hint: `${sleepAll.n} 天有记录`,
      });
    }
    const exAll = sumField(os.logs, allDays, 'exerciseMin');
    const exNow = sumField(os.logs, recent, 'exerciseMin');
    const exPrev = sumField(os.logs, previous, 'exerciseMin');
    if (exAll > 0)
      list.push({
        id: 'exercise',
        label: '运动',
        unit: '分钟',
        value: String(Math.round(exAll)),
        delta: deltaText(exNow, exPrev, ' 分钟'),
        hint: '合计',
      });
    const focusAll = sumField(os.logs, allDays, 'studyMin');
    if (focusAll > 0)
      list.push({
        id: 'study',
        label: '学习',
        unit: '分钟',
        value: String(Math.round(focusAll)),
        delta: '只做自我观察',
        hint: '合计',
      });
    const spendAll = spendSum(os.logs, allDays);
    if (spendAll > 0) {
      const spendNow = spendSum(os.logs, recent);
      const spendPrev = spendSum(os.logs, previous);
      list.push({
        id: 'spend',
        label: '记录到的消费',
        unit: '元',
        value: `¥${fmtNum(spendAll, 0)}`,
        delta:
          spendNow || spendPrev ? deltaText(spendNow, spendPrev, ' 元', true) : '记录还不够两周',
        hint: '只包含记下的几笔',
      });
    }
    const focusAllMin = os.focusSessions
      .filter((s) => parseKey(keyOf(new Date(s.endedAt))) >= parseKey(allDays[0]))
      .reduce((s, x) => s + x.minutes, 0);
    if (focusAllMin > 0)
      list.push({
        id: 'focus',
        label: '专注',
        unit: '分钟',
        value: String(focusAllMin),
        delta: '来自专注计时',
        hint: '合计',
      });
    return list;
    // os.focusSessions 参与计算；os.logs 变化时重算。
  }, [os.logs, os.focusSessions, allDays, recent, previous]);

  const habitsOnDays = os.habits.length
    ? Math.round(
        pct(
          os.habits.reduce((sum, h) => sum + allDays.filter((d) => habitDone(h, d)).length, 0),
          os.habits.length * allDays.length,
        ),
      )
    : 0;
  const doneTasks = os.tasks.filter((t) =>
    isRepeatingTask(t) ? Object.keys(t.completionLog ?? {}).length > 0 : t.status === 'done',
  ).length;
  const activeGoals = os.goals.filter((g) => g.status === 'active').length;

  const hasAnyData =
    metrics.length > 0 || os.habits.length > 0 || os.tasks.length > 0 || os.goals.length > 0;

  const periodKey = reviewTab === 'month' ? today.slice(0, 7) : today.slice(0, 4);
  const entry = os.reviews[`${reviewTab}:${periodKey}`];
  const [a, setA] = useState(entry?.answers[0] ?? '');
  const [b, setB] = useState(entry?.answers[1] ?? '');
  const [c, setC] = useState(entry?.answers[2] ?? '');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const e = os.reviews[`${reviewTab}:${periodKey}`];
    setA(e?.answers[0] ?? '');
    setB(e?.answers[1] ?? '');
    setC(e?.answers[2] ?? '');
    setSaved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewTab, periodKey]);

  return (
    <div className="insight">
      <div className="os-card-head insight-head">
        <div>
          <p className="os-kicker">趋势与变化</p>
          <h3>{range === 'month' ? '最近 30 天' : '最近一年'}</h3>
        </div>
        <Segmented
          items={[
            { id: 'month', label: '30 天' },
            { id: 'year', label: '一年' },
          ]}
          value={range}
          onChange={setRange}
          label="统计范围"
        />
      </div>

      {!hasAnyData ? (
        <EmptyState
          title="还没有足够的数据"
          hint="开启模块并记几天后，这里会显示你自己的变化；不会编造结论。"
        />
      ) : (
        <>
          <div className="os-grid-2 insight-metrics">
            {metrics.map((m) => (
              <div key={m.id} className="os-stat">
                <span>{m.label}</span>
                <b>
                  {m.value}
                  <small> {m.unit}</small>
                </b>
                <em>{m.delta}</em>
                <p className="hint">{m.hint}</p>
              </div>
            ))}
            {os.habits.length > 0 && (
              <div className="os-stat">
                <span>习惯达成率</span>
                <b>
                  {habitsOnDays}
                  <small>%</small>
                </b>
                <em>{os.habits.length} 个习惯</em>
                <p className="hint">按天计算；周频看当天是否完成本周目标</p>
              </div>
            )}
            <div className="os-stat">
              <span>任务完成</span>
              <b>
                {doneTasks}
                <small> / {os.tasks.length}</small>
              </b>
              <em>{activeGoals} 个进行中目标</em>
              <p className="hint">不会把已删除的任务算进来</p>
            </div>
          </div>
          <p className="hint insight-disclaimer">
            以上只根据你本机记下的数据汇总；记录少的日子不参与平均值，数据仍是自我观察，不是医疗或心理诊断。
          </p>
        </>
      )}

      <section className="card insight-form">
        <div className="os-card-head">
          <div>
            <p className="os-kicker">阶段回顾</p>
            <h3>{reviewTab === 'month' ? `${periodKey} 月回顾` : `${periodKey} 年度回顾`}</h3>
          </div>
        </div>
        <Segmented
          items={[
            { id: 'month', label: '月度' },
            { id: 'year', label: '年度' },
          ]}
          value={reviewTab}
          onChange={setReviewTab}
          label="回顾周期"
        />
        <label className="os-field">
          <span>这个阶段做成了什么</span>
          <textarea rows={2} maxLength={500} value={a} onChange={(e) => setA(e.target.value)} />
        </label>
        <label className="os-field">
          <span>最占精力的事是什么？下阶段是留还是减</span>
          <textarea rows={2} maxLength={500} value={b} onChange={(e) => setB(e.target.value)} />
        </label>
        <label className="os-field">
          <span>下个阶段只保留哪几件重要的事</span>
          <textarea rows={2} maxLength={500} value={c} onChange={(e) => setC(e.target.value)} />
        </label>
        <div className="os-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const answers: [string, string, string] = [a.trim(), b.trim(), c.trim()];
              update((prev) => saveReview(prev, reviewTab, periodKey, answers));
              setSaved(true);
            }}
          >
            保存{reviewTab === 'month' ? '月回顾' : '年回顾'}
          </button>
          {saved && (
            <span className="os-pill ok" role="status">
              已保存
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

export default function InsightPanel({ store, mode }: { store: LifeStore; mode: 'day' | 'trend' }) {
  return mode === 'day' ? <DayReviewPanel store={store} /> : <TrendPanel />;
}

// 今天页驾驶舱：按用户排序和开关显示今日重点、时间线、目标、习惯、生活状态与收尾。
// 原有时间块牌堆仍保留在下方，两种查看方式不冲突。

import { useEffect, useMemo, useState } from 'react';
import {
  WIDGET_LABELS,
  focusMinutesOn,
  goalProgress,
  habitCountInWeek,
  habitDone,
  isRepeatingTask,
  isTaskDoneOn,
  moveWidget,
  resetWidgets,
  saveReview,
  setWidgetVisible,
  startFocus,
  stopFocus,
  taskOccursOn,
  toggleHabitDay,
  toggleOsTask,
  updateLog,
  type LifeLog,
} from '../../core/lifeos';
import type { LifeStore } from '../../core/store';
import { summarizeRecentChanges } from '../../core/lifeChange';
import { parseKey } from '../../core/time';
import { useLifeOs } from '../../core/useLifeOs';
import { useTodayKey } from '../../core/useToday';
import { isSettled } from '../today/deck';
import { planFor, statusOf } from '../../core/plan';
import type { PlanItem, TaskStatus } from '../../core/types';
import { BottomSheet, EmptyState, ProgressBar } from '../../ui/kit';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import './cockpit.css';

interface Props {
  store: LifeStore;
  onGoTab?: (tab: 'plan' | 'diet' | 'review' | 'more') => void;
}

const MOOD_WORDS = ['', '很低', '偏低', '一般', '不错', '很好'];
const STATUS_WORDS: Record<TaskStatus, string> = {
  done: '完成',
  min: '最低',
  skip: '跳过',
  auto: '待确认',
};

function openCapture(): void {
  window.dispatchEvent(new CustomEvent('lc-open-capture'));
}

function FocusTimer() {
  const { os, update } = useLifeOs();
  const [now, setNow] = useState(Date.now());
  const focus = os.focus;

  useEffect(() => {
    if (!focus) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [focus]);

  useEffect(() => {
    if (!focus) return;
    if (Date.now() - focus.startAt >= focus.plannedMin * 60_000) {
      update((prev) => stopFocus(prev, true));
    }
  }, [focus, now, update]);

  if (!focus) return null;
  const elapsedMin = Math.max(0, Math.floor((now - focus.startAt) / 60_000));
  const remain = Math.max(0, focus.plannedMin - elapsedMin);
  return (
    <div className="cockpit-focus-live" role="status" aria-live="polite">
      <div>
        <p className="os-kicker">正在专注</p>
        <strong>{focus.title}</strong>
        <span className="hint">
          已过 {elapsedMin} 分钟 · 计划 {focus.plannedMin} 分钟 · 还剩 {remain} 分钟
        </span>
      </div>
      <div className="os-row">
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => {
            update((prev) => stopFocus(prev, true));
          }}
        >
          完成
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            update((prev) => stopFocus(prev, false));
          }}
        >
          提前结束
        </button>
      </div>
    </div>
  );
}

function FocusWidget({ store }: { store: LifeStore }) {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const { state } = store;
  const [justDone, setJustDone] = useState<string | null>(null);
  const { items: notices, say: setNotice } = useFlash(3000);

  const focusTasks = useMemo(() => {
    const list = os.tasks
      .filter((t) => {
        if (isRepeatingTask(t)) return taskOccursOn(t, today) && !isTaskDoneOn(t, today);
        return (
          t.status !== 'done' &&
          (t.dueDate === today ||
            t.scheduledDate === today ||
            t.priority === 'high' ||
            t.status === 'inbox')
        );
      })
      .sort((a, b) => {
        const rank = (t: typeof a): number =>
          !isRepeatingTask(t) && t.dueDate && t.dueDate < today
            ? 0
            : isRepeatingTask(t) || t.scheduledDate === today || t.dueDate === today
              ? 1
              : t.priority === 'high'
                ? 2
                : 3;
        return rank(a) - rank(b) || b.createdAt - a.createdAt;
      })
      .slice(0, 4);
    return list;
  }, [os.tasks, today]);

  const planPending = useMemo(
    () => planFor(state, parseKey(today)).filter((it) => !isSettled(statusOf(state, today, it.id))),
    [state, today],
  );

  const firstTitle = focusTasks[0]?.title ?? planPending[0]?.t ?? '专注 25 分钟';
  const todayFocus = focusMinutesOn(os, today);

  return (
    <section className="card cockpit-card" aria-label="今日重点">
      <div className="cockpit-card-head">
        <div>
          <p className="os-kicker">今日重点</p>
          <h3>今天最该推进的事</h3>
        </div>
        <button type="button" className="btn btn-sm" onClick={openCapture}>
          + 加一件
        </button>
      </div>

      <FocusTimer />

      {!os.focus && os.modules.focus && (
        <div className="cockpit-focus-row">
          <span className="hint">专注计时：从「{firstTitle.slice(0, 16)}」开始</span>
          <div className="os-row">
            {[25, 50].map((min) => (
              <button
                key={min}
                type="button"
                className="btn btn-sm"
                onClick={() => update((prev) => startFocus(prev, firstTitle, min))}
              >
                {min} 分钟
              </button>
            ))}
          </div>
          {todayFocus > 0 && <span className="os-pill ok">今天已专注 {todayFocus} 分钟</span>}
        </div>
      )}

      {focusTasks.length === 0 ? (
        <EmptyState
          title="收件箱是空的"
          hint="把脑子里惦记的事先写下来，再决定今天做哪件。"
          action={
            <button type="button" className="btn btn-sm btn-primary" onClick={openCapture}>
              快速记一件事
            </button>
          }
        />
      ) : (
        <ul className="cockpit-list">
          {focusTasks.map((t) => {
            const repeating = isRepeatingTask(t);
            const done = repeating ? isTaskDoneOn(t, today) : t.status === 'done';
            const overdue = !repeating && t.dueDate && t.dueDate < today;
            const dueToday = repeating || t.dueDate === today || t.scheduledDate === today;
            return (
              <li key={t.id} className={`os-item${done ? ' done' : ''}`}>
                <button
                  type="button"
                  className="os-check"
                  aria-label={`${done ? '撤销完成' : '完成'}${repeating ? ` ${today}` : ''}：${t.title}`}
                  aria-pressed={done}
                  onClick={() => {
                    update((prev) => toggleOsTask(prev, t.id, repeating ? today : undefined));
                    if (!done) {
                      setJustDone(t.id);
                      setNotice(`完成了：${t.title.slice(0, 18)}`, {
                        label: '撤销',
                        run: () =>
                          update((prev) => toggleOsTask(prev, t.id, repeating ? today : undefined)),
                      });
                    } else setJustDone(null);
                  }}
                >
                  ✓
                </button>
                <div className="os-item-main">
                  <p className="os-item-title">{t.title}</p>
                  <p className="os-item-meta">
                    {overdue
                      ? `已过期 · ${t.dueDate}`
                      : dueToday
                        ? '今天'
                        : t.status === 'inbox'
                          ? '收件箱'
                          : '待安排'}
                    {t.start ? ` · ${t.start}` : ''}
                    {t.priority === 'high' ? ' · 重要' : ''}
                  </p>
                </div>
                {overdue && <span className="os-pill danger">过期</span>}
              </li>
            );
          })}
        </ul>
      )}
      {justDone && (
        <p className="cockpit-note" role="status">
          已放进「已完成」；想改主意可以在提示里撤销。
        </p>
      )}
      <Toast items={notices} />
    </section>
  );
}

function TimelineWidget({ store }: { store: LifeStore }) {
  const { state } = store;
  const { os } = useLifeOs();
  const today = useTodayKey();
  const date = parseKey(today);
  const items = useMemo(() => planFor(state, date), [state, today]);
  const events = os.events
    .filter((e) => e.date === today)
    .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));

  const rows = items.map((item: PlanItem) => {
    const status: TaskStatus | undefined = statusOf(state, today, item.id);
    return {
      key: `p-${item.id}`,
      time: `${item.s}–${item.e}`,
      title: item.t,
      status,
      statusText: status ? STATUS_WORDS[status] : '未开始',
      isEvent: false,
    };
  });
  for (const e of events) {
    rows.push({
      key: `e-${e.id}`,
      time: e.allDay ? '全天' : `${e.start ?? ''}${e.end ? `–${e.end}` : ''}` || '今天',
      title: e.title,
      status: undefined,
      statusText: '日程',
      isEvent: true,
    });
  }
  rows.sort((a, b) => a.time.localeCompare(b.time));

  return (
    <section className="card cockpit-card" aria-label="今日时间线">
      <div className="cockpit-card-head">
        <div>
          <p className="os-kicker">今日时间线</p>
          <h3>几点做什么，一眼看完</h3>
        </div>
        <span className="hint">{rows.length} 项</span>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="今天还没有时间块" hint="去「计划」排一张表，或在日历里加一项安排。" />
      ) : (
        <ol className="cockpit-timeline">
          {rows.slice(0, 8).map((row) => (
            <li key={row.key} className={row.isEvent ? 'is-event' : ''}>
              <span className="cockpit-time">{row.time}</span>
              <span className="cockpit-dot" aria-hidden="true" />
              <span className="cockpit-tl-main">
                <b>{row.title}</b>
                <span className="os-pill">{row.statusText}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      {rows.length > 8 && (
        <p className="cockpit-note">还有 {rows.length - 8} 项，在「计划」和「日历」里看全部。</p>
      )}
    </section>
  );
}

function GoalsWidget({ onGoPlan }: { onGoPlan?: () => void }) {
  const { os } = useLifeOs();
  const active = os.goals.filter((g) => g.status === 'active').slice(0, 3);
  return (
    <section className="card cockpit-card" aria-label="目标进展">
      <div className="cockpit-card-head">
        <div>
          <p className="os-kicker">目标进展</p>
          <h3>长期方向有没有动一点</h3>
        </div>
        <button type="button" className="btn btn-sm" onClick={onGoPlan}>
          管理目标
        </button>
      </div>
      {active.length === 0 ? (
        <EmptyState title="还没有进行中的目标" hint="目标不用大，比如「这个月读完两本书」。" />
      ) : (
        <ul className="cockpit-goals">
          {active.map((g) => {
            const p = goalProgress(os, g);
            const next = g.milestones.find((m) => !m.done);
            return (
              <li key={g.id}>
                <div className="cockpit-goal-top">
                  <b>{g.title}</b>
                  <span>{p.total ? `${p.done}/${p.total}` : '未拆步骤'}</span>
                </div>
                <ProgressBar value={p.pct} label={`${g.title} 进度`} />
                <p className="os-item-meta">
                  {g.targetDate ? `目标日 ${g.targetDate}` : '未设截止'}
                  {next ? ` · 下一步：${next.title}` : p.done > 0 ? ' · 已到下一步' : ''}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function HabitsWidget({ onGoPlan }: { onGoPlan?: () => void }) {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const [notice, setNotice] = useState('');
  const habits = os.habits;
  const doneCount = habits.filter((h) => habitDone(h, today)).length;

  return (
    <section className="card cockpit-card" aria-label="今日习惯">
      <div className="cockpit-card-head">
        <div>
          <p className="os-kicker">今日习惯</p>
          <h3>
            {habits.length ? `${doneCount} / ${habits.length} 已做到` : '把想坚持的小事放这里'}
          </h3>
        </div>
        <button type="button" className="btn btn-sm" onClick={onGoPlan}>
          管理习惯
        </button>
      </div>
      {habits.length === 0 ? (
        <EmptyState title="还没有习惯" hint="从一个很小的开始：喝水、走 10 分钟、睡前不刷手机。" />
      ) : (
        <ul className="cockpit-list">
          {habits.map((h) => {
            const done = habitDone(h, today);
            return (
              <li key={h.id} className={`os-item${done ? ' done' : ''}`}>
                <button
                  type="button"
                  className="os-check"
                  aria-label={`${done ? '取消' : '打卡'}：${h.title}`}
                  aria-pressed={done}
                  onClick={() => {
                    update((prev) => toggleHabitDay(prev, h.id, today));
                    setNotice(done ? '已取消今天的打卡' : '记下了');
                  }}
                >
                  ✓
                </button>
                <div className="os-item-main">
                  <p className="os-item-title">{h.title}</p>
                  <p className="os-item-meta">
                    最低线：{h.minimum}
                    {h.freq === 'weekly' ? ` · 本周 ${habitCountInWeek(h, today)}/${h.target}` : ''}
                  </p>
                </div>
                <span className={`os-pill${done ? ' ok' : ''}`}>
                  {done ? '已做到' : h.kind === 'reduce' ? '少做一次算' : '待打卡'}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {notice && (
        <p className="cockpit-note" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}

function LifeWidget({ onGoDiet }: { onGoDiet?: () => void }) {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const log: LifeLog = os.logs[today] ?? {};
  const anyOn =
    os.modules.mood ||
    os.modules.sleep ||
    os.modules.exercise ||
    os.modules.study ||
    os.modules.spend;
  const dietOn = os.modules.diet;
  // 没开任何生活模块时整张卡收起，今天页只留真正会用到的内容。
  if (!anyOn && !dietOn) return null;

  const spendTotal = (log.spend ?? []).reduce((s, x) => s + x.amount, 0);
  const water = log.waterMl ?? 0;
  const change = anyOn ? summarizeRecentChanges(os.logs, os.modules, today) : '';

  return (
    <section className="card cockpit-card" aria-label="生活状态">
      <div className="cockpit-card-head">
        <div>
          <p className="os-kicker">生活状态</p>
          <h3>{anyOn ? '最近生活有什么变化' : '饮食与健康'}</h3>
        </div>
        {dietOn && (
          <button type="button" className="btn btn-sm" onClick={onGoDiet}>
            打开饮食页
          </button>
        )}
      </div>
      {anyOn && (
        <>
          <p className="hint cockpit-change">
            {change || '最近 7 天记录还不多，再记几天就能看到变化。'}
          </p>
          <div className="os-grid-2 cockpit-life-grid">
            {os.modules.mood && (
              <div className="os-stat">
                <b>{log.mood ? MOOD_WORDS[log.mood] : '—'}</b>
                <span>心情{log.energy ? ` · 精力 ${log.energy}/5` : ''}</span>
              </div>
            )}
            {os.modules.sleep && (
              <div className="os-stat">
                <b>{log.sleepHours !== undefined ? `${log.sleepHours} h` : '—'}</b>
                <span>睡眠{log.sleepQuality ? ` · 质量 ${log.sleepQuality}/5` : ''}</span>
              </div>
            )}
            {os.modules.exercise && (
              <div className="os-stat">
                <b>{log.exerciseMin ?? 0} 分钟</b>
                <span>运动{log.exerciseType ? ` · ${log.exerciseType}` : ''}</span>
              </div>
            )}
            {os.modules.study && (
              <div className="os-stat">
                <b>{log.studyMin ?? 0} 分钟</b>
                <span>学习{log.readingPages ? ` · 阅读 ${log.readingPages} 页` : ''}</span>
              </div>
            )}
            {os.modules.spend && (
              <div className="os-stat">
                <b>¥{spendTotal.toFixed(spendTotal % 1 ? 2 : 0)}</b>
                <span>今日记录 {log.spend?.length ?? 0} 笔</span>
              </div>
            )}
          </div>
          <div className="cockpit-water">
            <span className="hint">今天喝水 {water} ml</span>
            <div className="os-row">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  update((prev) =>
                    updateLog(prev, today, { waterMl: Math.min(20000, water + 250) }),
                  )
                }
              >
                +250 ml
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  update((prev) => updateLog(prev, today, { waterMl: Math.max(0, water - 250) }))
                }
              >
                −250 ml
              </button>
            </div>
          </div>
        </>
      )}
      {!anyOn && dietOn && (
        <p className="hint">饮食与健康已开启。今天想记餐食或身体数据，直接进饮食页。</p>
      )}
    </section>
  );
}

function ReviewWidget({ onGoReview }: { onGoReview?: () => void }) {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const entry = os.reviews[`day:${today}`];
  const [open, setOpen] = useState(false);
  const [win, setWin] = useState(entry?.answers[0] ?? '');
  const [block, setBlock] = useState(entry?.answers[1] ?? '');
  const [next, setNext] = useState(entry?.answers[2] ?? '');
  const [saved, setSaved] = useState(false);

  const openSheet = (): void => {
    setWin(entry?.answers[0] ?? '');
    setBlock(entry?.answers[1] ?? '');
    setNext(entry?.answers[2] ?? '');
    setSaved(false);
    setOpen(true);
  };

  return (
    <section className="card cockpit-card" aria-label="今日收尾">
      <div className="cockpit-card-head">
        <div>
          <p className="os-kicker">今日收尾</p>
          <h3>{entry ? '今天已经收过尾' : '花 2 分钟，给今天收个尾'}</h3>
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={openSheet}>
          {entry ? '改一改' : '写今日收尾'}
        </button>
      </div>
      {entry ? (
        <dl className="cockpit-review">
          <div>
            <dt>今天做成了</dt>
            <dd>{entry.answers[0] || '—'}</dd>
          </div>
          <div>
            <dt>卡在哪里</dt>
            <dd>{entry.answers[1] || '—'}</dd>
          </div>
          <div>
            <dt>明天第一件事</dt>
            <dd>{entry.answers[2] || '—'}</dd>
          </div>
        </dl>
      ) : (
        <p className="hint">不写也没关系。写了，明天打开就知道先做什么。</p>
      )}
      <button type="button" className="cockpit-link" onClick={onGoReview}>
        看这周的复盘 →
      </button>
      <BottomSheet open={open} title={`今日收尾 · ${today}`} onClose={() => setOpen(false)}>
        <label className="os-field">
          <span>今天做成了什么（再小也算）</span>
          <textarea rows={2} maxLength={500} value={win} onChange={(e) => setWin(e.target.value)} />
        </label>
        <label className="os-field">
          <span>卡在哪里？下次怎么绕过去</span>
          <textarea
            rows={2}
            maxLength={500}
            value={block}
            onChange={(e) => setBlock(e.target.value)}
          />
        </label>
        <label className="os-field">
          <span>明天醒来第一件事</span>
          <textarea
            rows={2}
            maxLength={500}
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
        <div className="os-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              update((prev) =>
                saveReview(prev, 'day', today, [win.trim(), block.trim(), next.trim()]),
              );
              setSaved(true);
              setOpen(false);
            }}
          >
            保存收尾
          </button>
          <button type="button" className="btn" onClick={() => setOpen(false)}>
            先不写
          </button>
        </div>
      </BottomSheet>
      {saved && (
        <p className="cockpit-note" role="status">
          收尾保存好了。
        </p>
      )}
    </section>
  );
}

export default function Cockpit({ store, onGoTab }: Props) {
  const { os, update } = useLifeOs();
  const [layoutOpen, setLayoutOpen] = useState(false);
  const widgets = os.layout.widgets;

  return (
    <section className="cockpit" aria-label="今日驾驶舱">
      <div className="cockpit-bar">
        <span className="cockpit-bar-title">今日驾驶舱</span>
        <button type="button" className="btn btn-sm" onClick={() => setLayoutOpen(true)}>
          调整首页
        </button>
      </div>

      {widgets
        .filter((w) => w.visible)
        .map((w) => {
          switch (w.id) {
            case 'focus':
              return <FocusWidget key={w.id} store={store} />;
            case 'timeline':
              return <TimelineWidget key={w.id} store={store} />;
            case 'goals':
              return <GoalsWidget key={w.id} onGoPlan={() => onGoTab?.('plan')} />;
            case 'habits':
              return <HabitsWidget key={w.id} onGoPlan={() => onGoTab?.('plan')} />;
            case 'life':
              return <LifeWidget key={w.id} onGoDiet={() => onGoTab?.('diet')} />;
            case 'review':
              return <ReviewWidget key={w.id} onGoReview={() => onGoTab?.('review')} />;
            default:
              return null;
          }
        })}

      <BottomSheet open={layoutOpen} title="调整今天页" onClose={() => setLayoutOpen(false)}>
        <p className="hint">关掉的只是今天页显示，数据不会删。上下箭头调整顺序。</p>
        <ul className="cockpit-layout-list">
          {widgets.map((w, i) => (
            <li key={w.id}>
              <label className="cockpit-layout-check">
                <input
                  type="checkbox"
                  checked={w.visible}
                  onChange={(e) => update((prev) => setWidgetVisible(prev, w.id, e.target.checked))}
                />
                <span>{WIDGET_LABELS[w.id]}</span>
              </label>
              <div className="os-row">
                <button
                  type="button"
                  className="os-icon-btn"
                  aria-label={`上移 ${WIDGET_LABELS[w.id]}`}
                  disabled={i === 0}
                  onClick={() => update((prev) => moveWidget(prev, w.id, -1))}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="os-icon-btn"
                  aria-label={`下移 ${WIDGET_LABELS[w.id]}`}
                  disabled={i === widgets.length - 1}
                  onClick={() => update((prev) => moveWidget(prev, w.id, 1))}
                >
                  ↓
                </button>
              </div>
            </li>
          ))}
        </ul>
        <div className="os-actions">
          <button
            type="button"
            className="btn"
            onClick={() => update((prev) => resetWidgets(prev))}
          >
            恢复默认
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setLayoutOpen(false)}>
            好了
          </button>
        </div>
      </BottomSheet>
    </section>
  );
}

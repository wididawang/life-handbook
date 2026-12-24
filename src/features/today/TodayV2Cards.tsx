// 今日首页 V2 概览：把待办、习惯、账本、每日回顾和历史上的今天汇总到真实数据上。
import { useMemo } from 'react';
import { formatYuan, summarize } from '../../core/finance';
import { historyOnThisDay } from '../../core/history';
import { habitDone, isTaskDoneOn, taskOccursOn } from '../../core/lifeos';
import type { LifeStore } from '../../core/store';
import { useLifeOs } from '../../core/useLifeOs';
import { useTodayKey } from '../../core/useToday';
import './today-v2.css';

export default function TodayV2Cards({
  store,
  onGoTab,
  onGoPlan,
}: {
  store: LifeStore;
  onGoTab?: (tab: 'plan' | 'diet' | 'review' | 'more') => void;
  onGoPlan?: () => void;
}) {
  const { state } = store;
  const { os } = useLifeOs();
  const today = useTodayKey();

  const tasks = useMemo(() => os.tasks.filter((t) => taskOccursOn(t, today)), [os.tasks, today]);
  const tasksDone = tasks.filter((t) => isTaskDoneOn(t, today)).length;
  const habitsDone = os.habits.filter((h) => habitDone(h, today)).length;
  const dayFin = useMemo(
    () => summarize(os.finance.transactions.filter((t) => t.date === today)),
    [os.finance.transactions, today],
  );
  const history = useMemo(() => historyOnThisDay(state, today), [state, today]);
  const review = os.reviews[`day:${today}`];
  const hasReview = Boolean(
    review &&
      (review.mood ||
        review.summary ||
        review.important ||
        review.memory ||
        review.tomorrow ||
        review.answers.some((x) => x.trim())),
  );
  const taskRate = tasks.length ? Math.round((tasksDone / tasks.length) * 100) : 0;

  const openCapture = (): void => {
    window.dispatchEvent(new Event('lc-open-capture'));
  };

  return (
    <>
      <section className="card today-v2" aria-label="今日生活概览">
        <div className="os-card-head">
          <div>
            <p className="os-kicker">今日概览</p>
            <h3>{os.profile?.name ? `${os.profile.name}，今天也慢慢来` : '今天，先看这几件'}</h3>
          </div>
          <div className="os-actions today-v2-quick">
            <button type="button" className="btn btn-sm" onClick={openCapture}>
              快捷记录
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onGoTab?.('review')}>
              {hasReview ? '看每日回顾' : '写每日回顾'}
            </button>
          </div>
        </div>
        <div className="os-grid-2 today-v2-grid">
          <div className="os-stat">
            <b>
              {tasksDone} / {tasks.length}
            </b>
            <span>今日待办完成（{taskRate}%）</span>
          </div>
          <div className="os-stat">
            <b>
              {habitsDone} / {os.habits.length}
            </b>
            <span>今日习惯打卡</span>
          </div>
          <div className="os-stat">
            <b>{formatYuan(dayFin.expenseCents)}</b>
            <span>今日支出</span>
          </div>
          <div className="os-stat">
            <b>{formatYuan(dayFin.incomeCents)}</b>
            <span>今日收入</span>
          </div>
        </div>
        {os.profile?.motto && <p className="today-v2-motto">「{os.profile.motto}」</p>}
        <div className="os-actions today-v2-links">
          {onGoPlan && (
            <button type="button" className="btn btn-sm" onClick={onGoPlan}>
              去安排任务
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={() => onGoTab?.('review')}>
            {hasReview ? '今日回顾已写' : '今日回顾未写'}
          </button>
        </div>
      </section>

      {(history.notes.length > 0 || history.anniversaries.length > 0) && (
        <section className="card history-today" aria-label="历史上的今天">
          <div className="os-card-head">
            <div>
              <p className="os-kicker">历史上的今天</p>
              <h3>往年今天，你留下过这些</h3>
            </div>
          </div>
          {history.anniversaries.length > 0 && (
            <ul className="history-list">
              {history.anniversaries.map(({ anniversary, yearsAgo }) => (
                <li key={anniversary.id}>
                  <span className="history-years">{yearsAgo} 年前</span>
                  <span>纪念日 · {anniversary.title}</span>
                </li>
              ))}
            </ul>
          )}
          {history.notes.length > 0 && (
            <ul className="history-list">
              {history.notes.slice(0, 8).map(({ date, yearsAgo, note }) => (
                <li key={`${date}-${note.id}`}>
                  <span className="history-years">{yearsAgo} 年前</span>
                  <span>
                    {note.mood ? `心情 ${note.mood} · ` : ''}
                    {note.text}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {history.notes.length > 8 && (
            <p className="hint">还有 {history.notes.length - 8} 条往年的记录，去「记录」里按时间翻看。</p>
          )}
        </section>
      )}
    </>
  );
}
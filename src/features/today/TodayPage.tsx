import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadText } from '../../core/download';
import { calc, isLive, isMust, minOf, planFor, statusOf } from '../../core/plan';
import { exportBackup } from '../../core/storage';
import type { LifeStore } from '../../core/store';
import { WEEKDAY_LABELS, addDays, keyOf, parseKey } from '../../core/time';
import type { PlanItem, TaskStatus } from '../../core/types';
import { useTodayKey } from '../../core/useToday';
import { useAutoDone } from '../../core/useAutoDone';
import DatePicker from '../../ui/DatePicker';
import { resolveIndex } from './deck';
import QuoteCard from './QuoteCard';
import TaskCard from './TaskCard';
import WaterRing from './WaterRing';
import './today.css';

interface LeavingCard {
  item: PlanItem;
  status?: TaskStatus;
  index: number;
  direction: 'next' | 'prev';
}

export default function TodayPage({ store }: { store: LifeStore }) {
  const { state, setStatus } = store;
  const today = useTodayKey();
  // 今天到点还没勾的块，自动补成完成（只在这页挂着的时候跑）。
  useAutoDone(store);
  const [dateKey, setDateKey] = useState(today);
  const [peek, setPeek] = useState<number | null>(null);
  const [leaving, setLeaving] = useState<LeavingCard | null>(null);
  const [calOpen, setCalOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const seenToday = useRef(today);

  // 页面开着跨过零点：只要没手动翻到别的日子，就跟着新的一天走，
  // 不然会一直停在昨天的牌堆上，而自动补勾已经按新的一天在写。
  useEffect(() => {
    if (seenToday.current === today) return;
    const following = dateKey === seenToday.current;
    seenToday.current = today;
    if (following) {
      setPeek(null);
      setLeaving(null);
      setDateKey(today);
    }
  }, [today, dateKey]);

  const date = parseKey(dateKey);
  const items = useMemo(() => planFor(state, date), [state, dateKey]);
  const progress = useMemo(() => calc(state, dateKey, date), [state, dateKey]);
  const statuses = useMemo(
    () => items.map((item) => statusOf(state, dateKey, item.id)),
    [items, state, dateKey],
  );

  const index = resolveIndex(statuses, peek);
  const item = index >= 0 ? items[index] : undefined;
  const allDone = items.length > 0 && statuses.every((status) => status !== undefined);
  const mustPct = progress.mustTotal
    ? Math.round((progress.mustDone / progress.mustTotal) * 100)
    : 0;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const flipTo = (next: number) => {
    if (!item || next < 0 || next >= items.length || next === index) return;
    window.clearTimeout(timer.current);
    setLeaving({
      item,
      status: statuses[index],
      index,
      direction: next > index ? 'next' : 'prev',
    });
    setPeek(next);
    timer.current = window.setTimeout(() => setLeaving(null), 560);
  };

  /** 定完这张就往前翻；回看时再点同一个状态不会把打卡清掉。 */
  const handleStatus = (status: TaskStatus) => {
    if (!item) return;
    setStatus(dateKey, item.id, status);
    if (statuses[index] === status) return;

    const next = [...statuses];
    next[index] = status;
    const after = next.findIndex((value, i) => i > index && value === undefined);
    const target = after !== -1 ? after : next.findIndex((value) => value === undefined);
    if (target !== -1) flipTo(target);
    else setPeek(null);
  };

  const goTo = (key: string) => {
    window.clearTimeout(timer.current);
    setLeaving(null);
    setPeek(null);
    setCalOpen(false);
    setDateKey(key);
  };

  const isToday = dateKey === today;
  const dayLabel = `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_LABELS[date.getDay()]}`;
  const mustCount = items.filter((it) => isMust(it)).length;
  const dayWord = isToday ? '今天' : '这天';

  return (
    <>
      <div className="date-nav page-nav">
        <button type="button" aria-label="前一天" onClick={() => goTo(keyOf(addDays(date, -1)))}>
          ‹
        </button>
        <button
          type="button"
          className="date-label date-pick"
          aria-haspopup="dialog"
          aria-expanded={calOpen}
          onClick={() => setCalOpen(true)}
        >
          {isToday ? '今天 · ' : ''}
          {dayLabel}
          <span className="date-pick-mark" aria-hidden="true">
            ▾
          </span>
        </button>
        <button type="button" aria-label="后一天" onClick={() => goTo(keyOf(addDays(date, 1)))}>
          ›
        </button>
        {!isToday && (
          <button type="button" className="today-btn" onClick={() => goTo(today)}>
            回到今天
          </button>
        )}
      </div>

      <DatePicker open={calOpen} value={dateKey} onPick={goTo} onClose={() => setCalOpen(false)} />

      <section className="hero">
        <div className="hero-main">
          <div className="hero-copy">
            <p className="hero-kicker">
              {isToday ? '今天这一圈' : `${date.getMonth() + 1} 月 ${date.getDate()} 日这一圈`}
            </p>
            <h1>
              {progress.mustDone} / {progress.mustTotal}
              <span> 件必做</span>
            </h1>
            <p className="hero-sub">
              {progress.mustTotal && progress.mustDone >= progress.mustTotal
                ? '核心底线全守住了，剩下的时间留给自己。'
                : `核心还差 ${Math.max(progress.mustTotal - progress.mustDone, 0)} 项，按顺序来。`}
            </p>
            <div className="progress-block">
              <div className="progress-label">
                <span>弹性</span>
                <span>
                  {progress.flexDone} / {progress.flexTotal}
                </span>
              </div>
              <div className="progress">
                <div
                  className="progress-fill progress-flex"
                  style={{
                    width: `${
                      progress.flexTotal
                        ? Math.round((progress.flexDone / progress.flexTotal) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
          <WaterRing pct={mustPct} done={progress.mustDone} total={progress.mustTotal} />
        </div>
      </section>

      <QuoteCard />

      {item ? (
        <section className="task-deck" aria-label="时间块卡片">
          <div className="deck-stack" aria-hidden="true">
            <span className="deck-sheet deck-sheet-2" />
            <span className="deck-sheet deck-sheet-1" />
          </div>

          {leaving && (
            <TaskCard
              key={`leave-${leaving.item.id}-${leaving.index}`}
              item={leaving.item}
              status={leaving.status}
              minimum={minOf(state, leaving.item)}
              live={isLive(leaving.item, date)}
              index={leaving.index}
              total={items.length}
              leaving
              direction={leaving.direction}
              canPrev={false}
              canNext={false}
            />
          )}

          <TaskCard
            key={`${item.id}-${index}`}
            item={item}
            status={statuses[index]}
            minimum={minOf(state, item)}
            live={isLive(item, date)}
            index={index}
            total={items.length}
            canPrev={index > 0}
            canNext={index < items.length - 1 && Boolean(statuses[index])}
            onStatus={handleStatus}
            onPrev={() => flipTo(index - 1)}
            onNext={() => flipTo(index + 1)}
          />

          {allDone && (
            <p className="deck-done">
              <span>
                {dayWord} {items.length} 张都定完了。剩下的时间，留给生活。
              </span>
            </p>
          )}
        </section>
      ) : null}

      <footer className="foot">
        <span>
          {mustCount} 条必做 · 共 {items.length} 个时间块
        </span>
        <span className="foot-safety">
          数据只存在这个浏览器里
          <button
            type="button"
            className="foot-backup"
            onClick={() =>
              downloadText(`生活手帐备份-${today}.json`, exportBackup(state), 'application/json')
            }
          >
            导出备份
          </button>
        </span>
      </footer>
    </>
  );
}
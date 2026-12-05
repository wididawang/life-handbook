import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlanItem, TaskStatus } from '../data/types';
import { calc, isLive, isMust, minOf, planFor, statusOf } from '../lib/plan';
import { resolveIndex } from '../lib/deck';
import { downloadText } from '../lib/download';
import { exportBackup } from '../lib/storage';
import { WEEKDAY_LABELS, addDays, keyOf, parseKey, todayKey } from '../lib/time';
import type { LifeStore } from '../lib/useLifeState';
import QuoteCard from '../components/QuoteCard';
import DatePicker from '../components/DatePicker';
import TaskCard from '../components/TaskCard';
import WaterRing from '../components/WaterRing';

interface LeavingCard {
  item: PlanItem;
  status?: TaskStatus;
  index: number;
  direction: 'next' | 'prev';
}

export default function TodayPage({ store }: { store: LifeStore }) {
  const { state, setStatus } = store;
  const [dateKey, setDateKey] = useState(todayKey);
  const [peek, setPeek] = useState<number | null>(null);
  const [leaving, setLeaving] = useState<LeavingCard | null>(null);
  const [calOpen, setCalOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const date = parseKey(dateKey);
  const items = useMemo(() => planFor(state, parseKey(dateKey)), [state, dateKey]);
  const progress = useMemo(() => calc(state, dateKey, parseKey(dateKey)), [state, dateKey]);
  const statuses = useMemo(
    () => items.map((item) => statusOf(state, dateKey, item.id)),
    [items, state, dateKey],
  );

  const index = resolveIndex(statuses, peek);
  const item = index >= 0 ? items[index] : undefined;
  const allDone = statuses.every((status) => status !== undefined);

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

  const handleStatus = (status: TaskStatus) => {
    if (!item) return;
    setStatus(dateKey, item.id, status);

    const next = [...statuses];
    next[index] = status;
    const after = next.findIndex((value, i) => i > index && value === undefined);
    const target = after !== -1 ? after : next.findIndex((value) => value === undefined);

    if (target !== -1 && target !== index) {
      flipTo(target);
    } else {
      setPeek(null);
    }
  };

  const isToday = dateKey === todayKey();
  const dayLabel = `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_LABELS[date.getDay()]}`;
  const mustPct = progress.mustTotal
    ? Math.round((progress.mustDone / progress.mustTotal) * 100)
    : 0;

  const goTo = (key: string) => {
    window.clearTimeout(timer.current);
    setLeaving(null);
    setPeek(null);
    setCalOpen(false);
    setDateKey(key);
  };

  const goDay = (offset: number) => goTo(keyOf(addDays(date, offset)));

  const backup = () => {
    downloadText(`生活手帐备份-${todayKey()}.json`, exportBackup(state), 'application/json');
  };

  return (
    <>
      <div className="date-nav page-nav">
        <button type="button" aria-label="前一天" onClick={() => goDay(-1)}>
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
        <button type="button" aria-label="后一天" onClick={() => goDay(1)}>
          ›
        </button>
        {!isToday && (
          <button type="button" className="today-btn" onClick={() => goTo(todayKey())}>
            回到今天
          </button>
        )}
      </div>

      <DatePicker
        open={calOpen}
        value={dateKey}
        onPick={goTo}
        onClose={() => setCalOpen(false)}
      />

      <section className="hero">
        <div className="hero-main">
          <div className="hero-copy">
            <p className="hero-kicker">今天这一圈</p>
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
                    width: `${progress.flexTotal ? Math.round((progress.flexDone / progress.flexTotal) * 100) : 0}%`,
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
              今天 {items.length} 张都定完了。剩下的时间，留给生活。
            </p>
          )}
        </section>
      ) : null}

      <footer className="foot">
        <span>
          {items.filter((it) => isMust(it)).length} 条必做 · 共 {items.length} 个时间块
        </span>
        <span className="foot-safety">
          数据只存在这个浏览器里
          <button type="button" className="foot-backup" onClick={backup}>
            导出备份
          </button>
        </span>
      </footer>
    </>
  );
}

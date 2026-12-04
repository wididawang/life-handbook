import { useMemo, useState } from 'react';
import { KIND } from '../data/builtin';
import type { PlanItem, TaskStatus } from '../data/types';
import { calc, isLive, isMust, minOf, planFor, statusOf } from '../lib/plan';
import { WEEKDAY_LABELS, addDays, keyOf, parseKey, todayKey } from '../lib/time';
import type { LifeStore } from '../lib/useLifeState';
import QuoteCard from '../components/QuoteCard';
import WaterRing from '../components/WaterRing';

const STATUS_BUTTONS: { value: TaskStatus; label: string; mark: string }[] = [
  { value: 'done', label: '完成', mark: '✓' },
  { value: 'min', label: '只做最低', mark: '◐' },
  { value: 'skip', label: '跳过', mark: '✕' },
];

function ProgressBar({ done, total, tone }: { done: number; total: number; tone: 'must' | 'flex' }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="progress">
      <div className={`progress-fill progress-${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function ItemRow({
  item,
  live,
  status,
  minimum,
  onStatus,
}: {
  item: PlanItem;
  live: boolean;
  status?: TaskStatus;
  minimum: string;
  onStatus: (status: TaskStatus) => void;
}) {
  return (
    <li className={`item${live ? '' : ' item-off'}`}>
      <div className="item-time">
        <span>{item.s}</span>
        {item.e !== item.s && <span>{item.e}</span>}
      </div>
      <div className="item-body">
        <div className="item-title">
          <span>{item.t}</span>
          <span className={`tag tag-${item.k}`}>{KIND[item.k]}</span>
          {item.cu && <span className="tag tag-custom">自定义</span>}
        </div>
        <div className="item-meta">
          {item.m}
          {live ? '' : ' · 今天不排'}
          {' · '}最低：{minimum}
        </div>
      </div>
      <div className="item-status">
        {STATUS_BUTTONS.map((btn) => (
          <button
            key={btn.value}
            type="button"
            title={btn.label}
            aria-label={btn.label}
            aria-pressed={status === btn.value}
            className={`status-btn${status === btn.value ? ` is-${btn.value}` : ''}`}
            onClick={() => onStatus(btn.value)}
          >
            {btn.mark}
          </button>
        ))}
      </div>
    </li>
  );
}

export default function TodayPage({ store }: { store: LifeStore }) {
  const { state, setStatus } = store;
  const [dateKey, setDateKey] = useState(todayKey);

  const date = parseKey(dateKey);
  const items = useMemo(() => planFor(state, parseKey(dateKey)), [state, dateKey]);
  const progress = useMemo(() => calc(state, dateKey, parseKey(dateKey)), [state, dateKey]);

  const isToday = dateKey === todayKey();
  const dayLabel = `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_LABELS[date.getDay()]}`;
  const mustPct = progress.mustTotal
    ? Math.round((progress.mustDone / progress.mustTotal) * 100)
    : 0;

  const move = (offset: number) => setDateKey(keyOf(addDays(date, offset)));

  return (
    <>
      <div className="date-nav page-nav">
        <button type="button" aria-label="前一天" onClick={() => move(-1)}>
          ‹
        </button>
        <span className="date-label">
          {isToday ? '今天 · ' : ''}
          {dayLabel}
        </span>
        <button type="button" aria-label="后一天" onClick={() => move(1)}>
          ›
        </button>
        {!isToday && (
          <button type="button" className="today-btn" onClick={() => setDateKey(todayKey())}>
            回到今天
          </button>
        )}
      </div>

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
              <ProgressBar done={progress.flexDone} total={progress.flexTotal} tone="flex" />
            </div>
          </div>
          <WaterRing pct={mustPct} done={progress.mustDone} total={progress.mustTotal} />
        </div>
      </section>

      <QuoteCard />

      <ul className="list">
        {items.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            live={isLive(item, date)}
            status={statusOf(state, dateKey, item.id)}
            minimum={minOf(state, item)}
            onStatus={(status) => setStatus(dateKey, item.id, status)}
          />
        ))}
      </ul>

      <footer className="foot">
        <span>
          {items.filter((it) => isMust(it)).length} 条必做 · 共 {items.length} 个时间块
        </span>
        <span>数据只存在这个浏览器里，记得备份。</span>
      </footer>
    </>
  );
}

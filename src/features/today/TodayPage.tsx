import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadText } from '../../core/download';
import { markMany, undoBulkMark } from '../../core/mutations';
import { calc, isLive, isMust, minOf, planFor, statusOf } from '../../core/plan';
import { exportBackup, markBackupDone } from '../../core/storage';
import type { LifeStore } from '../../core/store';
import { addDays, keyOf, nowMinutes, parseKey, pct, toMin, WEEKDAY_LABELS } from '../../core/time';
import type { PlanItem, TaskStatus } from '../../core/types';
import { useLifeOs } from '../../core/useLifeOs';
import { useTodayKey } from '../../core/useToday';
import DatePicker from '../../ui/DatePicker';
import { CatBowl, CatFace, PawPrint } from '../../ui/cats';
import { meow } from '../../core/meow';
import { dispatchCatEvent } from '../cat/catEvents';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import { anniInfo } from '../more/anni';
import { buildStreak } from '../review/review';
import { buildDayCsv } from './dayCsv';
import Cockpit from './Cockpit';
import CatCrew from './CatCrew';
import { isPending, isSettled, resolveIndex } from './deck';
import TaskCard from './TaskCard';
import './today.css';

interface LeavingCard {
  item: PlanItem;
  status?: TaskStatus;
  index: number;
  direction: 'next' | 'prev';
}

export default function TodayPage({
  store,
  onGoPlan,
  onGoTab,
  onSwipePage,
}: {
  store: LifeStore;
  onGoPlan: () => void;
  onGoTab?: (tab: 'plan' | 'diet' | 'review' | 'more') => void;
  /** 牌堆翻到头后继续横滑，交给外壳切页。 */
  onSwipePage?: (dir: 'next' | 'prev') => void;
}) {
  const { state, setStatus, update } = store;
  const { os } = useLifeOs();
  const today = useTodayKey();
  const [dateKey, setDateKey] = useState(today);
  const [deckOpen, setDeckOpen] = useState(false);
  const [lowPower, setLowPower] = useState(() => {
    try {
      return window.localStorage.getItem('lc_lowpower_day') === today;
    } catch {
      return false;
    }
  });
  const [peek, setPeek] = useState<number | null>(null);
  const [leaving, setLeaving] = useState<LeavingCard | null>(null);
  const [calOpen, setCalOpen] = useState(false);
  const [nowMin, setNowMin] = useState(() => nowMinutes());
  const timer = useRef<number | undefined>(undefined);
  const seenToday = useRef(today);
  const { items: notices, say: setNotice } = useFlash(5000);

  // 每分钟对一次时钟，卡片跟着走。
  useEffect(() => {
    const clock = window.setInterval(() => setNowMin(nowMinutes()), 60_000);
    return () => window.clearInterval(clock);
  }, []);

  // 跨过零点就换到新的一天。
  useEffect(() => {
    if (seenToday.current === today) return;
    const following = dateKey === seenToday.current;
    seenToday.current = today;
    if (following) {
      setPeek(null);
      setLeaving(null);
      setDeckOpen(false);
      setLowPower(false);
      setDateKey(today);
    }
  }, [today, dateKey]);

  const date = parseKey(dateKey);
  const items = useMemo(() => planFor(state, date), [state, dateKey]);
  const progress = useMemo(() => calc(state, dateKey, date), [state, dateKey]);
  const streak = useMemo(() => buildStreak(state, date), [state, dateKey]);
  const statuses = useMemo(
    () => items.map((item) => statusOf(state, dateKey, item.id)),
    [items, state, dateKey],
  );

  // 默认落在「现在」附近。
  const index = useMemo(() => {
    const fallback = resolveIndex(statuses, peek);
    if (peek !== null || dateKey !== today) return fallback;
    const pending = statuses
      .map((status, i) => (isPending(status) ? i : -1))
      .filter((i) => i >= 0);
    if (!pending.length) return fallback;
    const at = pending.find((i) => toMin(items[i].e || items[i].s) >= nowMin);
    return at ?? pending[pending.length - 1];
  }, [statuses, peek, dateKey, today, items, nowMin]);

  const item = index >= 0 ? items[index] : undefined;
  const autoIds = useMemo(
    () => items.filter((_, i) => statuses[i] === 'auto').map((it) => it.id),
    [items, statuses],
  );
  const allDone = items.length > 0 && statuses.every((status) => isSettled(status));
  const mustPct = pct(progress.mustDone, progress.mustTotal);
  const flexPct = pct(progress.flexDone, progress.flexTotal);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  /** 进入页面那一刻是不是已经全做完：用来区分「刚做完」和「本来就做完了」。 */
  const wasAllDone = useRef(allDone);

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
    // 完成交给左下角猫咪反馈；只做最低轻声应一下。
    if (status === 'done') dispatchCatEvent('task-done');
    else if (status === 'min') meow('soft');
    if (statuses[index] === status) return;

    const next = [...statuses];
    next[index] = status;
    const after = next.findIndex((value, i) => i > index && isPending(value));
    const target = after !== -1 ? after : next.findIndex(isPending);
    if (target !== -1) flipTo(target);
    else setPeek(null);
  };

  /** 自动卡批量出口：两种都是用户自己声明，不替人补勾。 */
  const bulkAuto = (status: 'done' | 'skip') => {
    const ids = [...autoIds];
    if (!ids.length) return;
    update((prev) => markMany(prev, dateKey, ids, status));
    setPeek(null);
    if (status === 'done') dispatchCatEvent('task-done');
    setNotice(
      status === 'done'
        ? `${ids.length} 块已确认完成`
        : `${ids.length} 块已改为跳过`,
      {
        label: '撤销',
        // 只回退这批里没再改过的块。
        run: () => update((prev) => undoBulkMark(prev, dateKey, ids, status)),
      },
    );
  };

  const goTo = (key: string) => {
    window.clearTimeout(timer.current);
    setLeaving(null);
    setPeek(null);
    setCalOpen(false);
    setDateKey(key);
  };

  const isToday = dateKey === today;

  // 刚把所有块定完：让猫咪收个工（进入页面时已经完成的不算）。
  useEffect(() => {
    if (isToday && allDone && !wasAllDone.current) dispatchCatEvent('all-done');
    wasAllDone.current = isToday && allDone;
  }, [isToday, allDone]);

  // 今天确实什么都没排：歪头待着，不催。
  useEffect(() => {
    if (isToday && items.length === 0) dispatchCatEvent('empty');
  }, [isToday, items.length]);
  const dayLabel = `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_LABELS[date.getDay()]}`;
  const mustCount = items.filter((it) => isMust(it)).length;
  const dayWord = isToday ? '今天' : '这天';

  const inboxCount = os.tasks.filter((t) => t.status === 'inbox').length;
  const nextItem = items.find((_, i) => isPending(statuses[i]));
  const pendingCount = statuses.filter((status) => isPending(status)).length;
  const mustRemain = Math.max(progress.mustTotal - progress.mustDone, 0);
  const upcoming = useMemo(() => {
    const list = state.anni
      .map((a) => {
        const info = anniInfo(a, date);
        const days = a.repeat ? info.days : -info.days;
        return { item: a, info, days };
      })
      .filter((x) => x.info.days >= 0 || x.days >= 0)
      .filter((x) => x.days >= 0 && x.days <= 7)
      .sort((a, b) => a.days - b.days);
    return list[0];
  }, [state.anni, dateKey]);

  const briefParts: string[] = [];
  if (isToday) {
    briefParts.push(
      progress.mustTotal && mustRemain === 0 ? '今天的必做都定完了' : `今天还有 ${mustRemain} 件必做`,
    );
    if (nextItem) briefParts.push(`下一件 ${nextItem.s} ${nextItem.t}`);
    if (inboxCount > 0) briefParts.push(`收件箱 ${inboxCount} 件还没排期`);
    if (upcoming) briefParts.push(`${upcoming.item.title}${upcoming.days === 0 ? '就是今天' : `还有 ${upcoming.days} 天`}`);
  } else {
    briefParts.push(`${dayWord} ${items.length} 个时间块`);
  }

  const toggleLowPower = (next: boolean): void => {
    setLowPower(next);
    try {
      if (next) window.localStorage.setItem('lc_lowpower_day', today);
      else window.localStorage.removeItem('lc_lowpower_day');
    } catch {
      // 存不下就只影响刷新后的状态。
    }
    if (next) setDeckOpen(false);
    meow(next ? 'soft' : 'happy');
  };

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

      <section className="today-brief card" aria-label="今日摘要">
        <CatFace tone="orange" mood={isToday ? 'open' : 'calm'} size={26} className="cat-deco" />
        <p className="today-brief-text">{briefParts.join(' · ')}</p>
        {isToday && (
          <button
            type="button"
            className={`btn btn-sm${lowPower ? ' btn-primary' : ''}`}
            aria-pressed={lowPower}
            onClick={() => toggleLowPower(!lowPower)}
          >
            {lowPower ? '恢复正常' : '今天状态不好，只留必做'}
          </button>
        )}
      </section>

      {isToday && <CatCrew store={store} lowPower={lowPower} allDone={allDone} />}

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
                ? '底线全守住了。'
                : autoIds.length
                  ? `核心还差 ${Math.max(progress.mustTotal - progress.mustDone, 0)} 项；${autoIds.length} 块到点自动，等你确认。`
                  : `核心还差 ${Math.max(progress.mustTotal - progress.mustDone, 0)} 项，按顺序来。`}
            </p>
            {streak >= 2 && <p className="hero-streak">已经连续 {streak} 天守住底线</p>}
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
                  style={{ width: `${flexPct}%` }}
                />
              </div>
            </div>
          </div>
          <CatBowl pct={mustPct} done={progress.mustDone} total={progress.mustTotal} mood={lowPower ? 'sleepy' : undefined} />
        </div>
      </section>

      {isToday && <Cockpit store={store} onGoTab={onGoTab} />}

      {autoIds.length > 0 && (
        <div className="auto-bar">
          <div className="auto-line">
            <span className="auto-bar-text">在你不在的时候，还有这些卡片没确认哦。</span>
            <span className="auto-count">共 {autoIds.length} 张</span>
          </div>
          <div className="auto-actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={() => bulkAuto('done')}>
              这些都做了
            </button>
            <button type="button" className="btn btn-sm" onClick={() => bulkAuto('skip')}>
              这些都没做
            </button>
          </div>
        </div>
      )}

      {lowPower ? (
        <section className="card lowpower-card" aria-label="低电量日">
          <div className="section-head">
            <div>
              <h2>低电量日</h2>
              <p className="hint">今天只处理必做，其余先放着，不算失败。</p>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => toggleLowPower(false)}>
              恢复正常
            </button>
          </div>
          <CatFace tone="gray" mood="sleepy" size={34} className="lowpower-cat" />
          {items.filter((it) => isMust(it)).length === 0 ? (
            <p className="hint">今天没有排必做，轻松一点。</p>
          ) : (
            <ul className="lowpower-list">
              {items.map((it, i) => {
                if (!isMust(it)) return null;
                const status = statuses[i];
                const settled = !isPending(status);
                return (
                  <li key={it.id} className={settled ? 'is-settled' : ''}>
                    <div>
                      <b>{it.s} {it.t}</b>
                      <span className="hint">{settled ? '已处理' : '只做最关键的那一步'}</span>
                    </div>
                    {!settled && (
                      <div className="os-row">
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => setStatus(dateKey, it.id, 'done')}>
                          完成
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => setStatus(dateKey, it.id, 'min')}>
                          只做最低
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => setStatus(dateKey, it.id, 'skip')}>
                          跳过
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : item ? (
        <>
          <div className="card deck-toggle">
            <CatFace tone={allDone ? 'orange' : 'calico'} mood={allDone ? 'happy' : 'open'} size={30} className="cat-deco" />
            <div>
              <b>{allDone ? '今天的牌都定了，橘子翻了个肚皮' : `还有 ${pendingCount} 块待处理`}</b>
              <p className="hint">
                {allDone ? '想看可以展开回看，不用再逐张翻。' : '首页先看上面的重点，需要时再展开逐项处理。'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              aria-expanded={deckOpen}
              onClick={() => setDeckOpen((v) => !v)}
            >
              {deckOpen ? '收起' : allDone ? '回看' : '逐项处理'}
            </button>
          </div>
          {deckOpen && (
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
            now={isToday ? nowMin : undefined}
            canPrev={index > 0}
            canNext={index < items.length - 1 && Boolean(statuses[index])}
            onStatus={handleStatus}
            onPrev={() => flipTo(index - 1)}
            onNext={() => flipTo(index + 1)}
            onEdge={onSwipePage}
          />

          {allDone && (
            <p className="deck-done">
              <span>
                {dayWord} {items.length} 张都定完了。
              </span>
            </p>
          )}
            </section>
          )}
        </>
      ) : (
        <section className="card empty-deck">
          <CatFace tone="cream" mood="sleepy" size={52} className="empty-cat" />
          <p className="empty-deck-title">{isToday ? '今天还没有时间块' : '这天没有排时间块'}</p>
          <p className="hint">
            {isToday
              ? '去计划里排几块。'
              : '翻回今天，或去计划调表。'}
          </p>
          {isToday && (
            <button type="button" className="btn btn-primary" onClick={onGoPlan}>
              去计划里排
            </button>
          )}
        </section>
      )}

      <footer className="foot">
        <span>
          {mustCount} 条必做 · 共 {items.length} 个时间块
        </span>
        <span className="foot-safety">
          <PawPrint size={13} className="foot-paw" />
          数据只存在这个浏览器里
          <button
            type="button"
            className="foot-backup"
            onClick={() => {
              const data = buildDayCsv(state, date);
              downloadText(data.fileName, data.csv, 'text/csv', true);
            }}
          >
            导出这天
          </button>
          <button
            type="button"
            className="foot-backup"
            onClick={() => {
              downloadText(
                `生活手帐备份-${today}.json`,
                exportBackup(state),
                'application/json',
              );
              markBackupDone();
            }}
          >
            导出备份
          </button>
        </span>
      </footer>
      <Toast items={notices} />
    </>
  );
}
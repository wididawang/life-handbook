import { useEffect, useMemo, useState } from 'react';
import type { LifeStore } from '../../core/store';
import { readPhoto } from '../../core/photos';
import { addDays, keyOf, pct, parseKey, startOfWeek } from '../../core/time';
import { useTodayKey } from '../../core/useToday';
import { CatFace } from '../../ui/cats';
import { buildLast30, buildStreak, buildWeeklyReview, compareWeeks, mostSkipped } from './review';
import './review.css';

const WEEK_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

const fmt = (d: Date): string => `${d.getMonth() + 1}月${d.getDate()}日`;

interface WallItem {
  id: string;
  label: string;
}

/** 这一周拍下的照片。菜照和记录配图都算，点开看大图。 */
function PhotoWall({ items }: { items: WallItem[] }) {
  const [srcs, setSrcs] = useState<Record<string, string>>({});
  const [big, setBig] = useState<string | null>(null);
  const signature = items.map((item) => item.id).join('|');

  useEffect(() => {
    let alive = true;
    void (async () => {
      const map: Record<string, string> = {};
      for (const item of items) {
        const src = await readPhoto(item.id);
        if (src) map[item.id] = src;
        if (!alive) return;
      }
      if (alive) setSrcs(map);
    })();
    return () => {
      alive = false;
    };
    // items 每次都新建，按 id 串签名判断内容变没变
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  if (!items.length) return null;

  return (
    <>
      <div className="photo-wall">
        {items.map((item) => {
          const src = srcs[item.id];
          if (!src) return null;
          return (
            <button
              key={item.id}
              type="button"
              className="wall-cell"
              onClick={() => setBig(src)}
              aria-label={`看 ${item.label} 的照片`}
            >
              <img src={src} alt="" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
      {big && (
        <div className="photo-mask" data-cat-cover onClick={() => setBig(null)} role="dialog" aria-label="看大图">
          <img src={big} alt="" />
        </div>
      )}
    </>
  );
}

export default function ReviewPage({ store }: { store: LifeStore }) {
  const { state } = store;
  // 用「相对今天第几周」记位置，跨过零点时整页自然跟着往后挪，不会卡在上周。
  const [offset, setOffset] = useState(0);
  // 模块达标表折着放，想看再点开
  const [modOpen, setModOpen] = useState(false);
  const todayKeyValue = useTodayKey();
  const today = useMemo(() => parseKey(todayKeyValue), [todayKeyValue]);
  const reference = useMemo(() => addDays(today, offset * 7), [today, offset]);

  const review = useMemo(() => buildWeeklyReview(state, reference), [state, reference]);
  const heat = useMemo(() => buildLast30(state, today), [state, today]);
  const streak = useMemo(() => buildStreak(state, today), [state, today]);
  const skipped = useMemo(() => mostSkipped(state, reference, today), [state, reference, today]);
  const compare = useMemo(() => compareWeeks(state, reference, today), [state, reference, today]);

  const weekStart = startOfWeek(reference);
  const weekEnd = addDays(weekStart, 6);
  // 往后翻没有意义：本周已经是最后一页，所以「›」到顶就停，并允许一键回到本周。
  const weekTitle =
    offset === 0 ? '这一周' : offset === -1 ? '上一周' : `${-offset} 周前`;
  const { totalMust, doneMust, modules, days } = review;
  const best = modules[0];
  const worst = modules[modules.length - 1];

  let summary: string;
  if (totalMust === 0) {
    summary = '这一周还没有记录，先从今天第一块开始。';
  } else if (doneMust === 0) {
    summary = `这一周核心 0 / ${totalMust}，还没开张；今天挑最小的那一块先做掉。`;
  } else {
    summary = `这一周核心守住了 ${doneMust} / ${totalMust}，完成度 ${pct(doneMust, totalMust)}%。`;
    // 模块全是 0，或者几个模块并列，比「最稳 / 最掉」没有意义，就不说话了。
    if (modules.length > 1 && best.p > 0 && best.p > worst.p) {
      summary += `最稳「${best.m}」，最容易掉「${worst.m}」。`;
    }
  }

  // 这一周的照片：三餐各拍的和记录里配的，按天排，最多摆 12 张。
  const wall: WallItem[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(weekStart, i);
    const key = keyOf(day);
    const label = `${WEEK_LABELS[i]} ${fmt(day)}`;
    const weekday = day.getDay();
    for (let slot = 0; slot < 4; slot++) {
      for (const id of state.photo?.[`${weekday}-${slot}`] ?? []) wall.push({ id, label });
    }
    for (const note of state.notes[key] ?? []) {
      if (note.pic) wall.push({ id: note.pic, label });
    }
  }

  return (
    <>
      <div className="section-head">
        <div>
          <h2>看见坚持，不审判自己</h2>
          <p className="hint">复盘是为了下周过得更顺手。</p>
        </div>
        <CatFace tone="ink" mood="calm" size={34} className="cat-deco" />
      </div>

      <section className="card review-week">
        <div className="section-head">
          <div>
            <h3>
              {weekTitle}（<span className="nowrap">{fmt(weekStart)}</span> →{' '}
              <span className="nowrap">{fmt(weekEnd)}</span>）
            </h3>
          </div>
          <div className="date-nav">
            <button
              type="button"
              aria-label="上一周"
              onClick={() => setOffset((prev) => prev - 1)}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="下一周"
              title={offset >= 0 ? '已经是本周了' : undefined}
              disabled={offset >= 0}
              onClick={() => setOffset((prev) => prev + 1)}
            >
              ›
            </button>
          </div>
        </div>

        <div className="week-bars">
          {days.map((day, index) => (
            <div
              key={day.key}
              className={`week-col${day.key === todayKeyValue ? ' is-today' : ''}`}
            >
              <span className="week-label">{WEEK_LABELS[index]}</span>
              <div className="week-track">
                <div
                  className={`week-fill${day.future ? ' week-future' : ''}`}
                  style={{
                    width: day.future ? '100%' : `${Math.min(100, Math.max(day.pct, 0))}%`,
                  }}
                />
              </div>
              <span className="week-pct">{day.future ? '—' : `${day.pct}%`}</span>
            </div>
          ))}
        </div>

        {offset !== 0 && (
          <div className="week-back-row">
            <button type="button" className="chip week-back" onClick={() => setOffset(0)}>
              回到本周
            </button>
          </div>
        )}

        <p className="review-summary">{summary}</p>
        {compare.hasPrev && (
          <p className="review-compare">
            上周同期 {Math.round(compare.previous * 100)}% · 这周{' '}
            {Math.round(compare.current * 100)}%，
            {compare.delta === 0
              ? '持平'
              : compare.delta > 0
                ? `高 ${compare.delta} 个百分点`
                : `低 ${-compare.delta} 个百分点`}
            {compare.days < 7 && <span className="review-compare-note">（都只算前 {compare.days} 天）</span>}
          </p>
        )}
        {(streak >= 2 || (skipped && skipped.n >= 2)) && (
          <div className="review-extra">
            {streak >= 2 && <span className="tag tag-custom">连续 {streak} 天守住底线</span>}
            {skipped && skipped.n >= 2 && (
              <span className="tag tag-custom">
                最常跳过：{skipped.t} · {skipped.n} 次
              </span>
            )}
          </div>
        )}
      </section>

      {wall.length > 0 && (
        <>
          <div className="section-head section-gap">
            <div>
              <h2>这一周拍下的</h2>
              <p className="hint">饭菜和记录配图都在这，点开能看大图。</p>
            </div>
          </div>
          <PhotoWall items={wall.slice(0, 12)} />
        </>
      )}

      <div className="section-head section-gap">
        <div>
          <h2>各模块达标</h2>
          <p className="hint">这周每天的必做与弹性项都算在内。</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => setModOpen((v) => !v)}>
          {modOpen ? '收起' : '展开'}
        </button>
      </div>

      {modOpen &&
        (modules.length === 0 ? (
          <p className="empty">这一周还没记录，今天记一天就有数据了。</p>
        ) : (
          <div className="card module-list">
            {modules.map((mod) => {
              const pctValue = pct(mod.o, mod.t);
              const tone = mod.p >= 0.75 ? 'good' : mod.p <= 0.34 ? 'bad' : 'mid';
              return (
                <div key={mod.m} className="module-row">
                  <div className="module-head">
                    <b>{mod.m}</b>
                    <span>
                      {mod.o} / {mod.t}
                    </span>
                  </div>
                  <div className="progress">
                    <div className={`progress-fill progress-${tone}`} style={{ width: `${pctValue}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        ))}

      <div className="section-head section-gap">
        <div>
          <h2>最近 30 天</h2>
          <p className="hint">浅 → 深：当天核心底线完成度</p>
        </div>
      </div>

      <div className="heatmap">
        {heat.map((day) => {
          const label = `${day.key}${day.has ? ` · ${Math.round(day.ratio * 100)}%` : ' · 未记录'}`;
          return (
            <span
              key={day.key}
              className={`heat heat-${day.level}`}
              role="img"
              aria-label={label}
              title={label}
            />
          );
        })}
      </div>

      <footer className="foot">
        <span>完成度按必做项计算。</span>
        <span>空白格子是没有记录的日子。</span>
      </footer>
    </>
  );
}

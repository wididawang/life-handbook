import { useRef } from 'react';
import { KIND, ST } from '../../data/builtin';
import { toMin } from '../../core/time';
import type { PlanItem, TaskStatus } from '../../core/types';

const STATUS_BUTTONS: { value: TaskStatus; label: string; mark: string }[] = [
  { value: 'done', label: '完成', mark: '✓' },
  { value: 'min', label: '只做最低', mark: '◐' },
  { value: 'skip', label: '跳过', mark: '✕' },
];

interface Props {
  item: PlanItem;
  status?: TaskStatus;
  minimum: string;
  live: boolean;
  index: number;
  total: number;
  /** 当前分钟数；只有今天才传，用来标「正在进行」。 */
  now?: number;
  leaving?: boolean;
  direction?: 'next' | 'prev';
  canPrev: boolean;
  canNext: boolean;
  onStatus?: (status: TaskStatus) => void;
  onPrev?: () => void;
  onNext?: () => void;
  /** 牌堆已经到头：再往这个方向滑，就顺势翻到相邻的页面。 */
  onEdge?: (dir: 'next' | 'prev') => void;
}

/** 一张时间块卡片：正面是当前任务，定完才翻到下一张。 */
export function TaskCard({
  item,
  status,
  minimum,
  live,
  index,
  total,
  now,
  leaving = false,
  direction,
  canPrev,
  canNext,
  onStatus,
  onPrev,
  onNext,
  onEdge,
}: Props) {
  const tag = `task-card${leaving ? ` is-leaving is-${direction ?? 'next'}` : ''}${status ? ` is-${status}` : ''}`;
  // 手机上左右滑也能翻卡：横向位移压过纵向，才当成翻页，避免和上下滚动打架。
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  // 跨零点的块（结束小于开始）不算，免得半夜整卡都写「正在进行」。
  const startMin = toMin(item.s);
  const endMin = toMin(item.e || item.s);
  const running = now !== undefined && endMin > startMin && startMin <= now && now < endMin;

  return (
    <article
      className={tag}
      aria-hidden={leaving || undefined}
      onTouchStart={(event) => {
        const point = event.touches[0];
        touchStart.current = { x: point.clientX, y: point.clientY };
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start || leaving) return;
        const point = event.changedTouches[0];
        const dx = point.clientX - start.x;
        const dy = point.clientY - start.y;
        if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        // 翻到头再往同方向滑，就顺势翻到相邻页面；卡还没定状态时不算到头，别跳页。
        if (dx < 0) {
          if (canNext) onNext?.();
          else if (index >= total - 1) onEdge?.('next');
        }
        if (dx > 0) {
          if (canPrev) onPrev?.();
          else if (index === 0) onEdge?.('prev');
        }
      }}
    >
      <div className="task-card-head">
        <span className="task-card-no">
          第 {index + 1} / {total} 张
        </span>
        <span className="task-card-time">
          {item.s}
          {item.e !== item.s ? ` – ${item.e}` : ''}
        </span>
      </div>

      <div className="task-card-tags">
        <span className={`tag tag-${item.k}`}>{KIND[item.k]}</span>
        {item.cu && <span className="tag tag-custom">自定义</span>}
        {!live && <span className="tag tag-off">今天不排</span>}
        {status && <span className={`tag tag-state tag-state-${status}`}>{ST[status]}</span>}
        {running && !status && <span className="tag tag-now">正在进行</span>}
      </div>

      <h2 className="task-card-title">{item.t}</h2>
      {item.m && <p className="task-card-meta">{item.m}</p>}

      {minimum && minimum !== '—' && (
        <p className="task-card-min">
          <span>最低线</span>
          {minimum}
        </p>
      )}

      {status === 'auto' && (
        <p className="task-card-auto">
          到点自动记了一笔。做了就点「完成」确认，没做就改成「跳过」。
        </p>
      )}

      <div className="task-card-actions">
        {STATUS_BUTTONS.map((btn) => (
          <button
            key={btn.value}
            type="button"
            className={`card-btn card-btn-${btn.value}${status === btn.value ? ' is-on' : ''}`}
            aria-pressed={status === btn.value}
            disabled={leaving}
            onClick={() => onStatus?.(btn.value)}
          >
            <span className="card-btn-mark">{btn.mark}</span>
            <span className="card-btn-label">{btn.label}</span>
          </button>
        ))}
      </div>

      <div className="task-card-nav">
        <button
          type="button"
          className="card-nav-btn"
          disabled={!canPrev || leaving}
          onClick={onPrev}
        >
          ‹ 上一张
        </button>
        <span className="task-card-hint">
          {status === 'auto'
            ? '自动记的还没确认'
            : status
              ? '这张已定，可继续回看'
              : '定了才翻下一张'}
        </span>
        <button
          type="button"
          className="card-nav-btn"
          disabled={!canNext || leaving}
          onClick={onNext}
        >
          下一张 ›
        </button>
      </div>
    </article>
  );
}

export default TaskCard;

import { KIND } from '../../data/builtin';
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
  leaving?: boolean;
  direction?: 'next' | 'prev';
  canPrev: boolean;
  canNext: boolean;
  onStatus?: (status: TaskStatus) => void;
  onPrev?: () => void;
  onNext?: () => void;
}

/** 一张时间块卡片：正面是当前任务，定完才翻到下一张。 */
export function TaskCard({
  item,
  status,
  minimum,
  live,
  index,
  total,
  leaving = false,
  direction,
  canPrev,
  canNext,
  onStatus,
  onPrev,
  onNext,
}: Props) {
  const tag = `task-card${leaving ? ` is-leaving is-${direction ?? 'next'}` : ''}${status ? ` is-${status}` : ''}`;

  return (
    <article className={tag} aria-hidden={leaving || undefined}>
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
        {status && (
          <span className={`tag tag-state tag-state-${status}`}>
            {STATUS_BUTTONS.find((btn) => btn.value === status)?.label}
          </span>
        )}
      </div>

      <h2 className="task-card-title">{item.t}</h2>
      <p className="task-card-meta">{item.m}</p>

      <p className="task-card-min">
        <span>最低线</span>
        {minimum}
      </p>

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
        <button type="button" className="card-nav-btn" disabled={!canPrev || leaving} onClick={onPrev}>
          ‹ 上一张
        </button>
        <span className="task-card-hint">
          {status ? '这张已定，可继续回看' : '定了这张，才翻开下一张'}
        </span>
        <button type="button" className="card-nav-btn" disabled={!canNext || leaving} onClick={onNext}>
          下一张 ›
        </button>
      </div>
    </article>
  );
}

export default TaskCard;

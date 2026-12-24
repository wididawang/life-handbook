// 每天第一次打开问一句：今天照昨天那张表用，还是在它上面改，还是重排一张。

import { markPlanMade } from '../../core/yesterday';
import './dailySheet.css';

interface Props {
  /** 「12月8日 · 周二」。 */
  day: string;
  /** 昨天表上有几块；0 表示还没排过。 */
  blocks: number;
  onKeep: () => void;
  onTweak: () => void;
  onRebuild: () => void;
  onClose: () => void;
}

export default function DailyPlanSheet({
  day,
  blocks,
  onKeep,
  onTweak,
  onRebuild,
  onClose,
}: Props) {
  const hasYday = blocks > 0;
  const confirm = (next: () => void) => (): void => {
    markPlanMade(blocks);
    next();
  };

  return (
    <div
      className="ys-mask"
      role="dialog"
      aria-modal="true"
      aria-label="今天的计划表"
      onClick={confirm(onClose)}
    >
      <div className="ys-sheet" onClick={(e) => e.stopPropagation()}>
        <p className="ys-day">{day}</p>
        <h2 className="ys-title">{hasYday ? '今天照昨天来？' : '先排一张今天的表'}</h2>
        <p className="ys-body">
          {hasYday
            ? `昨天那张有 ${blocks} 块，今天照旧生效。要动就在上面改；不想用就重排。`
            : '回答几个问题，长出一张自己的表。不顺手随时能改。'}
        </p>
        <div className="ys-actions">
          {hasYday ? (
            <>
              <button type="button" className="btn btn-primary" onClick={confirm(onKeep)}>
                照昨天来
              </button>
              <button type="button" className="btn" onClick={confirm(onTweak)}>
                在昨天上改
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-primary" onClick={confirm(onRebuild)}>
                排一张
              </button>
              <button type="button" className="btn" onClick={confirm(onKeep)}>
                先看默认表
              </button>
            </>
          )}
        </div>
        <button
          type="button"
          className="ys-rebuild"
          onClick={confirm(hasYday ? onRebuild : onClose)}
        >
          {hasYday ? '重排一张' : '今天先不排'}
        </button>
      </div>
    </div>
  );
}

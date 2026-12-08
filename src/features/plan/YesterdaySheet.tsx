// 第二天打开时的提示：昨天那张表还在，直接用、在上面微调，还是干脆重排。
//
// 问一次就够：确认之后当天不再弹，免得每次切回应用都挡一层。

import { markPlanMade } from '../../core/yesterday';

interface Props {
  blocks: number;
  onKeep: () => void;
  onTweak: () => void;
  onRebuild: () => void;
}

export default function YesterdaySheet({ blocks, onKeep, onTweak, onRebuild }: Props) {
  const keep = (): void => {
    markPlanMade(blocks);
    onKeep();
  };

  const tweak = (): void => {
    markPlanMade(blocks);
    onTweak();
  };

  return (
    <div className="ys-mask" role="dialog" aria-modal="true" aria-label="昨天的计划表" onClick={keep}>
      <div className="ys-sheet" onClick={(e) => e.stopPropagation()}>
        <p className="ys-kicker">昨天 · 同一张表</p>
        <h2 className="ys-title">接着用昨天排好的表？</h2>
        <p className="ys-body">
          昨天那张表有 <b>{blocks}</b> 块，今天照旧生效。要调整的话，可以在它的基础上改，不用从头排。
        </p>
        <div className="ys-actions">
          <button type="button" className="btn btn-primary" onClick={tweak}>
            在此基础上改
          </button>
          <button type="button" className="btn" onClick={keep}>
            就按昨天来
          </button>
        </div>
        <button
          type="button"
          className="ys-rebuild"
          onClick={() => {
            markPlanMade(blocks);
            onRebuild();
          }}
        >
          重新排一张
        </button>
      </div>
    </div>
  );
}

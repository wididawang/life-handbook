import { useCallback, useEffect, useMemo, useState } from 'react';
import { detachTask, setMin } from '../../core/mutations';
import type { LifeStore } from '../../core/store';
import { useTodayKey } from '../../core/useToday';
import type { ToastAction } from '../../ui/Toast';
import {
  checkedAtMs,
  loadKnowledge,
  onKnowledgeChange,
  refreshKnowledge,
  type KnowledgeState,
} from './knowledge';
import { analyzeWeek, applyAdvice, buildAdvice, summaryOf, type Advice } from './planner';
import './plan.css';

/** 同一份知识包 6 小时内不再重复拉取，来回切页面不会每次都联网。 */
const SYNC_INTERVAL = 6 * 60 * 60 * 1000;

interface Props {
  store: LifeStore;
  onNotice: (text: string, action?: ToastAction) => void;
}

/** AI 生活规划师：读近 7 天真实打卡，给出带依据的调整建议。 */
export function AiPlanner({ store, onNotice }: Props) {
  const { state, update } = store;
  const [kb, setKb] = useState<KnowledgeState>(loadKnowledge);
  const [syncing, setSyncing] = useState(false);
  const [applied, setApplied] = useState<string[]>([]);
  // 折叠状态记在本地，下次打开保持上次的样子
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('lh-ai-open') !== '0';
    } catch {
      return true;
    }
  });

  const toggleOpen = (): void => {
    setOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('lh-ai-open', next ? '1' : '0');
      } catch {
        /* 存不进去就只在这一次生效 */
      }
      return next;
    });
  };

  const endKey = useTodayKey();
  const stats = useMemo(() => analyzeWeek(state, endKey), [state, endKey]);
  const advice = useMemo(() => buildAdvice(stats, kb.pack), [stats, kb.pack]);

  const lastChecked = checkedAtMs(kb.checkedAt);

  // 启动时的后台同步可能在本页已经挂载之后才拿到新版，跟着换掉。
  useEffect(() => onKnowledgeChange(setKb), []);

  useEffect(() => {
    // 启动时安静地同步一次（刚同步过就跳过），失败不影响离线使用。
    if (lastChecked && Date.now() - lastChecked < SYNC_INTERVAL) return;
    let alive = true;
    void refreshKnowledge().then((next) => {
      if (alive) setKb(next);
    });
    return () => {
      alive = false;
    };
  }, [lastChecked]);

  const sync = useCallback(async () => {
    setSyncing(true);
    const next = await refreshKnowledge();
    setKb(next);
    setSyncing(false);
    onNotice(next.message);
  }, [onNotice]);

  const use = (item: Advice) => {
    const action = item.action;
    const before = state;
    const result = applyAdvice(state, item);
    const changed = result.state !== state;
    update(() => result.state);
    setApplied((prev) => [...prev, item.id]);
    const text = `${item.title}：${result.message}`;
    if (!changed || !action) {
      onNotice(text);
      return;
    }
    onNotice(text, {
      label: '撤销',
      run: () =>
        update((prev) => {
          if (action.type === 'setMin') {
            return setMin(prev, action.itemId, before.min[action.itemId] ?? '');
          }
          return detachTask(prev, action.task.id).state;
        }),
    });
  };

  const sourceLabel =
    kb.source === 'updated'
      ? '刚要同步'
      : kb.source === 'current'
        ? '已是最新'
        : kb.source === 'cached'
          ? '已同步过'
          : '离线内置';

  return (
    <section className="ai-card">
      <div className="ai-head">
        <div>
          <span className="ai-badge">本周调整建议</span>
          <h2>这周哪里可以调</h2>
        </div>
        <div className="ai-tools">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void sync()}
            disabled={syncing}
          >
            {syncing ? '同步中…' : '更新知识包'}
          </button>
          <button
            type="button"
            className="ai-fold"
            aria-expanded={open}
            aria-controls="ai-body"
            onClick={toggleOpen}
          >
            {open ? '收起' : '展开'}
          </button>
        </div>
      </div>

      {!open && <p className="ai-peek">{summaryOf(stats)}</p>}

      <div className="ai-body" id="ai-body" hidden={!open}>
        <p className="ai-summary">{summaryOf(stats)}</p>

        <div className="ai-kpis">
          <span>必做 {stats.mustPct}%</span>
          <span>跳过 {stats.skipCount} 次</span>
          <span>健身 {stats.workoutDays}/7</span>
          <span>崩溃日 {stats.crashDays}</span>
        </div>

        <ul className="ai-list">
          {advice.map((item) => {
            const done = applied.includes(item.id);
            return (
              <li key={item.id} className={`ai-item ai-${item.tone}`}>
                <div className="ai-item-head">
                  <h3>{item.title}</h3>
                  {done && <span className="ai-applied">已应用</span>}
                </div>
                <p className="ai-reason">{item.reason}</p>
                <p className="ai-effect">{item.effect}</p>
                {item.action && (
                  <div className="ai-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={done}
                      onClick={() => use(item)}
                    >
                      {done ? '已写进计划' : '应用到计划'}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <p className="ai-foot">
          知识包 v{kb.pack.version} · {sourceLabel}
          {kb.checkedAt && (
            <>
              <br />
              <span className="nowrap">上次同步 {kb.checkedAt}</span>
            </>
          )}
          <br />
          建议由本地规则引擎根据你的真实打卡算出，断网也能用。
        </p>
      </div>
    </section>
  );
}

export default AiPlanner;

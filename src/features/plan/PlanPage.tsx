import { useEffect, useState, type ReactNode } from 'react';
import { newId } from '../../core/ids';
import {
  addTask,
  deletePlanItem,
  detachTask,
  placeTask,
  resetPlanItem,
  resetPlanTable,
  restoreTask,
  setMin,
  updatePlanEdit,
  updateTask,
} from '../../core/mutations';
import { analyzeTask, baseTable, build, findFree, fixEnd, isMust, minOf, partOf } from '../../core/plan';
import type { DayPart } from '../../core/plan';
import type { LifeStore } from '../../core/store';
import { WEEK_ORDER, WEEKDAY_LABELS, hm, nowMinutes, parseKey, toMin } from '../../core/time';
import type {
  PlanEdit,
  PlanItem,
  PlanTable,
  Task,
  TaskKind,
  Weekday,
} from '../../core/types';
import { useTodayKey } from '../../core/useToday';
import { markPlanMade } from '../../core/yesterday';
import { Toast } from '../../ui/Toast';
import { CatFace } from '../../ui/cats';
import { useFlash } from '../../ui/useFlash';
import { KIND } from '../../data/builtin';
import TimeField from './TimeField';
import './plan.css';

const KIND_KEYS = Object.keys(KIND) as TaskKind[];

/** 时间表分三段，可折叠。 */
const PARTS: { id: DayPart; label: string; range: string }[] = [
  { id: 'am', label: '上午', range: '00:00 – 11:59' },
  { id: 'pm', label: '下午', range: '12:00 – 17:59' },
  { id: 'night', label: '晚上', range: '18:00 – 23:59' },
];

/** 折叠状态记在模块里，换页回来还保持。 */
const foldedMemo: Partial<Record<PlanTable, Record<string, boolean>>> = {};

interface Draft {
  t: string;
  s: string;
  e: string;
  k: TaskKind;
  m: string;
  min: string;
  days: Weekday[];
  /** 1 = 到点响铃。 */
  remind: 0 | 1;
}

/** 没设过就按性质给默认。 */
const remindOf = (item: { remind?: 0 | 1; k?: TaskKind }): 0 | 1 =>
  item.remind ?? (item.k === 'core' || item.k === 'hard' ? 1 : 0);

const daysLabel = (days: Weekday[]): string =>
  days.length === 0 || days.length === 7
    ? '每天'
    : [...days].sort((a, b) => a - b).map((d) => WEEKDAY_LABELS[d]).join(' ');

/** 时间表的一行。 */
function PlanRow({
  times,
  title,
  tags,
  meta,
  actions,
  off = false,
}: {
  times: string[];
  title: string;
  tags?: ReactNode;
  meta: string;
  actions?: ReactNode;
  off?: boolean;
}) {
  return (
    <li className={`item${off ? ' item-off' : ''}`}>
      <div className="item-time">
        {times.map((time, index) => (
          <span key={index}>{time}</span>
        ))}
      </div>
      <div className="item-body">
        <div className="item-title">
          <span>{title}</span>
          {tags}
        </div>
        <div className="item-meta">{meta}</div>
      </div>
      {actions && <div className="item-actions">{actions}</div>}
    </li>
  );
}

/**
 * 三种编辑共用一个表单。
 * 少写两遍同样的字段。
 */
function TaskForm({
  initial,
  submitLabel,
  title,
  hint,
  showDays = false,
  autoReset = false,
  asCard = false,
  onReset,
  onSubmit,
  onInvalid,
  onCancel,
}: {
  initial: Draft;
  submitLabel: string;
  title?: string;
  hint?: string;
  showDays?: boolean;
  autoReset?: boolean;
  asCard?: boolean;
  onReset?: () => void;
  onSubmit: (draft: Draft, fixed: boolean) => void;
  onInvalid?: () => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const submit = () => {
    const title = draft.t.trim();
    if (!title) {
      onInvalid?.();
      return;
    }
    // 结束早于开始会倒着排，自动补勾也认不出。
    // 补齐规则在 plan.ts，边界有测试。
    const { e, fixed } = fixEnd(draft.s, draft.e);
    onSubmit({ ...draft, t: title, m: draft.m.trim(), min: draft.min.trim(), e }, fixed);
    if (autoReset) setDraft({ ...draft, t: '', min: '' });
  };

  const fields = (
    <div className="form-grid">
      <label className="field field-wide">
        <span>做什么</span>
        <input
          value={draft.t}
          maxLength={30}
          onChange={(e) => set('t', e.target.value)}
          placeholder="比如 英语听力 15 分钟"
        />
      </label>
      <label className="field">
        <span>开始</span>
        <TimeField value={draft.s} title="开始时间" onChange={(v) => set('s', v)} />
      </label>
      <label className="field">
        <span>结束</span>
        <TimeField value={draft.e} title="结束时间" onChange={(v) => set('e', v)} />
      </label>
      <label className="field">
        <span>性质</span>
        <select value={draft.k} onChange={(e) => set('k', e.target.value as TaskKind)}>
          {KIND_KEYS.map((k) => (
            <option key={k} value={k}>
              {KIND[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>模块</span>
        <input
          value={draft.m}
          maxLength={10}
          onChange={(e) => set('m', e.target.value)}
          placeholder="自定义"
        />
      </label>
      <label className="field field-wide">
        <span>最低线</span>
        <input
          value={draft.min}
          maxLength={25}
          onChange={(e) => set('min', e.target.value)}
          placeholder={asCard ? '做到多少也算' : '留空表示用默认'}
        />
      </label>
      <label className="check field-wide">
        <input
          type="checkbox"
          checked={draft.remind === 1}
          onChange={(e) => set('remind', e.target.checked ? 1 : 0)}
        />
        到点响铃（周末和夜间按「更多 → 到点提醒」里的静音设置）
      </label>
      {showDays && (
        <div className="field field-wide">
          <span>哪天</span>
          <div className="day-chips chips-even">
            {WEEK_ORDER.map((d) => (
              <button
                key={d}
                type="button"
                className={`chip${draft.days.includes(d) ? ' on' : ''}`}
                aria-pressed={draft.days.includes(d)}
                onClick={() =>
                  set(
                    'days',
                    draft.days.includes(d)
                      ? draft.days.filter((x) => x !== d)
                      : [...draft.days, d],
                  )
                }
              >
                {WEEKDAY_LABELS[d]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const actions = (
    <div className="form-actions">
      <button type="button" className="btn btn-primary" onClick={submit}>
        {submitLabel}
      </button>
      {onReset && (
        <button type="button" className="btn" onClick={onReset}>
          恢复默认
        </button>
      )}
      {onCancel && (
        <button type="button" className="btn" onClick={onCancel}>
          取消
        </button>
      )}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );

  return asCard ? (
    <div className="card form-card">
      <h3>{title}</h3>
      {fields}
      {actions}
    </div>
  ) : (
    <li className="item item-form">
      {fields}
      {actions}
    </li>
  );
}

export default function PlanPage({ store }: { store: LifeStore }) {
  const { state, update } = store;
  const [table, setTable] = useState<PlanTable>('wk');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const { items: notices, say: setNotice } = useFlash(5000);

  // 各表分开记折叠。
  const [folded, setFoldedState] = useState<Record<string, boolean>>(() => foldedMemo[table] ?? {});
  const setFolded = (next: Record<string, boolean>): void => {
    foldedMemo[table] = next;
    setFoldedState(next);
  };
  useEffect(() => {
    setFoldedState(foldedMemo[table] ?? {});
  }, [table]);

  // 跨零点后排进新的今天。
  const today = parseKey(useTodayKey());
  const items = build(state, table);
  const edits = state.planEdit[table] ?? {};
  const deletedIds = Object.keys(edits).filter((id) => edits[id]?.del);
  const mustCount = items.filter((it) => isMust(it)).length;

  const handleAdd = (draft: Draft, fixed: boolean) => {
    const analysis = analyzeTask(state, today, draft.s, draft.e, draft.m || '自定义');
    let { s, e } = draft;
    let on = true;
    let message = '已排进时间表';

    // 今天已过的时段直接补勾等于白送。
    // 排到下一个空档，排不下就待排。
    const countsToday =
      draft.days.length === 0 || draft.days.includes(today.getDay() as Weekday);
    const passed = countsToday && toMin(draft.e) <= nowMinutes();

    if (passed || analysis.hit.length) {
      const start = findFree(state, today, passed ? nowMinutes() : toMin(draft.s), analysis.duration);
      if (start === null) {
        on = false;
        message = passed ? '今天剩下的时间不够了，先存成待排' : '今天排满了，先存成待排';
      } else {
        s = hm(start);
        e = hm(start + analysis.duration);
        message = passed
          ? `这个点今天已经过了，已排到 ${s}–${e}`
          : `原定冲突，已排到 ${s}–${e}`;
      }
    }

    const task: Task = {
      id: newId('t'),
      t: draft.t,
      s,
      e,
      k: draft.k,
      m: draft.m || '自定义',
      min: draft.min,
      days: draft.days,
      on,
      remind: draft.remind,
    };
    update((prev) => addTask(prev, task));
    const tail = [
      fixed ? '结束时间已补齐' : '',
      analysis.tips[0] ?? '',
    ].filter(Boolean);
    setNotice(tail.length ? `${message}（${tail.join('；')}）` : message);
  };

  /** 只提交改过的字段。 */
  const saveTemplate = (item: PlanItem, draft: Draft, fixed: boolean) => {
    const patch: PlanEdit = {};
    if (draft.s !== item.s) patch.s = draft.s;
    if (draft.e !== item.e) patch.e = draft.e;
    if (draft.t !== item.t) patch.t = draft.t;
    if (draft.k !== item.k) patch.k = draft.k;
    if (draft.m !== item.m) patch.m = draft.m;
    if (draft.remind !== remindOf(item)) patch.remind = draft.remind;
    const minChanged = draft.min !== minOf(state, item);

    if (Object.keys(patch).length === 0 && !minChanged) {
      setNotice('没改动');
    } else {
      update((prev) => {
        const next =
          Object.keys(patch).length > 0 ? updatePlanEdit(prev, table, item.id, patch) : prev;
        return minChanged ? setMin(next, item.id, draft.min) : next;
      });
      setNotice(fixed ? '改好了，结束时间已补齐' : '改好了');
      // 记今天确认过表。
      markPlanMade(build(store.state, 'wk').length);
    }
    setEditingId(null);
  };

  const handlePlace = (id: string) => {
    const result = placeTask(state, id, today);
    update(() => result.state);
    setNotice(result.message);
  };

  /** 整张表恢复默认。 */
  const resetTable = () => {
    const beforeEdits = state.planEdit[table] ?? {};
    const ids = Object.keys(beforeEdits);
    if (!ids.length) return;
    const beforeMin = state.min;
    update((prev) => resetPlanTable(prev, table));
    setEditingId(null);
    setNotice(`这张表的 ${ids.length} 处改动已还原成默认`, {
      label: '撤销',
      run: () =>
        update((prev) => {
          const min = { ...prev.min };
          for (const id of ids) {
            const value = beforeMin[id];
            if (value === undefined || min[id] !== undefined) continue;
            min[id] = value;
          }
          return { ...prev, min, planEdit: { ...prev.planEdit, [table]: beforeEdits } };
        }),
    });
  };

  // 一行时间块：编辑表单或只读行。
  const renderItem = (item: PlanItem): ReactNode =>
    editingId === item.id ? (
      <TaskForm
        key={item.id}
        initial={{
          t: item.t,
          s: item.s,
          e: item.e,
          k: item.k,
          m: item.m,
          min: minOf(state, item) === '—' ? '' : minOf(state, item),
          days: [],
          remind: remindOf(item),
        }}
        submitLabel="保存"
        onInvalid={() => setNotice('内容不能为空')}
        onCancel={() => setEditingId(null)}
        onSubmit={(draft, fixed) => saveTemplate(item, draft, fixed)}
      />
    ) : (
      <PlanRow
        key={item.id}
        times={item.e !== item.s ? [item.s, item.e] : [item.s]}
        title={item.t}
        tags={
          <>
            <span className={`tag tag-${item.k}`}>{KIND[item.k]}</span>
            {item.only && <span className="tag tag-custom">{daysLabel(item.only)}</span>}
            {item.ed && <span className="tag tag-custom">已改</span>}
          </>
        }
        meta={[item.m, minOf(state, item) !== '—' ? `最低：${minOf(state, item)}` : '']
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            <button type="button" className="btn btn-sm" onClick={() => setEditingId(item.id)}>
              改
            </button>
            {item.ed && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  update((prev) => resetPlanItem(prev, table, item.id));
                  setNotice('已还原成默认');
                }}
              >
                还原
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                update((prev) => deletePlanItem(prev, table, item.id));
                setNotice('已删掉这块，可在下方还原');
              }}
            >
              删
            </button>
          </>
        }
      />
    );

  return (
    <>
      <div className="section-head">
        <div>
          <h2>计划表</h2>
          <p className="hint">
            {items.length} 个时间块 · {mustCount} 条必做
          </p>
        </div>
        <div className="segmented">
          {(['wk', 'rest'] as PlanTable[]).map((key) => (
            <button
              key={key}
              type="button"
              className={table === key ? 'on' : ''}
              onClick={() => {
                setTable(key);
                setEditingId(null);
              }}
            >
              {key === 'wk' ? '工作日' : '休息日'}
            </button>
          ))}
        </div>
      </div>

      <Toast items={notices} />

      <div className="section-head">
        <div>
          <h2>时间表</h2>
          <p className="hint">改完自动保存，明天起按新表走。</p>
        </div>
        {Object.keys(edits).length > 0 && (
          <button type="button" className="btn btn-sm" onClick={resetTable}>
            整表还原
          </button>
        )}
      </div>

      {PARTS.map((part) => {
        const group = items.filter((item) => partOf(item.s) === part.id);
        if (!group.length) return null;
        // 编辑中的段强制展开；没开过的一律先折着。
        const foldedNow = folded[part.id] ?? true;
        const isFolded = foldedNow && !group.some((item) => item.id === editingId);
        const must = group.filter((item) => isMust(item)).length;
        return (
          <section className="plan-part" key={part.id}>
            <button
              type="button"
              className="part-toggle"
              aria-expanded={!isFolded}
              aria-controls={isFolded ? undefined : `part-${part.id}`}
              onClick={() => {
                // 有表单开着时，点标题先关表单。
                if (group.some((item) => item.id === editingId)) {
                  setEditingId(null);
                  setFolded({ ...folded, [part.id]: true });
                  return;
                }
                setFolded({ ...folded, [part.id]: !foldedNow });
              }}
            >
              <span className="part-name">{part.label}</span>
              <span className="part-range">{part.range}</span>
              <span className="part-count">
                {group.length} 块{must > 0 ? ` · ${must} 必做` : ''}
              </span>
              <span className={`part-caret${isFolded ? ' folded' : ''}`} aria-hidden="true">
                ⌄
              </span>
            </button>
            {!isFolded && (
              <ul className="list" id={`part-${part.id}`}>
                {group.map(renderItem)}
              </ul>
            )}
          </section>
        );
      })}

      {deletedIds.length > 0 && (
        <div className="deleted-block">
          <p className="hint">被删掉的块（{deletedIds.length}）</p>
          <ul className="list">
            {deletedIds.map((id) => {
              const base = baseTable(table).find((x) => x.id === id);
              if (!base) return null;
              return (
                <PlanRow
                  key={id}
                  off
                  times={[base.s]}
                  title={base.t}
                  meta="已替换"
                  actions={
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        update((prev) => resetPlanItem(prev, table, id));
                        setNotice('已还原');
                      }}
                    >
                      还原
                    </button>
                  }
                />
              );
            })}
          </ul>
        </div>
      )}

      <div className="section-head section-gap">
        <div>
          <h2>我加的任务</h2>
          <p className="hint">{state.tasks.length} 条</p>
        </div>
      </div>

      <ul className="list">
        {state.tasks.length === 0 && (
          <li className="hint plan-empty">
            <CatFace tone="cream" mood="sleepy" size={34} />
            还没加过任务。
          </li>
        )}
        {state.tasks.map((task) =>
          editingTaskId === task.id ? (
            <TaskForm
              key={task.id}
              initial={{
                t: task.t,
                s: task.s,
                e: task.e,
                k: task.k ?? 'flex',
                m: task.m ?? '',
                min: task.min ?? '',
                days: task.days ?? [],
                remind: remindOf(task),
              }}
              submitLabel="保存"
              onInvalid={() => setNotice('内容不能为空')}
              onCancel={() => setEditingTaskId(null)}
              onSubmit={(draft, fixed) => {
                update((prev) =>
                  updateTask(prev, task.id, {
                    t: draft.t,
                    s: draft.s,
                    e: draft.e,
                    k: draft.k,
                    m: draft.m || '自定义',
                    min: draft.min,
                    days: draft.days,
                    remind: draft.remind,
                  }),
                );
                setEditingTaskId(null);
                setNotice(fixed ? '改好了，结束时间已补齐' : '改好了');
              }}
            />
          ) : (
            <PlanRow
              key={task.id}
              times={[task.s, task.e]}
              title={task.t}
              tags={
                <>
                  <span className={`tag tag-${task.k ?? 'flex'}`}>{KIND[task.k ?? 'flex']}</span>
                  {task.on === false && <span className="tag tag-custom">待排</span>}
                </>
              }
              meta={`${task.m || '自定义'} · ${daysLabel(task.days ?? [])} · 最低：${task.min || '—'}`}
              actions={
                <>
                  <button type="button" className="btn btn-sm" onClick={() => handlePlace(task.id)}>
                    排进今天
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setEditingTaskId(task.id)}
                  >
                    改
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label={`删除任务 ${task.t}`}
                    onClick={() => {
                      // 撤销只补回这一条。
                      // 不连带别的改动。
                      const cut = detachTask(state, task.id);
                      const removed = cut.removed;
                      if (!removed) return;
                      update(() => cut.state);
                      setNotice('任务已删，历史打卡也一起清了', {
                        label: '撤销',
                        run: () => update((prev) => restoreTask(prev, removed)),
                      });
                    }}
                  >
                    删
                  </button>
                </>
              }
            />
          ),
        )}
      </ul>

      <TaskForm
        asCard
        title="加一条任务"
        submitLabel="排进时间表"
        hint="一天都不选等于每天都排。"
        showDays
        autoReset
        initial={{
          t: '',
          s: '09:00',
          e: '09:30',
          k: 'flex',
          m: '',
          min: '',
          days: [...WEEK_ORDER],
          remind: 1,
        }}
        onSubmit={handleAdd}
        onInvalid={() => setNotice('先写一句要做什么')}
      />

      <footer className="foot">
        <span>计划改完会自动保存。</span>
        <span>任务按星期几重复，换到别的日子也能用。</span>
      </footer>
    </>
  );
}
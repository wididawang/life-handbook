import { useState } from 'react';
import { newId } from '../../core/ids';
import {
  addTask,
  deletePlanItem,
  placeTask,
  removeTask,
  resetPlanItem,
  setMin,
  updatePlanEdit,
  updateTask,
} from '../../core/mutations';
import { analyzeTask, baseTable, build, findFree, isMust, minOf } from '../../core/plan';
import type { LifeStore } from '../../core/store';
import { WEEKDAY_LABELS, hm, nowMinutes, parseKey, toMin } from '../../core/time';
import type { PlanEdit, PlanItem, PlanTable, Task, TaskKind, Weekday } from '../../core/types';
import { useTodayKey } from '../../core/useToday';
import { KIND } from '../../data/builtin';
import AiPlanner from './AiPlanner';
import './plan.css';

const KIND_KEYS = Object.keys(KIND) as TaskKind[];
const SHORT_DAYS = ['日', '一', '二', '三', '四', '五', '六'];
const DAY_ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

interface Draft {
  t: string;
  s: string;
  e: string;
  k: TaskKind;
  m: string;
  min: string;
  days: Weekday[];
}

const daysLabel = (days: Weekday[]): string =>
  days.length === 0 || days.length === 7
    ? '每天'
    : [...days].sort((a, b) => a - b).map((d) => `周${SHORT_DAYS[d]}`).join(' ');

/**
 * 编辑模板块、编辑自定义任务、新增任务共用一个表单，
 * 省的三个表单各写一遍同样的字段。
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
  onNotice,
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
  onSubmit: (draft: Draft) => void;
  onInvalid?: () => void;
  onNotice?: (text: string) => void;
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
    // 结束早于开始会让这块在时间表里倒着排，而且到点自动补勾也认不出它，直接补成 30 分钟。
    let { s, e } = draft;
    if (toMin(e) <= toMin(s)) {
      e = hm(toMin(s) + 30);
      onNotice?.(`结束早于开始，已按 ${s} 起 30 分钟补上`);
    }
    onSubmit({ ...draft, t: title, m: draft.m.trim(), min: draft.min.trim(), s, e });
    if (autoReset) setDraft({ ...draft, t: '', min: '' });
  };

  const fields = (
    <div className="form-grid">
      <label className="field field-wide">
        <span>做什么</span>
        <input
          value={draft.t}
          onChange={(e) => set('t', e.target.value)}
          placeholder="比如 英语听力 15 分钟"
        />
      </label>
      <label className="field">
        <span>开始</span>
        <input type="time" value={draft.s} onChange={(e) => set('s', e.target.value)} />
      </label>
      <label className="field">
        <span>结束</span>
        <input type="time" value={draft.e} onChange={(e) => set('e', e.target.value)} />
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
          onChange={(e) => set('m', e.target.value)}
          placeholder="自定义"
        />
      </label>
      <label className="field field-wide">
        <span>最低线</span>
        <input
          value={draft.min}
          onChange={(e) => set('min', e.target.value)}
          placeholder={asCard ? '做到多少也算' : '留空表示用默认'}
        />
      </label>
      {showDays && (
        <div className="field field-wide">
          <span>哪天</span>
          <div className="day-chips">
            {DAY_ORDER.map((d) => (
              <button
                key={d}
                type="button"
                className={`chip${draft.days.includes(d) ? ' on' : ''}`}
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
  const [notice, setNotice] = useState('');

  // 页面开着跨过零点时，「排进今天」要排到新的今天，而不是昨天。
  const today = parseKey(useTodayKey());
  const items = build(state, table);
  const edits = state.planEdit[table] ?? {};
  const deletedIds = Object.keys(edits).filter((id) => edits[id]?.del);
  const mustCount = items.filter((it) => isMust(it)).length;

  const handleAdd = (draft: Draft) => {
    const analysis = analyzeTask(state, today, draft.s, draft.e, draft.m || '自定义');
    let { s, e } = draft;
    let on = true;
    let message = '已排进时间表';

    // 加进来的块如果今天已经过了，到点自动补勾会马上把它记成完成，等于白送一个勾。
    // 这种情况直接排到今天的下一个空档；排不下就先存成待排。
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
    };
    update((prev) => addTask(prev, task));
    setNotice(message + (analysis.tips.length ? `（${analysis.tips[0]}）` : ''));
  };

  /** 只提交真正改过的字段，避免「点开再保存」也留下一条修改记录。 */
  const saveTemplate = (item: PlanItem, draft: Draft) => {
    const patch: PlanEdit = {};
    if (draft.s !== item.s) patch.s = draft.s;
    if (draft.e !== item.e) patch.e = draft.e;
    if (draft.t !== item.t) patch.t = draft.t;
    if (draft.k !== item.k) patch.k = draft.k;
    if (draft.m !== item.m) patch.m = draft.m;
    const minChanged = draft.min !== minOf(state, item);

    if (Object.keys(patch).length === 0 && !minChanged) {
      setNotice('没改动');
    } else {
      update((prev) => {
        const next =
          Object.keys(patch).length > 0 ? updatePlanEdit(prev, table, item.id, patch) : prev;
        return minChanged ? setMin(next, item.id, draft.min) : next;
      });
      setNotice('改好了');
    }
    setEditingId(null);
  };

  const handlePlace = (id: string) => {
    const result = placeTask(state, id, today);
    update(() => result.state);
    setNotice(result.message);
  };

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

      {notice && <p className="notice">{notice}</p>}

      <AiPlanner store={store} onNotice={setNotice} />

      <div className="section-head">
        <div>
          <h2>时间表</h2>
          <p className="hint">改完自动保存，明天起按新表走。</p>
        </div>
      </div>

      <ul className="list">
        {items.map((item) =>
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
              }}
              submitLabel="保存"
              onInvalid={() => setNotice('内容不能为空')}
              onNotice={setNotice}
              onCancel={() => setEditingId(null)}
              onSubmit={(draft) => saveTemplate(item, draft)}
            />
          ) : (
            <li key={item.id} className="item">
              <div className="item-time">
                <span>{item.s}</span>
                {item.e !== item.s && <span>{item.e}</span>}
              </div>
              <div className="item-body">
                <div className="item-title">
                  <span>{item.t}</span>
                  <span className={`tag tag-${item.k}`}>{KIND[item.k]}</span>
                  {item.only && <span className="tag tag-custom">{daysLabel(item.only)}</span>}
                  {item.ed && <span className="tag tag-custom">已改</span>}
                </div>
                <div className="item-meta">
                  {item.m} · 最低：{minOf(state, item)}
                </div>
              </div>
              <div className="item-actions">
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
              </div>
            </li>
          ),
        )}
      </ul>

      {deletedIds.length > 0 && (
        <div className="deleted-block">
          <p className="hint">被删掉的块（{deletedIds.length}）</p>
          <ul className="list">
            {deletedIds.map((id) => {
              const base = baseTable(table).find((x) => x.id === id);
              if (!base) return null;
              return (
                <li key={id} className="item item-off">
                  <div className="item-time">{base.s}</div>
                  <div className="item-body">
                    <div className="item-title">
                      <span>{base.t}</span>
                    </div>
                    <div className="item-meta">已替换</div>
                  </div>
                  <div className="item-actions">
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
                  </div>
                </li>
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
        {state.tasks.length === 0 && <li className="hint">还没加过任务。</li>}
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
              }}
              submitLabel="保存"
              onInvalid={() => setNotice('内容不能为空')}
              onNotice={setNotice}
              onCancel={() => setEditingTaskId(null)}
              onSubmit={(draft) => {
                update((prev) =>
                  updateTask(prev, task.id, {
                    t: draft.t,
                    s: draft.s,
                    e: draft.e,
                    k: draft.k,
                    m: draft.m || '自定义',
                    min: draft.min,
                    days: draft.days,
                  }),
                );
                setEditingTaskId(null);
                setNotice('改好了');
              }}
            />
          ) : (
            <li key={task.id} className="item">
              <div className="item-time">
                <span>{task.s}</span>
                <span>{task.e}</span>
              </div>
              <div className="item-body">
                <div className="item-title">
                  <span>{task.t}</span>
                  <span className={`tag tag-${task.k ?? 'flex'}`}>{KIND[task.k ?? 'flex']}</span>
                  {task.on === false && <span className="tag tag-custom">待排</span>}
                </div>
                <div className="item-meta">
                  {task.m || '自定义'} · {daysLabel(task.days ?? [])} · 最低：{task.min || '—'}
                </div>
              </div>
              <div className="item-actions">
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
                  onClick={() => {
                    update((prev) => removeTask(prev, task.id));
                    setNotice('任务已删');
                  }}
                >
                  删
                </button>
              </div>
            </li>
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
        initial={{ t: '', s: '09:00', e: '09:30', k: 'flex', m: '', min: '', days: DAY_ORDER }}
        onSubmit={handleAdd}
        onInvalid={() => setNotice('先写一句要做什么')}
        onNotice={setNotice}
      />

      <footer className="foot">
        <span>计划改完会自动保存。</span>
        <span>任务按星期几重复，换到别的日子也能用。</span>
      </footer>
    </>
  );
}
import { useState } from 'react';
import { KIND } from '../data/builtin';
import type { PlanItem, PlanTable, Task, TaskKind, Weekday } from '../data/types';
import {
  addTask,
  deletePlanItem,
  placeTask,
  removeTask,
  resetPlanItem,
  setMin,
  updatePlanEdit,
  updateTask,
} from '../lib/mutations';
import { analyzeTask, baseTable, build, findFree, isMust, minOf } from '../lib/plan';
import { WEEKDAY_LABELS, hm, parseKey, toMin, todayKey } from '../lib/time';
import type { LifeStore } from '../lib/useLifeState';
import AiPlanner from '../components/AiPlanner';

const KIND_KEYS = Object.keys(KIND) as TaskKind[];
const SHORT_DAYS = ['日', '一', '二', '三', '四', '五', '六'];

function newId(prefix: string): string {
  return prefix + Date.now().toString(36);
}

function daysLabel(days?: Weekday[]): string {
  if (!days || days.length === 0 || days.length === 7) return '每天';
  return [...days].sort((a, b) => a - b).map((d) => `周${SHORT_DAYS[d]}`).join(' ');
}

interface TaskDraft {
  t: string;
  s: string;
  e: string;
  k: TaskKind;
  m: string;
  min: string;
  days: Weekday[];
}

function TemplateEditForm({
  item,
  minimum,
  onSave,
  onCancel,
}: {
  item: PlanItem;
  minimum: string;
  onSave: (draft: TaskDraft) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(item.t);
  const [start, setStart] = useState(item.s);
  const [end, setEnd] = useState(item.e);
  const [kind, setKind] = useState<TaskKind>(item.k);
  const [module, setModule] = useState(item.m);
  const [min, setMinValue] = useState(minimum === '—' ? '' : minimum);

  return (
    <li className="item item-form">
      <div className="form-grid">
        <label className="field field-wide">
          <span>做什么</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>开始</span>
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field">
          <span>结束</span>
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label className="field">
          <span>性质</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as TaskKind)}>
            {KIND_KEYS.map((k) => (
              <option key={k} value={k}>
                {KIND[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>模块</span>
          <input value={module} onChange={(e) => setModule(e.target.value)} />
        </label>
        <label className="field field-wide">
          <span>最低线</span>
          <input value={min} onChange={(e) => setMinValue(e.target.value)} placeholder="留空表示用默认" />
        </label>
      </div>
      <div className="form-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onSave({ t: title.trim(), s: start, e: end, k: kind, m: module.trim(), min, days: [] })}
        >
          保存
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          取消
        </button>
      </div>
    </li>
  );
}

function TaskEditForm({
  task,
  onSave,
  onCancel,
}: {
  task: Task;
  onSave: (patch: Partial<Task>) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(task.t);
  const [start, setStart] = useState(task.s);
  const [end, setEnd] = useState(task.e);
  const [kind, setKind] = useState<TaskKind>(task.k ?? 'flex');
  const [module, setModule] = useState(task.m ?? '');
  const [min, setMinValue] = useState(task.min ?? '');

  return (
    <li className="item item-form">
      <div className="form-grid">
        <label className="field field-wide">
          <span>做什么</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>开始</span>
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field">
          <span>结束</span>
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label className="field">
          <span>性质</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as TaskKind)}>
            {KIND_KEYS.map((k) => (
              <option key={k} value={k}>
                {KIND[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>模块</span>
          <input value={module} onChange={(e) => setModule(e.target.value)} />
        </label>
        <label className="field field-wide">
          <span>最低线</span>
          <input value={min} onChange={(e) => setMinValue(e.target.value)} />
        </label>
      </div>
      <div className="form-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            onSave({
              t: title.trim(),
              s: start,
              e: end,
              k: kind,
              m: module.trim() || '自定义',
              min,
            })
          }
        >
          保存
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          取消
        </button>
      </div>
    </li>
  );
}

function AddTaskForm({ onAdd }: { onAdd: (draft: TaskDraft) => void }) {
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('09:30');
  const [kind, setKind] = useState<TaskKind>('flex');
  const [module, setModule] = useState('');
  const [min, setMinValue] = useState('');
  const [days, setDays] = useState<Weekday[]>([0, 1, 2, 3, 4, 5, 6]);

  const toggleDay = (d: Weekday) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  return (
    <div className="card form-card">
      <h3>加一条任务</h3>
      <div className="form-grid">
        <label className="field field-wide">
          <span>做什么</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="比如 英语听力 15 分钟"
          />
        </label>
        <label className="field">
          <span>开始</span>
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field">
          <span>结束</span>
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label className="field">
          <span>性质</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as TaskKind)}>
            {KIND_KEYS.map((k) => (
              <option key={k} value={k}>
                {KIND[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>模块</span>
          <input value={module} onChange={(e) => setModule(e.target.value)} placeholder="自定义" />
        </label>
        <label className="field field-wide">
          <span>最低线</span>
          <input value={min} onChange={(e) => setMinValue(e.target.value)} placeholder="做到多少也算" />
        </label>
        <div className="field field-wide">
          <span>哪天</span>
          <div className="day-chips">
            {([1, 2, 3, 4, 5, 6, 0] as Weekday[]).map((d) => (
              <button
                key={d}
                type="button"
                className={`chip${days.includes(d) ? ' on' : ''}`}
                onClick={() => toggleDay(d)}
              >
                {WEEKDAY_LABELS[d]}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="form-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            if (!title.trim()) return;
            onAdd({ t: title.trim(), s: start, e: end, k: kind, m: module.trim(), min, days });
            setTitle('');
            setMinValue('');
          }}
        >
          排进时间表
        </button>
        <span className="hint">一天都不选等于每天都排。</span>
      </div>
    </div>
  );
}

export default function PlanPage({ store }: { store: LifeStore }) {
  const { state, update } = store;
  const [table, setTable] = useState<PlanTable>('wk');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const today = parseKey(todayKey());
  const items = build(state, table);
  const edits = state.planEdit[table] ?? {};
  const deletedIds = Object.keys(edits).filter((id) => edits[id]?.del);
  const mustCount = items.filter((it) => isMust(it)).length;

  const handleAdd = (draft: TaskDraft) => {
    const analysis = analyzeTask(state, today, draft.s, draft.e, draft.m || '自定义');
    let { s, e } = draft;
    let on = true;
    let message = '已排进时间表';

    if (analysis.hit.length) {
      const start = findFree(state, today, toMin(draft.s), analysis.duration);
      if (start === null) {
        on = false;
        message = '今天排满了，先存成待排';
      } else {
        s = hm(start);
        e = hm(start + analysis.duration);
        message = `原定冲突，已排到 ${s}–${e}`;
      }
    }

    const task: Task = {
      id: newId('t'),
      t: draft.t,
      s,
      e,
      k: draft.k,
      m: draft.m || '自定义',
      min: draft.min.trim(),
      days: draft.days,
      on,
    };
    update((prev) => addTask(prev, task));
    setNotice(message + (analysis.tips.length ? `（${analysis.tips[0]}）` : ''));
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
          <button
            type="button"
            className={table === 'wk' ? 'on' : ''}
            onClick={() => {
              setTable('wk');
              setEditingId(null);
            }}
          >
            工作日
          </button>
          <button
            type="button"
            className={table === 'rest' ? 'on' : ''}
            onClick={() => {
              setTable('rest');
              setEditingId(null);
            }}
          >
            休息日
          </button>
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
            <TemplateEditForm
              key={item.id}
              item={item}
              minimum={minOf(state, item)}
              onCancel={() => setEditingId(null)}
              onSave={(draft) => {
                if (!draft.t) {
                  setNotice('内容不能为空');
                  return;
                }
                update((prev) =>
                  setMin(
                    updatePlanEdit(prev, table, item.id, {
                      s: draft.s,
                      e: draft.e,
                      t: draft.t,
                      k: draft.k,
                      m: draft.m,
                    }),
                    item.id,
                    draft.min,
                  ),
                );
                setEditingId(null);
                setNotice('改好了');
              }}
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
                  {item.only && (
                    <span className="tag tag-custom">
                      {item.only.includes(1) ? '周一/三/五' : '周二/四'}
                    </span>
                  )}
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
            <TaskEditForm
              key={task.id}
              task={task}
              onCancel={() => setEditingTaskId(null)}
              onSave={(patch) => {
                if (!patch.t) {
                  setNotice('内容不能为空');
                  return;
                }
                update((prev) => updateTask(prev, task.id, patch));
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
                  {task.m || '自定义'} · {daysLabel(task.days)} · 最低：{task.min || '—'}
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

      <AddTaskForm onAdd={handleAdd} />

      <footer className="foot">
        <span>计划改完会自动保存。</span>
        <span>任务按星期几重复，换到别的日子也能用。</span>
      </footer>
    </>
  );
}

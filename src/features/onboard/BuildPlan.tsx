import { useState } from 'react';
import { newId } from '../../core/ids';
import { addTask, deletePlanItem, updatePlanEdit } from '../../core/mutations';
import { build } from '../../core/plan';
import { generatePlan, HABITS, type HabitId, type PlanAnswers } from '../../core/planGen';
import type { LifeStore } from '../../core/store';
import { WEEKDAY_LABELS } from '../../core/time';
import type { PlanEdit, PlanItem, TaskKind } from '../../core/types';
import { markPlanMade } from '../../core/yesterday';
import { KIND } from '../../data/builtin';
import TimeField from '../plan/TimeField';
import { markBuilt } from './flag';
import './onboard.css';

interface Props {
  store: LifeStore;
  onDone: () => void;
}

const STEPS = ['作息', '上班', '习惯', '你的表'];
const KIND_KEYS = Object.keys(KIND) as TaskKind[];

/** 一行时间块：点「改」就地展开成三行，改完直接写进计划表。 */
function Row({
  item,
  store,
  table,
  onEdit,
  editing,
  onClose,
}: {
  item: PlanItem;
  store: LifeStore;
  table: 'wk' | 'rest';
  editing: boolean;
  onEdit: () => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(item.t);
  const [start, setStart] = useState(item.s);
  const [end, setEnd] = useState(item.e);
  const [kind, setKind] = useState<TaskKind>(item.k);

  const save = (): void => {
    const patch: PlanEdit = {};
    if (title.trim() && title.trim() !== item.t) patch.t = title.trim();
    if (start !== item.s) patch.s = start;
    if (end !== item.e) patch.e = end;
    if (kind !== item.k) patch.k = kind;
    if (Object.keys(patch).length)
      store.update((prev) => updatePlanEdit(prev, table, item.id, patch));
    onClose();
  };

  if (!editing) {
    return (
      <li className="wb-row">
        <span className="wb-time">
          {item.s}
          {item.e !== item.s ? `–${item.e}` : ''}
        </span>
        <span className="wb-title">{item.t}</span>
        <button type="button" className="btn btn-sm" onClick={onEdit}>
          改
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => store.update((prev) => deletePlanItem(prev, table, item.id))}
        >
          删
        </button>
      </li>
    );
  }

  return (
    <li className="wb-row wb-edit">
      <input
        className="wb-input"
        value={title}
        maxLength={30}
        onChange={(e) => setTitle(e.target.value)}
        aria-label="这块做什么"
      />
      <div className="wb-times">
        <TimeField value={start} title="开始时间" onChange={setStart} />
        <TimeField value={end} title="结束时间" onChange={setEnd} />
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as TaskKind)}
          aria-label="性质"
        >
          {KIND_KEYS.map((k) => (
            <option key={k} value={k}>
              {KIND[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="wb-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={save}>
          保存
        </button>
        <button type="button" className="btn btn-sm" onClick={onClose}>
          取消
        </button>
      </div>
    </li>
  );
}

/** 第四屏：把刚生成的表摆出来，一块一块改，改到合适为止。 */
function BlockListEditor({ store, table }: { store: LifeStore; table: 'wk' | 'rest' }) {
  const items = build(store.state, table);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('20:00');
  const [end, setEnd] = useState('20:30');

  const add = (): void => {
    const text = title.trim();
    if (!text) return;
    store.update((prev) =>
      addTask(prev, {
        id: newId('t'),
        t: text,
        s: start,
        e: end,
        k: 'flex',
        m: '自定义',
        days: [],
        on: true,
      }),
    );
    setTitle('');
    setAdding(false);
  };

  return (
    <div className="wb-list-wrap">
      <ul className="wb-list">
        {items.map((item) => (
          <Row
            key={item.id}
            item={item}
            store={store}
            table={table}
            editing={editing === item.id}
            onEdit={() => setEditing(item.id)}
            onClose={() => setEditing(null)}
          />
        ))}
      </ul>
      {adding ? (
        <div className="wb-add">
          <input
            className="wb-input"
            value={title}
            maxLength={30}
            placeholder="比如 晚饭后散步"
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="wb-times">
            <TimeField value={start} title="开始时间" onChange={setStart} />
            <TimeField value={end} title="结束时间" onChange={setEnd} />
          </div>
          <div className="wb-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={add}>
              加进表里
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setAdding(false)}>
              取消
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-sm wb-more" onClick={() => setAdding(true)}>
          + 再加一块
        </button>
      )}
    </div>
  );
}

/** 四屏建表：问几个问题长出表，最后一块一块自己调。 */
export default function BuildPlan({ store, onDone }: Props) {
  const [step, setStep] = useState(0);
  const [table, setTable] = useState<'wk' | 'rest'>('wk');
  const [answers, setAnswers] = useState<PlanAnswers>({
    wake: '06:40',
    sleep: '22:30',
    leave: '07:30',
    home: '18:00',
    lunch: 1,
    rest: 'double',
    habits: ['exercise', 'read'],
  });

  const set = <K extends keyof PlanAnswers>(key: K, value: PlanAnswers[K]) =>
    setAnswers((prev) => ({ ...prev, [key]: value }));

  const toggleHabit = (id: HabitId): void =>
    setAnswers((prev) => ({
      ...prev,
      habits: prev.habits.includes(id) ? prev.habits.filter((x) => x !== id) : [...prev.habits, id],
    }));

  /** 进第四屏时先按答案长出一张表，后面的改动都只是在这张表上微调。 */
  const makeTable = (): void => {
    const gen = generatePlan(answers);
    store.update((prev) => ({
      ...prev,
      planEdit: gen.planEdit,
      restDays: gen.restDays,
      // 之前删掉的块跟着新表一起回来，否则新表里还是会缺。
      min: {},
    }));
    setStep(3);
  };

  const finish = (): void => {
    markPlanMade(build(store.state, 'wk').length);
    markBuilt();
    onDone();
  };

  return (
    <div className="build" role="dialog" aria-modal="true" aria-label="建一张自己的表">
      <div className={`build-card${step === 3 ? ' build-wide' : ''}`}>
        <p className="build-kicker">第一次用，先排一张自己的表</p>
        <h1 className="build-title">{STEPS[step]}</h1>
        <div className="build-dots" aria-hidden="true">
          {STEPS.map((label, i) => (
            <span key={label} className={i === step ? 'on' : i < step ? 'past' : ''} />
          ))}
        </div>

        {step === 0 && (
          <div className="build-fields">
            <label className="field">
              <span>几点起</span>
              <TimeField value={answers.wake} title="起床时间" onChange={(v) => set('wake', v)} />
            </label>
            <label className="field">
              <span>几点睡</span>
              <TimeField value={answers.sleep} title="睡觉时间" onChange={(v) => set('sleep', v)} />
            </label>
            <p className="hint">起床、早饭、洗漱、睡前那段都会按这两个时间挪。</p>
          </div>
        )}

        {step === 1 && (
          <div className="build-fields">
            <label className="field">
              <span>几点出门</span>
              <TimeField value={answers.leave} title="出门时间" onChange={(v) => set('leave', v)} />
            </label>
            <label className="field">
              <span>几点到家</span>
              <TimeField value={answers.home} title="到家时间" onChange={(v) => set('home', v)} />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={answers.lunch === 1}
                onChange={(e) => set('lunch', e.target.checked ? 1 : 0)}
              />
              中午有午休 / 午饭时间
            </label>
            <div className="field">
              <span>哪几天休息</span>
              <div className="segmented">
                {(['double', 'single'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={answers.rest === key ? 'on' : ''}
                    onClick={() => set('rest', key)}
                  >
                    {key === 'double' ? '双休' : '单休（只休周日）'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="build-fields">
            <p className="hint">想留哪些习惯？选了就排进晚上，没选的不会占位。</p>
            <div className="build-habits">
              {HABITS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`chip${answers.habits.includes(item.id) ? ' on' : ''}`}
                  aria-pressed={answers.habits.includes(item.id)}
                  onClick={() => toggleHabit(item.id)}
                >
                  {item.label}
                  <small>{item.note}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="build-fields">
            <div className="segmented">
              {(['wk', 'rest'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={table === key ? 'on' : ''}
                  onClick={() => setTable(key)}
                >
                  {key === 'wk' ? '工作日' : `休息日（${WEEKDAY_LABELS[0]}、${WEEKDAY_LABELS[6]}）`}
                </button>
              ))}
            </div>
            <p className="hint">
              哪块不对就点「改」；缺什么就「再加一块」。以后在「计划」页也能随时改。
            </p>
            <BlockListEditor store={store} table={table} />
          </div>
        )}

        <div className="build-actions">
          {step > 0 && (
            <button type="button" className="btn" onClick={() => setStep((s) => s - 1)}>
              上一步
            </button>
          )}
          {step < 2 && (
            <button type="button" className="btn btn-primary" onClick={() => setStep((s) => s + 1)}>
              下一步
            </button>
          )}
          {step === 2 && (
            <button type="button" className="btn btn-primary" onClick={makeTable}>
              生成我的表
            </button>
          )}
          {step === 3 && (
            <button type="button" className="btn btn-primary" onClick={finish}>
              就用这张表
            </button>
          )}
        </div>

        {step < 3 && (
          <button
            type="button"
            className="build-skip"
            onClick={() => {
              markBuilt();
              onDone();
            }}
          >
            先用默认表，之后在「计划」里再改
          </button>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { generatePlan, HABITS, type HabitId, type PlanAnswers } from '../../core/planGen';
import type { LifeStore } from '../../core/store';
import { markBuilt } from './flag';
import './onboard.css';

interface Props {
  store: LifeStore;
  onDone: () => void;
}

const STEPS = ['作息', '上班', '习惯'];

/** 三屏建表：问几个问题，直接长出一张自己的计划表。 */
export default function BuildPlan({ store, onDone }: Props) {
  const [step, setStep] = useState(0);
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
      habits: prev.habits.includes(id)
        ? prev.habits.filter((x) => x !== id)
        : [...prev.habits, id],
    }));

  const finish = (usePlan: boolean): void => {
    if (usePlan) {
      const gen = generatePlan(answers);
      store.update((prev) => ({
        ...prev,
        planEdit: gen.planEdit,
        restDays: gen.restDays,
        // 之前删掉的块跟着新表一起回来，否则新表里还是会缺。
        min: {},
      }));
    }
    markBuilt();
    onDone();
  };

  return (
    <div className="build" role="dialog" aria-modal="true" aria-label="建一张自己的表">
      <div className="build-card">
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
              <input type="time" value={answers.wake} onChange={(e) => set('wake', e.target.value)} />
            </label>
            <label className="field">
              <span>几点睡</span>
              <input type="time" value={answers.sleep} onChange={(e) => set('sleep', e.target.value)} />
            </label>
            <p className="hint">起床、早饭、洗漱、睡前那段都会按这两个时间挪。</p>
          </div>
        )}

        {step === 1 && (
          <div className="build-fields">
            <label className="field">
              <span>几点出门</span>
              <input type="time" value={answers.leave} onChange={(e) => set('leave', e.target.value)} />
            </label>
            <label className="field">
              <span>几点到家</span>
              <input type="time" value={answers.home} onChange={(e) => set('home', e.target.value)} />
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

        <div className="build-actions">
          {step > 0 && (
            <button type="button" className="btn" onClick={() => setStep((s) => s - 1)}>
              上一步
            </button>
          )}
          {step < 2 ? (
            <button type="button" className="btn btn-primary" onClick={() => setStep((s) => s + 1)}>
              下一步
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => finish(true)}>
              生成我的表
            </button>
          )}
        </div>

        <button type="button" className="build-skip" onClick={() => finish(false)}>
          先用默认表，之后在「计划」里再改
        </button>
      </div>
    </div>
  );
}

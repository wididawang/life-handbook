import { useMemo, useState } from 'react';
import type { DietDay } from '../data/types';
import {
  analyzeDiet,
  applyDietTips,
  dietOf,
  mealsOf,
  MEAL_LABELS,
} from '../lib/diet';
import { resetDiet, setDiet } from '../lib/mutations';
import { WEEKDAY_LABELS } from '../lib/time';
import type { LifeStore } from '../lib/useLifeState';

function DietEditForm({
  diet,
  onSave,
  onReset,
  onCancel,
}: {
  diet: DietDay;
  onSave: (diet: DietDay) => void;
  onReset: () => void;
  onCancel: () => void;
}) {
  const [meals, setMeals] = useState<[string, string, string, string]>(mealsOf(diet));

  const setAt = (index: number, value: string) => {
    setMeals((prev) => {
      const next = [...prev] as [string, string, string, string];
      next[index] = value;
      return next;
    });
  };

  return (
    <div className="card form-card">
      <h3>今天的吃法</h3>
      {MEAL_LABELS.map((label, index) => (
        <label key={label} className="field field-wide">
          <span>{label}</span>
          <textarea
            rows={2}
            value={meals[index]}
            onChange={(e) => setAt(index, e.target.value)}
          />
        </label>
      ))}
      <div className="form-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onSave({ b: meals[0], l: meals[1], d: meals[2], s: meals[3] })}
        >
          保存
        </button>
        <button type="button" className="btn" onClick={onReset}>
          恢复默认
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          取消
        </button>
      </div>
    </div>
  );
}

export default function DietPage({ store }: { store: LifeStore }) {
  const { state, update } = store;
  const todayWeekday = new Date().getDay();
  const [weekday, setWeekday] = useState(todayWeekday);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');

  const diet = dietOf(state, weekday);
  const analysis = useMemo(() => analyzeDiet(diet), [diet]);
  const { total, tips } = analysis;

  const stats = [
    {
      label: '蛋白',
      value: total.p >= 95 ? (total.p > 135 ? '偏多' : '够') : '偏少',
      target: '',
      bad: total.p < 95 || total.p > 135,
    },
    { label: '蔬菜', value: total.veg >= 350 ? '够' : '偏少', target: '', bad: total.veg < 350 },
    { label: '主食', value: total.st >= 250 ? '够' : '偏少', target: '', bad: total.st < 250 },
    { label: '奶', value: total.da ? '✓' : '—', target: '', bad: !total.da },
    { label: '豆', value: total.so ? '✓' : '—', target: '', bad: !total.so },
    { label: '水果', value: total.f ? '✓' : '—', target: '', bad: !total.f },
    { label: '坚果', value: total.nu ? '✓' : '—', target: '', bad: !total.nu },
  ];

  const adjust = () => {
    const result = applyDietTips(diet, tips);
    if (!result.added) {
      setNotice('已经很齐了');
      return;
    }
    update((prev) => setDiet(prev, weekday, result.diet));
    setNotice(`补了 ${result.added} 处，不合适再编辑`);
  };

  return (
    <>
      <div className="section-head">
        <div>
          <h2>吃得明白，也吃得开心</h2>
          <p className="hint">按杯、碗、个、块来记，不用称克重。</p>
        </div>
      </div>

      <div className="day-chips weekday-chips">
        {([1, 2, 3, 4, 5, 6, 0] as const).map((d) => (
          <button
            key={d}
            type="button"
            className={`chip${weekday === d ? ' on' : ''}`}
            onClick={() => {
              setWeekday(d);
              setEditing(false);
            }}
          >
            {WEEKDAY_LABELS[d]}
          </button>
        ))}
      </div>

      {notice && <p className="notice">{notice}</p>}

      <section className="hero diet-hero">
        <p className="hero-kicker">今天（{WEEKDAY_LABELS[weekday]}）的吃法</p>
        <div className="stat-row">
          {stats.map((stat) => (
            <span key={stat.label} className={`stat${stat.bad ? ' stat-bad' : ''}`}>
              {stat.label} {stat.value}
              {stat.target}
            </span>
          ))}
        </div>
        <div className="tip-list">
          {tips.map((tip) => (
            <p key={tip.x}>· {tip.x}</p>
          ))}
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={adjust}>
            帮我微调
          </button>
          <button type="button" className="btn" onClick={() => setEditing((v) => !v)}>
            {editing ? '收起编辑' : '编辑'}
          </button>
        </div>
      </section>

      {editing ? (
        <DietEditForm
          key={weekday}
          diet={diet}
          onCancel={() => setEditing(false)}
          onSave={(next) => {
            update((prev) => setDiet(prev, weekday, next));
            setEditing(false);
            setNotice('保存了');
          }}
          onReset={() => {
            update((prev) => resetDiet(prev, weekday));
            setEditing(false);
            setNotice('已恢复默认');
          }}
        />
      ) : (
        <ul className="list">
          {MEAL_LABELS.map((label, index) => (
            <li key={label} className="item">
              <div className="item-time">{label}</div>
              <div className="item-body">
                <div className="meal-text">{mealsOf(diet)[index] || '还没写'}</div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="section-head section-gap">
        <div>
          <h2>七天概览</h2>
          <p className="hint">点一天可以查看和编辑。</p>
        </div>
      </div>

      <ul className="list">
        {([1, 2, 3, 4, 5, 6, 0] as const).map((d) => {
          const dayAnalysis = analyzeDiet(dietOf(state, d));
          const ok =
            dayAnalysis.total.p >= 95 &&
            dayAnalysis.total.p <= 135 &&
            dayAnalysis.total.veg >= 350;
          return (
            <li
              key={d}
              className={`item item-click${weekday === d ? ' item-current' : ''}`}
              onClick={() => {
                setWeekday(d);
                setEditing(false);
              }}
            >
              <div className="item-time">
                {WEEKDAY_LABELS[d]}
                {d === todayWeekday && <span className="hint">今天</span>}
              </div>
              <div className="item-body">
                <div className="item-meta">
                  蛋白 {dayAnalysis.total.p >= 95 && dayAnalysis.total.p <= 135 ? '够' : dayAnalysis.total.p < 95 ? '偏少' : '偏多'} · 蔬菜 {dayAnalysis.total.veg >= 350 ? '够' : '偏少'} · 主食 {dayAnalysis.total.st >= 250 ? '够' : '偏少'}
                </div>
              </div>
              <span className={`tag ${ok ? 'tag-ok' : 'tag-bad'}`}>{ok ? '达标' : '偏少'}</span>
            </li>
          );
        })}
      </ul>

      <footer className="foot">
        <span>营养估算是按常见分量粗略计算。</span>
        <span>数据只存在这个浏览器里。</span>
      </footer>
    </>
  );
}

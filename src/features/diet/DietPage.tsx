import { useMemo, useState } from 'react';
import { resetDiet, setDiet } from '../../core/mutations';
import type { LifeStore } from '../../core/store';
import { WEEKDAY_LABELS, parseKey } from '../../core/time';
import type { DietDay, Weekday } from '../../core/types';
import { useTodayKey } from '../../core/useToday';
import { analyzeDiet, applyDietTips, dietOf, isDietBalanced, MEAL_LABELS, mealsOf } from './diet';
import type { Nutrition } from './diet';
import './diet.css';

const DAYS = [1, 2, 3, 4, 5, 6, 0] as const;

const proteinLabel = (p: number): string => (p < 95 ? '偏少' : p > 135 ? '偏多' : '够');
const vegLabel = (v: number): string => (v >= 350 ? '够' : '偏少');
const stapleLabel = (st: number): string => (st >= 250 ? '够' : '偏少');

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

  const setAt = (index: number, value: string) =>
    setMeals((prev) => {
      const next = [...prev] as [string, string, string, string];
      next[index] = value;
      return next;
    });

  return (
    <div className="card form-card">
      <h3>今天的吃法</h3>
      {MEAL_LABELS.map((label, index) => (
        <label key={label} className="field field-wide">
          <span>{label}</span>
          <textarea rows={2} value={meals[index]} onChange={(e) => setAt(index, e.target.value)} />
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
  const todayWeekday = parseKey(useTodayKey()).getDay() as Weekday;
  // 没手动挑星期几时跟着「今天」走：跨过零点（或页面一直开着）不会停在昨天的星期。
  const [picked, setPicked] = useState<Weekday | null>(null);
  const weekday = picked ?? todayWeekday;
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const isToday = weekday === todayWeekday;

  const diet = dietOf(state, weekday);
  const { total, tips } = useMemo(() => analyzeDiet(diet), [diet]);

  const stats = [
    { label: '蛋白', value: proteinLabel(total.p), bad: total.p < 95 || total.p > 135 },
    { label: '蔬菜', value: vegLabel(total.veg), bad: total.veg < 350 },
    { label: '主食', value: stapleLabel(total.st), bad: total.st < 250 },
    { label: '奶', value: total.da ? '✓' : '—', bad: !total.da },
    { label: '豆', value: total.so ? '✓' : '—', bad: !total.so },
    { label: '水果', value: total.f ? '✓' : '—', bad: !total.f },
    { label: '坚果', value: total.nu ? '✓' : '—', bad: !total.nu },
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

      {notice && <p className="notice">{notice}</p>}

      <section className="hero diet-hero">
        <div className="day-chips weekday-chips">
          {DAYS.map((d) => (
            <button
              key={d}
              type="button"
              className={`chip${weekday === d ? ' on' : ''}`}
              onClick={() => {
                setPicked(d);
                setEditing(false);
              }}
            >
              {WEEKDAY_LABELS[d]}
            </button>
          ))}
        </div>
        <p className="hero-kicker">
          {isToday ? '今天的吃法' : `${WEEKDAY_LABELS[weekday]}的吃法`}
        </p>
        <div className="stat-row">
          {stats.map((stat) => (
            <span key={stat.label} className={`stat${stat.bad ? ' stat-bad' : ''}`}>
              {stat.label} {stat.value}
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
              <div className="item-time meal-label">{label}</div>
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
        {DAYS.map((d) => {
          const dayTotal: Nutrition = analyzeDiet(dietOf(state, d)).total;
          const ok = isDietBalanced(dayTotal);
          return (
            <li
              key={d}
              role="button"
              tabIndex={0}
              aria-label={`查看${WEEKDAY_LABELS[d]}的吃法`}
              className={`item item-click${weekday === d ? ' item-current' : ''}`}
              onClick={() => {
                setPicked(d);
                setEditing(false);
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                setPicked(d);
                setEditing(false);
              }}
            >
              <div className="item-time meal-label">
                {WEEKDAY_LABELS[d]}
                {d === todayWeekday && <span className="hint">今天</span>}
              </div>
              <div className="item-body">
                <div className="item-meta">
                  蛋白 {proteinLabel(dayTotal.p)} · 蔬菜 {vegLabel(dayTotal.veg)} · 主食{' '}
                  {stapleLabel(dayTotal.st)}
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
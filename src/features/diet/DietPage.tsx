import { useEffect, useMemo, useState } from 'react';
import { logWeight, resetDiet, setBody, setDiet } from '../../core/mutations';
import type { LifeStore } from '../../core/store';
import { WEEK_ORDER, WEEKDAY_LABELS, parseKey, todayKey } from '../../core/time';
import type { BodyProfile, DietDay, Weekday } from '../../core/types';
import { useTodayKey } from '../../core/useToday';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import { targetsOf } from './body';
import { coachReport } from './coach';
import {
  DIET_LIMITS,
  analyzeDiet,
  applyDietTips,
  dietOf,
  isDietBalanced,
  MEAL_LABELS,
  mealsOf,
} from './diet';
import { healthCheckedMs, loadHealthKb, onHealthKbChange, refreshHealthKb } from './healthKb';
import type { HealthKbState } from './healthKb';
import PhotoStrip from './PhotoStrip';
import LifePanel from './LifePanel';
import './diet.css';

const proteinLabel = (p: number, low: number, high: number): string =>
  p < low ? '偏少' : p > high ? '偏多' : '够';
const vegLabel = (v: number, target: number): string => (v >= target * 0.85 ? '够' : '偏少');
const stapleLabel = (st: number, target: number): string => (st >= target * 0.8 ? '够' : '偏少');

const ACT_LABELS: Record<BodyProfile['act'], string> = {
  1: '久坐（几乎不运动）',
  2: '轻度（每周 1–2 次）',
  3: '中等（每周 3–4 次）',
  4: '大（体力工作或天天练）',
};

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
          <textarea
            rows={2}
            maxLength={80}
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

/** 身体数据：第一次让用户自己填，填完才有「差多少克」这种建议。 */
function BodyCard({
  body,
  weight,
  onSave,
  onWeight,
  onClear,
}: {
  body?: BodyProfile;
  weight: number | null;
  onSave: (body: BodyProfile) => void;
  onWeight: (kg: number) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [sex, setSex] = useState<BodyProfile['sex']>(body?.sex ?? 'm');
  const [age, setAge] = useState(String(body?.age ?? 30));
  const [h, setH] = useState(String(body?.h ?? 170));
  const [w, setW] = useState(String(body?.w ?? 65));
  const [tw, setTw] = useState(String(body?.tw ?? 60));
  const [act, setAct] = useState<BodyProfile['act']>(body?.act ?? 2);
  const [weighIn, setWeighIn] = useState(weight ? String(weight) : '');

  const targets = body ? targetsOf(body) : null;

  const save = (): void => {
    // 手滑多打一位也能救回来，别拿 170 岁、66 cm 去算
    const clamp = (v: number, lo: number, hi: number): number =>
      Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
    const profile: BodyProfile = {
      sex,
      age: clamp(Number(age), 10, 100),
      h: clamp(Number(h), 100, 250),
      w: clamp(Number(w), 25, 300),
      tw: clamp(Number(tw), 25, 300),
      act,
    };
    setAge(String(profile.age));
    setH(String(profile.h));
    setW(String(profile.w));
    setTw(String(profile.tw));
    onSave(profile);
    setOpen(false);
  };

  return (
    <section className="card body-card">
      <div className="section-head body-head" onClick={() => setOpen((v) => !v)}>
        <div>
          <h3>身体数据</h3>
          <p className="hint">
            {body
              ? `${body.sex === 'm' ? '男' : '女'} · ${body.age} 岁 · ${body.h} cm · 目标 ${body.tw} kg`
              : '还没填，展开填一次。'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => !v);
          }}
        >
          {open ? '收起' : '展开'}
        </button>
      </div>

      {!open &&
        (body && targets ? (
          <p className="body-line">
            每天大约 <b>{targets.kcal}</b> kcal · 蛋白 <b>{targets.p}</b> g · 蔬菜{' '}
            <b>{targets.veg}</b> g · 碳水 <b>{targets.carb}</b> g
          </p>
        ) : (
          <p className="hint">填了才知道一天该吃多少克。</p>
        ))}

      {open && (
        <>
          {body && targets && (
            <p className="body-line">
              每天大约 <b>{targets.kcal}</b> kcal · 蛋白 <b>{targets.p}</b> g · 蔬菜{' '}
              <b>{targets.veg}</b> g · 碳水 <b>{targets.carb}</b> g
            </p>
          )}
          {body && (
            <div className="weigh-row">
              <label className="field">
                <span>今天体重（kg）</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={weighIn}
                  onChange={(e) => setWeighIn(e.target.value)}
                  placeholder="比如 64.8"
                />
              </label>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const kg = Number(weighIn);
                  if (Number.isFinite(kg) && kg > 20) onWeight(kg);
                }}
              >
                记下
              </button>
            </div>
          )}
          <p className="hint">参考值，不代替医生意见；只在本机。</p>
        </>
      )}

      {open && (
        <div className="form-grid body-form">
          <div className="field field-wide">
            <span>性别</span>
            <div className="segmented">
              {(['m', 'f'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={sex === key ? 'on' : ''}
                  onClick={() => setSex(key)}
                >
                  {key === 'm' ? '男' : '女'}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>年龄</span>
            <input
              type="number"
              inputMode="numeric"
              value={age}
              onChange={(e) => setAge(e.target.value)}
            />
          </label>
          <label className="field">
            <span>身高（cm）</span>
            <input
              type="number"
              inputMode="decimal"
              value={h}
              onChange={(e) => setH(e.target.value)}
            />
          </label>
          <label className="field">
            <span>现在体重（kg）</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={w}
              onChange={(e) => setW(e.target.value)}
            />
          </label>
          <label className="field">
            <span>期望体重（kg）</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={tw}
              onChange={(e) => setTw(e.target.value)}
            />
          </label>
          <label className="field field-wide">
            <span>活动量</span>
            <select
              value={act}
              onChange={(e) => setAct(Number(e.target.value) as BodyProfile['act'])}
            >
              {([1, 2, 3, 4] as const).map((key) => (
                <option key={key} value={key}>
                  {ACT_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={save}>
              保存
            </button>
            {body && (
              <button type="button" className="btn" onClick={onClear}>
                清掉
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** 单餐编辑：点菜名就弹出来，改一餐，不用滚回顶部。 */
function MealSheet({
  index,
  text,
  onSave,
  onClose,
}: {
  index: number;
  text: string;
  onSave: (value: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(text);
  return (
    <div className="meal-mask" data-cat-cover onClick={onClose}>
      <div
        className="meal-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`改${MEAL_LABELS[index]}`}
      >
        <p className="meal-sheet-title">改{MEAL_LABELS[index]}</p>
        <textarea
          className="meal-sheet-input"
          rows={2}
          maxLength={80}
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => onSave(value)}>
            保存
          </button>
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DietPage({ store }: { store: LifeStore }) {
  const { state, update } = store;
  const todayWeekday = parseKey(useTodayKey()).getDay() as Weekday;
  const [picked, setPicked] = useState<Weekday | null>(null);
  const [view, setView] = useState<'diet' | 'life'>('diet');
  const weekday = picked ?? todayWeekday;
  const [editing, setEditing] = useState(false);
  const [mealAt, setMealAt] = useState<number | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);
  const [kb, setKb] = useState<HealthKbState>(loadHealthKb);
  const [syncing, setSyncing] = useState(false);
  const { items: notices, say: setNotice } = useFlash(5000);
  const isToday = weekday === todayWeekday;

  const diet = dietOf(state, weekday);
  const meals = mealsOf(diet);
  const body = state.body;
  const { total, tips, targets } = useMemo(() => analyzeDiet(diet, body), [diet, body]);
  const coach = useMemo(() => coachReport(state, diet), [state, diet]);
  const slots = state.photo ?? {};

  const lastChecked = healthCheckedMs(kb.checkedAt);

  // 打开饮食页时顺手同步一次健康知识包，6 小时内不重复拉。
  useEffect(() => {
    if (lastChecked && Date.now() - lastChecked < 6 * 60 * 60 * 1000) return;
    void refreshHealthKb().then(setKb);
  }, [lastChecked]);

  // 启动时后台同步可能在页面挂载之后才拿到新版。
  useEffect(() => onHealthKbChange(setKb), []);

  const stats = targets
    ? [
        { label: '蛋白', value: `${total.p} / ${targets.p} g`, bad: total.p < targets.p * 0.85 },
        {
          label: '蔬菜',
          value: `${total.veg} / ${targets.veg} g`,
          bad: total.veg < targets.veg * 0.85,
        },
        {
          label: '碳水',
          value: `${total.st} / ${targets.carb} g`,
          bad: total.st < targets.carb * 0.7,
        },
        {
          label: '热量',
          value: `${total.kcal} / ${targets.kcal}`,
          bad: total.kcal > targets.kcal * 1.1,
        },
      ]
    : [
        {
          label: '蛋白',
          value: proteinLabel(total.p, DIET_LIMITS.proteinLow, DIET_LIMITS.proteinHigh),
          bad: total.p < DIET_LIMITS.proteinLow || total.p > DIET_LIMITS.proteinHigh,
        },
        {
          label: '蔬菜',
          value: vegLabel(total.veg, DIET_LIMITS.veg),
          bad: total.veg < DIET_LIMITS.veg,
        },
        {
          label: '主食',
          value: stapleLabel(total.st, DIET_LIMITS.staple),
          bad: total.st < DIET_LIMITS.staple,
        },
        { label: '奶', value: total.da ? '✓' : '—', bad: !total.da },
        { label: '豆', value: total.so ? '✓' : '—', bad: !total.so },
        { label: '水果', value: total.f ? '✓' : '—', bad: !total.f },
        { label: '坚果', value: total.nu ? '✓' : '—', bad: !total.nu },
      ];

  const adjust = () => {
    const before = diet;
    const result = applyDietTips(diet, tips);
    if (!result.added) {
      setNotice('已经很齐了');
      return;
    }
    update((prev) => setDiet(prev, weekday, result.diet));
    setNotice(`补了 ${result.added} 处，不合适再编辑`, {
      label: '撤销',
      run: () => update((prev) => setDiet(prev, weekday, before)),
    });
  };

  const setSlotPhotos = (slot: string, next: string[]): void => {
    update((prev) => {
      const photo = { ...(prev.photo ?? {}) };
      if (next.length) photo[slot] = next;
      else delete photo[slot];
      return { ...prev, photo };
    });
  };

  const MEAL_KEYS = ['b', 'l', 'd', 's'] as const;

  const saveMeal = (index: number, value: string): void => {
    const next: DietDay = { ...diet, [MEAL_KEYS[index]]: value.trim() };
    update((prev) => setDiet(prev, weekday, next));
    setMealAt(null);
    setNotice('保存了');
  };

  const latestWeight = useMemo(() => {
    const entries = Object.entries(state.weigh ?? {}).sort((a, b) => b[0].localeCompare(a[0]));
    return entries.length ? entries[0][1] : null;
  }, [state.weigh]);

  const sync = async (): Promise<void> => {
    setSyncing(true);
    const next = await refreshHealthKb();
    setKb(next);
    setSyncing(false);
    setNotice(next.message);
  };

  return (
    <>
      <div className="section-head">
        <div>
          <h2>{view === 'diet' ? '吃得明白，也吃得开心' : '生活状态，心里有数'}</h2>
          <p className="hint">
            {view === 'diet'
              ? '按杯/碗/个记；填了身高体重才算得出差多少。'
              : '心情、睡眠、运动、学习、消费，按需开启、只做自我观察。'}
          </p>
        </div>
      </div>

      <nav className="os-tabs" aria-label="饮食与生活状态">
        <button
          type="button"
          className={view === 'diet' ? 'on' : ''}
          aria-current={view === 'diet' ? 'true' : undefined}
          onClick={() => setView('diet')}
        >
          饮食
        </button>
        <button
          type="button"
          className={view === 'life' ? 'on' : ''}
          aria-current={view === 'life' ? 'true' : undefined}
          onClick={() => setView('life')}
        >
          生活状态
        </button>
      </nav>

      <Toast items={notices} />

      {view === 'life' && <LifePanel />}

      {view === 'diet' && (
        <>
          <BodyCard
            body={body}
            weight={latestWeight}
            onSave={(next) => {
              update((prev) => setBody(prev, next));
              setNotice('身体数据已保存，下面的建议按它来算');
            }}
            onWeight={(kg) => {
              update((prev) => logWeight(prev, todayKey(), kg));
              setNotice(`记下了 ${kg} kg`);
            }}
            onClear={() => {
              update((prev) => setBody(prev, null));
              setNotice('已清掉身体数据，回到定性建议');
            }}
          />

          <section className="hero diet-hero">
            <div className="day-chips chips-even weekday-chips">
              {WEEK_ORDER.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`chip${weekday === d ? ' on' : ''}`}
                  aria-pressed={weekday === d}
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

          {coach && (
            <section className="card coach-card">
              <div className="section-head coach-head" onClick={() => setCoachOpen((v) => !v)}>
                <div>
                  <h3>饮食分析师</h3>
                  <p className="hint">
                    体重 {coach.weight} kg · BMI {coach.bmi} ·
                    {coach.trend === null
                      ? `已记 ${coach.samples} 次`
                      : `每周 ${coach.trend > 0 ? '+' : ''}${Math.round(coach.trend * 10) / 10} kg`}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCoachOpen((v) => !v);
                  }}
                >
                  {coachOpen ? '收起' : '展开'}
                </button>
              </div>
              {coachOpen && (
                <>
                  <div className="coach-gaps">
                    {coach.gaps.map((gap) => (
                      <div key={gap.label} className="coach-gap">
                        <span>{gap.label}</span>
                        <b>
                          {gap.now} / {gap.target} {gap.unit}
                        </b>
                      </div>
                    ))}
                  </div>
                  <ul className="coach-lines">
                    {coach.lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <p className="hint">
                    健康知识包 v{kb.pack.version} ·{' '}
                    {kb.source === 'offline' ? '离线内置' : '已同步'}
                    {kb.checkedAt ? ` · ${kb.checkedAt}` : ''}
                  </p>
                  <div className="form-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void sync()}
                      disabled={syncing}
                    >
                      {syncing ? '同步中…' : '更新知识包'}
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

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
                <li key={label} className="item item-meal">
                  <div className="item-time meal-label">{label}</div>
                  <div className="item-body">
                    <button
                      type="button"
                      className="meal-text meal-text-edit"
                      aria-label={`改${label}`}
                      onClick={() => setMealAt(index)}
                    >
                      {meals[index] || '还没写'}
                      <span className="meal-edit-hint" aria-hidden="true">
                        改
                      </span>
                    </button>
                    <PhotoStrip
                      label={`${label}照片`}
                      ids={slots[`${weekday}-${index}`] ?? []}
                      onChange={(next) => setSlotPhotos(`${weekday}-${index}`, next)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {mealAt !== null && (
            <MealSheet
              index={mealAt}
              text={meals[mealAt]}
              onSave={(value) => saveMeal(mealAt, value)}
              onClose={() => setMealAt(null)}
            />
          )}

          <div className="section-head section-gap">
            <div>
              <h2>七天概览</h2>
              <p className="hint">点一天可以查看和编辑。</p>
            </div>
          </div>

          <ul className="list">
            {WEEK_ORDER.map((d) => {
              const dayTotal = analyzeDiet(dietOf(state, d), body).total;
              const ok = isDietBalanced(dayTotal, body);
              return (
                <li
                  key={d}
                  role="button"
                  tabIndex={0}
                  aria-label={`查看${WEEKDAY_LABELS[d]}的吃法`}
                  className={`item item-click item-diet${weekday === d ? ' item-current' : ''}`}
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
                      蛋白 {dayTotal.p} g · 蔬菜 {dayTotal.veg} g · 碳水 {dayTotal.st} g
                    </div>
                  </div>
                  <span className={`tag ${ok ? 'tag-ok' : 'tag-bad'}`}>
                    {ok ? '达标' : '未达标'}
                  </span>
                </li>
              );
            })}
          </ul>

          <footer className="foot">
            <span>按常见分量估算，不作医疗建议。</span>
            <span>数据只存在这台设备里。</span>
          </footer>
        </>
      )}
    </>
  );
}

// 生活状态：心情、睡眠、运动、学习、消费都按模块开启；没开的模块不渲染、不打扰。
import { useState } from 'react';
import {
  addSpend,
  removeSpend,
  updateLog,
  type LifeLog,
  type OptionalModuleId,
} from '../../core/lifeos';
import { useLifeOs } from '../../core/useLifeOs';
import { useTodayKey } from '../../core/useToday';
import { addDays, keyOf, parseKey } from '../../core/time';
import { EmptyState } from '../../ui/kit';
import './lifepanel.css';

const MOOD_WORDS = ['', '很低', '偏低', '一般', '不错', '很好'];

function Scale({
  label,
  value,
  onChange,
  words,
}: {
  label: string;
  value?: number;
  onChange: (v: number) => void;
  words?: string[];
}) {
  return (
    <div className="lifepanel-scale">
      <span className="lifepanel-scale-label">{label}</span>
      <div className="lifepanel-scale-row" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={`lifepanel-num${value === n ? ' on' : ''}`}
            aria-pressed={value === n}
            aria-label={`${label} ${n} 分${words?.[n] ? ` ${words[n]}` : ''}`}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <span className="hint lifepanel-scale-word">
        {value ? (words ? words[value] : `${value} / 5`) : '还没选'}
      </span>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  unit,
  step = 1,
  max = 1440,
}: {
  label: string;
  value?: number;
  onChange: (v: number | undefined) => void;
  unit: string;
  step?: number;
  max?: number;
}) {
  return (
    <label className="os-field">
      <span>{label}</span>
      <span className="lifepanel-num-wrap">
        <input
          type="number"
          min={0}
          max={max}
          step={step}
          inputMode="decimal"
          value={value ?? ''}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw === '') onChange(undefined);
            else {
              const n = Number(raw);
              if (Number.isFinite(n)) onChange(Math.min(max, Math.max(0, n)));
            }
          }}
        />
        <em>{unit}</em>
      </span>
    </label>
  );
}

export default function LifePanel() {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('餐饮');
  const [spendNote, setSpendNote] = useState('');
  const log: LifeLog = os.logs[date] ?? {};
  const enabled = (Object.keys(os.modules) as OptionalModuleId[]).filter((id) => os.modules[id]);
  const hasLifeModules = enabled.some((id) => id !== 'focus' && id !== 'projects');
  const isToday = date === today;

  const goMore = (): void => {
    window.dispatchEvent(new CustomEvent('lc-open-tab', { detail: 'more' }));
  };

  const set = (patch: Partial<LifeLog>): void => {
    update((prev) => updateLog(prev, date, patch));
  };

  const add = (): void => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return;
    update((prev) => addSpend(prev, date, { amount: n, category, note: spendNote }));
    setAmount('');
    setSpendNote('');
  };

  return (
    <div className="lifepanel">
      <div className="lifepanel-date">
        <button
          type="button"
          className="os-icon-btn"
          aria-label="前一天"
          onClick={() => setDate(keyOf(addDays(parseKey(date), -1)))}
        >
          ‹
        </button>
        <input
          type="date"
          aria-label="选择日期"
          value={date}
          max={today}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
        <button
          type="button"
          className="os-icon-btn"
          aria-label="后一天"
          disabled={isToday}
          onClick={() => setDate(keyOf(addDays(parseKey(date), 1)))}
        >
          ›
        </button>
        <span className="hint">{isToday ? '今天' : date}</span>
      </div>

      {!hasLifeModules && (
        <EmptyState
          title="生活状态模块都关着"
          hint="心情、睡眠、运动、学习、消费都是选填。开一个试试，不合适随时关，关掉不删数据。"
          action={
            <button type="button" className="btn btn-primary" onClick={goMore}>
              去模块中心开启
            </button>
          }
        />
      )}

      {os.modules.mood && (
        <section className="card lifepanel-card">
          <h3>现在的状态</h3>
          <p className="hint">凭感觉选，没有对错；只存在这台设备里。</p>
          <Scale
            label="心情"
            value={log.mood}
            words={MOOD_WORDS}
            onChange={(v) => set({ mood: v })}
          />
          <Scale label="精力" value={log.energy} onChange={(v) => set({ energy: v })} />
          <Scale label="压力" value={log.stress} onChange={(v) => set({ stress: v })} />
        </section>
      )}

      {os.modules.sleep && (
        <section className="card lifepanel-card">
          <h3>睡眠</h3>
          <div className="os-row">
            <NumberField
              label="睡了多久"
              value={log.sleepHours}
              unit="小时"
              step={0.5}
              max={24}
              onChange={(v) => set({ sleepHours: v })}
            />
          </div>
          <Scale
            label="睡醒感受"
            value={log.sleepQuality}
            onChange={(v) => set({ sleepQuality: v })}
          />
        </section>
      )}

      {os.modules.exercise && (
        <section className="card lifepanel-card">
          <h3>运动</h3>
          <div className="os-chip-row lifepanel-quick" role="group" aria-label="快速添加运动分钟">
            {[10, 20, 30].map((m) => (
              <button
                key={m}
                type="button"
                className="os-chip"
                onClick={() =>
                  set({
                    exerciseMin: (log.exerciseMin ?? 0) + m,
                    exerciseType: log.exerciseType || '走路',
                  })
                }
              >
                +{m} 分钟
              </button>
            ))}
          </div>
          <div className="os-row">
            <NumberField
              label="今天运动"
              value={log.exerciseMin}
              unit="分钟"
              onChange={(v) => set({ exerciseMin: v })}
            />
            <label className="os-field">
              <span>做了什么</span>
              <input
                maxLength={60}
                value={log.exerciseType ?? ''}
                placeholder="走路 / 跑步 / 力量"
                onChange={(e) => set({ exerciseType: e.target.value || undefined })}
              />
            </label>
          </div>
        </section>
      )}

      {os.modules.study && (
        <section className="card lifepanel-card">
          <h3>学习与阅读</h3>
          <div className="os-row">
            <NumberField
              label="学习"
              value={log.studyMin}
              unit="分钟"
              onChange={(v) => set({ studyMin: v })}
            />
            <NumberField
              label="阅读"
              value={log.readingPages}
              unit="页"
              max={5000}
              onChange={(v) => set({ readingPages: v })}
            />
          </div>
        </section>
      )}

      {os.modules.spend && (
        <section className="card lifepanel-card">
          <h3>今天花了几笔</h3>
          <p className="hint">只记想起来的，不做完整账本。</p>
          {(log.spend ?? []).length > 0 && (
            <ul className="lifepanel-spend-list">
              {(log.spend ?? []).map((s) => (
                <li key={s.id}>
                  <span className="os-pill">{s.category}</span>
                  <span className="lifepanel-spend-main">
                    {s.note && <b>{s.note}</b>}
                    <span className="hint">已记录</span>
                  </span>
                  <strong>¥{s.amount.toFixed(s.amount % 1 ? 2 : 0)}</strong>
                  <button
                    type="button"
                    className="os-icon-btn danger"
                    aria-label={`删除消费 ${s.amount} 元`}
                    onClick={() => update((prev) => removeSpend(prev, date, s.id))}
                  >
                    删
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="lifepanel-spend-form"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <div className="os-row">
              <label className="os-field">
                <span>金额</span>
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  inputMode="decimal"
                  value={amount}
                  placeholder="0"
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
              <label className="os-field">
                <span>类别</span>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {['餐饮', '交通', '购物', '居家', '医疗', '学习', '其他'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="os-field">
              <span>备注（选填）</span>
              <input
                maxLength={100}
                value={spendNote}
                onChange={(e) => setSpendNote(e.target.value)}
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={!(Number(amount) > 0)}>
              记一笔
            </button>
          </form>
        </section>
      )}

      {hasLifeModules && (
        <section className="card lifepanel-card">
          <h3>喝水</h3>
          <div className="lifepanel-water">
            <strong>{log.waterMl ?? 0} ml</strong>
            <div className="os-row">
              {[250, 500].map((ml) => (
                <button
                  key={ml}
                  type="button"
                  className="os-chip"
                  onClick={() => set({ waterMl: Math.min(20000, (log.waterMl ?? 0) + ml) })}
                >
                  +{ml}
                </button>
              ))}
              <button type="button" className="os-chip" onClick={() => set({ waterMl: undefined })}>
                清零
              </button>
            </div>
          </div>
        </section>
      )}

      <p className="hint lifepanel-note">
        生活记录只做自我观察，不作医疗建议；模块随时可在「更多 → 模块中心」关闭。
      </p>
    </div>
  );
}

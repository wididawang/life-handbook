// 全局快速捕获：任何一页都能一键把事放进收件箱、写条记录、加日程或建习惯。
import { useEffect, useState } from 'react';
import { addNote } from '../../core/mutations';
import { addOsEvent, addOsHabit, addOsTask, updateFinance } from '../../core/lifeos';
import {
  addTransaction,
  parseAmountToCents,
  type TxType,
} from '../../core/finance';
import type { LifeStore } from '../../core/store';
import { nowClock, todayKey } from '../../core/time';
import { useLifeOs } from '../../core/useLifeOs';
import { BottomSheet, Segmented } from '../../ui/kit';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import './quick.css';

type CaptureKind = 'task' | 'note' | 'event' | 'habit' | 'finance';

const KINDS: { id: CaptureKind; label: string }[] = [
  { id: 'task', label: '任务' },
  { id: 'note', label: '记录' },
  { id: 'event', label: '日程' },
  { id: 'habit', label: '习惯' },
  { id: 'finance', label: '记账' },
];

export default function QuickCapture({ store }: { store: LifeStore }) {
  const { os, update: updateLife } = useLifeOs();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<CaptureKind>('task');
  const [finType, setFinType] = useState<TxType>('expense');
  const [finAmount, setFinAmount] = useState('');
  const [finCategory, setFinCategory] = useState('');
  const [finNote, setFinNote] = useState('');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'normal' | 'high'>('normal');
  const [date, setDate] = useState('');
  const [start, setStart] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [tag, setTag] = useState('随记');
  const [freq, setFreq] = useState<'daily' | 'weekly'>('daily');
  const [minimum, setMinimum] = useState('');
  const { items: notices, say: setNotice } = useFlash(2400);

  useEffect(() => {
    const handler = (): void => setOpen(true);
    window.addEventListener('lc-open-capture', handler);
    return () => window.removeEventListener('lc-open-capture', handler);
  }, []);

  const reset = (): void => {
    setTitle('');
    setPriority('normal');
    setDate('');
    setStart('');
    setAllDay(false);
    setTag('随记');
    setFreq('daily');
    setMinimum('');
    setFinAmount('');
    setFinCategory('');
    setFinNote('');
  };

  const close = (): void => setOpen(false);

  const save = (): void => {
    const text = title.trim();
    const today = todayKey();
    if (kind === 'finance') {
      const cents = parseAmountToCents(finAmount);
      if (cents === null) {
        setNotice('金额写清楚一点，例如 12.50');
        return;
      }
      updateLife((prev) =>
        updateFinance(prev, (f) =>
          addTransaction(f, {
            type: finType,
            amountCents: cents,
            date: date || today,
            category:
              finCategory || (finType === 'expense' ? '其他支出' : '其他收入'),
            note: finNote,
            account: f.accounts[0],
            method: f.methods[0],
          }),
        ),
      );
      setNotice(finType === 'expense' ? '支出记下了' : '收入记下了');
      reset();
      close();
      return;
    }
    if (!text) return;
    if (kind === 'task') {
      updateLife((prev) =>
        addOsTask(prev, {
          title: text,
          priority,
          dueDate: date || undefined,
          scheduledDate: date && start ? date : undefined,
          start: date && start ? start : undefined,
        }),
      );
      setNotice('已放进收件箱');
    } else if (kind === 'note') {
      store.update((prev) => addNote(prev, today, text, tag.trim() || '随记', nowClock()));
      setNotice('记下来了');
    } else if (kind === 'event') {
      updateLife((prev) =>
        addOsEvent(prev, {
          title: text,
          date: date || today,
          start: allDay ? undefined : start || undefined,
          allDay,
        }),
      );
      setNotice('已加到日历');
    } else {
      updateLife((prev) =>
        addOsHabit(prev, {
          title: text,
          freq,
          target: freq === 'weekly' ? 3 : 1,
          minimum: minimum || '做了就算',
        }),
      );
      setNotice('习惯建好了');
    }
    reset();
    close();
  };

  return (
    <>
      <button
        type="button"
        className="quick-fab"
        aria-label="快速记一下"
        onClick={() => {
          reset();
          setOpen(true);
        }}
      >
        <span aria-hidden="true">＋</span>
        <span className="quick-fab-text">记一下</span>
      </button>

      <BottomSheet open={open} title="快速记一下" onClose={close}>
        <Segmented items={KINDS} value={kind} onChange={setKind} label="记录类型" />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {kind === 'task' && (
            <>
              <label className="os-field">
                <span>要做什么</span>
                <input
                  autoFocus
                  maxLength={160}
                  value={title}
                  placeholder="例如：给客户回邮件"
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <div className="os-chip-row" role="group" aria-label="优先级">
                <button
                  type="button"
                  className={`os-chip${priority === 'normal' ? ' on' : ''}`}
                  aria-pressed={priority === 'normal'}
                  onClick={() => setPriority('normal')}
                >
                  普通
                </button>
                <button
                  type="button"
                  className={`os-chip${priority === 'high' ? ' on' : ''}`}
                  aria-pressed={priority === 'high'}
                  onClick={() => setPriority('high')}
                >
                  重要
                </button>
              </div>
              <div className="os-row quick-row">
                <label className="os-field">
                  <span>哪天做（可不填）</span>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </label>
                {date && (
                  <label className="os-field">
                    <span>几点开始（可不填）</span>
                    <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
                  </label>
                )}
              </div>
            </>
          )}

          {kind === 'note' && (
            <>
              <label className="os-field">
                <span>写点什么</span>
                <textarea
                  autoFocus
                  rows={4}
                  maxLength={2000}
                  value={title}
                  placeholder="刚才发生了什么、想到什么…"
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label className="os-field">
                <span>标签</span>
                <input maxLength={12} value={tag} onChange={(e) => setTag(e.target.value)} />
              </label>
            </>
          )}

          {kind === 'event' && (
            <>
              <label className="os-field">
                <span>什么事</span>
                <input
                  autoFocus
                  maxLength={160}
                  value={title}
                  placeholder="例如：体检、朋友生日"
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <div className="os-row quick-row">
                <label className="os-field">
                  <span>日期（默认今天）</span>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </label>
                {!allDay && (
                  <label className="os-field">
                    <span>时间（可不填）</span>
                    <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
                  </label>
                )}
              </div>
              <label className="cockpit-layout-check quick-check">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                />
                <span>全天</span>
              </label>
            </>
          )}

          {kind === 'finance' && (
            <>
              <div className="os-chip-row" role="group" aria-label="收支类型">
                <button
                  type="button"
                  className={`os-chip${finType === 'expense' ? ' on' : ''}`}
                  aria-pressed={finType === 'expense'}
                  onClick={() => {
                    setFinType('expense');
                    setFinCategory('');
                  }}
                >
                  支出
                </button>
                <button
                  type="button"
                  className={`os-chip${finType === 'income' ? ' on' : ''}`}
                  aria-pressed={finType === 'income'}
                  onClick={() => {
                    setFinType('income');
                    setFinCategory('');
                  }}
                >
                  收入
                </button>
              </div>
              <label className="os-field">
                <span>金额（元）</span>
                <input
                  autoFocus
                  inputMode="decimal"
                  value={finAmount}
                  placeholder="例如 12.50"
                  onChange={(e) => setFinAmount(e.target.value)}
                />
              </label>
              <div className="day-chips">
                {os.finance.categories
                  .filter((c) => c.type === finType)
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`chip${finCategory === c.name ? ' on' : ''}`}
                      aria-pressed={finCategory === c.name}
                      onClick={() => setFinCategory(finCategory === c.name ? '' : c.name)}
                    >
                      {c.name}
                    </button>
                  ))}
              </div>
              <div className="os-row quick-row">
                <label className="os-field">
                  <span>日期（默认今天）</span>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </label>
              </div>
              <label className="os-field">
                <span>备注（可不填）</span>
                <input
                  maxLength={200}
                  value={finNote}
                  placeholder="买了什么"
                  onChange={(e) => setFinNote(e.target.value)}
                />
              </label>
            </>
          )}

          {kind === 'habit' && (
            <>
              <label className="os-field">
                <span>想坚持什么</span>
                <input
                  autoFocus
                  maxLength={160}
                  value={title}
                  placeholder="例如：睡前拉伸 5 分钟"
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <div className="os-chip-row" role="group" aria-label="频率">
                <button
                  type="button"
                  className={`os-chip${freq === 'daily' ? ' on' : ''}`}
                  aria-pressed={freq === 'daily'}
                  onClick={() => setFreq('daily')}
                >
                  每天
                </button>
                <button
                  type="button"
                  className={`os-chip${freq === 'weekly' ? ' on' : ''}`}
                  aria-pressed={freq === 'weekly'}
                  onClick={() => setFreq('weekly')}
                >
                  每周 3 次
                </button>
              </div>
              <label className="os-field">
                <span>最低线（没状态时做到这也算）</span>
                <input
                  maxLength={200}
                  value={minimum}
                  placeholder="例如：铺开垫子就算"
                  onChange={(e) => setMinimum(e.target.value)}
                />
              </label>
            </>
          )}

          <div className="os-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={kind === 'finance' ? !finAmount.trim() : !title.trim()}
            >
              保存
            </button>
            <button type="button" className="btn" onClick={close}>
              取消
            </button>
          </div>
        </form>
      </BottomSheet>
      <Toast items={notices} />
    </>
  );
}

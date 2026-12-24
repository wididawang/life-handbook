// 计划中心：时间表（原计划页）+ 任务收件箱 + 日历 + 目标 + 项目 + 习惯。
// 默认停在时间表，老用户和现有快捷路径不受影响。

import { useMemo, useState } from 'react';
import {
  addGoalMilestone,
  addOsEvent,
  addOsGoal,
  addOsHabit,
  addOsProject,
  addOsTask,
  DEFAULT_HABIT_CATEGORIES,
  DEFAULT_TASK_CATEGORIES,
  deleteOsEvent,
  deleteOsGoal,
  deleteOsHabit,
  deleteOsProject,
  deleteOsTask,
  goalProgress,
  habitDone,
  isRepeatingTask,
  isTaskDoneOn,
  projectProgress,
  taskAnchor,
  taskOccursOn,
  toggleGoalMilestone,
  toggleHabitDay,
  toggleOsTask,
  updateOsGoal,
  updateOsHabit,
  updateOsProject,
  updateOsTask,
  type OsGoal,
  type OsHabit,
  type OsProject,
  type OsTask,
  type RepeatRule,
} from '../../core/lifeos';
import { habitMonthDays, habitMonthStats, habitStreak, recentHabitDays } from '../../core/habits';
import type { LifeStore } from '../../core/store';
import { addDays, keyOf, parseKey, todayKey } from '../../core/time';
import type { Weekday } from '../../core/types';
import { useLifeOs } from '../../core/useLifeOs';
import { useTodayKey } from '../../core/useToday';
import { EmptyState, ProgressBar } from '../../ui/kit';
import PlanPage from './PlanPage';
import './planhub.css';
import './planhub-v2.css';

type View = 'schedule' | 'inbox' | 'calendar' | 'goals' | 'projects' | 'habits';

const VIEWS: { id: View; label: string }[] = [
  { id: 'schedule', label: '时间表' },
  { id: 'inbox', label: '收件箱' },
  { id: 'calendar', label: '日历' },
  { id: 'goals', label: '目标' },
  { id: 'projects', label: '项目' },
  { id: 'habits', label: '习惯' },
];

const WEEK_HEAD = ['一', '二', '三', '四', '五', '六', '日'];
const WEEK_DAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
const REPEAT_OPTIONS: { id: RepeatRule; label: string }[] = [
  { id: 'none', label: '不重复' },
  { id: 'daily', label: '每天' },
  { id: 'weekdays', label: '工作日' },
  { id: 'weekly', label: '每周' },
  { id: 'monthly', label: '每月' },
  { id: 'custom', label: '自定义星期' },
];

function repeatText(task: OsTask): string {
  switch (task.repeat ?? 'none') {
    case 'daily':
      return '每天';
    case 'weekdays':
      return '工作日';
    case 'weekly':
      return '每周';
    case 'monthly':
      return '每月';
    case 'custom':
      return task.repeatDays?.length
        ? `每周${task.repeatDays.map((d) => WEEK_DAY_LABELS[d]).join('、')}`
        : '自定义重复';
    default:
      return '';
  }
}

function TaskRow({
  task,
  onEditGoal,
  day,
}: {
  task: OsTask;
  onEditGoal?: boolean;
  /** 在日历某一天查看时传入该日期；重复任务按这天勾选完成。 */
  day?: string;
}) {
  const { update } = useLifeOs();
  const today = todayKey();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [due, setDue] = useState(task.dueDate ?? '');
  const [category, setCategory] = useState(task.category ?? '');
  const [priority, setPriority] = useState<'normal' | 'high'>(
    task.priority === 'high' ? 'high' : 'normal',
  );
  const [repeat, setRepeat] = useState<RepeatRule>(task.repeat ?? 'none');
  const [repeatDays, setRepeatDays] = useState<Weekday[]>(task.repeatDays ?? []);
  const repeating = isRepeatingTask(task);
  const toggleDay = repeating ? (day ?? (taskOccursOn(task, today) ? today : taskAnchor(task))) : day;
  const done = repeating ? isTaskDoneOn(task, toggleDay ?? today) : task.status === 'done';
  const doneCount = repeating ? Object.keys(task.completionLog ?? {}).length : 0;
  const overdue = !repeating && task.status !== 'done' && task.dueDate && task.dueDate < today;
  return (
    <li className={`os-item${done ? ' done' : ''}`}>
      <button
        type="button"
        className="os-check"
        aria-label={`${done ? '撤销完成' : '完成'}${repeating && toggleDay ? ` ${toggleDay}` : ''}：${task.title}`}
        aria-pressed={done}
        onClick={() => {
          update((prev) => toggleOsTask(prev, task.id, repeating ? toggleDay : undefined));
        }}
      >
        ✓
      </button>
      <div className="os-item-main">
        {editing ? (
          <form
            className="planhub-edit"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              update((prev) =>
                updateOsTask(prev, task.id, {
                  title,
                  priority,
                  category: category.trim() || undefined,
                  dueDate: due || undefined,
                  scheduledDate: due || undefined,
                  repeat,
                  repeatDays: repeat === 'custom' ? repeatDays : undefined,
                }),
              );
              setEditing(false);
            }}
          >
            <label className="os-field">
              <span>任务</span>
              <input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="os-field">
              <span>计划日期（可不填）</span>
              <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </label>
            <div className="os-row">
              <label className="os-field">
                <span>分类</span>
                <input
                  list="planhub-task-cats"
                  value={category}
                  maxLength={20}
                  placeholder="工作 / 生活 / 学习 / 其他"
                  onChange={(e) => setCategory(e.target.value)}
                />
              </label>
              <label className="os-field">
                <span>优先级</span>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value === 'high' ? 'high' : 'normal')}
                >
                  <option value="normal">普通</option>
                  <option value="high">重要</option>
                </select>
              </label>
            </div>
            <label className="os-field">
              <span>重复</span>
              <select value={repeat} onChange={(e) => setRepeat(e.target.value as RepeatRule)}>
                {REPEAT_OPTIONS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            {repeat === 'custom' && (
              <div className="os-chip-row" role="group" aria-label="每周重复日">
                {([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`os-chip${repeatDays.includes(d) ? ' on' : ''}`}
                    aria-pressed={repeatDays.includes(d)}
                    onClick={() =>
                      setRepeatDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))
                    }
                  >
                    {WEEK_DAY_LABELS[d]}
                  </button>
                ))}
              </div>
            )}
            <div className="os-actions">
              <button type="submit" className="btn btn-sm btn-primary">
                保存
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setEditing(false)}>
                取消
              </button>
            </div>
          </form>
        ) : (
          <>
            <p className="os-item-title">{task.title}</p>
            <p className="os-item-meta">
              {task.dueDate
                ? `计划 ${task.dueDate}`
                : task.status === 'inbox'
                  ? '未安排'
                  : '待开始'}
              {task.start ? ` ${task.start}` : ''}
              {task.category ? ` · ${task.category}` : ''}
              {task.priority === 'high' ? ' · 重要' : ''}
              {task.repeat && task.repeat !== 'none' ? ` · ${repeatText(task)}` : ''}
              {repeating && doneCount > 0 ? ` · 已打卡 ${doneCount} 天` : ''}
              {repeating && done
                ? ` · ${toggleDay} 已完成`
                : ''}
              {task.goalId && onEditGoal ? ' · 关联目标' : ''}
            </p>
          </>
        )}
      </div>
      {!editing && (
        <div className="planhub-row-actions">
          {overdue && <span className="os-pill danger">过期</span>}
          {task.priority !== 'high' && task.status !== 'done' && (
            <button
              type="button"
              className="os-icon-btn"
              aria-label={`标为重要：${task.title}`}
              onClick={() => update((prev) => updateOsTask(prev, task.id, { priority: 'high' }))}
            >
              重要
            </button>
          )}
          <button
            type="button"
            className="os-icon-btn"
            aria-label={`编辑：${task.title}`}
            onClick={() => {
              setTitle(task.title);
              setDue(task.dueDate ?? task.scheduledDate ?? '');
              setCategory(task.category ?? '');
              setPriority(task.priority === 'high' ? 'high' : 'normal');
              setRepeat(task.repeat ?? 'none');
              setRepeatDays(task.repeatDays ?? []);
              setEditing(true);
            }}
          >
            改
          </button>
          <button
            type="button"
            className="os-icon-btn danger"
            aria-label={`删除：${task.title}`}
            onClick={() => update((prev) => deleteOsTask(prev, task.id))}
          >
            删
          </button>
        </div>
      )}
    </li>
  );
}

function InboxPanel() {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [priority, setPriority] = useState<'normal' | 'high'>('normal');
  const [category, setCategory] = useState('');
  const [repeat, setRepeat] = useState<RepeatRule>('none');
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [filter, setFilter] = useState<'open' | 'inbox' | 'today' | 'overdue' | 'done'>('open');

  const list = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const matches = (t: OsTask): boolean => {
      if (catFilter && (t.category || '未分类') !== catFilter) return false;
      if (!keyword) return true;
      return (
        t.title.toLowerCase().includes(keyword) ||
        (t.category ?? '').toLowerCase().includes(keyword) ||
        (t.notes ?? '').toLowerCase().includes(keyword)
      );
    };
    const open = os.tasks.filter((t) => t.status !== 'done' && matches(t));
    if (filter === 'open') {
      return [...os.tasks]
        .filter((t) => t.status !== 'done' && matches(t))
        .sort((a, b) => {
          const score = (t: OsTask): number =>
            t.dueDate && t.dueDate < today
              ? 0
              : t.dueDate === today || t.scheduledDate === today
                ? 1
                : t.status === 'inbox'
                  ? 2
                  : 3;
          return (
            score(a) - score(b) ||
            (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
            b.createdAt - a.createdAt
          );
        });
    }
    if (filter === 'inbox') return open.filter((t) => t.status === 'inbox');
    if (filter === 'today')
      return open.filter(
        (t) => taskOccursOn(t, today) && !isTaskDoneOn(t, today),
      );
    if (filter === 'overdue')
      return open.filter((t) => !isRepeatingTask(t) && t.dueDate && t.dueDate < today);
    return os.tasks
      .filter(
        (t) =>
          matches(t) &&
          (t.status === 'done' ||
            (isRepeatingTask(t) && Object.keys(t.completionLog ?? {}).length > 0)),
      )
      .slice(0, 60);
  }, [os.tasks, filter, today, query, catFilter]);

  const add = (): void => {
    const text = title.trim();
    if (!text) return;
    update((prev) =>
      addOsTask(prev, {
        title: text,
        priority,
        category: category.trim() || undefined,
        repeat,
        repeatDays: repeat === 'custom' ? [1, 2, 3, 4, 5] : undefined,
        dueDate: date || undefined,
        scheduledDate: date || undefined,
        status: date ? 'planned' : 'inbox',
      }),
    );
    setTitle('');
    setDate('');
    setPriority('normal');
    setCategory('');
    setRepeat('none');
  };

  const counts = {
    open: os.tasks.filter((t) => t.status !== 'done').length,
    today: os.tasks.filter(
      (t) => taskOccursOn(t, today) && !isTaskDoneOn(t, today),
    ).length,
    overdue: os.tasks.filter(
      (t) => !isRepeatingTask(t) && t.status !== 'done' && t.dueDate && t.dueDate < today,
    ).length,
  };

  return (
    <div className="planhub-panel">
      <form
        className="card planhub-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="os-field">
          <span>随手记一件事，回头再安排</span>
          <input
            value={title}
            maxLength={160}
            placeholder="例如：整理保险资料"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="os-row">
          <label className="os-field">
            <span>计划日期（可不填）</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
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
        </div>
        <div className="os-row">
          <label className="os-field">
            <span>分类</span>
            <input
              list="planhub-task-cats"
              value={category}
              maxLength={20}
              placeholder="工作 / 生活 / 学习 / 其他"
              onChange={(e) => setCategory(e.target.value)}
            />
          </label>
          <label className="os-field">
            <span>重复</span>
            <select value={repeat} onChange={(e) => setRepeat(e.target.value as RepeatRule)}>
              {REPEAT_OPTIONS.filter((item) => item.id !== 'custom').map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="os-actions">
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            放进收件箱
          </button>
        </div>
      </form>

      <datalist id="planhub-task-cats">
        {DEFAULT_TASK_CATEGORIES.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>

      <div className="planhub-search-row">
        <input
          type="search"
          value={query}
          placeholder="搜索任务标题、分类或备注"
          aria-label="搜索任务"
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          value={catFilter}
          aria-label="按分类筛选任务"
          onChange={(e) => setCatFilter(e.target.value)}
        >
          <option value="">所有分类</option>
          {[...new Set([...DEFAULT_TASK_CATEGORIES, ...os.tasks.map((t) => t.category || '未分类')])].map(
            (item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ),
          )}
        </select>
      </div>

      <div className="os-chip-row planhub-filters" role="group" aria-label="筛选任务">
        {(
          [
            ['open', `待办 ${counts.open}`],
            ['inbox', '收件箱'],
            ['today', `今天 ${counts.today}`],
            ['overdue', `过期 ${counts.overdue}`],
            ['done', '已完成'],
          ] as [typeof filter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`os-chip${filter === id ? ' on' : ''}`}
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <EmptyState
          title={
            filter === 'done'
              ? '还没有完成的任务'
              : filter === 'overdue'
                ? '没有过期的事'
                : '这里暂时是空的'
          }
          hint="想到了就写下来，不用马上决定什么时候做。"
        />
      ) : (
        <ul className="card planhub-list">
          {list.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </ul>
      )}
      <p className="hint planhub-foot">所有任务只保存在这台设备里；删除前没有云端副本。</p>
    </div>
  );
}

function CalendarPanel() {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const [monthOffset, setMonthOffset] = useState(0);
  const [selected, setSelected] = useState(today);
  const [calView, setCalView] = useState<'month' | 'week' | 'day'>('month');
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const [allDay, setAllDay] = useState(false);

  const todayDate = parseKey(today);
  const first = new Date(todayDate.getFullYear(), todayDate.getMonth() + monthOffset, 1);
  const year = first.getFullYear();
  const month = first.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDow = (first.getDay() + 6) % 7;
  const monthCells: (string | null)[] = [
    ...Array.from({ length: startDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => keyOf(new Date(year, month, i + 1))),
  ];
  while (monthCells.length % 7 !== 0) monthCells.push(null);
  const selectedDate = parseKey(selected);
  const selectedDow = (selectedDate.getDay() + 6) % 7;
  const weekCells = Array.from({ length: 7 }, (_, i) =>
    keyOf(addDays(selectedDate, i - selectedDow)),
  );
  const cells: (string | null)[] = calView === 'month' ? monthCells : calView === 'week' ? weekCells : [];

  const shift = (dir: -1 | 1): void => {
    if (calView === 'month') setMonthOffset((v) => v + dir);
    else if (calView === 'week') setSelected(keyOf(addDays(selectedDate, dir * 7)));
    else setSelected(keyOf(addDays(selectedDate, dir)));
  };
  const calTitle =
    calView === 'month'
      ? `${year} 年 ${month + 1} 月`
      : calView === 'week'
        ? `${weekCells[0].slice(5)} 至 ${weekCells[6].slice(5)}`
        : `${selected} 日视图`;

  const eventsOn = (day: string): number => os.events.filter((e) => e.date === day).length;
  const tasksOn = (day: string): number =>
    os.tasks.filter((t) => taskOccursOn(t, day)).length;

  const dayEvents = os.events
    .filter((e) => e.date === selected)
    .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
  const dayTasks = os.tasks
    .filter((t) => taskOccursOn(t, selected))
    .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));

  const add = (): void => {
    const text = title.trim();
    if (!text) return;
    update((prev) =>
      addOsEvent(prev, {
        title: text,
        date: selected,
        start: allDay ? undefined : start || undefined,
        allDay,
      }),
    );
    setTitle('');
    setStart('');
    setAllDay(false);
  };

  return (
    <div className="planhub-panel">
      <section className="card planhub-cal">
        <div className="os-chip-row planhub-filters" role="group" aria-label="日历视图">
          {(['month', 'week', 'day'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`os-chip${calView === v ? ' on' : ''}`}
              aria-pressed={calView === v}
              onClick={() => setCalView(v)}
            >
              {v === 'month' ? '月视图' : v === 'week' ? '周视图' : '日视图'}
            </button>
          ))}
        </div>
        <div className="planhub-cal-head">
          <button
            type="button"
            className="os-icon-btn"
            aria-label={calView === 'day' ? '前一天' : calView === 'week' ? '上一周' : '上个月'}
            onClick={() => shift(-1)}
          >
            ‹
          </button>
          <h3>{calTitle}</h3>
          <div className="os-row">
            {(monthOffset !== 0 || selected !== today) && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setMonthOffset(0);
                  setSelected(today);
                }}
              >
                今天
              </button>
            )}
            <button
              type="button"
              className="os-icon-btn"
              aria-label={calView === 'day' ? '后一天' : calView === 'week' ? '下一周' : '下个月'}
              onClick={() => shift(1)}
            >
              ›
            </button>
          </div>
        </div>
        {calView !== 'day' && (
        <div
          className="planhub-cal-grid"
          role="grid"
          aria-label={calView === 'month' ? '月历' : '周历'}
        >
          {WEEK_HEAD.map((w) => (
            <span key={w} className="planhub-cal-w" role="columnheader">
              {w}
            </span>
          ))}
          {cells.map((day, i) => {
            if (!day) return <span key={`b-${i}`} className="planhub-cal-blank" />;
            const d = parseKey(day);
            const ev = eventsOn(day);
            const tk = tasksOn(day);
            return (
              <button
                key={day}
                type="button"
                className={`planhub-cal-cell${day === selected ? ' on' : ''}${day === today ? ' today' : ''}`}
                aria-label={`${d.getMonth() + 1}月${d.getDate()}日，${ev} 个日程，${tk} 个任务`}
                aria-pressed={day === selected}
                onClick={() => setSelected(day)}
              >
                <span>{d.getDate()}</span>
                <span className="planhub-dots" aria-hidden="true">
                  {Array.from({ length: Math.min(2, ev) }, (_, j) => (
                    <i key={`e${j}`} className="dot-event" />
                  ))}
                  {Array.from({ length: Math.min(2, tk) }, (_, j) => (
                    <i key={`t${j}`} className="dot-task" />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        )}
        <p className="hint planhub-legend">
          <i className="dot-event" /> 日程{'　'}
          <i className="dot-task" /> 任务
        </p>
      </section>

      <section className="card planhub-day">
        <div className="os-card-head">
          <div>
            <p className="os-kicker">选中日期</p>
            <h3>{selected}</h3>
          </div>
          {selected !== today && (
            <button type="button" className="btn btn-sm" onClick={() => setSelected(today)}>
              回到今天
            </button>
          )}
        </div>
        {dayEvents.length === 0 && dayTasks.length === 0 && (
          <p className="hint">这天还没有安排。加一个日程，或从收件箱里挑件事放进来。</p>
        )}
        {dayEvents.length > 0 && (
          <ul className="planhub-list">
            {dayEvents.map((e) => (
              <li key={e.id} className="os-item">
                <span className="os-pill">{e.allDay ? '全天' : e.start || '日程'}</span>
                <div className="os-item-main">
                  <p className="os-item-title">{e.title}</p>
                  {e.note && <p className="os-item-meta">{e.note}</p>}
                </div>
                <button
                  type="button"
                  className="os-icon-btn danger"
                  aria-label={`删除日程：${e.title}`}
                  onClick={() => update((prev) => deleteOsEvent(prev, e.id))}
                >
                  删
                </button>
              </li>
            ))}
          </ul>
        )}
        {dayTasks.length > 0 && (
          <ul className="planhub-list planhub-day-tasks">
            {dayTasks.map((t) => (
              <TaskRow key={t.id} task={t} day={selected} />
            ))}
          </ul>
        )}
        <form
          className="planhub-cal-add"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <label className="os-field">
            <span>在这天加个日程</span>
            <input
              value={title}
              maxLength={160}
              placeholder="例如：下午三点看牙"
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="os-row">
            {!allDay && (
              <label className="os-field">
                <span>时间（可不填）</span>
                <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
              </label>
            )}
            <label className="cockpit-layout-check planhub-inline-check">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
              />
              <span>全天</span>
            </label>
          </div>
          <div className="os-actions">
            <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
              加到这天
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function GoalCard({ goal }: { goal: OsGoal }) {
  const { os, update } = useLifeOs();
  const [ms, setMs] = useState('');
  const p = goalProgress(os, goal);
  const linked = os.tasks.filter((t) => t.goalId === goal.id);
  return (
    <article className={`card planhub-goal${goal.status === 'done' ? ' is-done' : ''}`}>
      <div className="os-card-head">
        <div>
          <h3>{goal.title}</h3>
          {goal.why && <p className="hint">{goal.why}</p>}
        </div>
        <span className={`os-pill${goal.status === 'done' ? ' ok' : ''}`}>
          {goal.status === 'active' ? '进行中' : goal.status === 'paused' ? '暂停' : '已完成'}
        </span>
      </div>
      <div className="planhub-goal-meta">
        <span>{goal.targetDate ? `目标日 ${goal.targetDate}` : '未设截止日期'}</span>
        <span>{p.total ? `${p.done}/${p.total} 步` : '还没拆步骤'}</span>
      </div>
      <ProgressBar
        value={p.pct}
        label={`${goal.title} 进度`}
        tone={goal.status === 'done' ? 'success' : 'accent'}
      />
      {goal.milestones.length > 0 && (
        <ul className="planhub-ms">
          {goal.milestones.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className="os-check"
                aria-label={`${m.done ? '取消' : '完成'}：${m.title}`}
                aria-pressed={m.done}
                onClick={() => update((prev) => toggleGoalMilestone(prev, goal.id, m.id))}
              >
                ✓
              </button>
              <span className={m.done ? 'done-text' : ''}>{m.title}</span>
            </li>
          ))}
        </ul>
      )}
      <form
        className="planhub-inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ms.trim()) return;
          update((prev) => addGoalMilestone(prev, goal.id, ms));
          setMs('');
        }}
      >
        <label className="os-field">
          <span>加一个可检查的小步骤</span>
          <input
            value={ms}
            maxLength={160}
            placeholder="例如：读完第一章"
            onChange={(e) => setMs(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-sm" disabled={!ms.trim()}>
          加步骤
        </button>
      </form>
      {linked.length > 0 && (
        <p className="hint planhub-linked">
          已关联 {linked.filter((t) => t.status === 'done').length} / {linked.length} 个任务完成
        </p>
      )}
      <div className="os-actions">
        {goal.status !== 'done' && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => update((prev) => updateOsGoal(prev, goal.id, { status: 'done' }))}
          >
            标记完成
          </button>
        )}
        {goal.status === 'active' && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => update((prev) => updateOsGoal(prev, goal.id, { status: 'paused' }))}
          >
            先暂停
          </button>
        )}
        {goal.status !== 'active' && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => update((prev) => updateOsGoal(prev, goal.id, { status: 'active' }))}
          >
            继续推进
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            if (
              window.confirm(`删除目标「${goal.title}」？关联任务会保留，只是不再属于这个目标。`)
            ) {
              update((prev) => deleteOsGoal(prev, goal.id));
            }
          }}
        >
          删除
        </button>
      </div>
    </article>
  );
}

function GoalsPanel() {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');
  const [target, setTarget] = useState('');
  const [steps, setSteps] = useState('');
  const [showDone, setShowDone] = useState(false);

  const active = os.goals.filter((g) => g.status !== 'done');
  const done = os.goals.filter((g) => g.status === 'done');

  const add = (): void => {
    const text = title.trim();
    if (!text) return;
    update((prev) =>
      addOsGoal(prev, {
        title: text,
        why: why.trim() || undefined,
        startDate: today,
        targetDate: target || undefined,
        milestones: steps
          .split(/\n|，|,/)
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    );
    setTitle('');
    setWhy('');
    setTarget('');
    setSteps('');
  };

  return (
    <div className="planhub-panel">
      <form
        className="card planhub-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="os-card-head">
          <div>
            <p className="os-kicker">新目标</p>
            <h3>写一个最近三个月真想推进的</h3>
          </div>
        </div>
        <label className="os-field">
          <span>目标</span>
          <input
            value={title}
            maxLength={160}
            placeholder="例如：体检查询指标都正常"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="os-field">
          <span>为什么想做到（选填，动摇时给自己看）</span>
          <input value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} />
        </label>
        <div className="os-row">
          <label className="os-field">
            <span>目标日期（可不填）</span>
            <input type="date" value={target} onChange={(e) => setTarget(e.target.value)} />
          </label>
          <label className="os-field">
            <span>拆成小步骤（一行一个，可不填）</span>
            <input
              value={steps}
              maxLength={600}
              placeholder="第一步，第二步"
              onChange={(e) => setSteps(e.target.value)}
            />
          </label>
        </div>
        <div className="os-actions">
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            建立目标
          </button>
        </div>
      </form>

      {active.length === 0 && done.length === 0 && (
        <EmptyState title="还没有目标" hint="先写一个，哪怕现在还没想好怎么做到。" />
      )}
      {active.map((g) => (
        <GoalCard key={g.id} goal={g} />
      ))}
      {done.length > 0 && (
        <>
          <button
            type="button"
            className="btn btn-sm planhub-more"
            onClick={() => setShowDone((v) => !v)}
          >
            {showDone ? '收起已完成目标' : `查看已完成目标（${done.length}）`}
          </button>
          {showDone && done.map((g) => <GoalCard key={g.id} goal={g} />)}
        </>
      )}
    </div>
  );
}

function ProjectCard({ project }: { project: OsProject }) {
  const { os, update } = useLifeOs();
  const [taskTitle, setTaskTitle] = useState('');
  const p = projectProgress(os, project);
  const tasks = os.tasks.filter((t) => t.projectId === project.id);
  const goal = os.goals.find((g) => g.id === project.goalId);

  return (
    <article className="card planhub-goal">
      <div className="os-card-head">
        <div>
          <h3>{project.title}</h3>
          {project.description && <p className="hint">{project.description}</p>}
        </div>
        <span className={`os-pill${project.status === 'done' ? ' ok' : ''}`}>
          {project.status === 'active' ? '进行中' : project.status === 'paused' ? '暂停' : '已完成'}
        </span>
      </div>
      <div className="planhub-goal-meta">
        <span>{project.dueDate ? `截止 ${project.dueDate}` : '未设截止'}</span>
        <span>
          {p.total ? `${p.done}/${p.total} 个任务` : '还没加任务'}
          {goal ? ` · 属于目标「${goal.title}」` : ''}
        </span>
      </div>
      <ProgressBar
        value={p.pct}
        label={`${project.title} 进度`}
        tone={project.status === 'done' ? 'success' : 'accent'}
      />
      {tasks.length > 0 && (
        <ul className="planhub-list planhub-project-tasks">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </ul>
      )}
      <form
        className="planhub-inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          const text = taskTitle.trim();
          if (!text) return;
          update((prev) => addOsTask(prev, { title: text, projectId: project.id }));
          setTaskTitle('');
        }}
      >
        <label className="os-field">
          <span>给项目加一个下一步</span>
          <input
            value={taskTitle}
            maxLength={160}
            placeholder="下一件能动手做的事"
            onChange={(e) => setTaskTitle(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-sm" disabled={!taskTitle.trim()}>
          加任务
        </button>
      </form>
      <div className="os-actions">
        {project.status !== 'done' && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => update((prev) => updateOsProject(prev, project.id, { status: 'done' }))}
          >
            收尾
          </button>
        )}
        {project.status === 'active' ? (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              update((prev) => updateOsProject(prev, project.id, { status: 'paused' }))
            }
          >
            暂停
          </button>
        ) : (
          project.status === 'paused' && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                update((prev) => updateOsProject(prev, project.id, { status: 'active' }))
              }
            >
              继续
            </button>
          )
        )}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            if (
              window.confirm(`删除项目「${project.title}」？里面的任务会保留在收件箱，不跟着删。`)
            ) {
              update((prev) => deleteOsProject(prev, project.id));
            }
          }}
        >
          删除
        </button>
      </div>
    </article>
  );
}

function ProjectsPanel() {
  const { os, update } = useLifeOs();
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [due, setDue] = useState('');
  const [goalId, setGoalId] = useState('');
  const [showDone, setShowDone] = useState(false);

  const active = os.projects.filter((p) => p.status !== 'done');
  const done = os.projects.filter((p) => p.status === 'done');

  const add = (): void => {
    const text = title.trim();
    if (!text) return;
    update((prev) =>
      addOsProject(prev, {
        title: text,
        description: desc.trim() || undefined,
        dueDate: due || undefined,
        goalId: goalId || undefined,
      }),
    );
    setTitle('');
    setDesc('');
    setDue('');
    setGoalId('');
  };

  return (
    <div className="planhub-panel">
      <form
        className="card planhub-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="os-card-head">
          <div>
            <p className="os-kicker">新项目</p>
            <h3>需要好几步才做完的事，放这里</h3>
          </div>
        </div>
        <label className="os-field">
          <span>项目名</span>
          <input
            value={title}
            maxLength={160}
            placeholder="例如：整理书房 / 办签证"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="os-field">
          <span>一句说明（选填）</span>
          <input value={desc} maxLength={300} onChange={(e) => setDesc(e.target.value)} />
        </label>
        <div className="os-row">
          <label className="os-field">
            <span>截止日期（可不填）</span>
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label className="os-field">
            <span>关联目标（可不选）</span>
            <select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              <option value="">不关联</option>
              {os.goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="os-actions">
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            建项目
          </button>
        </div>
      </form>

      {active.length === 0 && done.length === 0 && (
        <EmptyState
          title="还没有项目"
          hint="比如「搬家」「准备考试」「换工作」，都能拆成几个下一步。"
        />
      )}
      {active.map((p) => (
        <ProjectCard key={p.id} project={p} />
      ))}
      {done.length > 0 && (
        <>
          <button
            type="button"
            className="btn btn-sm planhub-more"
            onClick={() => setShowDone((v) => !v)}
          >
            {showDone ? '收起已完成项目' : `查看已完成项目（${done.length}）`}
          </button>
          {showDone && done.map((p) => <ProjectCard key={p.id} project={p} />)}
        </>
      )}
    </div>
  );
}

function HabitGrowthCard({
  habit,
  today,
  year,
  month,
}: {
  habit: OsHabit;
  today: string;
  year: number;
  month: number;
}) {
  const { update } = useLifeOs();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(habit.title);
  const [category, setCategory] = useState(habit.category ?? '');
  const [minimum, setMinimum] = useState(habit.minimum);
  const [freq, setFreq] = useState<'daily' | 'weekly'>(habit.freq);
  const [target, setTarget] = useState(habit.target);
  const done = habitDone(habit, today);
  const streak = habitStreak(habit, today);
  const stats = habitMonthStats(habit, year, month);
  const monthDays = habitMonthDays(habit, year, month);
  const recent = recentHabitDays(habit, today, 7);
  const firstDow = (new Date(year, month - 1, 1).getDay() + 6) % 7;

  const saveEdit = (): void => {
    update((prev) =>
      updateOsHabit(prev, habit.id, {
        title,
        category,
        minimum,
        freq,
        target,
      }),
    );
    setEditing(false);
  };

  return (
    <section className={`card planhub-habit${done ? ' is-done' : ''}`}>
      <div className="os-card-head">
        <div>
          <h3>{habit.title}</h3>
          <p className="hint">
            {habit.kind === 'build' ? '想坚持' : '想少做'} · {habit.category || '未分类'} ·{' '}
            {habit.freq === 'weekly' ? `每周 ${habit.target} 次` : '每天'} · 最低线：{habit.minimum}
          </p>
          <p className="hint">
            连续 {streak} {habit.freq === 'weekly' ? '周' : '天'} · {year} 年 {month} 月
            {habit.freq === 'weekly'
              ? `达标 ${stats.done} / ${stats.target} 周（不完整周按有效天数封顶目标）`
              : `做到 ${stats.done} / ${stats.target} 天`}
            ，完成率 {stats.rate}%
          </p>
        </div>
        <div className="os-actions planhub-habit-actions">
          <button
            type="button"
            className={`btn btn-sm${done ? '' : ' btn-primary'}`}
            onClick={() => update((prev) => toggleHabitDay(prev, habit.id, today))}
          >
            {done ? '今天已做到' : '今天做到了'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setTitle(habit.title);
              setCategory(habit.category ?? '');
              setMinimum(habit.minimum);
              setFreq(habit.freq);
              setTarget(habit.target);
              setEditing((v) => !v);
            }}
          >
            {editing ? '收起' : '编辑'}
          </button>
        </div>
      </div>

      {editing && (
        <form
          className="planhub-edit"
          onSubmit={(e) => {
            e.preventDefault();
            saveEdit();
          }}
        >
          <label className="os-field">
            <span>习惯名称</span>
            <input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <div className="os-row">
            <label className="os-field">
              <span>分类</span>
              <input
                list="planhub-habit-cats"
                value={category}
                maxLength={20}
                placeholder="健康 / 学习 / 生活 / 其他"
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>
            <label className="os-field">
              <span>最低线</span>
              <input
                value={minimum}
                maxLength={200}
                onChange={(e) => setMinimum(e.target.value)}
              />
            </label>
          </div>
          <div className="os-chip-row" role="group" aria-label="编辑频率">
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
              每周
            </button>
            {freq === 'weekly' && (
              <select
                aria-label="每周目标次数"
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    每周 {n} 次
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="os-actions">
            <button type="submit" className="btn btn-sm btn-primary" disabled={!title.trim()}>
              保存
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setEditing(false)}>
              取消
            </button>
          </div>
        </form>
      )}

      <div className="planhub-week" aria-label="最近 7 天">
        {recent.map(({ day, done: dayDone }) => (
          <button
            key={day}
            type="button"
            className={`planhub-week-day${dayDone ? ' on' : ''}${day === today ? ' today' : ''}`}
            aria-label={`${day} ${dayDone ? '已做到' : '未记录'}`}
            aria-pressed={dayDone}
            onClick={() => update((prev) => toggleHabitDay(prev, habit.id, day))}
          >
            <span>
              {Number(day.slice(5, 7))}/{Number(day.slice(8, 10))}
            </span>
            <b>{dayDone ? '✓' : '·'}</b>
          </button>
        ))}
      </div>

      <details className="planhub-habit-detail">
        <summary>查看月历与历史打卡</summary>
        <div className="planhub-habit-month" aria-label={`${year} 年 ${month} 月打卡月历`}>
          {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
            <span key={w} className="planhub-cal-w">
              {w}
            </span>
          ))}
          {Array.from({ length: firstDow }, (_, i) => (
            <span key={`blank-${i}`} className="planhub-cal-blank" />
          ))}
          {monthDays.map(({ day, done: dayDone }) => (
            <button
              key={day}
              type="button"
              className={`planhub-cal-cell${dayDone ? ' is-done' : ''}${day === today ? ' is-today' : ''}`}
              aria-label={`${day} ${dayDone ? '已做到' : '未打卡'}`}
              aria-pressed={dayDone}
              onClick={() => update((prev) => toggleHabitDay(prev, habit.id, day))}
            >
              <span>{Number(day.slice(8, 10))}</span>
              {dayDone && <i aria-hidden="true">✓</i>}
            </button>
          ))}
        </div>
        <p className="hint">
          历史累计打卡 {Object.keys(habit.log).length} 天；点月历里的日期可补记或撤销。
        </p>
      </details>

      <div className="os-actions">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            if (window.confirm(`删除习惯「${habit.title}」？打卡记录会一起删除。`)) {
              update((prev) => deleteOsHabit(prev, habit.id));
            }
          }}
        >
          删除
        </button>
      </div>
    </section>
  );
}

function HabitsPanel() {
  const { os, update } = useLifeOs();
  const today = useTodayKey();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'build' | 'reduce'>('build');
  const [freq, setFreq] = useState<'daily' | 'weekly'>('daily');
  const [minimum, setMinimum] = useState('');
  const [category, setCategory] = useState('健康');
  const [monthOffset, setMonthOffset] = useState(0);

  const add = (): void => {
    const text = title.trim();
    if (!text) return;
    update((prev) =>
      addOsHabit(prev, {
        title: text,
        kind,
        freq,
        target: freq === 'weekly' ? 3 : 1,
        minimum: minimum || '做了就算',
        category: category.trim() || undefined,
      }),
    );
    setTitle('');
    setMinimum('');
  };

  const todayDate = parseKey(today);
  const calDate = new Date(todayDate.getFullYear(), todayDate.getMonth() + monthOffset, 1);
  const calYear = calDate.getFullYear();
  const calMonth = calDate.getMonth() + 1;

  return (
    <div className="planhub-panel">
      <form
        className="card planhub-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="os-card-head">
          <div>
            <p className="os-kicker">新习惯</p>
            <h3>小到没状态也能做到</h3>
          </div>
        </div>
        <label className="os-field">
          <span>想坚持 / 少做什么</span>
          <input
            value={title}
            maxLength={160}
            placeholder="例如：饭后走 10 分钟 / 晚上不刷短视频"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="os-chip-row" role="group" aria-label="习惯类型">
          <button
            type="button"
            className={`os-chip${kind === 'build' ? ' on' : ''}`}
            aria-pressed={kind === 'build'}
            onClick={() => setKind('build')}
          >
            想坚持
          </button>
          <button
            type="button"
            className={`os-chip${kind === 'reduce' ? ' on' : ''}`}
            aria-pressed={kind === 'reduce'}
            onClick={() => setKind('reduce')}
          >
            想少做
          </button>
        </div>
        <div className="os-chip-row planhub-filters" role="group" aria-label="频率">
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
          <span>最低线（状态差时做到这也算）</span>
          <input
            value={minimum}
            maxLength={200}
            placeholder="例如：铺开瑜伽垫就算"
            onChange={(e) => setMinimum(e.target.value)}
          />
        </label>
        <label className="os-field">
          <span>分类（可自定义）</span>
          <input
            list="planhub-habit-cats"
            value={category}
            maxLength={20}
            placeholder="健康 / 学习 / 生活 / 其他"
            onChange={(e) => setCategory(e.target.value)}
          />
        </label>
        <datalist id="planhub-habit-cats">
          {DEFAULT_HABIT_CATEGORIES.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
        <div className="os-actions">
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            建立习惯
          </button>
        </div>
      </form>

      {os.habits.length === 0 ? (
        <EmptyState title="还没有习惯" hint="先别贪多，只加一件最想稳定的。" />
      ) : (
        <>
          <div className="planhub-cal-head">
            <button
              type="button"
              className="os-icon-btn"
              aria-label="上个月"
              onClick={() => setMonthOffset((v) => v - 1)}
            >
              ‹
            </button>
            <span className="hint">
              {calYear} 年 {calMonth} 月习惯月历（{monthOffset === 0 ? '本月' : monthOffset < 0 ? `${-monthOffset} 个月前` : `${monthOffset} 个月后`}）
            </span>
            <button
              type="button"
              className="os-icon-btn"
              aria-label="下个月"
              onClick={() => setMonthOffset((v) => v + 1)}
            >
              ›
            </button>
            {monthOffset !== 0 && (
              <button type="button" className="btn btn-sm" onClick={() => setMonthOffset(0)}>
                回到本月
              </button>
            )}
          </div>
          <div className="planhub-habits">
            {os.habits.map((h) => (
              <HabitGrowthCard
                key={h.id}
                habit={h}
                today={today}
                year={calYear}
                month={calMonth}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function PlanHub({ store }: { store: LifeStore }) {
  const [view, setView] = useState<View>('schedule');
  return (
    <>
      <div className="section-head planhub-head">
        <div>
          <h2>计划</h2>
          <p className="hint">时间表、收件箱、日历、目标、项目和习惯，按你的方式组合。</p>
        </div>
      </div>
      <nav className="os-tabs" aria-label="计划分区">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            className={view === v.id ? 'on' : ''}
            aria-current={view === v.id ? 'true' : undefined}
            onClick={() => setView(v.id)}
          >
            {v.label}
          </button>
        ))}
      </nav>
      {view === 'schedule' && <PlanPage store={store} />}
      {view === 'inbox' && <InboxPanel />}
      {view === 'calendar' && <CalendarPanel />}
      {view === 'goals' && <GoalsPanel />}
      {view === 'projects' && <ProjectsPanel />}
      {view === 'habits' && <HabitsPanel />}
      {view !== 'schedule' && (
        <div className="os-actions planhub-back">
          <button type="button" className="btn btn-sm" onClick={() => setView('schedule')}>
            回到时间表
          </button>
        </div>
      )}
    </>
  );
}

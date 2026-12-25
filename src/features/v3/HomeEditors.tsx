import { useMemo, useState } from 'react';
import { useLifeApp, type TodoListFilter } from './app-context';
import { Modal, PhotoThumb, PhotoViewer } from './common';
import { MoodChip } from './lifeBits';
import { isValidDateKey, todayKey } from '../../core/time';
import {
  compareEventDateTime,
  compareTodos,
  eventTimeLabel,
  formatEventDayLabel,
  isMultiDayEvent,
  relativeDateLabel,
} from '../../core/v3/calendar';
import { formatEventWhen, formatShoppingMeta, listItemsOf, shoppingListsOf } from '../../core/v3/home';
import type {
  CalendarEvent,
  LifeMoment,
  LifestyleListItem,
  Todo,
  TodoPriority,
} from '../../core/v3/types';

const PRIORITY_OPTIONS: { id: TodoPriority; label: string }[] = [
  { id: 'normal', label: '普通' },
  { id: 'high', label: '重要' },
  { id: 'low', label: '次要' },
];

// —— 待办编辑 ——
export function TodoEditor({
  todo,
  presetDate,
  onClose,
}: {
  todo?: Todo;
  presetDate?: string;
  onClose: () => void;
}) {
  const { service, toast } = useLifeApp();
  const fallbackDate = presetDate && isValidDateKey(presetDate) ? presetDate : todayKey();
  const [title, setTitle] = useState(todo?.title ?? '');
  const [date, setDate] = useState(todo?.date ?? fallbackDate);
  const [priority, setPriority] = useState<TodoPriority>(todo?.priority ?? 'normal');
  const [note, setNote] = useState(todo?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = async () => {
    setError('');
    if (!title.trim()) {
      setError('写下待办标题');
      return;
    }
    if (!isValidDateKey(date)) {
      setError('请选择有效的日期');
      return;
    }
    setBusy(true);
    try {
      if (todo) {
        await service.updateTodo(todo.id, { title, date, note, priority });
        toast('待办已更新');
      } else {
        await service.addTodo({ title, date, note, priority });
        toast('已添加待办');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!todo) return;
    setBusy(true);
    try {
      await service.deleteTodo(todo.id);
      toast('待办已删除');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={todo ? '编辑待办' : '添加待办'}
      onClose={onClose}
      footer={
        confirmDelete ? (
          <div className="v3-confirm-row">
            <span>删除这条待办？</span>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(false)}>
              再想想
            </button>
            <button type="button" className="btn btn-sm v3-danger-btn" disabled={busy} onClick={() => void remove()}>
              确认删除
            </button>
          </div>
        ) : (
          <div className="v3-modal-actions">
            {todo && (
              <button type="button" className="v3-text-danger" onClick={() => setConfirmDelete(true)}>
                删除
              </button>
            )}
            <span className="v3-grow" />
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
              {busy ? '保存中…' : '保存'}
            </button>
          </div>
        )
      }
    >
      <div className="v3-form">
        <label className="field">
          <span>待办标题</span>
          <input
            type="text"
            maxLength={80}
            autoFocus
            value={title}
            placeholder="比如：交水电费"
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void save();
            }}
          />
        </label>
        <div className="v3-form-row">
          <label className="field">
            <span>日期</span>
            <input
              type="date"
              value={date}
              max="2100-12-31"
              onChange={(event) => setDate(event.target.value || todayKey())}
            />
          </label>
          <label className="field">
            <span>优先级（可选）</span>
            <select value={priority} onChange={(event) => setPriority(event.target.value as TodoPriority)}>
              {PRIORITY_OPTIONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>备注（可选）</span>
          <textarea
            rows={3}
            maxLength={300}
            value={note}
            placeholder="补充一点说明…"
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        {error && (
          <p className="v3-form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

// —— 待办行（首页与完整列表共用） ——
export function TodoRow({
  todo,
  today,
  showDate = false,
  showMove = false,
  canMoveUp = false,
  canMoveDown = false,
  onEdit,
}: {
  todo: Todo;
  today: string;
  showDate?: boolean;
  showMove?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onEdit?: (todo: Todo) => void;
}) {
  const { service, toast, openTodo } = useLifeApp();
  const [confirm, setConfirm] = useState(false);
  const overdue = !todo.done && todo.date < today;

  const toggle = () => {
    void service
      .toggleTodo(todo.id)
      .then(() => toast(todo.done ? '已恢复未完成' : '已完成待办'))
      .catch((error) => toast(error instanceof Error ? error.message : '操作失败'));
  };

  const moveToToday = () => {
    void service
      .updateTodo(todo.id, { title: todo.title, date: today, note: todo.note, priority: todo.priority })
      .then(() => toast('已移到今天'))
      .catch((error) => toast(error instanceof Error ? error.message : '移动失败'));
  };

  const remove = () => {
    void service
      .deleteTodo(todo.id)
      .then(() => toast('待办已删除'))
      .catch((error) => toast(error instanceof Error ? error.message : '删除失败'));
  };

  return (
    <li
      className={`v3-todo-row${todo.done ? ' is-done' : ''}${overdue ? ' is-overdue' : ''}${
        todo.priority === 'high' ? ' is-important' : ''
      }`}
    >
      <button
        type="button"
        className="v3-check"
        aria-label={todo.done ? '恢复未完成' : '标记完成'}
        aria-pressed={todo.done}
        onClick={toggle}
      >
        {todo.done ? '✓' : ''}
      </button>
      <div className="v3-todo-main">
        <p className="v3-todo-title">{todo.title}</p>
        <div className="v3-todo-meta">
          {showDate && <span className="v3-mini-tag">{relativeDateLabel(todo.date, today)}</span>}
          {overdue && !showDate && (
            <span className="v3-mini-tag v3-tag-soft-warm">{relativeDateLabel(todo.date, today)}</span>
          )}
          {todo.priority === 'high' && <span className="v3-mini-tag v3-tag-important">重要</span>}
          {todo.priority === 'low' && <span className="v3-mini-tag">次要</span>}
          {todo.done && todo.completedAt && <span className="v3-mini-tag">已完成</span>}
        </div>
        {todo.note && <p className="v3-todo-note">{todo.note}</p>}
      </div>
      <div className="v3-todo-actions">
        {overdue && (
          <button type="button" className="v3-tiny-btn" onClick={moveToToday}>
            移到今天
          </button>
        )}
        {showMove && (
          <>
            <button
              type="button"
              className="v3-icon-btn v3-icon-sm"
              aria-label="上移待办"
              disabled={!canMoveUp}
              onClick={() => void service.moveTodo(todo.id, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="v3-icon-btn v3-icon-sm"
              aria-label="下移待办"
              disabled={!canMoveDown}
              onClick={() => void service.moveTodo(todo.id, 1)}
            >
              ↓
            </button>
          </>
        )}
        <button
          type="button"
          className="v3-icon-btn v3-icon-sm"
          aria-label="编辑待办"
          onClick={() => (onEdit ? onEdit(todo) : openTodo(todo))}
        >
          ✎
        </button>
        <button
          type="button"
          className="v3-icon-btn v3-icon-sm"
          aria-label="删除待办"
          onClick={() => setConfirm(true)}
        >
          ×
        </button>
      </div>
      {confirm && (
        <div className="v3-todo-confirm">
          <span>删除这条待办？</span>
          <button type="button" className="btn btn-sm" onClick={() => setConfirm(false)}>
            取消
          </button>
          <button type="button" className="btn btn-sm v3-danger-btn" onClick={remove}>
            删除
          </button>
        </div>
      )}
    </li>
  );
}

// —— 全部待办列表 ——
export function TodoListModal({
  initialFilter = 'today',
  onClose,
}: {
  initialFilter?: TodoListFilter;
  onClose: () => void;
}) {
  const { state, openTodo } = useLifeApp();
  const today = todayKey();
  const [filter, setFilter] = useState<TodoListFilter>(initialFilter);

  const overdue = useMemo(
    () =>
      state.todos
        .filter((t) => !t.done && t.date < today)
        .sort((a, b) => a.date.localeCompare(b.date) || compareTodos(a, b)),
    [state.todos, today],
  );
  const todayActive = useMemo(
    () => state.todos.filter((t) => t.date === today && !t.done).sort(compareTodos),
    [state.todos, today],
  );
  const todayDone = useMemo(
    () =>
      state.todos
        .filter((t) => t.date === today && t.done)
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '') || compareTodos(a, b)),
    [state.todos, today],
  );
  const allDone = useMemo(
    () =>
      state.todos
        .filter((t) => t.done)
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '') || compareTodos(a, b)),
    [state.todos],
  );
  const allSorted = useMemo(
    () =>
      [...state.todos].sort(
        (a, b) => b.date.localeCompare(a.date) || compareTodos(a, b),
      ),
    [state.todos],
  );

  const tabs: { id: TodoListFilter; label: string; count: number }[] = [
    { id: 'today', label: '今天', count: todayActive.length + todayDone.length },
    { id: 'overdue', label: '逾期', count: overdue.length },
    { id: 'all', label: '全部', count: state.todos.length },
    { id: 'done', label: '已完成', count: allDone.length },
  ];

  return (
    <Modal
      title="全部待办"
      onClose={onClose}
      wide
      footer={
        <div className="v3-modal-actions">
          <button type="button" className="btn btn-primary" onClick={() => openTodo(undefined, today)}>
            ＋ 添加待办
          </button>
          <span className="v3-grow" />
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
        </div>
      }
    >
      <div className="v3-form">
        <div className="segmented v3-todo-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={filter === tab.id ? 'on' : ''}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label}
              {tab.count > 0 ? ` ${tab.count}` : ''}
            </button>
          ))}
        </div>

        {filter === 'today' && (
          <>
            <h3 className="v3-group-title">今天未完成 · {todayActive.length}</h3>
            {todayActive.length ? (
              <ul className="v3-todo-list">
                {todayActive.map((todo, index) => (
                  <TodoRow
                    key={todo.id}
                    todo={todo}
                    today={today}
                    showMove
                    canMoveUp={index > 0}
                    canMoveDown={index < todayActive.length - 1}
                  />
                ))}
              </ul>
            ) : (
              <p className="v3-soft-tip">今天没有未完成的待办。</p>
            )}
            {todayDone.length > 0 && (
              <>
                <h3 className="v3-group-title">今天已完成 · {todayDone.length}</h3>
                <ul className="v3-todo-list">
                  {todayDone.map((todo) => (
                    <TodoRow key={todo.id} todo={todo} today={today} />
                  ))}
                </ul>
              </>
            )}
          </>
        )}

        {filter === 'overdue' &&
          (overdue.length ? (
            <ul className="v3-todo-list">
              {overdue.map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={today} />
              ))}
            </ul>
          ) : (
            <p className="v3-soft-tip">没有逾期的待办，保持得很好。</p>
          ))}

        {filter === 'all' &&
          (allSorted.length ? (
            <ul className="v3-todo-list">
              {allSorted.map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={today} showDate={todo.date !== today} />
              ))}
            </ul>
          ) : (
            <p className="v3-soft-tip">还没有待办，点下方按钮添加第一条。</p>
          ))}

        {filter === 'done' &&
          (allDone.length ? (
            <ul className="v3-todo-list">
              {allDone.map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={today} showDate />
              ))}
            </ul>
          ) : (
            <p className="v3-soft-tip">还没有完成的待办。</p>
          ))}
      </div>
    </Modal>
  );
}

// —— 日程编辑 ——
export function EventEditor({
  event,
  presetDate,
  onClose,
}: {
  event?: CalendarEvent;
  presetDate?: string;
  onClose: () => void;
}) {
  const { service, toast } = useLifeApp();
  const fallbackDate = presetDate && isValidDateKey(presetDate) ? presetDate : todayKey();
  const [title, setTitle] = useState(event?.title ?? '');
  const [date, setDate] = useState(event?.date ?? fallbackDate);
  const [endDate, setEndDate] = useState(event?.endDate ?? event?.date ?? fallbackDate);
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [startTime, setStartTime] = useState(event?.startTime ?? '09:00');
  const [endTime, setEndTime] = useState(event?.endTime ?? '');
  const [location, setLocation] = useState(event?.location ?? '');
  const [note, setNote] = useState(event?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = async () => {
    setError('');
    if (!title.trim()) {
      setError('写下日程标题');
      return;
    }
    if (!isValidDateKey(date)) {
      setError('日程必须有明确日期');
      return;
    }
    if (!isValidDateKey(endDate)) {
      setError('结束日期格式不正确');
      return;
    }
    if (endDate < date) {
      setError('结束日期不能早于开始日期');
      return;
    }
    if (!allDay) {
      if (!startTime) {
        setError('非全天日程请填写开始时间');
        return;
      }
      if (endDate > date && !endTime) {
        setError('跨天日程请填写结束时间');
        return;
      }
      if (endTime && compareEventDateTime(endDate, endTime, date, startTime) <= 0) {
        setError('结束时间要晚于开始时间');
        return;
      }
    }
    setBusy(true);
    try {
      const payload = {
        title,
        date,
        endDate,
        allDay,
        startTime: allDay ? null : startTime,
        endTime: allDay || !endTime ? null : endTime,
        location,
        note,
      };
      if (event) {
        await service.updateEvent(event.id, payload);
        toast('日程已更新');
      } else {
        await service.addEvent(payload);
        toast('已添加日程');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!event) return;
    setBusy(true);
    try {
      await service.deleteEvent(event.id);
      toast('日程已删除');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
      setBusy(false);
    }
  };

  return (
    <Modal
      title={event ? '编辑日程' : '添加日程'}
      onClose={onClose}
      footer={
        confirmDelete ? (
          <div className="v3-confirm-row">
            <span>删除这条日程？不会影响待办。</span>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(false)}>
              再想想
            </button>
            <button type="button" className="btn btn-sm v3-danger-btn" disabled={busy} onClick={() => void remove()}>
              确认删除
            </button>
          </div>
        ) : (
          <div className="v3-modal-actions">
            {event && (
              <button type="button" className="v3-text-danger" onClick={() => setConfirmDelete(true)}>
                删除
              </button>
            )}
            <span className="v3-grow" />
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
              {busy ? '保存中…' : '保存'}
            </button>
          </div>
        )
      }
    >
      <div className="v3-form">
        <label className="field">
          <span>日程标题</span>
          <input
            type="text"
            maxLength={100}
            autoFocus
            value={title}
            placeholder="比如：牙医复诊"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="v3-form-row">
          <label className="field">
            <span>开始日期</span>
            <input
              type="date"
              value={date}
              max="2100-12-31"
              onChange={(e) => {
                const next = e.target.value || todayKey();
                setDate(next);
                if (!endDate || endDate < next) setEndDate(next);
              }}
            />
          </label>
          <label className="field">
            <span>结束日期</span>
            <input
              type="date"
              value={endDate}
              min={date}
              max="2100-12-31"
              onChange={(e) => setEndDate(e.target.value || date)}
            />
          </label>
        </div>
        <label className="field v3-check-field">
          <span>全天事件</span>
          <span className="v3-check-inline">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
            />
            <span>{allDay ? '全天，不需要起止时间' : '按具体时间安排'}</span>
          </span>
        </label>
        {!allDay && (
          <div className="v3-form-row">
            <label className="field">
              <span>开始时间</span>
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </label>
            <label className="field">
              <span>结束时间（单日可选，跨天必填）</span>
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </label>
          </div>
        )}
        <label className="field">
          <span>地点（可选）</span>
          <input type="text" maxLength={80} value={location} onChange={(e) => setLocation(e.target.value)} />
        </label>
        <label className="field">
          <span>备注（可选）</span>
          <textarea
            rows={3}
            maxLength={500}
            value={note}
            placeholder="要带的东西、联系人之类…"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <p className="v3-form-hint">跨天日程可使用结束日期（含当天）；跨天定时需填写结束时间，单日日程按原规则显示在首页和日历中。</p>
        {error && (
          <p className="v3-form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

// —— 日程行（首页与日历共用） ——
export function EventRow({
  event,
  today,
  showDate = false,
  displayDate,
  onEdit,
}: {
  event: CalendarEvent;
  today: string;
  showDate?: boolean;
  /** 当前列表所在日期，用于跨天事件展示“开始/持续中/结束”上下文。 */
  displayDate?: string;
  onEdit?: (event: CalendarEvent) => void;
}) {
  const { service, toast, openEvent } = useLifeApp();
  const [confirm, setConfirm] = useState(false);
  const timeText = showDate
    ? formatEventWhen(event, today, eventTimeLabel(event))
    : displayDate && isMultiDayEvent(event)
      ? formatEventDayLabel(event, displayDate)
      : eventTimeLabel(event);

  const remove = () => {
    void service
      .deleteEvent(event.id)
      .then(() => toast('日程已删除'))
      .catch((error) => toast(error instanceof Error ? error.message : '删除失败'));
  };

  return (
    <li className="v3-event-row">
      <span className={`v3-event-time${event.allDay ? ' is-allday' : ''}`}>{timeText}</span>
      <div className="v3-event-main">
        <p className="v3-event-title">{event.title}</p>
        {event.location && <p className="v3-event-meta">地点：{event.location}</p>}
        {event.note && <p className="v3-event-note">{event.note}</p>}
      </div>
      <div className="v3-event-actions">
        <button
          type="button"
          className="v3-icon-btn v3-icon-sm"
          aria-label="编辑日程"
          onClick={() => (onEdit ? onEdit(event) : openEvent(event))}
        >
          ✎
        </button>
        <button
          type="button"
          className="v3-icon-btn v3-icon-sm"
          aria-label="删除日程"
          onClick={() => setConfirm(true)}
        >
          ×
        </button>
      </div>
      {confirm && (
        <div className="v3-todo-confirm">
          <span>删除这条日程？不会影响待办。</span>
          <button type="button" className="btn btn-sm" onClick={() => setConfirm(false)}>
            取消
          </button>
          <button type="button" className="btn btn-sm v3-danger-btn" onClick={remove}>
            删除
          </button>
        </div>
      )}
    </li>
  );
}

// —— 购物清单商品行 ——
export function ShoppingItemRow({
  item,
  onEdit,
}: {
  item: LifestyleListItem;
  onEdit?: () => void;
}) {
  const { service, toast } = useLifeApp();
  const [confirm, setConfirm] = useState(false);
  const meta = formatShoppingMeta(item);

  const toggle = () => {
    void service
      .toggleListItem(item.id)
      .then(() => toast(item.done ? '已恢复待购买' : '已标记为已购买'))
      .catch((error) => toast(error instanceof Error ? error.message : '操作失败'));
  };

  const remove = () => {
    void service
      .deleteListItem(item.id)
      .then(() => toast('商品已删除'))
      .catch((error) => toast(error instanceof Error ? error.message : '删除失败'));
  };

  return (
    <li className={`v3-shop-row${item.done ? ' is-done' : ''}`}>
      <button
        type="button"
        className="v3-check"
        aria-label={item.done ? '取消已购买' : '标记已购买'}
        aria-pressed={item.done}
        onClick={toggle}
      >
        {item.done ? '✓' : ''}
      </button>
      <div className="v3-shop-main">
        <p className="v3-shop-name">
          <span>{item.text}</span>
          {meta && <span className="v3-shop-meta">{meta}</span>}
        </p>
        {item.note && <p className="v3-shop-note">{item.note}</p>}
      </div>
      <div className="v3-shop-actions">
        {onEdit && (
          <button type="button" className="v3-icon-btn v3-icon-sm" aria-label="编辑商品" onClick={onEdit}>
            ✎
          </button>
        )}
        <button
          type="button"
          className="v3-icon-btn v3-icon-sm"
          aria-label="删除商品"
          onClick={() => setConfirm(true)}
        >
          ×
        </button>
      </div>
      {confirm && (
        <div className="v3-todo-confirm">
          <span>从购物清单删除「{item.text}」？</span>
          <button type="button" className="btn btn-sm" onClick={() => setConfirm(false)}>
            取消
          </button>
          <button type="button" className="btn btn-sm v3-danger-btn" onClick={remove}>
            删除
          </button>
        </div>
      )}
    </li>
  );
}

function ShoppingItemEditor({ item, onClose }: { item: LifestyleListItem; onClose: () => void }) {
  const { service, toast } = useLifeApp();
  const [name, setName] = useState(item.text);
  const [quantity, setQuantity] = useState(String(item.quantity ?? 1));
  const [unit, setUnit] = useState(item.unit ?? '');
  const [price, setPrice] = useState(item.price !== null && item.price !== undefined ? String(item.price) : '');
  const [note, setNote] = useState(item.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setError('');
    if (!name.trim()) {
      setError('写下商品名称');
      return;
    }
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('数量要大于 0');
      return;
    }
    const priceValue = price.trim() === '' ? null : Number(price);
    if (priceValue !== null && (!Number.isFinite(priceValue) || priceValue < 0)) {
      setError('价格不能小于 0');
      return;
    }
    setBusy(true);
    try {
      await service.updateListItem(item.id, name, {
        quantity: qty,
        unit,
        price: priceValue,
        note,
      });
      toast('商品已更新');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="编辑商品"
      onClose={onClose}
      footer={
        <div className="v3-modal-actions">
          <span className="v3-grow" />
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
            {busy ? '保存中…' : '保存'}
          </button>
        </div>
      }
    >
      <div className="v3-form">
        <label className="field">
          <span>商品名称</span>
          <input type="text" maxLength={120} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="v3-form-row v3-form-row-3">
          <label className="field">
            <span>数量</span>
            <input
              type="number"
              min="0.01"
              step="any"
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
          <label className="field">
            <span>单位（可选）</span>
            <input
              type="text"
              maxLength={10}
              value={unit}
              placeholder="盒 / 斤"
              onChange={(e) => setUnit(e.target.value)}
            />
          </label>
          <label className="field">
            <span>价格（可选）</span>
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={price}
              placeholder="¥"
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
        </div>
        <label className="field">
          <span>备注（可选）</span>
          <input type="text" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {error && (
          <p className="v3-form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

// —— 购物清单完整管理 ——
export function ShoppingModal({
  initialListId,
  editItemId,
  createNew = false,
  onClose,
}: {
  initialListId?: string;
  editItemId?: string;
  createNew?: boolean;
  onClose: () => void;
}) {
  const { service, state, toast } = useLifeApp();
  const shoppingLists = shoppingListsOf(state);
  const [listId, setListId] = useState(() => {
    if (initialListId && shoppingLists.some((list) => list.id === initialListId)) return initialListId;
    return shoppingLists[0]?.id ?? '';
  });
  const [creatingList, setCreatingList] = useState(createNew || shoppingLists.length === 0);
  const [newListName, setNewListName] = useState('');
  const [listError, setListError] = useState('');
  const [editingItem, setEditingItem] = useState<LifestyleListItem | null>(() =>
    editItemId ? state.listItems.find((item) => item.id === editItemId) ?? null : null,
  );
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [addError, setAddError] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedList =
    shoppingLists.find((list) => list.id === listId) ?? shoppingLists[0] ?? null;
  const items = selectedList ? listItemsOf(state, selectedList.id) : [];
  const pending = items.filter((item) => !item.done);
  const done = items.filter((item) => item.done);

  const runBusy = async (action: () => Promise<void>, setErr: (msg: string) => void) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setErr(err instanceof Error ? err.message : '操作失败');
    } finally {
      setBusy(false);
    }
  };

  const createList = async () => {
    setListError('');
    await runBusy(async () => {
      const created = await service.addList(newListName.trim() || '购物清单', 'shopping');
      setListId(created.id);
      setCreatingList(false);
      setNewListName('');
      toast('已创建购物清单');
    }, setListError);
  };

  const addItem = async () => {
    if (!selectedList) return;
    setAddError('');
    if (!name.trim()) {
      setAddError('写下商品名称');
      return;
    }
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setAddError('数量要大于 0');
      return;
    }
    const priceValue = price.trim() === '' ? null : Number(price);
    if (priceValue !== null && (!Number.isFinite(priceValue) || priceValue < 0)) {
      setAddError('价格不能小于 0');
      return;
    }
    await runBusy(async () => {
      await service.addListItem(selectedList.id, name, {
        quantity: qty,
        unit,
        price: priceValue,
        note,
      });
      setName('');
      setQuantity('1');
      setUnit('');
      setPrice('');
      setNote('');
      toast('已添加商品');
    }, setAddError);
  };

  return (
    <>
      <Modal
        title="购物清单"
        onClose={onClose}
        wide
        footer={
          <div className="v3-modal-actions">
            {shoppingLists.length > 0 && !creatingList && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setCreatingList(true);
                  setNewListName('');
                  setListError('');
                }}
              >
                ＋ 新建清单
              </button>
            )}
            <span className="v3-grow" />
            <button type="button" className="btn" onClick={onClose}>
              关闭
            </button>
          </div>
        }
      >
        <div className="v3-form">
          {creatingList || !selectedList ? (
            <div className="v3-shop-create">
              <p className="v3-soft-tip">
                {shoppingLists.length
                  ? '给新的购物清单起个名字：'
                  : '还没有购物清单，先创建一个，之后可以在「生活 · 生活清单」里继续管理。'}
              </p>
              <div className="v3-list-add">
                <input
                  type="text"
                  maxLength={50}
                  value={newListName}
                  placeholder="比如：本周采购"
                  onChange={(e) => setNewListName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void createList();
                  }}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() => void createList()}
                >
                  创建购物清单
                </button>
                {shoppingLists.length > 0 && (
                  <button type="button" className="btn btn-sm" onClick={() => setCreatingList(false)}>
                    取消
                  </button>
                )}
              </div>
              {listError && (
                <p className="v3-form-error" role="alert">
                  {listError}
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="v3-shop-head">
                {shoppingLists.length > 1 ? (
                  <label className="field v3-shop-select">
                    <span>当前清单</span>
                    <select value={selectedList.id} onChange={(e) => setListId(e.target.value)}>
                      {shoppingLists.map((list) => (
                        <option key={list.id} value={list.id}>
                          {list.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div>
                    <strong>{selectedList.name}</strong>
                    <p className="v3-soft-tip">与「生活 · 生活清单」共用同一份数据</p>
                  </div>
                )}
                <span className="v3-mini-tag">
                  待购买 {pending.length} / 共 {items.length} 项
                </span>
              </div>

              <div className="v3-shop-add-card">
                <div className="v3-form-row">
                  <label className="field">
                    <span>商品名称</span>
                    <input
                      type="text"
                      maxLength={120}
                      value={name}
                      placeholder="比如：牛奶"
                      onChange={(e) => setName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void addItem();
                      }}
                    />
                  </label>
                  <div className="v3-form-row v3-form-row-3">
                    <label className="field">
                      <span>数量</span>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        inputMode="decimal"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>单位</span>
                      <input
                        type="text"
                        maxLength={10}
                        value={unit}
                        placeholder="盒"
                        onChange={(e) => setUnit(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>价格</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={price}
                        placeholder="¥"
                        onChange={(e) => setPrice(e.target.value)}
                      />
                    </label>
                  </div>
                </div>
                <label className="field">
                  <span>备注（可选）</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={note}
                    placeholder="品牌、规格之类…"
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <div className="v3-modal-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy || !name.trim()}
                    onClick={() => void addItem()}
                  >
                    ＋ 添加商品
                  </button>
                </div>
                {addError && (
                  <p className="v3-form-error" role="alert">
                    {addError}
                  </p>
                )}
              </div>

              {items.length ? (
                <>
                  <h3 className="v3-group-title">待购买 · {pending.length}</h3>
                  {pending.length ? (
                    <ul className="v3-shop-list">
                      {pending.map((item) => (
                        <ShoppingItemRow key={item.id} item={item} onEdit={() => setEditingItem(item)} />
                      ))}
                    </ul>
                  ) : (
                    <p className="v3-soft-tip">都买齐了。</p>
                  )}
                  {done.length > 0 && (
                    <>
                      <h3 className="v3-group-title">已购买 · {done.length}</h3>
                      <ul className="v3-shop-list">
                        {done.map((item) => (
                          <ShoppingItemRow key={item.id} item={item} onEdit={() => setEditingItem(item)} />
                        ))}
                      </ul>
                    </>
                  )}
                </>
              ) : (
                <p className="v3-soft-tip">这个购物清单还是空的，从上面添加第一件商品吧。</p>
              )}
            </>
          )}
        </div>
      </Modal>
      {editingItem && <ShoppingItemEditor item={editingItem} onClose={() => setEditingItem(null)} />}
    </>
  );
}

// —— 生活记录详情 ——
export function MomentDetailModal({ moment, onClose }: { moment: LifeMoment; onClose: () => void }) {
  const { service, toast, openMoment } = useLifeApp();
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await service.deleteMoment(moment.id);
      toast('生活片段已删除');
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : '删除失败');
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
        title="生活记录"
        onClose={onClose}
        footer={
          confirmDelete ? (
            <div className="v3-confirm-row">
              <span>删除这条生活记录？图片也会一并清理。</span>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(false)}>
                再想想
              </button>
              <button type="button" className="btn btn-sm v3-danger-btn" disabled={busy} onClick={() => void remove()}>
                确认删除
              </button>
            </div>
          ) : (
            <div className="v3-modal-actions">
              <button type="button" className="v3-text-danger" onClick={() => setConfirmDelete(true)}>
                删除
              </button>
              <span className="v3-grow" />
              <button type="button" className="btn" onClick={onClose}>
                关闭
              </button>
              <button type="button" className="btn btn-primary" onClick={() => openMoment(moment)}>
                编辑
              </button>
            </div>
          )
        }
      >
        <article className="v3-moment-detail">
          <div className="v3-moment-head">
            <span className="v3-date-chip">{relativeDateLabel(moment.date, todayKey())}</span>
            {moment.mood && <MoodChip mood={moment.mood} />}
          </div>
          {moment.imageIds.length > 0 && (
            <div className={`v3-moment-photos n${Math.min(3, moment.imageIds.length)}`}>
              {moment.imageIds.map((id, index) => (
                <PhotoThumb
                  key={id}
                  id={id}
                  alt={`生活记录图片 ${index + 1}`}
                  onClick={() => setLightbox(id)}
                />
              ))}
            </div>
          )}
          {moment.text && <p className="v3-moment-text">{moment.text}</p>}
          {moment.tags.length > 0 && (
            <div className="v3-tag-row">
              {moment.tags.map((tag) => (
                <span key={tag} className="v3-mini-tag">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </article>
      </Modal>
      {lightbox && <PhotoViewer id={lightbox} onClose={() => setLightbox(null)} />}
    </>
  );
}
import { useMemo, useState } from 'react';
import { useLifeApp } from './app-context';
import { Modal } from './common';
import { EventEditor, EventRow, TodoEditor, TodoRow } from './HomeEditors';
import { formatDateLabel, isValidDateKey, parseKey, todayKey } from '../../core/time';
import {
  compareTodos,
  eventsOnDate,
  monthKeyOf,
  monthMatrix,
  shiftDateKey,
  shiftMonth,
  shortDateLabel,
  weekDates,
  weekdayShortOf,
} from '../../core/v3/calendar';
import type { CalendarEvent, Todo } from '../../core/v3/types';

type CalendarView = 'month' | 'week' | 'day';

const WEEK_HEADERS = ['一', '二', '三', '四', '五', '六', '日'];
const VIEWS: { id: CalendarView; label: string }[] = [
  { id: 'month', label: '月视图' },
  { id: 'week', label: '周视图' },
  { id: 'day', label: '日视图' },
];

export function CalendarModal({
  initialDate,
  onClose,
}: {
  initialDate?: string;
  onClose: () => void;
}) {
  const { state } = useLifeApp();
  const today = todayKey();
  const startDate = initialDate && isValidDateKey(initialDate) ? initialDate : today;
  const [view, setView] = useState<CalendarView>('month');
  const [selectedDate, setSelectedDate] = useState(startDate);
  const [anchor, setAnchor] = useState(() => {
    const d = parseKey(startDate);
    return { year: d.getFullYear(), monthIndex: d.getMonth() };
  });
  const [todoDraft, setTodoDraft] = useState<{ todo?: Todo; date: string } | null>(null);
  const [eventDraft, setEventDraft] = useState<{ event?: CalendarEvent; date: string } | null>(null);

  const weeks = useMemo(() => monthMatrix(anchor.year, anchor.monthIndex), [anchor]);
  const week = useMemo(() => weekDates(selectedDate), [selectedDate]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of state.events) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    return map;
  }, [state.events]);

  const todosByDate = useMemo(() => {
    const map = new Map<string, { total: number; pending: number }>();
    for (const todo of state.todos) {
      const cur = map.get(todo.date) ?? { total: 0, pending: 0 };
      cur.total += 1;
      if (!todo.done) cur.pending += 1;
      map.set(todo.date, cur);
    }
    return map;
  }, [state.todos]);

  const dayEvents = eventsOnDate(state.events, selectedDate);
  const dayTodos = state.todos.filter((todo) => todo.date === selectedDate);
  const dayActive = dayTodos.filter((todo) => !todo.done).sort(compareTodos);
  const dayDone = dayTodos
    .filter((todo) => todo.done)
    .sort(
      (a, b) =>
        (b.completedAt ?? '').localeCompare(a.completedAt ?? '') || compareTodos(a, b),
    );

  const syncAnchor = (dateKey: string) => {
    const d = parseKey(dateKey);
    setAnchor({ year: d.getFullYear(), monthIndex: d.getMonth() });
  };

  const selectDate = (dateKey: string) => {
    setSelectedDate(dateKey);
    if (view === 'month') syncAnchor(dateKey);
  };

  const goToday = () => {
    setSelectedDate(today);
    syncAnchor(today);
  };

  const shiftPrevNext = (dir: -1 | 1) => {
    if (view === 'month') {
      const next = shiftMonth(anchor.year, anchor.monthIndex, dir);
      setAnchor(next);
      const key = monthKeyOf(next.year, next.monthIndex);
      if (!selectedDate.startsWith(key)) {
        setSelectedDate(today.startsWith(key) ? today : `${key}-01`);
      }
      return;
    }
    const nextDate = shiftDateKey(selectedDate, dir * (view === 'week' ? 7 : 1));
    setSelectedDate(nextDate);
    syncAnchor(nextDate);
  };

  const periodLabel =
    view === 'month'
      ? `${anchor.year}年${anchor.monthIndex + 1}月`
      : view === 'week'
        ? `${shortDateLabel(week[0])} – ${shortDateLabel(week[6])}`
        : `${formatDateLabel(selectedDate)} ${weekdayShortOf(selectedDate)}`;
  const prevLabel = view === 'month' ? '上一月' : view === 'week' ? '上一周' : '前一天';
  const nextLabel = view === 'month' ? '下一月' : view === 'week' ? '下一周' : '后一天';

  const cellLabel = (dateKey: string): string => {
    const events = eventsByDate.get(dateKey)?.length ?? 0;
    const pending = todosByDate.get(dateKey)?.pending ?? 0;
    const bits = [shortDateLabel(dateKey), weekdayShortOf(dateKey)];
    if (pending) bits.push(`待办 ${pending} 项`);
    if (events) bits.push(`日程 ${events} 项`);
    return bits.join('，');
  };

  const renderMarks = (dateKey: string) => {
    const events = eventsByDate.get(dateKey)?.length ?? 0;
    const pending = todosByDate.get(dateKey)?.pending ?? 0;
    if (!events && !pending) return null;
    return (
      <span className="v3-cal-marks" aria-hidden="true">
        {pending > 0 && <i className="v3-cal-dot v3-cal-dot-todo" />}
        {events > 0 && <i className="v3-cal-dot v3-cal-dot-event" />}
      </span>
    );
  };

  return (
    <>
      <Modal
        title="日历与日程"
        onClose={onClose}
        wide
        footer={
          <div className="v3-modal-actions">
            <span className="v3-soft-tip">点击日期查看当天安排，可直接在该日创建待办或日程。</span>
            <span className="v3-grow" />
            <button type="button" className="btn" onClick={onClose}>
              关闭
            </button>
          </div>
        }
      >
        <div className="v3-cal">
          <div className="v3-cal-toolbar">
            <div className="segmented v3-cal-views" role="tablist" aria-label="日历视图">
              {VIEWS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={view === item.id}
                  className={view === item.id ? 'on' : ''}
                  onClick={() => {
                    setView(item.id);
                    syncAnchor(selectedDate);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="v3-cal-nav">
              <button type="button" className="btn btn-sm" aria-label={prevLabel} onClick={() => shiftPrevNext(-1)}>
                ‹ {prevLabel}
              </button>
              <strong className="v3-cal-period">{periodLabel}</strong>
              <button type="button" className="btn btn-sm" aria-label={nextLabel} onClick={() => shiftPrevNext(1)}>
                {nextLabel} ›
              </button>
              <button type="button" className="btn btn-sm" onClick={goToday}>
                回到今天
              </button>
            </div>
          </div>

          {view === 'month' && (
            <div className="v3-cal-month" aria-label="月历">
              <div className="v3-cal-weekdays" aria-hidden="true">
                {WEEK_HEADERS.map((label) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
              <div className="v3-cal-grid">
                {weeks.flat().map((cell) => (
                  <button
                    key={cell.dateKey}
                    type="button"
                    className={`v3-cal-cell${cell.inMonth ? '' : ' is-out'}${
                      cell.dateKey === selectedDate ? ' is-selected' : ''
                    }${cell.dateKey === today ? ' is-today' : ''}`}
                    aria-label={cellLabel(cell.dateKey)}
                    aria-pressed={cell.dateKey === selectedDate}
                    onClick={() => selectDate(cell.dateKey)}
                  >
                    <span className="v3-cal-day">{cell.day}</span>
                    {renderMarks(cell.dateKey)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {view === 'week' && (
            <div className="v3-cal-week" aria-label="周历">
              {week.map((dateKey) => {
                const d = parseKey(dateKey);
                return (
                  <button
                    key={dateKey}
                    type="button"
                    className={`v3-cal-week-cell${dateKey === selectedDate ? ' is-selected' : ''}${
                      dateKey === today ? ' is-today' : ''
                    }`}
                    aria-label={cellLabel(dateKey)}
                    aria-pressed={dateKey === selectedDate}
                    onClick={() => selectDate(dateKey)}
                  >
                    <span>{weekdayShortOf(dateKey)}</span>
                    <strong>{d.getDate()}</strong>
                    {renderMarks(dateKey)}
                  </button>
                );
              })}
            </div>
          )}

          {view === 'day' && (
            <div className="v3-cal-dayhero">
              <span className="v3-cal-dayhero-num">{parseKey(selectedDate).getDate()}</span>
              <div>
                <strong>{formatDateLabel(selectedDate)}</strong>
                <p>
                  {weekdayShortOf(selectedDate)}
                  {selectedDate === today ? ' · 今天' : ''}
                </p>
              </div>
            </div>
          )}

          <section className="v3-cal-panel" aria-label={`${shortDateLabel(selectedDate)}的安排`}>
            <header className="v3-cal-panel-head">
              <div>
                <h3>
                  {shortDateLabel(selectedDate)} · {weekdayShortOf(selectedDate)}
                </h3>
                <p className="v3-soft-tip">
                  待办 {dayActive.length} 项待完成
                  {dayDone.length ? `，${dayDone.length} 项已完成` : ''} · 日程 {dayEvents.length} 项
                </p>
              </div>
              <div className="v3-cal-panel-actions">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setTodoDraft({ date: selectedDate })}
                >
                  ＋ 待办
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setEventDraft({ date: selectedDate })}
                >
                  ＋ 日程
                </button>
              </div>
            </header>

            <div className="v3-cal-block">
              <h4>待办</h4>
              {dayActive.length ? (
                <ul className="v3-todo-list">
                  {dayActive.map((todo, index) => (
                    <TodoRow
                      key={todo.id}
                      todo={todo}
                      today={today}
                      showMove
                      canMoveUp={index > 0}
                      canMoveDown={index < dayActive.length - 1}
                      onEdit={(item) => setTodoDraft({ todo: item, date: item.date })}
                    />
                  ))}
                </ul>
              ) : (
                <p className="v3-soft-tip">这一天还没有待完成的待办。</p>
              )}
              {dayDone.length > 0 && (
                <>
                  <h4 className="v3-cal-subtitle">已完成</h4>
                  <ul className="v3-todo-list">
                    {dayDone.map((todo) => (
                      <TodoRow
                        key={todo.id}
                        todo={todo}
                        today={today}
                        onEdit={(item) => setTodoDraft({ todo: item, date: item.date })}
                      />
                    ))}
                  </ul>
                </>
              )}
            </div>

            <div className="v3-cal-block">
              <h4>日程</h4>
              {dayEvents.length ? (
                <ul className="v3-event-list">
                  {dayEvents.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      today={today}
                      onEdit={(item) => setEventDraft({ event: item, date: item.date })}
                    />
                  ))}
                </ul>
              ) : (
                <p className="v3-soft-tip">这一天还没有日程，点右上角「＋ 日程」添加。</p>
              )}
            </div>
          </section>
        </div>
      </Modal>

      {todoDraft && (
        <TodoEditor
          todo={todoDraft.todo}
          presetDate={todoDraft.date}
          onClose={() => setTodoDraft(null)}
        />
      )}
      {eventDraft && (
        <EventEditor
          event={eventDraft.event}
          presetDate={eventDraft.date}
          onClose={() => setEventDraft(null)}
        />
      )}
    </>
  );
}
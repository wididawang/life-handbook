import { useState, type ReactNode } from 'react';
import { useLifeApp } from './app-context';
import { EventRow, TodoRow } from './HomeEditors';
import { MoreIcon, NoteIcon, PlanIcon, TodayIcon } from '../../ui/scrapbook-icons';
import { Wordmark } from '../../ui/scrapbook-brand';
import { StickerPal } from '../../ui/sticker-pal';
import { WeatherCard } from './WeatherCard';
import { WeatherFuture } from './WeatherFuture';
import { WeatherHourly } from './WeatherHourly';
import { resolveWeatherUiMode } from '../../core/weather/format';
import type { WeatherSnapshot } from '../../core/weather/types';
import { greetingOf, seasonOf, todayKey, daysBetween } from '../../core/time';
import { eventTimeLabel, nextTimedEventOnDate, shortDateLabel, weekdayShortOf } from '../../core/v3/calendar';
import { homeDashboardService } from '../../core/v3/home';
import {
  dayFactKindLabel,
  formatMonthDay,
  formatYmdDot,
  getDayFacts,
  getUpcomingFacts,
  holidayRegionLabel,
  lunarDateOf,
  nextFestivalFact,
} from '../../core/v3/almanac';
import type { DayFact, DayFactKind } from '../../content/holidays';

const WEEKDAY_EN = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const WEEKDAY_CN_FULL = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

const FACT_BADGE_CLASS: Record<DayFactKind, string> = {
  'statutory-holiday': 'is-holiday',
  'adjusted-rest-day': 'is-rest',
  'adjusted-workday': 'is-work',
  'traditional-festival': 'is-traditional',
  'international-day': 'is-intl',
  'public-holiday': 'is-holiday',
  'solar-term': 'is-term',
};

function factBadgeText(fact: DayFact): string {
  if (fact.kind === 'solar-term') return '节气';
  return `${holidayRegionLabel(fact.region)} · ${dayFactKindLabel(fact.kind)}`;
}

function FactBadge({ fact }: { fact: DayFact }) {
  return (
    <span className={`dash-fact-badge ${FACT_BADGE_CLASS[fact.kind]}`}>
      {factBadgeText(fact)}
    </span>
  );
}

/** Life Handbook 3.1 首页：个人生活仪表盘（日期/农历/节日/今日安排/未来几天/快捷入口）。 */
export function TodayPage() {
  const {
    service,
    state,
    toast,
    openTodo,
    openTodoList,
    openEvent,
    openCalendar,
    openShopping,
    openMoment,
    weather,
    refreshWeather,
    online,
  } = useLifeApp();
  const selectedWeatherPlace = state.preferences.weatherLocation ?? null;
  const weatherMode = resolveWeatherUiMode(selectedWeatherPlace, weather);
  const weatherSnapshot: WeatherSnapshot | null = weatherMode === 'ready' ? weather.snapshot : null;
  const [quickTodo, setQuickTodo] = useState('');
  const [busyQuickTodo, setBusyQuickTodo] = useState(false);

  const now = new Date();
  const dateKey = todayKey();
  const weekday = WEEKDAY_CN_FULL[now.getDay()];
  const season = seasonOf(now);
  const pool = service.contentPool();
  const dashboard = homeDashboardService.snapshot({ state, pool, now });
  const { counts, todos, events: dashEvents } = dashboard;
  const todayEvents = dashEvents.today;
  const upcoming = dashEvents.upcoming;

  const holidayRegions = state.preferences.holidayRegions ?? ['CN'];
  const lunar = lunarDateOf(dateKey);
  const todayFacts = getDayFacts(dateKey, holidayRegions);
  const upcomingFacts = getUpcomingFacts(dateKey, holidayRegions, 7);
  const nextFact = nextFestivalFact(dateKey, holidayRegions, 60);
  const nextTimed = nextTimedEventOnDate(todayEvents, now);
  const nextTodo = todos.todayActive[0] ?? null;

  const addQuickTodo = async () => {
    const title = quickTodo.trim();
    if (!title) return;
    setBusyQuickTodo(true);
    try {
      await service.addTodo({ title, date: dateKey });
      setQuickTodo('');
      toast('已添加到今天的待办');
    } catch (error) {
      toast(error instanceof Error ? error.message : '添加失败');
    } finally {
      setBusyQuickTodo(false);
    }
  };

  const shortcuts: { id: string; icon: ReactNode; label: string; hint: string; run: () => void }[] = [
    { id: 'calendar', icon: <TodayIcon />, label: '日历', hint: '月 / 周 / 日', run: () => openCalendar(dateKey) },
    { id: 'todos', icon: <PlanIcon />, label: '待办', hint: '今天要做的事', run: () => openTodoList('today') },
    { id: 'shopping', icon: <MoreIcon />, label: '购物', hint: '最近购物清单', run: () => openShopping() },
    { id: 'moment', icon: <NoteIcon />, label: '记录生活', hint: '照片或一句话', run: () => openMoment() },
  ];

  return (
    <div className="v3-page v3-today dash-home">
      {/* 今日信息 */}
      <section className="dash-head" data-home-section="head" aria-label="今日信息">
        <div className="dash-head-top">
          <div className="dash-brand">
            <div className="brand-text">
              <span className="brand-en">LIFE HANDBOOK</span>
              <Wordmark />
            </div>
            <StickerPal />
          </div>
          <span className="dash-head-en">
            TODAY · {formatYmdDot(dateKey)} · {WEEKDAY_EN[now.getDay()]}
          </span>
        </div>
        <div className="dash-head-main">
          <div className="dash-head-copy">
            <p className="dash-greeting">{greetingOf(now, state.profile.nickname)}</p>
            <h1 className="dash-title">今天，{weekday}</h1>
            <p className="dash-date-cn">
              {now.getFullYear()}年{now.getMonth() + 1}月{now.getDate()}日
              {lunar ? ` · 农历${lunar.display}` : ''} · {season}季
            </p>
            {todayFacts.length > 0 && (
              <div className="dash-head-facts">
                {todayFacts.slice(0, 3).map((fact) => (
                  <span key={fact.id} className={`dash-fact-badge ${FACT_BADGE_CLASS[fact.kind]}`}>
                    {holidayRegionLabel(fact.region)} · {fact.name}
                  </span>
                ))}
              </div>
            )}
          </div>
          <WeatherCard
            selectedPlace={selectedWeatherPlace}
            weather={weather}
            online={online}
            onRefresh={() => {
              void refreshWeather();
            }}
          />
        </div>
      </section>

      {/* 今日安排 */}
      <section className="dash-section" data-home-section="today" aria-label="今日安排">
        <div className="dash-section-head">
          <div>
            <p className="dash-kicker">01 · 今日概览</p>
            <h2>今日安排</h2>
          </div>
          <div className="dash-head-actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={() => openEvent(undefined, dateKey)}>
              ＋ 日程
            </button>
            <button type="button" className="btn btn-sm" onClick={() => openCalendar(dateKey)}>
              日历
            </button>
          </div>
        </div>

        <div className="dash-overview">
          <button
            type="button"
            className="dash-stat"
            onClick={() => openTodoList('today')}
            aria-label={`今日待办 ${counts.todoTodayPending} 项，查看全部待办`}
          >
            <span>待办事项</span>
            <strong>{counts.todoTodayPending}</strong>
            <small>
              {counts.todoOverdue > 0
                ? `${counts.todoOverdue} 项逾期`
                : counts.todoTodayDone > 0
                  ? `已完成 ${counts.todoTodayDone} 项`
                  : '今天还没有待办'}
            </small>
          </button>
          <button
            type="button"
            className="dash-stat"
            onClick={() => openCalendar(dateKey)}
            aria-label={`今日日程 ${counts.eventsToday} 项，打开日历`}
          >
            <span>日程安排</span>
            <strong>{counts.eventsToday}</strong>
            <small>{upcoming.length > 0 ? `近期还有 ${upcoming.length} 项` : '接下来 7 天'}</small>
          </button>
          <button
            type="button"
            className="dash-stat"
            onClick={() => openTodoList('overdue')}
            aria-label={`逾期待办 ${counts.todoOverdue} 项，查看全部逾期待办`}
          >
            <span>重要提醒</span>
            <strong>{counts.todoOverdue}</strong>
            <small>{counts.todoOverdue > 0 ? '逾期未完成事项' : '暂无逾期事项'}</small>
          </button>
        </div>

        <div className="dash-next-line">
          {nextTimed ? (
            <>
              下一项安排：
              <strong>
                {nextTimed.status === 'ongoing' ? '进行中 · ' : ''}
                {eventTimeLabel(nextTimed.event)} {nextTimed.event.title}
              </strong>
            </>
          ) : nextTodo ? (
            <>
              下一项待办：<strong>{nextTodo.title}</strong>
            </>
          ) : (
            <span>今天还没有安排，可以从右上角添加日程或写下待办。</span>
          )}
        </div>

        <div className="dash-columns">
          <div className="dash-block dash-events">
            <div className="dash-block-head">
              <h3>今日日程</h3>
              <span>{todayEvents.length > 0 ? `共 ${todayEvents.length} 项` : '时间轴 / 全天事件'}</span>
            </div>
            {todayEvents.length > 0 ? (
              <ul className="v3-event-list">
                {todayEvents.slice(0, 4).map((event) => (
                  <EventRow key={event.id} event={event} today={dateKey} displayDate={dateKey} />
                ))}
              </ul>
            ) : (
              <p className="dash-empty">
                今天没有日程。
                <button type="button" className="dash-more-link" onClick={() => openEvent(undefined, dateKey)}>
                  添加今天的日程 →
                </button>
              </p>
            )}
            {todayEvents.length > 4 && (
              <button type="button" className="dash-more-link" onClick={() => openCalendar(dateKey)}>
                今天还有 {todayEvents.length - 4} 项日程，打开日历 →
              </button>
            )}
          </div>

          <div className="dash-block dash-todos">
            <div className="dash-block-head">
              <h3>今日待办</h3>
              <span>
                {todos.todayActive.length > 0 ? `${todos.todayActive.length} 项待完成` : '今天要做的事'}
              </span>
            </div>
            <div className="v3-home-quick-add dash-quick-add">
              <input
                type="text"
                maxLength={80}
                value={quickTodo}
                placeholder="添加今天的待办，回车保存…"
                aria-label="快速添加今天的待办"
                onChange={(event) => setQuickTodo(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void addQuickTodo();
                }}
              />
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={busyQuickTodo || !quickTodo.trim()}
                onClick={() => void addQuickTodo()}
              >
                添加
              </button>
            </div>

            {todos.overdue.length > 0 && (
              <div className="dash-overdue">
                <p className="dash-overdue-label">逾期未完成 · {todos.overdue.length}</p>
                <ul className="v3-todo-list">
                  {todos.overdue.slice(0, 2).map((todo) => (
                    <TodoRow key={todo.id} todo={todo} today={dateKey} />
                  ))}
                </ul>
                {todos.overdue.length > 2 && (
                  <button type="button" className="dash-more-link" onClick={() => openTodoList('overdue')}>
                    还有 {todos.overdue.length - 2} 项逾期待办，查看全部 →
                  </button>
                )}
              </div>
            )}

            {todos.todayActive.length > 0 ? (
              <>
                <ul className="v3-todo-list">
                  {todos.todayActive.slice(0, 5).map((todo) => (
                    <TodoRow key={todo.id} todo={todo} today={dateKey} />
                  ))}
                </ul>
                {todos.todayActive.length > 5 && (
                  <button type="button" className="dash-more-link" onClick={() => openTodoList('today')}>
                    还有 {todos.todayActive.length - 5} 项待办，查看全部 →
                  </button>
                )}
              </>
            ) : (
              <p className="dash-empty">今天还没有待办，写一件最想先做的事。</p>
            )}
            <div className="dash-todo-done-line">
              {todos.todayDone.length > 0
                ? `今天已完成 ${todos.todayDone.length} 项`
                : '完成后会在这里沉淀今天的进度'}
              <button type="button" className="dash-more-link" onClick={() => openTodo(undefined, dateKey)}>
                完整添加 →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 今天是什么日子 */}
      <section className="dash-section" data-home-section="day" aria-label="今天是什么日子">
        <div className="dash-section-head">
          <div>
            <p className="dash-kicker">02 · 今天是什么日子</p>
            <h2>日期、农历与节日</h2>
          </div>
        </div>
        <div className="dash-day-body">
          <div className="dash-lunar">
            <strong>{lunar ? `农历${lunar.display}` : '农历日期暂不可用'}</strong>
            <small>
              {formatYmdDot(dateKey)} · {weekday}
              {lunar ? ` · ${lunar.yearGanZhi}年` : ''}
            </small>
          </div>
          <div className="dash-facts">
            {todayFacts.length > 0 ? (
              todayFacts.map((fact) => (
                <div key={fact.id} className="dash-fact-row">
                  <div className="dash-fact-main">
                    <span className="dash-fact-name">{fact.name}</span>
                    {fact.note && <span className="dash-fact-note">{fact.note}</span>}
                  </div>
                  <FactBadge fact={fact} />
                </div>
              ))
            ) : (
              <p className="dash-empty">
                今天没有法定假日、传统节日或国际纪念日；农历日期和公历信息仍按真实日历计算。
              </p>
            )}
          </div>
        </div>
        {nextFact && (
          <p className="dash-next-fact">
            下一个{dayFactKindLabel(nextFact.kind)}：
            <strong>
              {nextFact.name} · {formatMonthDay(nextFact.date)}（{daysBetween(dateKey, nextFact.date)} 天后）
            </strong>
          </p>
        )}
      </section>

      {/* 未来几天 */}
      <section className="dash-section" data-home-section="upcoming" aria-label="未来几天">
        <div className="dash-section-head">
          <div>
            <p className="dash-kicker">03 · 未来几天</p>
            <h2>接下来 7 天</h2>
          </div>
        </div>
        <div className="dash-upcoming-grid">
          <div className="dash-block dash-upcoming">
            <div className="dash-block-head">
              <h3>未来日程</h3>
              <span>{upcoming.length > 0 ? `共 ${upcoming.length} 项` : '暂无安排'}</span>
            </div>
            {upcoming.length > 0 ? (
              <ul className="v3-event-list">
                {upcoming.slice(0, 4).map((event) => (
                  <EventRow key={event.id} event={event} today={dateKey} showDate />
                ))}
              </ul>
            ) : (
              <p className="dash-empty">接下来 7 天没有日程，可以提前安排一件想做的事。</p>
            )}
            {upcoming.length > 4 && (
              <button type="button" className="dash-more-link" onClick={() => openCalendar(dateKey)}>
                还有 {upcoming.length - 4} 项近期日程，打开日历 →
              </button>
            )}
          </div>
          <div className="dash-block dash-upcoming">
            <div className="dash-block-head">
              <h3>节假日与纪念日</h3>
              <span>{upcomingFacts.length > 0 ? `共 ${upcomingFacts.length} 条` : '暂无'}</span>
            </div>
            {upcomingFacts.length > 0 ? (
              <ul className="dash-upcoming-list">
                {upcomingFacts.slice(0, 5).map((fact) => (
                  <li key={fact.id} className="dash-upcoming-item">
                    <span className="dash-upcoming-date">{shortDateLabel(fact.date)}</span>
                    <div className="dash-upcoming-main">
                      <span className="dash-upcoming-name">{fact.name}</span>
                      <span className="dash-upcoming-meta">
                        {weekdayShortOf(fact.date)} ·{' '}
                        {fact.kind === 'solar-term'
                          ? '节气'
                          : `${holidayRegionLabel(fact.region)} · ${dayFactKindLabel(fact.kind)}`}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dash-empty">接下来 7 天没有节日或纪念日记录。</p>
            )}
          </div>
        </div>
        <div className="dash-weather-future" data-weather-panel="forecast">
          {weatherMode === 'no-city' && (
            <div className="weather-forecast-placeholder">
              <span className="weather-forecast-title">未来天气</span>
              <span>选择城市后查看小时与 7 天预报</span>
            </div>
          )}
          {weatherMode === 'loading' && (
            <div className="weather-forecast-placeholder" role="status">
              <span className="weather-forecast-title">未来天气</span>
              <span>正在获取天气…</span>
            </div>
          )}
          {weatherMode === 'error' && (
            <div className="weather-forecast-placeholder" role="status">
              <span className="weather-forecast-title">未来天气</span>
              <span>天气暂时获取失败</span>
            </div>
          )}
          {weatherMode === 'ready' && weatherSnapshot && (
            <>
              <WeatherHourly snapshot={weatherSnapshot} />
              <WeatherFuture snapshot={weatherSnapshot} />
            </>
          )}
        </div>
      </section>

      {/* 快捷入口 */}
      <section className="dash-shortcuts" data-home-section="tools" aria-label="快捷入口">
        {shortcuts.map((tool) => (
          <button key={tool.id} type="button" className="dash-shortcut" onClick={tool.run}>
            <span className="dash-shortcut-glyph" aria-hidden="true">
              {tool.icon}
            </span>
            <strong>{tool.label}</strong>
            <small>{tool.hint}</small>
          </button>
        ))}
      </section>
    </div>
  );
}
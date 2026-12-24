import { useState } from 'react';
import { useLifeApp } from './app-context';
import { PhotoThumb, SectionTitle } from './common';
import { EventRow, ShoppingItemRow, TodoRow } from './HomeEditors';
import { MoodChip, formatWishMeta } from './lifeBits';
import { CATEGORY_MAP } from '../../content/categories';
import { greetingOf, seasonOf, todayKey, WEEKDAY_LABELS } from '../../core/time';
import { shortDateLabel } from '../../core/v3/calendar';
import { homeDashboardService } from '../../core/v3/home';
import type { LifestyleContent } from '../../core/v3/types';

/** 首页：实用型生活工作台（今天｜我的日常生活工作台）。 */
export function TodayPage() {
  const {
    service,
    state,
    toast,
    goLife,
    goInspire,
    openTodo,
    openTodoList,
    openEvent,
    openCalendar,
    openShopping,
    openWish,
    openListPicker,
    openMoment,
    openMomentDetail,
    openContent,
  } = useLifeApp();
  const [quickTodo, setQuickTodo] = useState('');
  const [quickShop, setQuickShop] = useState('');
  const [busyQuickTodo, setBusyQuickTodo] = useState(false);
  const [busyQuickShop, setBusyQuickShop] = useState(false);

  const now = new Date();
  const dateKey = todayKey();
  const weekday = WEEKDAY_LABELS[now.getDay()];
  const season = seasonOf(now);
  const pool = service.contentPool();
  const dashboard = homeDashboardService.snapshot({ state, pool, now });
  const { counts, todos, events: dashEvents, shopping, wishes, moments, inspiration } = dashboard;
  const todayEvents = dashEvents.today;
  const upcoming = dashEvents.upcoming;
  const shoppingList = shopping.list;
  const shoppingItems = shopping.items;
  const shopPending = shoppingItems.filter((item) => !item.done);
  const shopDone = shoppingItems.filter((item) => item.done);
  const favIds = new Set(state.favorites.map((fav) => fav.id));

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

  const addQuickShop = async () => {
    const name = quickShop.trim();
    if (!shoppingList || !name) return;
    setBusyQuickShop(true);
    try {
      await service.addListItem(shoppingList.id, name, { quantity: 1 });
      setQuickShop('');
      toast('已添加到购物清单');
    } catch (error) {
      toast(error instanceof Error ? error.message : '添加失败');
    } finally {
      setBusyQuickShop(false);
    }
  };

  const toggleWishDone = (id: string, done: boolean) => {
    void service
      .toggleWish(id)
      .then(() => toast(done ? '已恢复为想完成' : '太棒了，又完成一个心愿'))
      .catch((error) => toast(error instanceof Error ? error.message : '操作失败'));
  };

  const toggleContentFav = (content: LifestyleContent) => {
    void service
      .toggleContentFavorite(content)
      .then((added) => toast(added ? '已收藏，可在「生活 · 我的收藏」查看' : '已取消收藏'))
      .catch((error) => toast(error instanceof Error ? error.message : '收藏失败'));
  };

  const toggleAdviceFav = () => {
    if (!inspiration.advice) return;
    const advice = inspiration.advice;
    void service
      .toggleAdviceFavorite(advice)
      .then((added) => toast(added ? '已收藏这条生活建议' : '已取消收藏'))
      .catch((error) => toast(error instanceof Error ? error.message : '收藏失败'));
  };

  const tools: { id: string; glyph: string; label: string; hint: string; run: () => void }[] = [
    { id: 'add-todo', glyph: '✎', label: '添加待办', hint: '记下要做的事', run: () => openTodo(undefined, dateKey) },
    { id: 'shopping', glyph: '☑', label: '购物清单', hint: '打开最近清单', run: () => openShopping() },
    { id: 'lists', glyph: '☰', label: '生活清单', hint: '计划与准备', run: () => goLife('lists') },
    { id: 'wishes', glyph: '♡', label: '我的心愿', hint: '想做的事', run: () => goLife('wishes') },
    { id: 'moment', glyph: '◐', label: '记录生活', hint: '照片或一句话', run: () => openMoment() },
    { id: 'add-event', glyph: '◷', label: '添加日程', hint: '有时间的安排', run: () => openEvent(undefined, dateKey) },
  ];

  return (
    <div className="v3-page v3-today v3-home">
      {/* 1. 顶部日期与问候 */}
      <section className="v3-home-head" data-home-section="head" aria-label="日期与问候">
        <div className="v3-home-head-main">
          <p className="v3-kicker">TODAY · {now.getFullYear()}年{now.getMonth() + 1}月</p>
          <h1>{greetingOf(now, state.profile.nickname)}</h1>
          <p className="v3-home-sub">今天要做什么、有什么安排，都在这里。</p>
        </div>
        <div className="v3-home-today" aria-label={`今天 ${now.getMonth() + 1}月${now.getDate()}日 ${weekday}`}>
          <strong>
            {now.getMonth() + 1}月{now.getDate()}日
          </strong>
          <span>
            {weekday} · {season}季
          </span>
        </div>
      </section>

      {/* 2. 今日概览 */}
      <section className="v3-home-overview" data-home-section="overview" aria-label="今日概览">
        <button
          type="button"
          className="v3-stat"
          onClick={() => openTodoList('today')}
          aria-label={`今日待办 ${counts.todoTodayPending} 项，查看全部待办`}
        >
          <span className="v3-stat-label">今日待办</span>
          <strong className="v3-stat-num">{counts.todoTodayPending}</strong>
          <small>
            {counts.todoOverdue > 0
              ? `${counts.todoOverdue} 项逾期`
              : counts.todoTodayDone > 0
                ? `已完成 ${counts.todoTodayDone} 项`
                : '点开查看'}
          </small>
        </button>
        <button
          type="button"
          className="v3-stat"
          onClick={() => openCalendar(dateKey)}
          aria-label={`今日日程 ${counts.eventsToday} 项，打开日历`}
        >
          <span className="v3-stat-label">今日日程</span>
          <strong className="v3-stat-num">{counts.eventsToday}</strong>
          <small>{upcoming.length > 0 ? `近期还有 ${upcoming.length} 项` : '点开日历'}</small>
        </button>
        <button
          type="button"
          className="v3-stat"
          onClick={() => openShopping()}
          aria-label={`待购买商品 ${counts.shoppingPending} 件，打开购物清单`}
        >
          <span className="v3-stat-label">待购买</span>
          <strong className="v3-stat-num">{counts.shoppingPending}</strong>
          <small>{shoppingList ? shoppingList.name : '还没有购物清单'}</small>
        </button>
      </section>

      {/* 3. 今日待办 */}
      <section className="card v3-home-card v3-home-todos" data-home-section="todos" aria-label="今日待办">
        <SectionTitle
          title="今日待办"
          hint={
            counts.todoTodayPending + counts.todoTodayDone > 0
              ? `今天 ${counts.todoTodayPending + counts.todoTodayDone} 项 · 未完成 ${counts.todoTodayPending} 项`
              : '今天要做的事，先记下来'
          }
          action={
            <div className="v3-head-actions">
              <button type="button" className="btn btn-sm" onClick={() => openTodoList('today')}>
                查看全部
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => openTodo(undefined, dateKey)}>
                ＋ 添加
              </button>
            </div>
          }
        />
        <div className="v3-home-quick-add">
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
          <div className="v3-todo-group v3-todo-overdue">
            <h3 className="v3-group-title">
              逾期未完成 <span>{todos.overdue.length}</span>
            </h3>
            <ul className="v3-todo-list">
              {todos.overdue.slice(0, 3).map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={dateKey} />
              ))}
            </ul>
            {todos.overdue.length > 3 && (
              <button type="button" className="v3-more-link" onClick={() => openTodoList('overdue')}>
                还有 {todos.overdue.length - 3} 项逾期待办，查看全部 →
              </button>
            )}
          </div>
        )}

        <div className="v3-todo-group v3-todo-today">
          <h3 className="v3-group-title">
            今天 <span>{todos.todayActive.length} 项待完成</span>
          </h3>
          {todos.todayActive.length > 0 ? (
            <>
              <ul className="v3-todo-list">
                {todos.todayActive.slice(0, 6).map((todo, index) => (
                  <TodoRow
                    key={todo.id}
                    todo={todo}
                    today={dateKey}
                    showMove
                    canMoveUp={index > 0}
                    canMoveDown={index < Math.min(todos.todayActive.length, 6) - 1}
                  />
                ))}
              </ul>
              {todos.todayActive.length > 6 && (
                <button type="button" className="v3-more-link" onClick={() => openTodoList('today')}>
                  还有 {todos.todayActive.length - 6} 项待办，查看全部 →
                </button>
              )}
            </>
          ) : (
            <div className="v3-home-empty">
              <p>{todos.todayDone.length > 0 ? '今天的待办都完成了，有新的再记下来。' : '今天还没有待办，写一件最想先做的事。'}</p>
            </div>
          )}
        </div>

        {todos.todayDone.length > 0 && (
          <div className="v3-todo-group v3-todo-done">
            <h3 className="v3-group-title">
              今天已完成 <span>{todos.todayDone.length}</span>
            </h3>
            <ul className="v3-todo-list">
              {todos.todayDone.slice(0, 3).map((todo) => (
                <TodoRow key={todo.id} todo={todo} today={dateKey} />
              ))}
            </ul>
            {todos.todayDone.length > 3 && (
              <button type="button" className="v3-more-link" onClick={() => openTodoList('today')}>
                还有 {todos.todayDone.length - 3} 项已完成，查看全部 →
              </button>
            )}
          </div>
        )}
      </section>

      {/* 4. 日历与近期日程 */}
      <section className="card v3-home-card v3-home-calendar" data-home-section="calendar" aria-label="日历与日程">
        <SectionTitle
          title="日历与日程"
          hint="今天的安排，以及接下来 7 天"
          action={
            <div className="v3-head-actions">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => openEvent(undefined, dateKey)}>
                ＋ 日程
              </button>
              <button type="button" className="btn btn-sm" onClick={() => openCalendar(dateKey)}>
                打开完整日历
              </button>
            </div>
          }
        />
        <div className="v3-event-group">
          <h3 className="v3-group-title">
            今天的日程 <span>{todayEvents.length}</span>
          </h3>
          {todayEvents.length > 0 ? (
            <ul className="v3-event-list">
              {todayEvents.slice(0, 4).map((event) => (
                <EventRow key={event.id} event={event} today={dateKey} />
              ))}
            </ul>
          ) : (
            <div className="v3-home-empty">
              <p>今天没有日程。</p>
              <button type="button" className="btn btn-sm" onClick={() => openEvent(undefined, dateKey)}>
                ＋ 添加今天的日程
              </button>
            </div>
          )}
          {todayEvents.length > 4 && (
            <button type="button" className="v3-more-link" onClick={() => openCalendar(dateKey)}>
              今天还有 {todayEvents.length - 4} 项日程，打开日历 →
            </button>
          )}
        </div>
        {upcoming.length > 0 && (
          <div className="v3-event-group">
            <h3 className="v3-group-title">
              近期日程 <span>接下来 7 天</span>
            </h3>
            <ul className="v3-event-list">
              {upcoming.slice(0, 4).map((event) => (
                <EventRow key={event.id} event={event} today={dateKey} showDate />
              ))}
            </ul>
            {upcoming.length > 4 && (
              <button type="button" className="v3-more-link" onClick={() => openCalendar(dateKey)}>
                还有 {upcoming.length - 4} 项近期日程，打开日历 →
              </button>
            )}
          </div>
        )}
      </section>

      {/* 5. 常用生活工具 */}
      <section className="v3-tool-grid" data-home-section="tools" aria-label="常用生活工具">
        {tools.map((tool) => (
          <button key={tool.id} type="button" className="v3-tool-btn" onClick={tool.run}>
            <span className="v3-tool-ico" aria-hidden="true">
              {tool.glyph}
            </span>
            <span className="v3-tool-text">
              <strong>{tool.label}</strong>
              <small>{tool.hint}</small>
            </span>
          </button>
        ))}
      </section>

      {/* 6. 最近使用的购物清单 */}
      <section className="card v3-home-card v3-home-shopping" data-home-section="shopping" aria-label="购物清单">
        <SectionTitle
          title="购物清单"
          hint={
            shoppingList
              ? `${shoppingList.name} · 待购买 ${shopPending.length} 件 / 共 ${shoppingItems.length} 件`
              : '与「生活 · 生活清单」共用同一份数据'
          }
          action={
            <div className="v3-head-actions">
              <button type="button" className="btn btn-sm" onClick={() => openShopping()}>
                查看全部
              </button>
              <button type="button" className="btn btn-sm" onClick={() => openShopping({ createNew: true })}>
                ＋ 新清单
              </button>
            </div>
          }
        />
        {shoppingList ? (
          <>
            <div className="v3-home-quick-add">
              <input
                type="text"
                maxLength={120}
                value={quickShop}
                placeholder="添加商品，比如：牛奶…"
                aria-label="快速添加商品到购物清单"
                onChange={(event) => setQuickShop(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void addQuickShop();
                }}
              />
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={busyQuickShop || !quickShop.trim()}
                onClick={() => void addQuickShop()}
              >
                添加
              </button>
            </div>
            {shoppingItems.length > 0 ? (
              <>
                <ul className="v3-shop-list">
                  {shopPending.map((item) => (
                    <ShoppingItemRow
                      key={item.id}
                      item={item}
                      onEdit={() => openShopping({ listId: shoppingList.id, editItemId: item.id })}
                    />
                  ))}
                </ul>
                {shopPending.length === 0 && (
                  <p className="v3-soft-tip">待购买的商品都买齐了。</p>
                )}
                {shopDone.length > 0 && (
                  <>
                    <h3 className="v3-group-title v3-group-done">
                      已购买 <span>{shopDone.length}</span>
                    </h3>
                    <ul className="v3-shop-list">
                      {shopDone.slice(0, 2).map((item) => (
                        <ShoppingItemRow
                          key={item.id}
                          item={item}
                          onEdit={() => openShopping({ listId: shoppingList.id, editItemId: item.id })}
                        />
                      ))}
                    </ul>
                    {shopDone.length > 2 && (
                      <button type="button" className="v3-more-link" onClick={() => openShopping({ listId: shoppingList.id })}>
                        还有 {shopDone.length - 2} 项已购买，查看全部 →
                      </button>
                    )}
                  </>
                )}
              </>
            ) : (
              <div className="v3-home-empty">
                <p>这个购物清单还是空的，先加一件要买的东西。</p>
              </div>
            )}
          </>
        ) : (
          <div className="v3-home-empty">
            <p>还没有购物清单。创建一个，首页就会显示待购买数量。</p>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => openShopping({ createNew: true })}>
              创建购物清单
            </button>
          </div>
        )}
      </section>

      {/* 7. 最近心愿 */}
      <section className="card v3-home-card v3-home-wishes" data-home-section="wishes" aria-label="最近心愿">
        <SectionTitle
          title="最近心愿"
          hint="最近添加的心愿，完成后会进入我的足迹"
          action={
            <div className="v3-head-actions">
              <button type="button" className="btn btn-sm" onClick={() => goLife('wishes')}>
                查看全部
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => openWish()}>
                ＋ 心愿
              </button>
            </div>
          }
        />
        {wishes.length > 0 ? (
          <ul className="v3-home-wish-list">
            {wishes.map((wish) => (
              <li key={wish.id} className={`v3-home-wish${wish.done ? ' is-done' : ''}`}>
                <button
                  type="button"
                  className="v3-check"
                  aria-label={wish.done ? '恢复未完成' : '标记已完成'}
                  aria-pressed={wish.done}
                  onClick={() => toggleWishDone(wish.id, wish.done)}
                >
                  {wish.done ? '✓' : ''}
                </button>
                {wish.imageId && <PhotoThumb id={wish.imageId} alt="心愿配图" className="v3-wish-thumb" />}
                <button type="button" className="v3-home-wish-main" onClick={() => openWish(wish)}>
                  <strong>{wish.title}</strong>
                  <small>{formatWishMeta(wish)}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="v3-home-empty">
            <p>还没有心愿，把想做的事写下来，有空慢慢完成。</p>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => openWish()}>
              写下第一个心愿
            </button>
          </div>
        )}
      </section>

      {/* 8. 最近生活记录 */}
      <section className="card v3-home-card v3-home-moments" data-home-section="moments" aria-label="最近生活记录">
        <SectionTitle
          title="最近生活记录"
          hint="一到三条真实片段，点开就能回看"
          action={
            <div className="v3-head-actions">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => openMoment()}>
                ＋ 记录生活
              </button>
              <button type="button" className="btn btn-sm" onClick={() => goLife('moments')}>
                查看全部
              </button>
            </div>
          }
        />
        {moments.length > 0 ? (
          <ul className="v3-home-moment-list">
            {moments.map((moment) => (
              <li key={moment.id} className="v3-home-moment">
                <button type="button" className="v3-home-moment-main" onClick={() => openMomentDetail(moment)}>
                  <span className="v3-home-moment-top">
                    <span className="v3-date-chip">{shortDateLabel(moment.date)}</span>
                    {moment.mood && <MoodChip mood={moment.mood} />}
                    {moment.imageIds.length > 0 && (
                      <span className="v3-mini-tag">{moment.imageIds.length} 张图片</span>
                    )}
                  </span>
                  {moment.text && <span className="v3-home-moment-text">{moment.text}</span>}
                </button>
                {moment.imageIds[0] && (
                  <button
                    type="button"
                    className="v3-home-moment-thumb"
                    aria-label="查看生活记录图片"
                    onClick={() => openMomentDetail(moment)}
                  >
                    <PhotoThumb id={moment.imageIds[0]} alt="生活记录图片" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="v3-home-empty">
            <p>还没有生活记录。拍一张照片，或者写一句话，都可以保存下来。</p>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => openMoment()}>
              记录第一条生活
            </button>
          </div>
        )}
      </section>

      {/* 9. 少量生活灵感 */}
      <section className="card v3-home-card v3-home-inspire" data-home-section="inspire" aria-label="生活灵感">
        <SectionTitle
          title="生活灵感"
          hint="只留一点，放在工具后面"
          action={
            <div className="v3-head-actions">
              <button type="button" className="btn btn-sm" onClick={() => goLife('favorites')}>
                我的收藏
              </button>
              <button type="button" className="btn btn-sm" onClick={() => goInspire('discover')}>
                去灵感中心 →
              </button>
            </div>
          }
        />
        {inspiration.advice ? (
          <div className="v3-home-advice">
            <div className="v3-home-insp-head">
              <div>
                <p className="v3-kicker">今日生活建议</p>
                <h3>{inspiration.advice.title}</h3>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={toggleAdviceFav}
                aria-pressed={favIds.has(`advice:${inspiration.advice.id}`)}
              >
                {favIds.has(`advice:${inspiration.advice.id}`) ? '★ 已收藏' : '☆ 收藏'}
              </button>
            </div>
            <p className="v3-home-advice-text">{inspiration.advice.text}</p>
            <div className="v3-home-insp-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  openListPicker({
                    title: inspiration.advice!.title,
                    summary: inspiration.advice!.text,
                    category: inspiration.advice!.category,
                  })
                }
              >
                ＋ 加入清单
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  openWish(undefined, {
                    title: inspiration.advice!.title.slice(0, 40),
                    note: inspiration.advice!.text.slice(0, 120),
                  })
                }
              >
                ♡ 加入心愿
              </button>
            </div>
          </div>
        ) : (
          <p className="v3-soft-tip">今天的建议暂时没加载出来，去灵感中心看看其他内容。</p>
        )}
        {inspiration.contents.length > 0 && (
          <ul className="v3-home-insp-list">
            {inspiration.contents.map((item) => {
              const cat = CATEGORY_MAP[item.category];
              const favorited = favIds.has(`content:${item.id}`);
              return (
                <li key={item.id} className="v3-home-insp-item">
                  <div className="v3-home-insp-item-top">
                    <span className="v3-cat-text" style={{ color: cat.accent }}>
                      {cat.short}
                    </span>
                    <button
                      type="button"
                      className="v3-home-insp-title"
                      onClick={() => openContent({ content: item })}
                    >
                      {item.title}
                    </button>
                  </div>
                  <p>{item.summary}</p>
                  <div className="v3-home-insp-actions">
                    <button type="button" className="btn btn-sm" onClick={() => openContent({ content: item })}>
                      阅读
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => toggleContentFav(item)}
                      aria-pressed={favorited}
                    >
                      {favorited ? '★ 已收藏' : '☆ 收藏'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => openListPicker({ title: item.title, summary: item.summary })}
                    >
                      ＋ 清单
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        openWish(undefined, {
                          title: item.title.slice(0, 40),
                          note: item.summary.slice(0, 120),
                        })
                      }
                    >
                      ♡ 心愿
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
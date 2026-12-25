// 首页工作台统一聚合服务：所有首页数字与列表都从这里计算，组件不直接拼查询逻辑。
// 数据来源统一是 LifestyleService 的 IndexedDB 状态（todos / events / lists+listItems / wishes / moments / 内容池），不新建重复数据源。
import { compareTodos, eventEndDate, eventsOnDate, upcomingEvents, weekdayShortOf } from './calendar';
import { buildDailyContext, type DailyContext } from './discovery';
import type { LifeState } from './lifestyle';
import type {
  CalendarEvent,
  DateKey,
  LifeMoment,
  LifestyleContent,
  LifestyleList,
  LifestyleListItem,
  Todo,
  Wishlist,
} from './types';
import { keyOf, todayKey } from '../time';

export interface HomeCounts {
  /** 今天尚未完成的待办数 */
  todoTodayPending: number;
  /** 今天已完成的待办数 */
  todoTodayDone: number;
  /** 逾期且未完成的待办数 */
  todoOverdue: number;
  /** 今天的日程数 */
  eventsToday: number;
  /** 最近使用的购物清单里待购买（未勾选）的商品数 */
  shoppingPending: number;
  /** 最近使用的购物清单商品总数 */
  shoppingTotal: number;
}

export interface HomeTodos {
  overdue: Todo[];
  todayActive: Todo[];
  todayDone: Todo[];
}

export interface HomeShopping {
  /** 最近使用的购物清单（category === 'shopping'，按 updatedAt 取最新） */
  list: LifestyleList | null;
  lists: LifestyleList[];
  items: LifestyleListItem[];
  pending: LifestyleListItem[];
  pendingCount: number;
}

export interface HomeInspiration {
  advice: DailyContext['advice'] | null;
  contents: LifestyleContent[];
}

export interface HomeDashboard {
  dateKey: DateKey;
  counts: HomeCounts;
  todos: HomeTodos;
  events: { today: CalendarEvent[]; upcoming: CalendarEvent[] };
  shopping: HomeShopping;
  wishes: Wishlist[];
  moments: LifeMoment[];
  inspiration: HomeInspiration;
}

/** 所有购物清单按最近使用时间排序（规范生活清单数据，不另建一套购物数据）。 */
export function shoppingListsOf(state: Pick<LifeState, 'lists'>): LifestyleList[] {
  return state.lists
    .filter((list) => list.category === 'shopping')
    .sort(
      (a, b) =>
        b.updatedAt.localeCompare(a.updatedAt) ||
        b.createdAt.localeCompare(a.createdAt) ||
        b.id.localeCompare(a.id),
    );
}

export function listItemsOf(
  state: Pick<LifeState, 'listItems'>,
  listId: string,
): LifestyleListItem[] {
  return state.listItems.filter((item) => item.listId === listId).sort((a, b) => a.order - b.order);
}

export function shoppingSummaryOf(state: Pick<LifeState, 'lists' | 'listItems'>): HomeShopping {
  const lists = shoppingListsOf(state);
  const list = lists[0] ?? null;
  const items = list ? listItemsOf(state, list.id) : [];
  const pending = items.filter((item) => !item.done);
  return { list, lists, items, pending, pendingCount: pending.length };
}

/** 购物清单商品的数量/单位/价格/备注摘要（普通清单项目返回空字符串）。 */
export function formatShoppingMeta(item: LifestyleListItem): string {
  const parts: string[] = [];
  const qty = item.quantity;
  if (qty !== undefined && qty !== null) {
    parts.push(`×${Number.isInteger(qty) ? qty : Number(qty.toFixed(2))}${item.unit ? ` ${item.unit}` : ''}`);
  } else if (item.unit) {
    parts.push(item.unit);
  }
  if (item.price !== undefined && item.price !== null) {
    parts.push(`¥${Number(item.price.toFixed(2))}`);
  }
  return parts.join(' · ');
}

/** 日程列表的日期+时间摘要，如「明天 09:00–10:30」「12月25日–12月28日 全天」。 */
export function formatEventWhen(event: CalendarEvent, today: DateKey, timeLabel: string): string {
  const end = eventEndDate(event);
  const datePartOf = (key: DateKey, withYear: boolean): string => {
    const [y, m, d] = key.split('-').map(Number);
    return `${withYear ? `${y}年` : ''}${m}月${d}日 ${weekdayShortOf(key)}`;
  };
  if (end > event.date) {
    const crossYear = event.date.slice(0, 4) !== end.slice(0, 4);
    return `${datePartOf(event.date, crossYear)}–${datePartOf(end, crossYear)} ${timeLabel}`;
  }
  const datePart =
    event.date === today ? '今天' : datePartOf(event.date, false);
  return `${datePart} ${timeLabel}`;
}

export class HomeDashboardService {
  /** 由统一状态生成首页快照；日期与时间都按本地时区计算。 */
  snapshot(input: {
    state: LifeState;
    pool: LifestyleContent[];
    now?: Date;
  }): HomeDashboard {
    const { state, pool } = input;
    const now = input.now ?? new Date();
    const dateKey = keyOf(now);

    const overdue = state.todos
      .filter((todo) => !todo.done && todo.date < dateKey)
      .sort((a, b) => a.date.localeCompare(b.date) || compareTodos(a, b));
    const todayActive = state.todos
      .filter((todo) => todo.date === dateKey && !todo.done)
      .sort(compareTodos);
    const todayDone = state.todos
      .filter((todo) => todo.date === dateKey && todo.done)
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '') || compareTodos(a, b));

    const todayEvents = eventsOnDate(state.events, dateKey);
    const upcoming = upcomingEvents(state.events, dateKey, 7);

    const shopping = shoppingSummaryOf(state);

    const wishes = [...state.wishes]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3);
    const moments = [...state.moments]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3);

    const daily = buildDailyContext(
      pool,
      {
        dateKey,
        interests: state.profile.interests,
        favorites: state.favorites,
        history: state.history,
      },
      state.dailySkips,
    );
    let inspiration: HomeInspiration = { advice: null, contents: [] };
    if (daily) {
      const contents: LifestyleContent[] = [];
      for (const item of [daily.content, daily.recommendations[0]]) {
        if (item && !contents.some((c) => c.id === item.id)) contents.push(item);
      }
      inspiration = { advice: daily.advice, contents: contents.slice(0, 2) };
    }

    return {
      dateKey,
      counts: {
        todoTodayPending: todayActive.length,
        todoTodayDone: todayDone.length,
        todoOverdue: overdue.length,
        eventsToday: todayEvents.length,
        shoppingPending: shopping.pendingCount,
        shoppingTotal: shopping.items.length,
      },
      todos: { overdue, todayActive, todayDone },
      events: { today: todayEvents, upcoming },
      shopping,
      wishes,
      moments,
      inspiration,
    };
  }
}

export const homeDashboardService = new HomeDashboardService();

/** 测试与其它模块使用的默认日期键（本地今天）。 */
export const homeTodayKey = (): DateKey => todayKey();
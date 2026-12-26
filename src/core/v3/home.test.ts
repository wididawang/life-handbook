import { describe, expect, it } from 'vitest';
import {
  BACKUP_KIND,
  BACKUP_SCHEMA_VERSION,
  validateBackupFile,
} from './backup';
import {
  compareEventDateTime,
  compareEvents,
  eventCoversDate,
  eventDurationDays,
  eventEndDate,
  eventTimeLabel,
  eventsOnDate,
  formatEventDayLabel,
  formatTimeRange,
  isMultiDayEvent,
  isValidTime,
  monthMatrix,
  nextTimedEventOnDate,
  shiftDateKey,
  shiftMonth,
  upcomingEvents,
  weekDates,
} from './calendar';
import { LIFESTYLE_DB_VERSION, MemoryLifestyleDB, STORE_KEY_PATHS } from './db';
import {
  formatEventWhen,
  formatShoppingMeta,
  homeDashboardService,
  listItemsOf,
  shoppingListsOf,
  shoppingSummaryOf,
} from './home';
import { LifestyleService } from './lifestyle';
import type { BackupFile, CalendarEvent } from './types';
import { addDaysToKey, daysBetween, keyOf, localDateKeyOf } from '../time';

const TODAY = '2026-12-24';
const NOW = new Date(2026, 11, 24, 9, 30);

async function makeService() {
  const db = new MemoryLifestyleDB();
  const service = new LifestyleService(db);
  await service.init();
  return { db, service };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 6));

function snapshotOf(service: LifestyleService, now = NOW) {
  return homeDashboardService.snapshot({ state: service.getState(), pool: service.contentPool(), now });
}

describe('待办服务', () => {
  it('新增待办默认今天，标题必填，优先级与备注可选', async () => {
    const { service } = await makeService();
    await expect(service.addTodo({ title: '   ' })).rejects.toThrow('写下待办标题');

    const first = await service.addTodo({ title: '  交水电费  ', note: '  APP 上操作 ', priority: 'high', date: TODAY });
    expect(first.title).toBe('交水电费');
    expect(first.date).toBe(TODAY);
    expect(first.note).toBe('APP 上操作');
    expect(first.priority).toBe('high');
    expect(first.done).toBe(false);
    expect(first.completedAt).toBeNull();
    expect(first.order).toBe(0);

    const second = await service.addTodo({ title: '买牛奶', date: TODAY });
    expect(second.priority).toBe('normal');
    expect(second.note).toBe('');
    expect(second.order).toBe(1);
  });

  it('编辑待办支持改标题、日期、优先级和备注，并保留完成状态', async () => {
    const { db, service } = await makeService();
    const todo = await service.addTodo({ title: '旧标题', date: TODAY });
    await service.updateTodo(todo.id, {
      title: '新标题',
      date: '2026-12-26',
      note: '改到周六',
      priority: 'low',
    });
    const updated = service.getState().todos.find((t) => t.id === todo.id)!;
    expect(updated.title).toBe('新标题');
    expect(updated.date).toBe('2026-12-26');
    expect(updated.priority).toBe('low');
    expect(updated.note).toBe('改到周六');

    await expect(
      service.updateTodo(todo.id, { title: ' ', date: TODAY, note: '', priority: 'normal' }),
    ).rejects.toThrow('写下待办标题');
    await expect(
      service.updateTodo(todo.id, { title: '标题', date: '2026-13-40', note: '', priority: 'normal' }),
    ).rejects.toThrow('待办日期格式不正确');

    const reloaded = new LifestyleService(db);
    await reloaded.init();
    expect(reloaded.getState().todos[0].title).toBe('新标题');
    expect(reloaded.getState().todos[0].date).toBe('2026-12-26');
  });

  it('完成 / 恢复未完成会记录或清空完成时间', async () => {
    const { service } = await makeService();
    const todo = await service.addTodo({ title: '散步', date: TODAY });
    await service.toggleTodo(todo.id);
    expect(service.getState().todos[0].done).toBe(true);
    expect(service.getState().todos[0].completedAt).toBeTruthy();
    await service.toggleTodo(todo.id);
    expect(service.getState().todos[0].done).toBe(false);
    expect(service.getState().todos[0].completedAt).toBeNull();
  });

  it('同一天待办支持上移 / 下移，删除后自动重排顺序', async () => {
    const { db, service } = await makeService();
    const a = await service.addTodo({ title: 'A', date: TODAY });
    const b = await service.addTodo({ title: 'B', date: TODAY });
    const c = await service.addTodo({ title: 'C', date: TODAY });

    await service.moveTodo(c.id, -1);
    const afterMove = service
      .getState()
      .todos.filter((t) => t.date === TODAY)
      .sort((x, y) => x.order - y.order)
      .map((t) => t.title);
    expect(afterMove).toEqual(['A', 'C', 'B']);

    // 删掉中间一项后剩余顺序归一，且重新加载仍然正确。
    await service.deleteTodo(c.id);
    const remaining = service
      .getState()
      .todos.filter((t) => t.date === TODAY)
      .sort((x, y) => x.order - y.order);
    expect(remaining.map((t) => t.id)).toEqual([a.id, b.id]);
    expect(remaining.map((t) => t.order)).toEqual([0, 1]);

    const reloaded = new LifestyleService(db);
    await reloaded.init();
    expect(
      reloaded
        .getState()
        .todos.filter((t) => t.date === TODAY)
        .sort((x, y) => x.order - y.order)
        .map((t) => t.title),
    ).toEqual(['A', 'B']);
  });

  it('待办状态：逾期、今日未完成、今日已完成分别统计，未来待办不计入今天', async () => {
    const { service } = await makeService();
    await service.addTodo({ title: '逾期事项', date: '2026-12-20' });
    const doneToday = await service.addTodo({ title: '今天已完成', date: TODAY });
    await service.toggleTodo(doneToday.id);
    await service.addTodo({ title: '今天未完成', date: TODAY });
    await service.addTodo({ title: '明天的事', date: '2026-12-25' });
    await service.addTodo({ title: '下个月的事', date: '2027-01-03' });

    const dash = snapshotOf(service);
    expect(dash.dateKey).toBe(TODAY);
    expect(dash.todos.overdue.map((t) => t.title)).toEqual(['逾期事项']);
    expect(dash.todos.todayActive.map((t) => t.title)).toEqual(['今天未完成']);
    expect(dash.todos.todayDone.map((t) => t.title)).toEqual(['今天已完成']);
    expect(dash.counts.todoTodayPending).toBe(1);
    expect(dash.counts.todoTodayDone).toBe(1);
    expect(dash.counts.todoOverdue).toBe(1);

    // 切换到另一天，首页数字随之变化。
    const nextDay = snapshotOf(service, new Date(2026, 11, 25, 8, 0));
    expect(nextDay.todos.todayActive.map((t) => t.title)).toEqual(['明天的事']);
    expect(nextDay.todos.overdue.map((t) => t.title)).toEqual(['逾期事项', '今天未完成']);
  });
});

describe('日程服务', () => {
  it('全天日程不保存起止时间，普通日程保存开始与可选结束时间', async () => {
    const { service } = await makeService();
    await expect(
      service.addEvent({ title: ' ', date: TODAY, allDay: true, startTime: null, endTime: null }),
    ).rejects.toThrow('写下日程标题');
    await expect(
      service.addEvent({ title: '错误日期', date: '2026-02-30', allDay: true, startTime: null, endTime: null }),
    ).rejects.toThrow('日程必须有明确日期');

    const allDay = await service.addEvent({
      title: '  朋友生日  ',
      date: TODAY,
      allDay: true,
      startTime: '09:00',
      endTime: '10:00',
      location: '家里',
    });
    expect(allDay.title).toBe('朋友生日');
    expect(allDay.allDay).toBe(true);
    expect(allDay.startTime).toBeNull();
    expect(allDay.endTime).toBeNull();
    expect(allDay.location).toBe('家里');
    expect(allDay.createdAt).toBeTruthy();
    expect(allDay.updatedAt).toBeTruthy();

    const timed = await service.addEvent({
      title: '牙医复诊',
      date: TODAY,
      allDay: false,
      startTime: '14:00',
      endTime: '15:30',
      location: '口腔医院',
      note: '带医保卡',
    });
    expect(timed.startTime).toBe('14:00');
    expect(timed.endTime).toBe('15:30');
    expect(timed.allDay).toBe(false);
  });

  it('日程时间校验：非全天必须有开始时间，结束时间要晚于开始时间', async () => {
    const { service } = await makeService();
    await expect(
      service.addEvent({ title: '缺开始时间', date: TODAY, allDay: false, startTime: null, endTime: null }),
    ).rejects.toThrow('非全天日程请填写开始时间');
    await expect(
      service.addEvent({ title: '格式错', date: TODAY, allDay: false, startTime: '9点', endTime: null }),
    ).rejects.toThrow('非全天日程请填写开始时间');
    await expect(
      service.addEvent({ title: '结束格式错', date: TODAY, allDay: false, startTime: '09:00', endTime: '25:00' }),
    ).rejects.toThrow('结束时间格式不正确');
    await expect(
      service.addEvent({ title: '时间倒挂', date: TODAY, allDay: false, startTime: '10:00', endTime: '10:00' }),
    ).rejects.toThrow('结束时间要晚于开始时间');
    await expect(
      service.addEvent({ title: '时间倒挂', date: TODAY, allDay: false, startTime: '11:00', endTime: '10:00' }),
    ).rejects.toThrow('结束时间要晚于开始时间');
  });

  it('同一天多条日程按全天 → 开始时间 → 结束时间排序', async () => {
    const { service } = await makeService();
    await service.addEvent({ title: '下午', date: TODAY, allDay: false, startTime: '14:00', endTime: '15:30' });
    await service.addEvent({ title: '晚上', date: TODAY, allDay: false, startTime: '20:00', endTime: null });
    await service.addEvent({ title: '上午短', date: TODAY, allDay: false, startTime: '09:00', endTime: null });
    await service.addEvent({ title: '上午长', date: TODAY, allDay: false, startTime: '09:00', endTime: '10:00' });
    await service.addEvent({ title: '全天', date: TODAY, allDay: true, startTime: null, endTime: null });
    await service.addEvent({ title: '第二天', date: '2026-12-25', allDay: false, startTime: '01:00', endTime: null });

    const todayEvents = eventsOnDate(service.getState().events, TODAY);
    expect(todayEvents.map((e) => e.title)).toEqual(['全天', '上午长', '上午短', '下午', '晚上']);
    expect(todayEvents.map(eventTimeLabel)).toEqual([
      '全天',
      '09:00–10:00',
      '09:00',
      '14:00–15:30',
      '20:00',
    ]);
    // 跨天互不串：第二天的 01:00 日程不会出现在今天。
    expect(todayEvents.some((e) => e.title === '第二天')).toBe(false);
    expect(eventsOnDate(service.getState().events, '2026-12-25').map((e) => e.title)).toEqual(['第二天']);

    const reloaded = new LifestyleService(new MemoryLifestyleDB());
    await reloaded.init();
    await reloaded.addEvent({ title: 'x', date: TODAY, allDay: false, startTime: '08:00', endTime: null });
    expect(eventsOnDate(reloaded.getState().events, TODAY)).toHaveLength(1);
  });

  it('编辑与删除日程正常；删除日程不会误删待办，删除待办也不会影响日程', async () => {
    const { db, service } = await makeService();
    const todo = await service.addTodo({ title: '同一天待办', date: TODAY });
    const event = await service.addEvent({
      title: '旧日程',
      date: TODAY,
      allDay: false,
      startTime: '09:00',
      endTime: '10:00',
      location: 'A',
    });
    await service.updateEvent(event.id, {
      title: '新日程',
      date: '2026-12-26',
      allDay: true,
      startTime: null,
      endTime: null,
      location: 'B',
      note: '改期',
    });
    const updated = service.getState().events.find((e) => e.id === event.id)!;
    expect(updated.title).toBe('新日程');
    expect(updated.date).toBe('2026-12-26');
    expect(updated.allDay).toBe(true);
    expect(updated.startTime).toBeNull();
    expect(updated.note).toBe('改期');
    expect(updated.createdAt).toBe(event.createdAt);
    expect(updated.updatedAt >= event.updatedAt).toBe(true);

    await expect(
      service.updateEvent(event.id, { title: ' ', date: TODAY, allDay: true, startTime: null, endTime: null }),
    ).rejects.toThrow('写下日程标题');
    await expect(
      service.updateEvent('missing', { title: 'x', date: TODAY, allDay: true, startTime: null, endTime: null }),
    ).rejects.toThrow('这个日程已经不存在了');

    await service.deleteEvent(event.id);
    expect(service.getState().events).toHaveLength(0);
    expect(service.getState().todos.map((t) => t.id)).toEqual([todo.id]);
    expect(await db.getAll('todos')).toHaveLength(1);
    await service.deleteTodo(todo.id);
    expect(await db.getAll('events')).toHaveLength(0);
    expect(service.getState().todos).toHaveLength(0);
  });

  it('日历网格与月份 / 周切换正确（含跨年、跨月边界）', async () => {
    const dec2026 = monthMatrix(2026, 11);
    expect(dec2026).toHaveLength(6);
    expect(dec2026[0]).toHaveLength(7);
    expect(dec2026[0][0].dateKey).toBe('2026-11-30');
    expect(dec2026[0][0].inMonth).toBe(false);
    expect(dec2026[0][1].dateKey).toBe('2026-12-01');
    expect(dec2026[0][1].inMonth).toBe(true);
    expect(dec2026.flat().filter((c) => c.inMonth)).toHaveLength(31);
    expect(dec2026[5][0].dateKey).toBe('2027-01-04');
    // 42 格连续无重复。
    const keys = dec2026.flat().map((c) => c.dateKey);
    expect(new Set(keys).size).toBe(42);
    for (let i = 1; i < keys.length; i += 1) {
      expect(shiftDateKey(keys[i - 1], 1)).toBe(keys[i]);
    }

    // 2027 年 2 月从周一开始，第一格就是 2 月 1 日。
    const feb2027 = monthMatrix(2027, 1);
    expect(feb2027[0][0].dateKey).toBe('2027-02-01');
    expect(feb2027[0][0].weekday).toBe(1);
    expect(feb2027.flat().filter((c) => c.inMonth)).toHaveLength(28);

    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, monthIndex: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, monthIndex: 11 });
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDateKey('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftDateKey('2026-03-01', -1)).toBe('2026-02-28');

    // 周视图：周一到周日。
    expect(weekDates('2026-12-24')).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
    expect(weekDates('2027-01-01')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });

  it('近期日程只取今天之后 7 天内，跨月跨年边界正确', async () => {
    const { service } = await makeService();
    await service.addEvent({ title: '今天', date: TODAY, allDay: true, startTime: null, endTime: null });
    await service.addEvent({ title: '明天', date: '2026-12-25', allDay: false, startTime: '09:00', endTime: null });
    await service.addEvent({ title: '第7天', date: '2026-12-31', allDay: false, startTime: '23:30', endTime: '23:59' });
    await service.addEvent({ title: '第8天', date: '2027-01-01', allDay: false, startTime: '00:00', endTime: null });
    await service.addEvent({ title: '昨天', date: '2026-12-23', allDay: true, startTime: null, endTime: null });

    const upcoming = upcomingEvents(service.getState().events, TODAY, 7);
    expect(upcoming.map((e) => e.title)).toEqual(['明天', '第7天']);

    // 跨年：12-31 往前看，1 月 1 日属于近期。
    const newYear = upcomingEvents(service.getState().events, '2026-12-31', 7);
    expect(newYear.map((e) => e.title)).toEqual(['第8天']);
  });

  it('时间与本地日期边界：合法时间校验、跨午夜、UTC 时间戳换算本地日期', () => {
    expect(isValidTime('00:00')).toBe(true);
    expect(isValidTime('23:59')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('09:60')).toBe(false);
    expect(isValidTime('9:00')).toBe(false);
    expect(formatTimeRange(null, null, true)).toBe('全天');
    expect(formatTimeRange('09:00', null, false)).toBe('09:00');
    expect(formatTimeRange('09:00', '10:30', false)).toBe('09:00–10:30');

    // 同一本地日期 23:59 与次日 00:00 属于不同日期键。
    expect(keyOf(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect(keyOf(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01');
    // 本地时间转成 UTC ISO 后再换算回本地日期，仍然是同一天（不因 UTC 日期不同而偏移）。
    const lateLocal = new Date(2026, 11, 24, 23, 30);
    expect(localDateKeyOf(lateLocal.toISOString())).toBe('2026-12-24');
    const earlyLocal = new Date(2026, 11, 25, 0, 5);
    expect(localDateKeyOf(earlyLocal.toISOString())).toBe('2026-12-25');

    const late: CalendarEvent = {
      id: 'late',
      title: '深夜',
      date: '2026-12-24',
      allDay: false,
      startTime: '23:30',
      endTime: '23:59',
      location: '',
      note: '',
      createdAt: '2026-12-24T15:20:00.000Z',
      updatedAt: '2026-12-24T15:20:00.000Z',
    };
    const tomorrow: CalendarEvent = { ...late, id: 'early', title: '凌晨', date: '2026-12-25', startTime: '00:00', endTime: null };
    expect(eventsOnDate([tomorrow, late], '2026-12-24').map((e) => e.id)).toEqual(['late']);
    expect(compareEvents(late, tomorrow)).toBeLessThan(0);
  });
});

describe('购物清单与普通生活清单', () => {
  it('购物清单商品支持数量、单位、价格、备注、购买与取消购买', async () => {
    const { service } = await makeService();
    const shop = await service.addList('本周采购', 'shopping');
    await service.addListItem(shop.id, '牛奶', { quantity: 2, unit: '盒', price: 12.5, note: '低脂' });
    await service.addListItem(shop.id, '鸡蛋', { quantity: 0.5, unit: '斤', price: null });
    const items = listItemsOf(service.getState(), shop.id);
    expect(items.map((i) => i.text)).toEqual(['牛奶', '鸡蛋']);
    expect(items[0].quantity).toBe(2);
    expect(items[0].unit).toBe('盒');
    expect(items[0].price).toBe(12.5);
    expect(items[0].note).toBe('低脂');
    expect(items[1].price).toBeNull();
    expect(formatShoppingMeta(items[0])).toBe('×2 盒 · ¥12.5');
    expect(formatShoppingMeta(items[1])).toBe('×0.5 斤');

    await service.updateListItemDetails(items[0].id, { quantity: 3, unit: '瓶', price: 8, note: '换大瓶' });
    expect(formatShoppingMeta(service.getState().listItems.find((i) => i.id === items[0].id)!)).toBe(
      '×3 瓶 · ¥8',
    );
    // 只改名称时，购物扩展字段保留。
    await service.updateListItem(items[0].id, '鲜牛奶');
    const renamed = service.getState().listItems.find((i) => i.id === items[0].id)!;
    expect(renamed.text).toBe('鲜牛奶');
    expect(renamed.quantity).toBe(3);
    expect(renamed.unit).toBe('瓶');

    await service.toggleListItem(items[1].id);
    expect(service.getState().listItems.find((i) => i.id === items[1].id)?.done).toBe(true);
    await service.toggleListItem(items[1].id);
    expect(service.getState().listItems.find((i) => i.id === items[1].id)?.done).toBe(false);

    await expect(service.addListItem(shop.id, '坏数量', { quantity: 0 })).rejects.toThrow('数量要大于 0');
    await expect(service.addListItem(shop.id, '坏价格', { price: -1 })).rejects.toThrow('价格不能小于 0');

    await service.deleteListItem(items[1].id);
    const after = listItemsOf(service.getState(), shop.id);
    expect(after.map((i) => i.text)).toEqual(['鲜牛奶']);
    expect(after[0].order).toBe(0);
  });

  it('普通生活清单不受影响，项目没有商品字段', async () => {
    const { service } = await makeService();
    const list = await service.addList('周末计划', 'weekend', ['逛公园', '看电影']);
    const items = listItemsOf(service.getState(), list.id);
    expect(items.map((i) => i.text)).toEqual(['逛公园', '看电影']);
    for (const item of items) {
      expect(item.quantity).toBeUndefined();
      expect(item.unit).toBeUndefined();
      expect(item.price).toBeUndefined();
      expect(formatShoppingMeta(item)).toBe('');
    }
    await service.addListItem(list.id, '吃火锅');
    const added = listItemsOf(service.getState(), list.id)[2];
    expect(added.text).toBe('吃火锅');
    expect(added.quantity).toBeUndefined();
  });

  it('最近使用的购物清单按更新时间选择，只统计购物分类', async () => {
    const { service } = await makeService();
    // 普通清单不算购物清单。
    await service.addList('普通清单', 'custom', ['不是商品']);

    const listA = await service.addList('超市', 'shopping');
    await tick();
    const listB = await service.addList('菜场', 'shopping');
    await tick();
    expect(shoppingListsOf(service.getState()).map((l) => l.id)).toEqual([listB.id, listA.id]);

    // 往 A 里加商品后，A 成为最近使用的购物清单。
    await service.addListItem(listA.id, '面包', { quantity: 1 });
    expect(shoppingListsOf(service.getState())[0].id).toBe(listA.id);

    const summary = shoppingSummaryOf(service.getState());
    expect(summary.list?.id).toBe(listA.id);
    expect(summary.pendingCount).toBe(1);
    expect(summary.items).toHaveLength(1);
    expect(summary.lists).toHaveLength(2);
  });
});

describe('首页聚合服务 HomeDashboardService', () => {
  it('空白用户数字全为 0，不填充任何虚构心愿或记录', async () => {
    const { service } = await makeService();
    const dash = snapshotOf(service);
    expect(dash.counts).toEqual({
      todoTodayPending: 0,
      todoTodayDone: 0,
      todoOverdue: 0,
      eventsToday: 0,
      shoppingPending: 0,
      shoppingTotal: 0,
    });
    expect(dash.todos).toEqual({ overdue: [], todayActive: [], todayDone: [] });
    expect(dash.events).toEqual({ today: [], upcoming: [] });
    expect(dash.shopping.list).toBeNull();
    expect(dash.shopping.items).toEqual([]);
    expect(dash.wishes).toEqual([]);
    expect(dash.moments).toEqual([]);
    expect(dash.inspiration.advice).toBeTruthy();
    expect(dash.inspiration.contents.length).toBeGreaterThanOrEqual(1);
    expect(dash.inspiration.contents.length).toBeLessThanOrEqual(2);
  });

  it('数字与各模块列表严格一致：待办、日程、购物、心愿、生活记录', async () => {
    const { service } = await makeService();

    // 待办
    await service.addTodo({ title: '逾期 1', date: '2026-12-21' });
    await service.addTodo({ title: '逾期 2', date: '2026-12-22' });
    const done = await service.addTodo({ title: '今天完成', date: TODAY });
    await service.toggleTodo(done.id);
    await service.addTodo({ title: '今天待办 1', date: TODAY });
    await service.addTodo({ title: '今天待办 2', date: TODAY });
    await service.addTodo({ title: '明天待办', date: '2026-12-25' });

    // 日程
    await service.addEvent({ title: '今晚 20:00', date: TODAY, allDay: false, startTime: '20:00', endTime: null });
    await service.addEvent({ title: '全天日程', date: TODAY, allDay: true, startTime: null, endTime: null });
    await service.addEvent({ title: '后天 09:00', date: '2026-12-26', allDay: false, startTime: '09:00', endTime: null });
    await service.addEvent({ title: '下周', date: '2026-12-31', allDay: false, startTime: '10:00', endTime: null });
    await service.addEvent({ title: '超过 7 天', date: '2027-01-02', allDay: true, startTime: null, endTime: null });

    // 购物
    const shop = await service.addList('本周采购', 'shopping');
    await service.addListItem(shop.id, '牛奶', { quantity: 2, unit: '盒', price: 12 });
    await service.addListItem(shop.id, '面包', { quantity: 1 });
    const bread = listItemsOf(service.getState(), shop.id)[1];
    await service.toggleListItem(bread.id);

    // 心愿（4 个，首页只显示最近 3 个）
    await service.addWish({ title: '心愿 1', category: 'place', note: '', targetDate: null });
    await service.addWish({ title: '心愿 2', category: 'shopping', note: '', targetDate: null });
    await service.addWish({ title: '心愿 3', category: 'experience', note: '', targetDate: null });
    await service.addWish({ title: '心愿 4', category: 'other', note: '', targetDate: null, customCategory: '想养花' });

    // 生活记录（4 条，只显示最近 3 条）
    await service.addMoment({ text: '片段 1', files: [], mood: null, tags: [], date: '2026-12-20' });
    await service.addMoment({ text: '片段 2', files: [], mood: null, tags: [], date: '2026-12-21' });
    await service.addMoment({ text: '片段 3', files: [], mood: null, tags: [], date: '2026-12-22' });
    await service.addMoment({ text: '片段 4', files: [], mood: null, tags: [], date: '2026-12-23' });

    const dash = snapshotOf(service);
    expect(dash.counts.todoTodayPending).toBe(2);
    expect(dash.counts.todoTodayDone).toBe(1);
    expect(dash.counts.todoOverdue).toBe(2);
    expect(dash.todos.todayActive.map((t) => t.title)).toEqual(['今天待办 1', '今天待办 2']);
    expect(dash.todos.todayDone.map((t) => t.title)).toEqual(['今天完成']);
    expect(dash.todos.overdue.map((t) => t.title)).toEqual(['逾期 1', '逾期 2']);
    expect(dash.counts.todoTodayPending).toBe(dash.todos.todayActive.length);
    expect(dash.counts.todoTodayDone).toBe(dash.todos.todayDone.length);
    expect(dash.counts.todoOverdue).toBe(dash.todos.overdue.length);

    expect(dash.events.today.map((e) => e.title)).toEqual(['全天日程', '今晚 20:00']);
    expect(dash.counts.eventsToday).toBe(2);
    expect(dash.events.upcoming.map((e) => e.title)).toEqual(['后天 09:00', '下周']);
    expect(dash.events.upcoming.some((e) => e.title === '超过 7 天')).toBe(false);
    expect(dash.events.today.some((e) => e.title === '明天待办')).toBe(false);

    expect(dash.shopping.list?.id).toBe(shop.id);
    expect(dash.shopping.items).toHaveLength(2);
    expect(dash.shopping.pendingCount).toBe(1);
    expect(dash.counts.shoppingPending).toBe(1);
    expect(dash.counts.shoppingTotal).toBe(2);
    expect(dash.shopping.pending.map((i) => i.text)).toEqual(['牛奶']);

    expect(dash.wishes.map((w) => w.title)).toEqual(['心愿 4', '心愿 3', '心愿 2']);
    expect(dash.wishes[0].customCategory).toBe('想养花');
    expect(dash.moments.map((m) => m.text)).toEqual(['片段 4', '片段 3', '片段 2']);

    expect(dash.inspiration.contents.length).toBeGreaterThanOrEqual(1);
    expect(new Set(dash.inspiration.contents.map((c) => c.id)).size).toBe(dash.inspiration.contents.length);
  });

  it('完成 / 删除待办与删除日程后，首页数字立即同步', async () => {
    const { service } = await makeService();
    const todo = await service.addTodo({ title: '要同步的待办', date: TODAY });
    const event = await service.addEvent({ title: '要删除的日程', date: TODAY, allDay: true, startTime: null, endTime: null });

    let dash = snapshotOf(service);
    expect(dash.counts.todoTodayPending).toBe(1);
    expect(dash.counts.eventsToday).toBe(1);

    await service.toggleTodo(todo.id);
    dash = snapshotOf(service);
    expect(dash.counts.todoTodayPending).toBe(0);
    expect(dash.counts.todoTodayDone).toBe(1);

    await service.deleteEvent(event.id);
    dash = snapshotOf(service);
    expect(dash.counts.eventsToday).toBe(0);
    expect(dash.counts.todoTodayDone).toBe(1);
  });
});

describe('数据模型与备份兼容（3.0.6 / 3.2 / IndexedDB v3）', () => {
  it('IndexedDB 版本升到 v3，todos / events / dailyAnswers 为独立 store', () => {
    expect(LIFESTYLE_DB_VERSION).toBe(3);
    expect(STORE_KEY_PATHS.todos).toBe('id');
    expect(STORE_KEY_PATHS.events).toBe('id');
    expect(STORE_KEY_PATHS.dailyAnswers).toBe('id');
    // 原有 store 一个不少。
    for (const store of ['profile', 'moments', 'favorites', 'wishes', 'lists', 'listItems', 'images', 'meta'] as const) {
      expect(STORE_KEY_PATHS[store]).toBeTruthy();
    }
  });

  it('导出备份包含待办、日程、购物扩展字段；恢复后全部还原', async () => {
    const { service } = await makeService();
    await service.addTodo({ title: '备份待办', date: TODAY, note: '备注', priority: 'high' });
    await service.addEvent({
      title: '备份日程',
      date: '2026-12-28',
      allDay: false,
      startTime: '10:00',
      endTime: '11:00',
      location: '公司',
      note: '带上文件',
    });
    const shop = await service.addList('备份采购', 'shopping');
    await service.addListItem(shop.id, '牛奶', { quantity: 2, unit: '盒', price: 6.5, note: '全脂' });
    await service.addWish({
      title: '自定义心愿',
      category: 'other',
      note: '',
      targetDate: null,
      customCategory: '想养花',
    });
    await service.addIntent('旧的今天想做的事仍保留', TODAY);

    const exported = await service.exportBackup();
    expect(exported.ok).toBe(true);
    const parsed = JSON.parse(exported.json!) as BackupFile;
    expect(parsed.data.todos).toHaveLength(1);
    expect(parsed.data.events).toHaveLength(1);
    expect(parsed.data.listItems[0].quantity).toBe(2);
    expect(parsed.data.listItems[0].unit).toBe('盒');

    const fresh = new LifestyleService(new MemoryLifestyleDB());
    await fresh.init();
    const imported = await fresh.importBackup(exported.json!);
    expect(imported.ok, imported.message).toBe(true);
    expect(fresh.getState().todos.map((t) => t.title)).toEqual(['备份待办']);
    expect(fresh.getState().todos[0].priority).toBe('high');
    expect(fresh.getState().events.map((e) => e.title)).toEqual(['备份日程']);
    expect(fresh.getState().events[0].startTime).toBe('10:00');
    const restoredItem = fresh.getState().listItems.find((i) => i.text === '牛奶')!;
    expect(restoredItem.quantity).toBe(2);
    expect(restoredItem.unit).toBe('盒');
    expect(restoredItem.price).toBe(6.5);
    expect(restoredItem.note).toBe('全脂');
    expect(fresh.getState().wishes[0].customCategory).toBe('想养花');
    // 原有 3.0 的 intents 数据不动。
    expect(fresh.getState().intents).toHaveLength(1);
  });

  it('旧版 3.0 备份没有 todos / events 字段时仍可导入，按空数组处理', async () => {
    const { service } = await makeService();
    await service.addMoment({ text: '旧数据', files: [], mood: null, tags: [], date: TODAY });
    const exported = await service.exportBackup();
    const oldBackup = JSON.parse(exported.json!) as BackupFile;
    delete oldBackup.data.todos;
    delete oldBackup.data.events;
    expect(oldBackup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(oldBackup.kind).toBe(BACKUP_KIND);
    const checked = validateBackupFile(JSON.parse(JSON.stringify(oldBackup)));
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.backup.data.todos).toEqual([]);
      expect(checked.backup.data.events).toEqual([]);
    }

    const fresh = new LifestyleService(new MemoryLifestyleDB());
    await fresh.init();
    const result = await fresh.importBackup(JSON.stringify(oldBackup));
    expect(result.ok, result.message).toBe(true);
    expect(fresh.getState().moments[0].text).toBe('旧数据');
    expect(fresh.getState().todos).toEqual([]);
    expect(fresh.getState().events).toEqual([]);
  });

  it('损坏的待办 / 日程备份被拒绝，不破坏当前数据', async () => {
    const { service } = await makeService();
    await service.addTodo({ title: '保留', date: TODAY });
    const exported = await service.exportBackup();
    const fresh = new LifestyleService(new MemoryLifestyleDB());
    await fresh.init();
    await fresh.addTodo({ title: '现有待办', date: TODAY });

    const badEvent = JSON.parse(exported.json!) as BackupFile;
    badEvent.data.events = [
      {
        id: 'ev-bad',
        title: '全天却有时间',
        date: TODAY,
        allDay: true,
        startTime: '09:00',
        endTime: null,
        location: '',
        note: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    const badEventResult = await fresh.importBackup(JSON.stringify(badEvent));
    expect(badEventResult.ok).toBe(false);
    expect(badEventResult.message).toContain('全天日程不能带开始或结束时间');
    expect(fresh.getState().todos.map((t) => t.title)).toEqual(['现有待办']);

    const badTodo = JSON.parse(exported.json!) as BackupFile;
    if (badTodo.data.todos) {
      (badTodo.data.todos[0] as unknown as { priority: string }).priority = 'urgent';
    }
    const badTodoResult = await fresh.importBackup(JSON.stringify(badTodo));
    expect(badTodoResult.ok).toBe(false);
    expect(badTodoResult.message).toContain('待办字段不正确');
    expect(fresh.getState().todos.map((t) => t.title)).toEqual(['现有待办']);
  });
});

describe('首页下一项日程', () => {
  const baseEvent = (id: string, title: string, startTime: string | null, endTime: string | null, allDay = false): CalendarEvent => ({
    id,
    title,
    date: TODAY,
    allDay,
    startTime,
    endTime,
    location: '',
    note: '',
    createdAt: '2026-12-24T00:00:00.000Z',
    updatedAt: '2026-12-24T00:00:00.000Z',
  });

  it('跳过全天日程，优先返回正在进行的日程，其次才是尚未开始的下一项', () => {
    const now = new Date(2026, 11, 24, 9, 30);
    const allDay = baseEvent('all', '全天安排', null, null, true);
    const ongoing = baseEvent('ongoing', '正在开的会', '09:00', '10:00');
    const later = baseEvent('later', '下午复诊', '14:00', '15:00');
    expect(nextTimedEventOnDate([allDay, later, ongoing], now)?.event.title).toBe('正在开的会');
    expect(nextTimedEventOnDate([allDay, later, ongoing], now)?.status).toBe('ongoing');

    const past = baseEvent('past', '早会', '08:00', '09:00');
    expect(nextTimedEventOnDate([allDay, past, later], now)?.event.title).toBe('下午复诊');
    expect(nextTimedEventOnDate([allDay, past, later], now)?.status).toBe('upcoming');
    expect(nextTimedEventOnDate([allDay, past], now)).toBeNull();
  });

  it('没有结束时间的日程只在开始前算下一项，不把已过去很久的当成正在进行', () => {
    const now = new Date(2026, 11, 24, 9, 30);
    const pastOpen = baseEvent('open-past', '早上的安排', '08:00', null);
    const later = baseEvent('later', '晚上的安排', '20:00', null);
    expect(nextTimedEventOnDate([pastOpen], now)).toBeNull();
    expect(nextTimedEventOnDate([pastOpen, later], now)?.event.title).toBe('晚上的安排');
  });
});

describe('跨天日程：单条记录与日期覆盖', () => {
  it('跨三天只保存一条记录，覆盖首尾每一天且 id 不变', async () => {
    const { db, service } = await makeService();
    const event = await service.addEvent({
      title: '三天出差',
      date: TODAY,
      endDate: '2026-12-26',
      allDay: true,
      startTime: null,
      endTime: null,
    });
    expect(event.endDate).toBe('2026-12-26');
    expect(isMultiDayEvent(event)).toBe(true);
    expect(eventDurationDays(event)).toBe(3);
    expect(service.getState().events).toHaveLength(1);
    expect(await db.getAll('events')).toHaveLength(1);
    expect(eventEndDate(event)).toBe('2026-12-26');
    expect(eventCoversDate(event, TODAY)).toBe(true);
    expect(eventCoversDate(event, '2026-12-25')).toBe(true);
    expect(eventCoversDate(event, '2026-12-26')).toBe(true);
    expect(eventCoversDate(event, '2026-12-23')).toBe(false);
    expect(eventCoversDate(event, '2026-12-27')).toBe(false);
    for (const date of [TODAY, '2026-12-25', '2026-12-26']) {
      const list = eventsOnDate(service.getState().events, date);
      expect(list.map((e) => e.id)).toEqual([event.id]);
    }
  });

  it('旧单日日程没有 endDate 时仍按 date 单日处理', () => {
    const oldEvent: CalendarEvent = {
      id: 'old-single',
      title: '旧日程',
      date: '2026-12-24',
      allDay: false,
      startTime: '09:00',
      endTime: '10:00',
      location: '',
      note: '',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    };
    expect(eventEndDate(oldEvent)).toBe('2026-12-24');
    expect(isMultiDayEvent(oldEvent)).toBe(false);
    expect(eventCoversDate(oldEvent, '2026-12-24')).toBe(true);
    expect(eventCoversDate(oldEvent, '2026-12-25')).toBe(false);
    expect(eventsOnDate([oldEvent], '2026-12-24').map((e) => e.id)).toEqual(['old-single']);
  });

  it('跨月跨年覆盖正确，天数按本地日历计算', () => {
    const event: CalendarEvent = {
      id: 'cross-year',
      title: '跨年旅行',
      date: '2026-12-31',
      endDate: '2027-01-02',
      allDay: true,
      startTime: null,
      endTime: null,
      location: '',
      note: '',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    };
    expect(eventDurationDays(event)).toBe(3);
    expect(eventCoversDate(event, '2026-12-31')).toBe(true);
    expect(eventCoversDate(event, '2027-01-01')).toBe(true);
    expect(eventCoversDate(event, '2027-01-02')).toBe(true);
    expect(eventCoversDate(event, '2027-01-03')).toBe(false);
    expect(formatEventDayLabel(event, '2026-12-31')).toBe('全天 · 第 1/3 天');
    expect(formatEventDayLabel(event, '2027-01-01')).toBe('持续中 · 第 2/3 天');
    expect(formatEventDayLabel(event, '2027-01-02')).toBe('全天 · 第 3/3 天');
    expect(formatEventWhen(event, '2026-12-31', '全天')).toContain('2026年12月31日');
    expect(formatEventWhen(event, '2026-12-31', '全天')).toContain('2027年1月2日');
    expect(formatEventWhen(event, '2026-12-31', '全天')).toContain('全天');
  });

  it('编辑多日事件一次更新所有日期；改回单日会清除 endDate；删除一次整条消失', async () => {
    const { db, service } = await makeService();
    const event = await service.addEvent({
      title: '旧跨天',
      date: '2026-12-24',
      endDate: '2026-12-28',
      allDay: true,
      startTime: null,
      endTime: null,
    });
    await service.updateEvent(event.id, {
      title: '新跨天',
      date: '2026-12-25',
      endDate: '2026-12-27',
      allDay: true,
      startTime: null,
      endTime: null,
    });
    expect(service.getState().events).toHaveLength(1);
    expect(await db.getAll('events')).toHaveLength(1);
    const updated = service.getState().events[0];
    expect(updated.id).toBe(event.id);
    expect(updated.title).toBe('新跨天');
    expect(updated.endDate).toBe('2026-12-27');
    expect(eventCoversDate(updated, '2026-12-24')).toBe(false);
    for (const date of ['2026-12-25', '2026-12-26', '2026-12-27']) {
      expect(eventsOnDate(service.getState().events, date).map((e) => e.id)).toEqual([event.id]);
    }

    await service.updateEvent(event.id, {
      title: '改回单日',
      date: '2026-12-26',
      allDay: true,
      startTime: null,
      endTime: null,
    });
    const single = service.getState().events[0];
    expect('endDate' in single).toBe(false);
    expect(eventsOnDate(service.getState().events, '2026-12-26')).toHaveLength(1);
    expect(eventsOnDate(service.getState().events, '2026-12-27')).toHaveLength(0);
    expect(eventsOnDate(service.getState().events, '2026-12-25')).toHaveLength(0);

    await service.deleteEvent(event.id);
    expect(service.getState().events).toHaveLength(0);
    expect(await db.getAll('events')).toHaveLength(0);
  });

  it('跨天校验：跨天定时必填结束时间，允许 23:00 到次日 01:00，日期范围合法', async () => {
    const { service } = await makeService();
    await expect(
      service.addEvent({
        title: '缺结束时间',
        date: TODAY,
        endDate: '2026-12-26',
        allDay: false,
        startTime: '09:00',
        endTime: null,
      }),
    ).rejects.toThrow('跨天日程请填写结束时间');
    await expect(
      service.addEvent({
        title: '结束日期早于开始',
        date: TODAY,
        endDate: '2026-12-23',
        allDay: true,
        startTime: null,
        endTime: null,
      }),
    ).rejects.toThrow('结束日期不能早于开始日期');
    await expect(
      service.addEvent({
        title: '结束日期非法',
        date: TODAY,
        endDate: '2026-02-30',
        allDay: true,
        startTime: null,
        endTime: null,
      }),
    ).rejects.toThrow('结束日期格式不正确');

    const late = await service.addEvent({
      title: '跨午夜',
      date: TODAY,
      endDate: '2026-12-25',
      allDay: false,
      startTime: '23:00',
      endTime: '01:00',
    });
    expect(late.startTime).toBe('23:00');
    expect(late.endTime).toBe('01:00');
    expect(eventCoversDate(late, '2026-12-25')).toBe(true);
    expect(formatEventDayLabel(late, TODAY)).toBe('23:00 起 · 共 2 天');
    expect(formatEventDayLabel(late, '2026-12-25')).toBe('至 01:00 止 · 第 2/2 天');

    // 单日仍允许不填结束时间，且同一日结束时间早于开始仍拒绝。
    await expect(
      service.addEvent({ title: '单日可选结束', date: TODAY, allDay: false, startTime: '09:00', endTime: null }),
    ).resolves.toBeTruthy();
    await expect(
      service.addEvent({ title: '单日倒挂', date: TODAY, allDay: false, startTime: '10:00', endTime: '09:00' }),
    ).rejects.toThrow('结束时间要晚于开始时间');
  });
});

describe('首页跨天识别：今日、下一项与未来 7 天', () => {
  const ev = (id: string, title: string, date: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
    id,
    title,
    date,
    allDay: true,
    startTime: null,
    endTime: null,
    location: '',
    note: '',
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...extra,
  });

  it('未来 7 天：开始窗口内 + 今天已进行且晚于今天结束的跨天事件，每条按 id 只出现一次', async () => {
    const { db } = await makeService();
    const mk = async (id: string, title: string, date: string, extra: Partial<CalendarEvent> = {}) => {
      const e: CalendarEvent = {
        id,
        title,
        date,
        ...(extra.endDate ? { endDate: extra.endDate } : {}),
        allDay: extra.allDay ?? true,
        startTime: extra.startTime ?? null,
        endTime: extra.endTime ?? null,
        location: '',
        note: '',
        createdAt: '2026-12-20T00:00:00.000Z',
        updatedAt: '2026-12-20T00:00:00.000Z',
      };
      await db.put('events', e);
    };
    await mk('today-single', '今天单日', TODAY);
    await mk('today-multi', '今天起跨天', TODAY, { endDate: '2026-12-26' });
    await mk('ongoing-before', '昨天起跨天', '2026-12-23', { endDate: '2026-12-25' });
    await mk('tomorrow', '明天开始', '2026-12-25');
    await mk('day7', '第 7 天', '2026-12-31');
    await mk('day8', '第 8 天', '2027-01-01');
    await mk('ended-today', '昨天到今天结束', '2026-12-23', { endDate: TODAY });
    await mk('spans-far', '长跨天', '2026-12-20', { endDate: '2027-01-05' });

    const reloaded = new LifestyleService(db);
    await reloaded.init();
    const upcoming = upcomingEvents(reloaded.getState().events, TODAY, 7);
    const ids = upcoming.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids)).toEqual(
      new Set(['today-multi', 'ongoing-before', 'tomorrow', 'day7', 'spans-far']),
    );
    expect(ids).not.toContain('today-single');
    expect(ids).not.toContain('ended-today');
    expect(ids).not.toContain('day8');

    // 到 12/26 再看：今天起跨天已到最后一天，不再算未来列表；长跨天仍在。
    const nextDay = upcomingEvents(reloaded.getState().events, '2026-12-26', 7);
    expect(nextDay.map((e) => e.id)).toContain('spans-far');
    expect(nextDay.map((e) => e.id)).not.toContain('today-multi');
    expect(nextDay.map((e) => e.id)).toContain('day7');
    // 窗口随今天滚动：到 12/26 时 1/1 落在未来 7 天内，因此 day8 进入列表。
    expect(nextDay.map((e) => e.id)).toContain('day8');

    const dash = homeDashboardService.snapshot({ state: reloaded.getState(), pool: reloaded.contentPool(), now: NOW });
    expect(dash.events.today.map((e) => e.id).sort()).toEqual(
      ['ended-today', 'ongoing-before', 'spans-far', 'today-multi', 'today-single'].sort(),
    );
    expect(dash.counts.eventsToday).toBe(dash.events.today.length);
    expect(dash.events.upcoming.map((e) => e.id).sort()).toEqual(ids.sort());
  });

  it('下一项安排区分 ongoing / upcoming，跨天事件用完整日期时间判断', () => {
    const yesterdayNight = ev('night', '夜间值守', '2026-12-23', {
      endDate: '2026-12-24',
      allDay: false,
      startTime: '23:00',
      endTime: '01:00',
    });
    const allDayLong = ev('allday-long', '全天出差', '2026-12-23', { endDate: '2026-12-25' });
    const todayLater = ev('later', '下午复诊', '2026-12-24', {
      allDay: false,
      startTime: '14:00',
      endTime: '15:00',
    });
    const endedNight = ev('ended', '昨晚已结束', '2026-12-23', {
      endDate: '2026-12-24',
      allDay: false,
      startTime: '20:00',
      endTime: '00:00',
    });

    // 00:30：昨天 23:00 → 今天 01:00 正在进行；全天跨天不算定时下一项。
    expect(nextTimedEventOnDate([allDayLong, yesterdayNight, todayLater], new Date(2026, 11, 24, 0, 30))).toMatchObject({
      status: 'ongoing',
      event: { id: 'night' },
    });
    // 01:30：跨夜事件已结束，下一项回到今天 14:00。
    expect(nextTimedEventOnDate([allDayLong, endedNight, todayLater], new Date(2026, 11, 24, 1, 30))).toMatchObject({
      status: 'upcoming',
      event: { id: 'later' },
    });
    expect(nextTimedEventOnDate([endedNight], new Date(2026, 11, 24, 9, 30))).toBeNull();
    // 全天跨天事件在今日日程中显示“持续中 · 第 2/3 天”。
    expect(eventsOnDate([allDayLong], '2026-12-24')).toHaveLength(1);
    expect(formatEventDayLabel(allDayLong, '2026-12-24')).toBe('持续中 · 第 2/3 天');
  });

  it('日期运算使用本地日历语义，不依赖毫秒时间戳', () => {
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(addDaysToKey('2024-02-28', 2)).toBe('2024-03-01');
    expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(compareEventDateTime('2026-12-24', '23:00', '2026-12-25', '01:00')).toBe(-1);
    expect(compareEventDateTime('2026-12-25', '01:00', '2026-12-24', '23:00')).toBe(1);
    expect(compareEventDateTime('2026-12-24', '23:00', '2026-12-24', '23:00')).toBe(0);
  });
});

describe('跨天日程备份兼容', () => {
  it('跨天事件备份往返保留 endDate，旧单日备份缺 endDate 仍可导入，非法跨天被拒绝', async () => {
    const { service } = await makeService();
    const cross = await service.addEvent({
      title: '跨天出差',
      date: '2026-12-24',
      endDate: '2026-12-26',
      allDay: false,
      startTime: '09:00',
      endTime: '18:00',
    });
    const exported = await service.exportBackup();
    expect(exported.ok).toBe(true);
    const parsed = JSON.parse(exported.json!) as BackupFile;
    expect(parsed.data.events?.[0].endDate).toBe('2026-12-26');

    const fresh = new LifestyleService(new MemoryLifestyleDB());
    await fresh.init();
    const imported = await fresh.importBackup(exported.json!);
    expect(imported.ok, imported.message).toBe(true);
    const restored = fresh.getState().events[0];
    expect(restored.id).toBe(cross.id);
    expect(restored.endDate).toBe('2026-12-26');
    expect(eventsOnDate(fresh.getState().events, '2026-12-25')).toHaveLength(1);

    // 旧备份：同一条改成单日并删除 endDate 字段，仍应导入且只覆盖单日。
    const legacy = JSON.parse(exported.json!) as BackupFile;
    if (legacy.data.events?.[0]) {
      legacy.data.events[0].date = TODAY;
      legacy.data.events[0].startTime = '09:00';
      legacy.data.events[0].endTime = '18:00';
      delete legacy.data.events[0].endDate;
    }
    const legacyCheck = validateBackupFile(JSON.parse(JSON.stringify(legacy)));
    expect(legacyCheck.ok).toBe(true);
    const legacyService = new LifestyleService(new MemoryLifestyleDB());
    await legacyService.init();
    const legacyImported = await legacyService.importBackup(JSON.stringify(legacy));
    expect(legacyImported.ok, legacyImported.message).toBe(true);
    expect(legacyService.getState().events[0].endDate).toBeUndefined();
    expect(eventsOnDate(legacyService.getState().events, TODAY)).toHaveLength(1);
    expect(eventsOnDate(legacyService.getState().events, '2026-12-25')).toHaveLength(0);

    // 非法：endDate 早于开始日期。
    const badRange = JSON.parse(exported.json!) as BackupFile;
    badRange.data.events![0].endDate = '2026-12-23';
    expect(validateBackupFile(JSON.parse(JSON.stringify(badRange))).ok).toBe(false);
    const badRangeResult = await fresh.importBackup(JSON.stringify(badRange));
    expect(badRangeResult.ok).toBe(false);
    expect(badRangeResult.message).toContain('结束日期不能早于开始日期');

    // 非法：跨天定时缺少结束时间。
    const badTime = JSON.parse(exported.json!) as BackupFile;
    badTime.data.events![0].endTime = null;
    const badTimeResult = await fresh.importBackup(JSON.stringify(badTime));
    expect(badTimeResult.ok).toBe(false);
    expect(badTimeResult.message).toContain('跨天日程必须有结束时间');

    // 非法：endDate 格式错误。
    const badFormat = JSON.parse(exported.json!) as BackupFile;
    (badFormat.data.events![0] as unknown as { endDate: string }).endDate = '2026-13-01';
    expect(validateBackupFile(JSON.parse(JSON.stringify(badFormat))).ok).toBe(false);
    expect(fresh.getState().events[0].endDate).toBe('2026-12-26');
  });
});
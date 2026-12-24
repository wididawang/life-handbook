import { describe, expect, it } from 'vitest';
import {
  BACKUP_KIND,
  BACKUP_SCHEMA_VERSION,
  validateBackupFile,
} from './backup';
import {
  compareEvents,
  eventTimeLabel,
  eventsOnDate,
  formatTimeRange,
  isValidTime,
  monthMatrix,
  shiftDateKey,
  shiftMonth,
  upcomingEvents,
  weekDates,
} from './calendar';
import { LIFESTYLE_DB_VERSION, MemoryLifestyleDB, STORE_KEY_PATHS } from './db';
import {
  formatShoppingMeta,
  homeDashboardService,
  listItemsOf,
  shoppingListsOf,
  shoppingSummaryOf,
} from './home';
import { LifestyleService } from './lifestyle';
import type { BackupFile, CalendarEvent } from './types';
import { keyOf, localDateKeyOf } from '../time';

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

describe('数据模型与备份兼容（3.0.6 / IndexedDB v2）', () => {
  it('IndexedDB 版本升到 v2，新增 todos / events 两个独立 store', () => {
    expect(LIFESTYLE_DB_VERSION).toBe(2);
    expect(STORE_KEY_PATHS.todos).toBe('id');
    expect(STORE_KEY_PATHS.events).toBe('id');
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
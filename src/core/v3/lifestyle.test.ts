import { describe, expect, it } from 'vitest';
import { MemoryLifestyleDB, type LifestyleDB } from './db';
import { LifestyleService } from './lifestyle';
import { BUILTIN_CONTENT } from '../../content/items';
import { findWeatherCity } from '../weather/cities';
import type { WeatherPlace, WeatherSnapshot } from '../weather/types';
import type { BackupFile, LifeMoment, LifestyleContent } from './types';

function imgFile(content = 'fake-image-bytes'): File {
  return new Blob([content], { type: 'image/png' }) as unknown as File;
}

function fakeContent(id = 'net-test'): LifestyleContent {
  return {
    id,
    category: 'style',
    title: '网络测试内容',
    summary: '一条用于测试的网络内容',
    body: '第一段\n\n第二段',
    cover: 'covers/style.svg',
    tags: ['测试'],
    source: {
      kind: 'network',
      name: '测试内容源',
      url: 'https://example.com/feed.json',
      publishedAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-21T00:00:00.000Z',
    },
    status: 'published',
    dailySuitable: false,
  };
}

async function makeService(db: LifestyleDB = new MemoryLifestyleDB()) {
  const service = new LifestyleService(db);
  await service.init();
  return { db, service };
}

describe('3.0 业务服务与数据持久化', () => {
  it('首次启动创建空白用户空间与默认设置，业务数据为空', async () => {
    const { db, service } = await makeService();
    const s = service.getState();
    expect(s.loaded).toBe(true);
    expect(s.profile.id).toBe('me');
    expect(s.profile.nickname).toBe('');
    expect(s.moments).toEqual([]);
    expect(s.favorites).toEqual([]);
    expect(s.wishes).toEqual([]);
    expect(s.lists).toEqual([]);
    expect(s.listItems).toEqual([]);
    expect(s.history).toEqual([]);
    expect(s.preferences.id).toBe('app');
    expect(s.preferences.networkEnabled).toBe(true);
    expect(await db.getAll('profile')).toHaveLength(1);
    expect(await db.getAll('preferences')).toHaveLength(1);
    // 初始化只写默认资料/设置，其余业务 store 仍为空。
    for (const store of ['moments', 'favorites', 'wishes', 'lists', 'listItems'] as const) {
      expect(await db.getAll(store)).toHaveLength(0);
    }
  });

  it('资料与头像：保存、替换、移除并清理旧头像文件', async () => {
    const { service } = await makeService();
    await service.updateProfile({
      nickname: '  小满  ',
      bio: ' 认真生活 ',
      interests: ['food', 'city'],
    });
    expect(service.getState().profile.nickname).toBe('小满');
    expect(service.getState().profile.interests).toEqual(['food', 'city']);

    await service.setAvatar(imgFile('avatar-1'));
    const first = service.getState().profile.avatarImageId;
    expect(first).toBeTruthy();
    expect(await service.images.getRecord(first!)).toBeTruthy();

    await service.setAvatar(imgFile('avatar-2'));
    const second = service.getState().profile.avatarImageId;
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
    expect(await service.images.getRecord(first!)).toBeUndefined();
    expect(await service.images.getRecord(second!)).toBeTruthy();

    await service.setAvatar(null);
    expect(service.getState().profile.avatarImageId).toBeNull();
    expect(await service.images.getRecord(second!)).toBeUndefined();
  });

  it('生活片段：只发图片也能保存，编辑、删除与图片清理正确', async () => {
    const { service } = await makeService();
    await expect(
      service.addMoment({ text: '  ', files: [], mood: null, tags: [], date: '2026-12-24' }),
    ).rejects.toThrow(/写一句话或添加一张图片/);

    const onlyPhoto = await service.addMoment({
      text: '',
      files: [imgFile('one')],
      mood: 'happy',
      tags: ['周末', ' 周末 ', '散步'],
      date: '2026-12-24',
    });
    expect(onlyPhoto.imageIds).toHaveLength(1);
    expect(onlyPhoto.tags).toEqual(['周末', '散步']);
    expect(await service.images.getRecord(onlyPhoto.imageIds[0])).toBeTruthy();

    await service.updateMoment(onlyPhoto.id, {
      text: '补一句文字',
      mood: 'calm',
      tags: ['周末'],
      date: '2026-12-24',
      newFiles: [],
      keepImageIds: [],
    });
    expect(service.getState().moments[0].text).toBe('补一句文字');
    expect(service.getState().moments[0].imageIds).toEqual([]);
    expect(await service.images.getRecord(onlyPhoto.imageIds[0])).toBeUndefined();

    const withTwo = await service.addMoment({
      text: '两张图',
      files: [imgFile('a'), imgFile('b')],
      mood: null,
      tags: [],
      date: '2026-12-23',
    });
    const imageIds = [...withTwo.imageIds];
    expect(imageIds).toHaveLength(2);
    await service.deleteMoment(withTwo.id);
    expect(service.getState().moments.some((m) => m.id === withTwo.id)).toBe(false);
    for (const id of imageIds) expect(await service.images.getRecord(id)).toBeUndefined();
  });

  it('图片被多个记录引用时，删除其中一个生活片段不会误删共用图片', async () => {
    const db = new MemoryLifestyleDB();
    const { service } = await makeService(db);
    const first = await service.addMoment({
      text: '第一条',
      files: [imgFile('shared')],
      mood: null,
      tags: [],
      date: '2026-12-22',
    });
    const imageId = first.imageIds[0];
    const second: LifeMoment = {
      id: 'shared-moment',
      text: '共用同一张图',
      imageIds: [imageId],
      mood: null,
      tags: [],
      date: '2026-12-21',
      createdAt: '2026-12-21T00:00:00.000Z',
      updatedAt: '2026-12-21T00:00:00.000Z',
    };
    await db.put('moments', second);
    const reloaded = new LifestyleService(db);
    await reloaded.init();
    await reloaded.deleteMoment(first.id);
    expect(await reloaded.images.getRecord(imageId)).toBeTruthy();
    await reloaded.deleteMoment(second.id);
    expect(await reloaded.images.getRecord(imageId)).toBeUndefined();
  });

  it('收藏在各类型间共享同一份数据，支持取消', async () => {
    const { service } = await makeService();
    const content = BUILTIN_CONTENT[0];
    expect(await service.toggleContentFavorite(content)).toBe(true);
    expect(service.isFavorited('content', content.id)).toBe(true);
    expect(service.getState().favorites[0].snapshot.body).toBe(content.body);

    const advice = { id: 'adv-01', title: '建议', text: '出门看天气', category: 'style' as const };
    expect(await service.toggleAdviceFavorite(advice)).toBe(true);
    expect(service.isFavorited('advice', 'adv-01')).toBe(true);

    const theme = {
      id: 'theme-x',
      title: '主题',
      description: '主题描述',
      category: 'home' as const,
      cover: 'covers/home.svg',
      tags: ['主题'],
      relatedContentIds: [],
      source: content.source,
    };
    expect(await service.toggleThemeFavorite(theme)).toBe(true);
    expect(service.getState().favorites).toHaveLength(3);

    expect(await service.toggleContentFavorite(content)).toBe(false);
    expect(service.getState().favorites).toHaveLength(2);
    await service.removeFavorite('advice:adv-01');
    expect(service.getState().favorites).toHaveLength(1);
  });

  it('心愿清单：完整新增修改完成恢复删除，处理配图与收藏关联', async () => {
    const { service } = await makeService();
    const content = BUILTIN_CONTENT[1];
    await service.toggleContentFavorite(content);
    const favId = `content:${content.id}`;
    const wish = await service.addWish({
      title: '去海边看日出',
      category: 'place',
      note: '找个周末',
      targetDate: '2027-06-01',
      imageFile: imgFile('wish'),
      linkedFavoriteId: favId,
    });
    expect(wish.imageId).toBeTruthy();
    expect(wish.linkedFavoriteId).toBe(favId);

    await service.updateWish(wish.id, {
      title: '去海边看日出',
      category: 'experience',
      note: '改成体验',
      targetDate: null,
      removeImage: true,
    });
    expect(service.getState().wishes[0].note).toBe('改成体验');
    expect(service.getState().wishes[0].imageId).toBeNull();
    expect(await service.images.getRecord(wish.imageId!)).toBeUndefined();

    await service.toggleWish(wish.id);
    expect(service.getState().wishes[0].done).toBe(true);
    expect(service.getState().wishes[0].completedAt).toBeTruthy();
    await service.toggleWish(wish.id);
    expect(service.getState().wishes[0].done).toBe(false);
    expect(service.getState().wishes[0].completedAt).toBeNull();

    await service.updateWish(wish.id, {
      title: '去海边看日出',
      category: 'experience',
      note: '',
      targetDate: null,
      imageFile: imgFile('new-wish-image'),
    });
    const newImageId = service.getState().wishes[0].imageId!;
    await service.deleteWish(wish.id);
    expect(service.getState().wishes).toHaveLength(0);
    expect(await service.images.getRecord(newImageId)).toBeUndefined();
  });

  it('生活清单：允许空白清单，支持项目增改删、完成恢复与排序', async () => {
    const { service } = await makeService();
    const empty = await service.addList('空清单', 'custom');
    expect(empty.name).toBe('空清单');
    expect(service.getState().lists).toHaveLength(1);

    await service.addListItem(empty.id, '第一项');
    await service.addListItem(empty.id, '第二项');
    await service.addListItem(empty.id, '第三项');
    const items = service
      .getState()
      .listItems.filter((i) => i.listId === empty.id)
      .sort((a, b) => a.order - b.order);
    expect(items.map((i) => i.text)).toEqual(['第一项', '第二项', '第三项']);

    await service.updateListItem(items[1].id, '第二项（改）');
    await service.toggleListItem(items[0].id);
    expect(service.getState().listItems.find((i) => i.id === items[0].id)?.done).toBe(true);
    await service.toggleListItem(items[0].id);
    expect(service.getState().listItems.find((i) => i.id === items[0].id)?.done).toBe(false);

    await service.moveListItem(empty.id, items[2].id, -1);
    const moved = service
      .getState()
      .listItems.filter((i) => i.listId === empty.id)
      .sort((a, b) => a.order - b.order);
    expect(moved.map((i) => i.id)).toEqual([items[0].id, items[2].id, items[1].id]);

    await service.deleteListItem(items[0].id);
    const afterDelete = service
      .getState()
      .listItems.filter((i) => i.listId === empty.id)
      .sort((a, b) => a.order - b.order);
    expect(afterDelete.map((i) => i.order)).toEqual([0, 1]);

    const trip = await service.addList('旅行准备', 'travel', ['订票', '证件']);
    expect(service.getState().listItems.filter((i) => i.listId === trip.id)).toHaveLength(2);
    await service.updateList(trip.id, { name: '周末旅行', category: 'weekend' });
    expect(service.getState().lists.find((l) => l.id === trip.id)?.name).toBe('周末旅行');
    await service.deleteList(trip.id);
    expect(service.getState().lists.some((l) => l.id === trip.id)).toBe(false);
    expect(service.getState().listItems.some((i) => i.listId === trip.id)).toBe(false);
  });

  it('今日想做的事、心情、浏览记录、挑战和偏好均能持久保存', async () => {
    const db = new MemoryLifestyleDB();
    const { service } = await makeService(db);
    await service.addIntent('去公园走一圈', '2026-12-24');
    const intent = service.getState().intents[0];
    await service.toggleIntent(intent.id);
    expect(service.getState().intents[0].done).toBe(true);
    await service.deleteIntent(intent.id);
    expect(service.getState().intents).toHaveLength(0);

    await service.setDailyMood('2026-12-24', 'calm');
    expect(service.getState().dailyMoods[0].mood).toBe('calm');
    await service.setDailyMood('2026-12-24', null);
    expect(service.getState().dailyMoods).toHaveLength(0);

    for (let i = 0; i < 90; i += 1) await service.markViewed(`c-${i % 85}`);
    expect(service.getState().history.length).toBeLessThanOrEqual(80);
    await service.markViewed('style-01');
    expect(service.getState().history[0].contentId).toBe('style-01');
    await service.clearHistory();
    expect(service.getState().history).toHaveLength(0);

    await service.toggleJoinChallenge('ch-01');
    expect(service.getChallengeState('ch-01')?.joined).toBe(true);
    await service.toggleChallengeDone('ch-01', '2026-12-24');
    expect(service.getChallengeState('ch-01')?.completions).toEqual(['2026-12-24']);
    await service.toggleChallengeDone('ch-01', '2026-12-24');
    expect(service.getChallengeState('ch-01')?.completions).toEqual([]);
    await service.toggleJoinChallenge('ch-01');
    expect(service.getChallengeState('ch-01')?.joined).toBe(false);

    await service.addDailySkip('2026-12-24', 'content', 'style-01');
    await service.addDailySkip('2026-12-24', 'content', 'style-01');
    await service.addDailySkip('2026-12-24', 'content', 'food-01');
    expect(service.getSkipIds('2026-12-24', 'content')).toEqual(['style-01', 'food-01']);

    await service.updatePreferences({
      notifyDaily: false,
      displayDensity: 'compact',
      theme: 'light',
      themePreset: 'daylight',
    });
    expect(service.getState().preferences.notifyDaily).toBe(false);
    expect(service.getState().preferences.displayDensity).toBe('compact');
    // 重新加载后设置仍在。
    const reloaded = new LifestyleService(db);
    await reloaded.init();
    expect(reloaded.getState().preferences.theme).toBe('light');
    expect(reloaded.getState().preferences.themePreset).toBe('daylight');
  });

  it('网络内容刷新：成功缓存并可统一检索，失败保留缓存且不破坏本地内容', async () => {
    let shouldFail = false;
    const providerItems = [fakeContent('net-a'), fakeContent('net-b')];
    const service = new LifestyleService(new MemoryLifestyleDB(), {
      providerFactory: () => ({
        id: 'fake-provider',
        name: '测试内容源',
        async fetch() {
          if (shouldFail) throw new Error('offline');
          return providerItems;
        },
      }),
    });
    await service.init();
    const ok = await service.refreshNetwork();
    expect(ok.ok).toBe(true);
    expect(ok.count).toBe(2);
    expect(service.getState().networkItems).toHaveLength(2);
    expect(service.contentPool().some((c) => c.id === 'net-a')).toBe(true);
    expect(service.getState().networkStatus.lastError).toBe('');

    shouldFail = true;
    const failed = await service.refreshNetwork();
    expect(failed.ok).toBe(false);
    expect(service.getState().networkItems).toHaveLength(2);
    expect(service.getState().networkStatus.lastError).toContain('内容源');
    // 本地内置内容不受影响。
    expect(service.contentPool().length).toBeGreaterThanOrEqual(BUILTIN_CONTENT.length);

    await service.updatePreferences({ networkEnabled: false });
    const disabled = await service.refreshNetwork();
    expect(disabled.ok).toBe(false);
    expect(disabled.message).toContain('关闭联网更新');
  });

  it('备份导出与恢复：包含用户数据和图片，导入前校验版本，失败会回滚', async () => {
    const { db, service } = await makeService();
    await service.updateProfile({ nickname: '阿满', bio: '记录普通日子', interests: ['home'] });
    const moment = await service.addMoment({
      text: '备份里的片段',
      files: [imgFile('backup-photo')],
      mood: 'full',
      tags: ['备份'],
      date: '2026-12-24',
    });
    await service.toggleContentFavorite(BUILTIN_CONTENT[0]);
    const wish = await service.addWish({
      title: '备份里的心愿',
      category: 'book',
      note: '',
      targetDate: null,
      imageFile: imgFile('wish-photo'),
    });
    const list = await service.addList('备份清单', 'shopping', ['牛奶']);
    await service.addIntent('备份意图', '2026-12-24');
    await service.setDailyMood('2026-12-24', 'happy');
    await service.toggleJoinChallenge('ch-02');
    await service.toggleChallengeDone('ch-02', '2026-12-24');

    const exported = await service.exportBackup();
    expect(exported.ok).toBe(true);
    expect(exported.imageCount).toBe(2);
    const parsed = JSON.parse(exported.json!) as BackupFile;
    expect(parsed.kind).toBe('life-handbook-backup');
    expect(parsed.schemaVersion).toBe(3);
    expect(parsed.data.moments).toHaveLength(1);
    expect(parsed.data.wishes).toHaveLength(1);
    expect(parsed.data.lists).toHaveLength(1);
    expect(parsed.data.favorites).toHaveLength(1);
    expect(parsed.data.images).toHaveLength(2);

    // 恢复到全新服务。
    const fresh = new LifestyleService(new MemoryLifestyleDB());
    await fresh.init();
    const imported = await fresh.importBackup(exported.json!);
    expect(imported.ok, imported.message).toBe(true);
    expect(fresh.getState().profile.nickname).toBe('阿满');
    expect(fresh.getState().moments).toHaveLength(1);
    expect(fresh.getState().moments[0].imageIds).toEqual(moment.imageIds);
    expect(await fresh.images.getRecord(moment.imageIds[0])).toBeTruthy();
    expect(fresh.getState().wishes[0].id).toBe(wish.id);
    expect(fresh.getState().lists[0].id).toBe(list.id);
    expect(fresh.getState().listItems).toHaveLength(1);
    expect(fresh.getState().favorites).toHaveLength(1);
    expect(fresh.getState().intents).toHaveLength(1);
    expect(fresh.getState().dailyMoods[0].mood).toBe('happy');
    expect(fresh.getChallengeState('ch-02')?.completions).toEqual(['2026-12-24']);

    // 版本不兼容直接拒绝，不改变当前数据。
    const badVersion = JSON.parse(exported.json!) as BackupFile;
    (badVersion as unknown as { schemaVersion: number }).schemaVersion = 2;
    const rejected = await fresh.importBackup(JSON.stringify(badVersion));
    expect(rejected.ok).toBe(false);
    expect(rejected.message).toContain('不兼容');
    expect(fresh.getState().moments).toHaveLength(1);

    // 损坏图片也被拒绝。
    const badImage = JSON.parse(exported.json!) as BackupFile;
    badImage.data.images[0].dataBase64 = '!!!not-base64!!!';
    const rejectedImage = await fresh.importBackup(JSON.stringify(badImage));
    expect(rejectedImage.ok).toBe(false);
    expect(fresh.getState().moments).toHaveLength(1);

    // 写入中途失败：自动回滚到导入前。
    class FailOnceDB extends MemoryLifestyleDB {
      failed = false;
      override async put<T>(store: Parameters<LifestyleDB['put']>[0], value: T): Promise<void> {
        if (
          !this.failed &&
          store === 'wishes' &&
          (value as { title?: string }).title === '会失败的导入'
        ) {
          this.failed = true;
          throw new Error('磁盘写入失败');
        }
        return super.put(store, value);
      }
    }
    const failingDb = new FailOnceDB();
    const base = new LifestyleService(failingDb);
    await base.init();
    await base.addMoment({ text: '原有片段', files: [], mood: null, tags: [], date: '2026-12-24' });
    await base.addWish({ title: '原有心愿', category: 'other', note: '', targetDate: null });
    const badImport = JSON.parse(exported.json!) as BackupFile;
    badImport.data.wishes[0].title = '会失败的导入';
    const failedImport = await base.importBackup(JSON.stringify(badImport));
    expect(failedImport.ok).toBe(false);
    expect(failedImport.message).toContain('回滚');
    expect(base.getState().moments.map((m) => m.text)).toEqual(['原有片段']);
    expect(base.getState().wishes.map((w) => w.title)).toEqual(['原有心愿']);
    expect(await failingDb.getAll('moments')).toHaveLength(1);

    // 原服务数据未受 fresh 操作影响。
    expect(service.getState().moments).toHaveLength(1);
    expect(await db.getAll('moments')).toHaveLength(1);
  });

  it('3.1 偏好兼容：新安装默认星云深色，旧用户主题保留，holidayRegions 旧数据补默认且可多选', async () => {
    const fresh = await makeService();
    expect(fresh.service.getState().preferences.themePreset).toBe('nebula');
    expect(fresh.service.getState().preferences.theme).toBe('auto');
    expect(fresh.service.getState().preferences.holidayRegions).toEqual(['CN']);
    expect(fresh.service.getState().preferences.notifyDaily).toBe(true);

    // 模拟 3.0.9 旧用户数据：已有 daylight 偏好但没有 holidayRegions 字段。
    const oldDb = new MemoryLifestyleDB();
    await oldDb.put('preferences', {
      id: 'app',
      theme: 'auto',
      themePreset: 'daylight',
      notifyDaily: false,
      displayDensity: 'comfy',
      networkEnabled: true,
      feedUrl: './content/feed.json',
      updatedAt: '2026-12-24T00:00:00.000Z',
    });
    const oldService = new LifestyleService(oldDb);
    await oldService.init();
    expect(oldService.getState().preferences.themePreset).toBe('daylight');
    expect(oldService.getState().preferences.theme).toBe('auto');
    expect(oldService.getState().preferences.notifyDaily).toBe(false);
    expect(oldService.getState().preferences.holidayRegions).toEqual(['CN']);

    // 关闭中国后只保留日本；再次打开中国后两个地区同时开启。
    await oldService.updatePreferences({ holidayRegions: ['JP'] });
    expect(oldService.getState().preferences.holidayRegions).toEqual(['JP']);
    await oldService.updatePreferences({ holidayRegions: ['JP', 'CN'] });
    expect(oldService.getState().preferences.holidayRegions).toEqual(['CN', 'JP']);
    await expect(oldService.updatePreferences({ holidayRegions: [] })).rejects.toThrow(
      '至少保留一个节日日历地区',
    );
    expect(oldService.getState().preferences.holidayRegions).toEqual(['CN', 'JP']);

    // 备份携带 holidayRegions 与 business 预设，可正常恢复。
    await oldService.updatePreferences({ themePreset: 'business', theme: 'light' });
    const exported = await oldService.exportBackup();
    expect(exported.ok).toBe(true);
    const restored = new LifestyleService(new MemoryLifestyleDB());
    await restored.init();
    const imported = await restored.importBackup(exported.json!);
    expect(imported.ok, imported.message).toBe(true);
    expect(restored.getState().preferences.themePreset).toBe('business');
    expect(restored.getState().preferences.holidayRegions).toEqual(['CN', 'JP']);

    // 旧备份缺少 holidayRegions 字段仍可导入，导入后补默认值；非法值拒绝。
    const legacyBackup = JSON.parse(exported.json!) as BackupFile;
    delete legacyBackup.data.preferences.holidayRegions;
    const restoredLegacy = new LifestyleService(new MemoryLifestyleDB());
    await restoredLegacy.init();
    const legacyImport = await restoredLegacy.importBackup(JSON.stringify(legacyBackup));
    expect(legacyImport.ok, legacyImport.message).toBe(true);
    expect(restoredLegacy.getState().preferences.holidayRegions).toEqual(['CN']);

    const badHoliday = JSON.parse(exported.json!) as BackupFile;
    badHoliday.data.preferences.holidayRegions = ['US' as never];
    const rejected = await restoredLegacy.importBackup(JSON.stringify(badHoliday));
    expect(rejected.ok).toBe(false);
    expect(rejected.message).toContain('节日日历地区');
  });
});

describe('3.1 阶段 B：天气偏好、缓存与备份', () => {
  function city(cityId: string): WeatherPlace {
    const found = findWeatherCity(cityId);
    if (!found) throw new Error(`测试城市不存在：${cityId}`);
    return found;
  }

  function weatherSnapshot(
    place: WeatherPlace,
    fetchedAt = '2026-12-25T05:00:00.000Z',
  ): WeatherSnapshot {
    return {
      schemaVersion: 1,
      provider: 'open-meteo',
      placeId: place.cityId,
      timezone: place.timezone,
      fetchedAt,
      current: {
        time: '2026-12-25T14:00',
        temperatureC: 5.6,
        apparentTemperatureC: 3.6,
        weatherCode: 61,
        precipitationProbability: 100,
        relativeHumidity: 96,
        windSpeedKmh: 5.1,
      },
      hourly: [
        {
          time: '2026-12-25T14:00',
          temperatureC: 5.6,
          weatherCode: 61,
          precipitationProbability: 100,
        },
      ],
      daily: [
        {
          date: '2026-12-25',
          weatherCode: 61,
          temperatureMaxC: 8.1,
          temperatureMinC: 1.0,
          precipitationProbabilityMax: 100,
        },
      ],
    };
  }

  it('新安装默认无天气城市；旧用户缺少 weatherLocation 时正常工作并可后续选择', async () => {
    const fresh = await makeService();
    expect(fresh.service.getState().preferences.weatherLocation).toBeNull();

    const oldDb = new MemoryLifestyleDB();
    await oldDb.put('preferences', {
      id: 'app',
      theme: 'auto',
      themePreset: 'nebula',
      notifyDaily: true,
      displayDensity: 'comfy',
      networkEnabled: true,
      feedUrl: './content/feed.json',
      updatedAt: '2026-12-24T00:00:00.000Z',
    });
    const oldService = new LifestyleService(oldDb);
    await oldService.init();
    expect(oldService.getState().preferences.weatherLocation).toBeUndefined();
    expect(oldService.getState().preferences.holidayRegions).toEqual(['CN']);

    await oldService.updatePreferences({ weatherLocation: city('jp-tokyo') });
    expect(oldService.getState().preferences.weatherLocation).toEqual(city('jp-tokyo'));
  });

  it('天气城市保存必须命中内置目录并精确匹配，非法字段拒绝且不污染偏好', async () => {
    const { service, db } = await makeService();
    const tokyo = city('jp-tokyo');
    await service.updatePreferences({ weatherLocation: { ...tokyo, admin1: '伪造行政区' } });
    expect(service.getState().preferences.weatherLocation).toEqual(tokyo);

    const invalidPlaces: WeatherPlace[] = [
      { ...tokyo, cityId: 'unknown-city' },
      { ...tokyo, name: '上海' },
      { ...tokyo, countryCode: 'CN' },
      { ...tokyo, latitude: tokyo.latitude + 0.001 },
      { ...tokyo, longitude: tokyo.longitude - 0.001 },
      { ...tokyo, timezone: 'Asia/Shanghai' },
    ];
    for (const bad of invalidPlaces) {
      await expect(service.updatePreferences({ weatherLocation: bad })).rejects.toThrow(
        '天气城市设置不正确',
      );
      expect(service.getState().preferences.weatherLocation).toEqual(tokyo);
    }
    const stored = await db.getAll<{ id: string; weatherLocation?: WeatherPlace | null }>(
      'preferences',
    );
    expect(stored[0].weatherLocation).toEqual(tokyo);

    await service.updatePreferences({ weatherLocation: null });
    expect(service.getState().preferences.weatherLocation).toBeNull();
  });

  it('天气城市与节日地区相互独立', async () => {
    const { service } = await makeService();
    await service.updatePreferences({ weatherLocation: city('jp-tokyo') });
    await service.updatePreferences({ holidayRegions: ['JP'] });
    expect(service.getState().preferences.weatherLocation).toEqual(city('jp-tokyo'));
    expect(service.getState().preferences.holidayRegions).toEqual(['JP']);

    await service.updatePreferences({ weatherLocation: city('cn-beijing') });
    expect(service.getState().preferences.holidayRegions).toEqual(['JP']);

    await service.updatePreferences({ holidayRegions: ['CN', 'JP'] });
    expect(service.getState().preferences.weatherLocation).toEqual(city('cn-beijing'));
  });

  it('天气缓存使用 meta 保存与读取，损坏缓存降级为 null，实时缓存不进入备份', async () => {
    const { service, db } = await makeService();
    const snapshot = weatherSnapshot(city('jp-tokyo'));
    await service.saveWeatherCache(snapshot);
    const row = await db.get<{ key: string; value: unknown }>('meta', 'weatherCache');
    expect(row?.key).toBe('weatherCache');
    expect(row?.value).toEqual(snapshot);
    expect(await service.readWeatherCache()).toEqual(snapshot);

    const exported = await service.exportBackup();
    expect(exported.ok).toBe(true);
    const parsed = JSON.parse(exported.json!) as BackupFile;
    expect(JSON.stringify(parsed)).not.toContain('weatherCache');
    expect('meta' in parsed.data).toBe(false);

    await expect(
      service.saveWeatherCache({ broken: true } as unknown as WeatherSnapshot),
    ).rejects.toThrow('天气缓存数据无效');

    await db.put('meta', { key: 'weatherCache', value: { broken: true } });
    expect(await service.readWeatherCache()).toBeNull();

    await db.put('meta', { key: 'weatherCache', value: { ...snapshot, schemaVersion: 2 } });
    expect(await service.readWeatherCache()).toBeNull();

    await service.clearWeatherCache();
    expect(await service.readWeatherCache()).toBeNull();
  });

  it('新备份保存天气城市、旧备份缺字段兼容、非法天气城市备份被拒绝', async () => {
    const { service } = await makeService();
    const tokyo = city('jp-tokyo');
    await service.updatePreferences({ weatherLocation: tokyo });
    await service.updatePreferences({ holidayRegions: ['CN', 'JP'] });
    const exported = await service.exportBackup();
    expect(exported.ok).toBe(true);
    const parsed = JSON.parse(exported.json!) as BackupFile;
    expect(parsed.schemaVersion).toBe(3);
    expect(parsed.data.preferences.weatherLocation).toEqual(tokyo);
    expect(parsed.data.preferences.holidayRegions).toEqual(['CN', 'JP']);

    const restored = new LifestyleService(new MemoryLifestyleDB());
    await restored.init();
    const imported = await restored.importBackup(exported.json!);
    expect(imported.ok, imported.message).toBe(true);
    expect(restored.getState().preferences.weatherLocation).toEqual(tokyo);

    const legacy = JSON.parse(exported.json!) as BackupFile;
    delete legacy.data.preferences.weatherLocation;
    const legacyService = new LifestyleService(new MemoryLifestyleDB());
    await legacyService.init();
    const legacyImport = await legacyService.importBackup(JSON.stringify(legacy));
    expect(legacyImport.ok, legacyImport.message).toBe(true);
    expect(legacyService.getState().preferences.weatherLocation).toBeUndefined();

    const invalidMutators: ((backup: BackupFile) => void)[] = [
      (backup) => {
        backup.data.preferences.weatherLocation = { ...tokyo, cityId: 'unknown-city' };
      },
      (backup) => {
        backup.data.preferences.weatherLocation = { ...tokyo, name: '上海' };
      },
      (backup) => {
        backup.data.preferences.weatherLocation = { ...tokyo, countryCode: 'CN' };
      },
      (backup) => {
        backup.data.preferences.weatherLocation = { ...tokyo, latitude: tokyo.latitude + 0.001 };
      },
      (backup) => {
        backup.data.preferences.weatherLocation = { ...tokyo, longitude: tokyo.longitude - 0.001 };
      },
      (backup) => {
        backup.data.preferences.weatherLocation = { ...tokyo, timezone: 'Asia/Shanghai' };
      },
    ];
    for (const mutate of invalidMutators) {
      const bad = JSON.parse(exported.json!) as BackupFile;
      mutate(bad);
      const target = new LifestyleService(new MemoryLifestyleDB());
      await target.init();
      const result = await target.importBackup(JSON.stringify(bad));
      expect(result.ok).toBe(false);
      expect(result.message).toContain('天气城市设置不正确');
    }

    const existing = new LifestyleService(new MemoryLifestyleDB());
    await existing.init();
    await existing.updatePreferences({ weatherLocation: city('cn-beijing') });
    const bad = JSON.parse(exported.json!) as BackupFile;
    bad.data.preferences.weatherLocation = { ...tokyo, cityId: 'unknown-city' };
    const failed = await existing.importBackup(JSON.stringify(bad));
    expect(failed.ok).toBe(false);
    expect(existing.getState().preferences.weatherLocation).toEqual(city('cn-beijing'));
  });
});describe('3.2 每日一问与文件同步预览', () => {
  it('每日一问：一天一条、可修改、空答案删除、持久化', async () => {
    const db = new MemoryLifestyleDB();
    const { service } = await makeService(db);
    await service.answerDailyQuestion('  今天很好  ', '2026-12-26');
    let answers = service.getState().dailyAnswers;
    expect(answers).toHaveLength(1);
    expect(answers[0].answer).toBe('今天很好');
    expect(answers[0].id).toBe('2026-12-26');
    expect(answers[0].questionText.length).toBeGreaterThan(4);

    await service.answerDailyQuestion('改一下', '2026-12-26');
    answers = service.getState().dailyAnswers;
    expect(answers).toHaveLength(1);
    expect(answers[0].answer).toBe('改一下');

    const reloaded = new LifestyleService(db);
    await reloaded.init();
    expect(reloaded.getState().dailyAnswers).toHaveLength(1);

    await reloaded.answerDailyQuestion('   ', '2026-12-26');
    expect(reloaded.getState().dailyAnswers).toHaveLength(0);
  });

  it('备份含每日一问；旧备份缺 dailyAnswers 可导入；非法答案被拒绝', async () => {
    const { service } = await makeService();
    await service.answerDailyQuestion('答案一', '2026-12-26');
    const exported = await service.exportBackup();
    expect(exported.ok).toBe(true);
    const parsed = JSON.parse(exported.json!) as BackupFile;
    expect(parsed.schemaVersion).toBe(3);
    expect(parsed.data.dailyAnswers).toHaveLength(1);

    const restored = new LifestyleService(new MemoryLifestyleDB());
    await restored.init();
    expect((await restored.importBackup(exported.json!)).ok).toBe(true);
    expect(restored.getState().dailyAnswers[0].answer).toBe('答案一');

    const legacy = JSON.parse(exported.json!) as BackupFile;
    delete legacy.data.dailyAnswers;
    const legacyService = new LifestyleService(new MemoryLifestyleDB());
    await legacyService.init();
    expect((await legacyService.importBackup(JSON.stringify(legacy))).ok).toBe(true);
    expect(legacyService.getState().dailyAnswers).toEqual([]);

    const bad = JSON.parse(exported.json!) as BackupFile;
    bad.data.dailyAnswers = [{ ...bad.data.dailyAnswers![0], id: '2026-12-25' }];
    const target = new LifestyleService(new MemoryLifestyleDB());
    await target.init();
    const result = await target.importBackup(JSON.stringify(bad));
    expect(result.ok).toBe(false);
    expect(result.message).toContain('每日一问');
  });

  it('previewBackup 只校验汇总不写库，非法文件给出错误', async () => {
    const { service } = await makeService();
    await service.answerDailyQuestion('答案', '2026-12-26');
    await service.addMoment({ text: '片段', files: [], mood: null, tags: [], date: '2026-12-26' });
    const exported = await service.exportBackup();

    const other = new LifestyleService(new MemoryLifestyleDB());
    await other.init();
    const preview = other.previewBackup(exported.json!);
    expect(preview.ok).toBe(true);
    expect(preview.counts?.moments).toBe(1);
    expect(preview.counts?.dailyAnswers).toBe(1);
    expect(preview.exportedAt).toBeTruthy();
    // 预览不写库
    expect(other.getState().moments).toHaveLength(0);
    expect(other.getState().dailyAnswers).toHaveLength(0);

    expect(other.previewBackup('not json').ok).toBe(false);
    expect(other.previewBackup('{"kind":"x"}').ok).toBe(false);
  });
});

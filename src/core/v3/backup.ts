// 3.0 备份结构校验：恢复前检查 schemaVersion、实体字段、图片数据与引用关系。
import { base64ToBytes } from './images';
import { isValidDateKey } from '../time';
import { normalizeHolidayRegions } from './almanac';
import { normalizeWeatherPlace } from '../weather/cities';
import { compareEventDateTime } from './calendar';
import type {
  AppPreferences,
  BackupFile,
  BackupImage,
  BrowseHistory,
  CalendarEvent,
  ChallengeProgress,
  ContentCollection,
  DailyAnswer,
  DailyIntent,
  DailyMood,
  DailySkip,
  FavoriteSourceType,
  LifeMoment,
  LifestyleList,
  LifestyleListItem,
  ListCategory,
  MoodId,
  Todo,
  TodoPriority,
  UserProfile,
  WishCategory,
  Wishlist,
} from './types';
import { CATEGORY_IDS, LIST_CATEGORIES, MOOD_IDS, WISH_CATEGORIES } from './types';

export const BACKUP_KIND = 'life-handbook-backup';
export const BACKUP_SCHEMA_VERSION = 3;
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isIso = (v: unknown): v is string =>
  typeof v === 'string' && !Number.isNaN(new Date(v).getTime());
const isTheme = (v: unknown): boolean => v === 'auto' || v === 'light' || v === 'dark';
const isPreset = (v: unknown): boolean =>
  v === 'business' || v === 'aurora' || v === 'nebula' || v === 'daylight';
const isMood = (v: unknown): v is MoodId =>
  typeof v === 'string' && (MOOD_IDS as string[]).includes(v);
const isWishCat = (v: unknown): v is WishCategory =>
  typeof v === 'string' && WISH_CATEGORIES.some((c) => c.id === v);
const isListCat = (v: unknown): v is ListCategory =>
  typeof v === 'string' && LIST_CATEGORIES.some((c) => c.id === v);
const isFavoriteType = (v: unknown): v is FavoriteSourceType =>
  v === 'content' || v === 'theme' || v === 'advice';
const isTime = (v: unknown): v is string =>
  typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isPriority = (v: unknown): v is TodoPriority => v === 'low' || v === 'normal' || v === 'high';
const isOptionalNumber = (v: unknown): boolean =>
  v === undefined || v === null || (typeof v === 'number' && Number.isFinite(v));
const isOptionalString = (v: unknown): boolean => v === undefined || typeof v === 'string';

const ok = (backup: BackupFile) => ({ ok: true as const, backup });
const fail = (error: string) => ({ ok: false as const, error });

export function isBackupFile(raw: unknown): raw is BackupFile {
  return isObj(raw) && raw.kind === BACKUP_KIND;
}

/** 严格但给出可读错误：导入失败时不改动现有数据。 */
export function validateBackupFile(raw: unknown): ReturnType<typeof ok> | ReturnType<typeof fail> {
  if (!isObj(raw)) return fail('备份文件不是有效 JSON 对象');
  if (raw.kind !== BACKUP_KIND) return fail('这不是 Life Handbook 3.0 的备份文件');
  if (raw.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return fail(`备份版本 ${String(raw.schemaVersion)} 与当前 3.0 不兼容`);
  }
  if (!isIso(raw.exportedAt)) return fail('备份缺少有效的导出时间');
  if (!isStr(raw.appVersion)) return fail('备份缺少应用版本');
  if (!isObj(raw.data)) return fail('备份缺少数据体');
  const d = raw.data;

  // profile
  if (!isObj(d.profile) || d.profile.id !== 'me') return fail('个人资料结构不正确');
  const p = d.profile;
  if (
    !isStr(p.nickname) ||
    !isStr(p.bio) ||
    !(p.avatarImageId === null || isStr(p.avatarImageId)) ||
    !Array.isArray(p.interests) ||
    !p.interests.every((i) => typeof i === 'string' && (CATEGORY_IDS as string[]).includes(i)) ||
    !isIso(p.updatedAt)
  ) {
    return fail('个人资料字段不正确');
  }
  const profile = p as unknown as UserProfile;

  // preferences
  if (!isObj(d.preferences) || d.preferences.id !== 'app') return fail('设置结构不正确');
  const prefRaw = d.preferences;
  if (
    !isTheme(prefRaw.theme) ||
    !isPreset(prefRaw.themePreset) ||
    typeof prefRaw.notifyDaily !== 'boolean' ||
    (prefRaw.displayDensity !== 'comfy' && prefRaw.displayDensity !== 'compact') ||
    typeof prefRaw.networkEnabled !== 'boolean' ||
    !isStr(prefRaw.feedUrl) ||
    !isIso(prefRaw.updatedAt)
  ) {
    return fail('设置字段不正确');
  }
  const rawHolidayRegions = prefRaw.holidayRegions;
  if (rawHolidayRegions !== undefined) {
    if (
      !Array.isArray(rawHolidayRegions) ||
      rawHolidayRegions.length === 0 ||
      rawHolidayRegions.some((region) => region !== 'CN' && region !== 'JP')
    ) {
      return fail('节日日历地区设置不正确');
    }
  }
  const rawWeatherLocation = prefRaw.weatherLocation;
  let weatherLocation: AppPreferences['weatherLocation'];
  if (rawWeatherLocation !== undefined) {
    if (rawWeatherLocation === null) {
      weatherLocation = null;
    } else {
      const normalized = normalizeWeatherPlace(rawWeatherLocation);
      if (!normalized) return fail('天气城市设置不正确');
      weatherLocation = normalized;
    }
  }
  const preferences = {
    ...(prefRaw as unknown as AppPreferences),
    holidayRegions: normalizeHolidayRegions(rawHolidayRegions),
    ...(rawWeatherLocation !== undefined ? { weatherLocation } : {}),
  };

  // images
  if (!Array.isArray(d.images)) return fail('备份缺少图片列表');
  const images: BackupImage[] = [];
  const imageIds = new Set<string>();
  for (const img of d.images) {
    if (!isObj(img) || !isNonEmpty(img.id) || !isNonEmpty(img.mime) || !isStr(img.dataBase64)) {
      return fail('图片数据不完整');
    }
    if (imageIds.has(img.id)) return fail('图片 ID 重复');
    try {
      const bytes = base64ToBytes(img.dataBase64);
      if (!bytes.length) return fail('存在空图片数据');
    } catch {
      return fail(`图片 ${img.id} 数据损坏`);
    }
    imageIds.add(img.id);
    images.push({ id: img.id, mime: img.mime, dataBase64: img.dataBase64 });
  }

  const checkImageRef = (id: unknown, allowNull = true): boolean => {
    if (id === null && allowNull) return true;
    return typeof id === 'string' && imageIds.has(id);
  };

  if (profile.avatarImageId && !imageIds.has(profile.avatarImageId)) {
    return fail('头像引用的图片不存在');
  }

  const uniqueIds = (items: unknown[]): Set<string> | null => {
    const set = new Set<string>();
    for (const row of items) {
      if (!isObj(row) || !isNonEmpty(row.id)) return null;
      if (set.has(row.id)) return null;
      set.add(row.id);
    }
    return set;
  };

  // moments
  if (!Array.isArray(d.moments)) return fail('备份缺少生活片段列表');
  const momentIds = uniqueIds(d.moments);
  if (!momentIds) return fail('生活片段记录缺少 ID 或 ID 重复');
  for (const row of d.moments) {
    const m = row as Obj;
    if (
      !isStr(m.text) ||
      !Array.isArray(m.imageIds) ||
      !m.imageIds.every((id) => checkImageRef(id, false)) ||
      !(m.mood === null || isMood(m.mood)) ||
      !Array.isArray(m.tags) ||
      !m.tags.every(isStr) ||
      !isValidDateKey(m.date) ||
      !isIso(m.createdAt) ||
      !isIso(m.updatedAt)
    ) {
      return fail('生活片段字段不正确');
    }
    if (!m.text.trim() && m.imageIds.length === 0) return fail('生活片段既没有文字也没有图片');
  }
  const moments = d.moments as unknown as LifeMoment[];

  // wishes
  if (!Array.isArray(d.wishes)) return fail('备份缺少心愿清单');
  const wishIds = uniqueIds(d.wishes);
  if (!wishIds) return fail('心愿记录缺少 ID 或 ID 重复');
  for (const row of d.wishes) {
    const w = row as Obj;
    if (
      !isNonEmpty(w.title) ||
      !isWishCat(w.category) ||
      !checkImageRef(w.imageId) ||
      !isStr(w.note) ||
      !(w.targetDate === null || isValidDateKey(w.targetDate)) ||
      typeof w.done !== 'boolean' ||
      !(w.completedAt === null || isIso(w.completedAt)) ||
      !(w.linkedFavoriteId === null || isStr(w.linkedFavoriteId)) ||
      !(w.customCategory === undefined || w.customCategory === null || isStr(w.customCategory)) ||
      !isIso(w.createdAt) ||
      !isIso(w.updatedAt)
    ) {
      return fail('心愿字段不正确');
    }
  }
  const wishes = d.wishes as unknown as Wishlist[];

  // lists & listItems
  if (!Array.isArray(d.lists)) return fail('备份缺少生活清单');
  const listIds = uniqueIds(d.lists);
  if (!listIds) return fail('生活清单记录缺少 ID 或 ID 重复');
  for (const row of d.lists) {
    const l = row as Obj;
    if (
      !isNonEmpty(l.name) ||
      !isListCat(l.category) ||
      !isIso(l.createdAt) ||
      !isIso(l.updatedAt)
    ) {
      return fail('生活清单字段不正确');
    }
  }
  const lists = d.lists as unknown as LifestyleList[];
  if (!Array.isArray(d.listItems)) return fail('备份缺少清单项目');
  const itemIds = uniqueIds(d.listItems);
  if (!itemIds) return fail('清单项目缺少 ID 或 ID 重复');
  for (const row of d.listItems) {
    const it = row as Obj;
    if (
      !isStr(it.listId) ||
      !listIds.has(it.listId) ||
      !isNonEmpty(it.text) ||
      typeof it.done !== 'boolean' ||
      typeof it.order !== 'number' ||
      !Number.isFinite(it.order) ||
      !isOptionalNumber(it.quantity) ||
      !isOptionalString(it.unit) ||
      !isOptionalString(it.note) ||
      !(
        it.price === undefined ||
        it.price === null ||
        (typeof it.price === 'number' && Number.isFinite(it.price) && it.price >= 0)
      ) ||
      !isIso(it.createdAt) ||
      !isIso(it.updatedAt)
    ) {
      return fail('清单项目字段不正确');
    }
  }
  const listItems = d.listItems as unknown as LifestyleListItem[];

  // favorites
  if (!Array.isArray(d.favorites)) return fail('备份缺少收藏列表');
  const favIds = uniqueIds(d.favorites);
  if (!favIds) return fail('收藏记录缺少 ID 或 ID 重复');
  for (const row of d.favorites) {
    const f = row as Obj;
    if (
      !isFavoriteType(f.sourceType) ||
      !isNonEmpty(f.sourceId) ||
      !isIso(f.savedAt) ||
      !isObj(f.snapshot)
    ) {
      return fail('收藏字段不正确');
    }
    const s = f.snapshot;
    if (
      !isStr(s.title) ||
      !isStr(s.summary) ||
      !isStr(s.body) ||
      !Array.isArray(s.tags) ||
      !s.tags.every(isStr) ||
      !isStr(s.sourceName) ||
      !(
        s.category === undefined ||
        (typeof s.category === 'string' && (CATEGORY_IDS as string[]).includes(s.category))
      ) ||
      !(s.sourceUrl === undefined || isStr(s.sourceUrl)) ||
      !(s.updatedAt === undefined || isStr(s.updatedAt)) ||
      !(s.cover === undefined || isStr(s.cover))
    ) {
      return fail('收藏快照字段不正确');
    }
  }
  const favorites = d.favorites as unknown as ContentCollection[];

  // history
  if (!Array.isArray(d.history)) return fail('备份缺少浏览记录');
  for (const row of d.history) {
    if (!isObj(row) || !isNonEmpty(row.contentId) || !isIso(row.viewedAt))
      return fail('浏览记录字段不正确');
  }
  const history = d.history as unknown as BrowseHistory[];

  // challenges
  if (!Array.isArray(d.challengeState)) return fail('备份缺少挑战记录');
  for (const row of d.challengeState) {
    if (!isObj(row) || !isNonEmpty(row.challengeId) || typeof row.joined !== 'boolean') {
      return fail('挑战记录字段不正确');
    }
    if (!(row.joinedAt === null || isIso(row.joinedAt))) return fail('挑战记录时间不正确');
    if (!Array.isArray(row.completions) || !row.completions.every(isValidDateKey)) {
      return fail('挑战完成记录不正确');
    }
  }
  const challengeState = d.challengeState as unknown as ChallengeProgress[];

  // intents
  if (!Array.isArray(d.intents)) return fail('备份缺少今日想做的事');
  for (const row of d.intents) {
    if (
      !isObj(row) ||
      !isNonEmpty(row.id) ||
      !isValidDateKey(row.date) ||
      !isStr(row.text) ||
      !row.text.trim() ||
      typeof row.done !== 'boolean' ||
      !isIso(row.createdAt)
    ) {
      return fail('今日想做的事字段不正确');
    }
  }
  const intents = d.intents as unknown as DailyIntent[];

  // dailyMoods
  if (!Array.isArray(d.dailyMoods)) return fail('备份缺少心情记录');
  for (const row of d.dailyMoods) {
    if (!isObj(row) || !isValidDateKey(row.date) || !isMood(row.mood) || !isIso(row.updatedAt)) {
      return fail('心情记录字段不正确');
    }
  }
  const dailyMoods = d.dailyMoods as unknown as DailyMood[];

  // dailySkips
  if (!Array.isArray(d.dailySkips)) return fail('备份缺少每日跳过记录');
  for (const row of d.dailySkips) {
    if (
      !isObj(row) ||
      !isStr(row.id) ||
      !isValidDateKey(row.date) ||
      (row.kind !== 'content' && row.kind !== 'advice' && row.kind !== 'theme') ||
      !Array.isArray(row.skippedIds) ||
      !row.skippedIds.every(isStr)
    ) {
      return fail('每日跳过记录字段不正确');
    }
  }
  const dailySkips = d.dailySkips as unknown as DailySkip[];

  // todos（3.0.6 新增；旧备份没有这两个数组时按空处理，仍可正常导入）
  const rawTodos = d.todos === undefined ? [] : d.todos;
  if (!Array.isArray(rawTodos)) return fail('备份中的待办列表格式不正确');
  const todoIds = uniqueIds(rawTodos);
  if (rawTodos.length && !todoIds) return fail('待办记录缺少 ID 或 ID 重复');
  for (const row of rawTodos) {
    const t = row as Obj;
    if (
      !isNonEmpty(t.title) ||
      !isValidDateKey(t.date) ||
      !isStr(t.note) ||
      !isPriority(t.priority) ||
      typeof t.done !== 'boolean' ||
      !(t.completedAt === null || isIso(t.completedAt)) ||
      typeof t.order !== 'number' ||
      !Number.isFinite(t.order) ||
      !isIso(t.createdAt) ||
      !isIso(t.updatedAt)
    ) {
      return fail('待办字段不正确');
    }
  }
  const todos = rawTodos as unknown as Todo[];

  // events（3.0.6 新增）
  const rawEvents = d.events === undefined ? [] : d.events;
  if (!Array.isArray(rawEvents)) return fail('备份中的日程列表格式不正确');
  const eventIds = uniqueIds(rawEvents);
  if (rawEvents.length && !eventIds) return fail('日程记录缺少 ID 或 ID 重复');
  for (const row of rawEvents) {
    const e = row as Obj;
    if (
      !isNonEmpty(e.title) ||
      !isValidDateKey(e.date) ||
      typeof e.allDay !== 'boolean' ||
      !(e.startTime === null || isTime(e.startTime)) ||
      !(e.endTime === null || isTime(e.endTime)) ||
      !isStr(e.location) ||
      !isStr(e.note) ||
      !isIso(e.createdAt) ||
      !isIso(e.updatedAt)
    ) {
      return fail('日程字段不正确');
    }
    if (e.endDate !== undefined && e.endDate !== null && !isValidDateKey(e.endDate)) {
      return fail('日程结束日期格式不正确');
    }
    const endDate = e.endDate === undefined || e.endDate === null ? e.date : e.endDate;
    if (endDate < e.date) return fail('日程结束日期不能早于开始日期');
    if (!e.allDay && !isTime(e.startTime)) return fail('非全天日程必须有开始时间');
    if (e.allDay && (e.startTime !== null || e.endTime !== null)) {
      return fail('全天日程不能带开始或结束时间');
    }
    if (!e.allDay && endDate > e.date && !isTime(e.endTime)) {
      return fail('跨天日程必须有结束时间');
    }
    if (
      isTime(e.startTime) &&
      isTime(e.endTime) &&
      compareEventDateTime(endDate, e.endTime, e.date, e.startTime) <= 0
    ) {
      return fail('日程结束时间要晚于开始时间');
    }
  }
  const events = rawEvents as unknown as CalendarEvent[];

  // dailyAnswers（3.2 新增每日一问；旧备份没有时按空处理）
  const rawAnswers = d.dailyAnswers === undefined ? [] : d.dailyAnswers;
  if (!Array.isArray(rawAnswers)) return fail('备份中的每日一问列表格式不正确');
  const answerIds = uniqueIds(rawAnswers);
  if (rawAnswers.length && !answerIds) return fail('每日一问记录缺少 ID 或 ID 重复');
  for (const row of rawAnswers) {
    const a = row as Obj;
    if (
      !isValidDateKey(a.date) ||
      a.id !== a.date ||
      !isNonEmpty(a.questionId) ||
      !isStr(a.questionText) ||
      !isNonEmpty(a.answer) ||
      !isIso(a.createdAt) ||
      !isIso(a.updatedAt)
    ) {
      return fail('每日一问字段不正确');
    }
  }
  const dailyAnswers = rawAnswers as unknown as DailyAnswer[];

  const backup: BackupFile = {
    kind: BACKUP_KIND,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: raw.appVersion,
    exportedAt: raw.exportedAt,
    data: {
      profile,
      moments,
      favorites,
      wishes,
      lists,
      listItems,
      history,
      challengeState,
      preferences,
      intents,
      dailyMoods,
      dailySkips,
      todos,
      events,
      dailyAnswers,
      images,
    },
  };
  return ok(backup);
}

export function backupByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
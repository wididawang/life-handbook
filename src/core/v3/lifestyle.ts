// Life Handbook 3.0 业务服务：用户数据、内容缓存、收藏、心愿、清单、足迹和备份恢复。
import { BUILTIN_CONTENT } from '../../content/items';
import { dailyQuestionForDate } from '../../content/dailyQuestions';
import type { LifeAdvice } from '../../content/dailyWisdom';
import { newId } from '../ids';
import { isValidDateKey, todayKey } from '../time';
import { readTheme, readThemePreset, setThemeMode, setThemePreset } from '../theme';
import { normalizeHolidayRegions, sanitizeHolidayRegions } from './almanac';
import { normalizeWeatherPlace } from '../weather/cities';
import { WEATHER_CACHE_META_KEY, parseWeatherSnapshot } from '../weather/cache';
import type { WeatherSnapshot } from '../weather/types';
import { APP_VERSION } from '../version';
import {
  BACKUP_KIND,
  BACKUP_SCHEMA_VERSION,
  MAX_BACKUP_BYTES,
  backupByteLength,
  validateBackupFile,
} from './backup';
import type { LifestyleDB, StoreName, StoredImage } from './db';
import { mergeContentPool } from './discovery';
import {
  MAX_IMAGE_FILES,
  ImageManager,
  base64ToBlob,
  blobToBase64,
  validateImageFile,
} from './images';
import {
  DEFAULT_FEED_PATH,
  JsonFeedProvider,
  activeCachedItems,
  buildCacheRecords,
  fetchWithTimeoutRetry,
  normalizeCacheRecords,
  type ContentProvider,
} from './network';
import { LEGACY_RESET_META_KEY, loadStoredLegacyBackup, type StoredLegacyBackup } from './legacy';
import type {
  AppPreferences,
  BackupData,
  BackupFile,
  BrowseHistory,
  CalendarEvent,
  ChallengeProgress,
  ContentCacheRecord,
  ContentCollection,
  DailyAnswer,
  DailyIntent,
  DailyMood,
  DailySkip,
  DateKey,
  FavoriteSnapshot,
  FavoriteSourceType,
  LegacyResetReport,
  LifeMoment,
  LifestyleContent,
  LifestyleList,
  LifestyleListItem,
  ListCategory,
  MoodId,
  Todo,
  TodoPriority,
  UserProfile,
  WeeklyTheme,
  WishCategory,
  Wishlist,
} from './types';
import { compareEventDateTime, compareEvents, compareTodos, isValidTime } from './calendar';

const USER_STORES: StoreName[] = [
  'profile',
  'moments',
  'favorites',
  'wishes',
  'lists',
  'listItems',
  'history',
  'challengeState',
  'preferences',
  'intents',
  'dailyMoods',
  'dailySkips',
  'todos',
  'events',
  'dailyAnswers',
  'images',
];

function defaultFeedUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/?$/, '/')}${DEFAULT_FEED_PATH}`;
}

export function defaultProfile(nowIso: string): UserProfile {
  return {
    id: 'me',
    nickname: '',
    bio: '',
    avatarImageId: null,
    interests: [],
    updatedAt: nowIso,
  };
}

export function defaultPreferences(nowIso: string): AppPreferences {
  return {
    id: 'app',
    theme: readTheme(),
    themePreset: readThemePreset(),
    notifyDaily: true,
    displayDensity: 'comfy',
    networkEnabled: true,
    feedUrl: defaultFeedUrl(),
    holidayRegions: normalizeHolidayRegions(undefined),
    weatherLocation: null,
    updatedAt: nowIso,
  };
}

export interface NetworkStatus {
  loading: boolean;
  lastFetchedAt: string | null;
  lastResult: string;
  lastError: string;
  sourceName: string;
}

export interface LifeState {
  loaded: boolean;
  profile: UserProfile;
  moments: LifeMoment[];
  favorites: ContentCollection[];
  wishes: Wishlist[];
  lists: LifestyleList[];
  listItems: LifestyleListItem[];
  history: BrowseHistory[];
  challenges: ChallengeProgress[];
  preferences: AppPreferences;
  intents: DailyIntent[];
  dailyMoods: DailyMood[];
  dailySkips: DailySkip[];
  todos: Todo[];
  events: CalendarEvent[];
  dailyAnswers: DailyAnswer[];
  networkItems: LifestyleContent[];
  networkStatus: NetworkStatus;
  legacyReport: LegacyResetReport | null;
  legacyBackupAvailable: boolean;
  storageWarning: string;
}

export interface MomentDraft {
  text: string;
  files: File[];
  mood: MoodId | null;
  tags: string[];
  date: DateKey;
}

export interface MomentUpdate {
  text: string;
  mood: MoodId | null;
  tags: string[];
  date: DateKey;
  newFiles: File[];
  keepImageIds: string[];
}

export interface WishDraft {
  title: string;
  category: WishCategory;
  note: string;
  targetDate: DateKey | null;
  imageFile?: File | null;
  linkedFavoriteId?: string | null;
  customCategory?: string | null;
}

export interface WishUpdate extends WishDraft {
  removeImage?: boolean;
}

export interface TodoDraft {
  title: string;
  date?: DateKey;
  note?: string;
  priority?: TodoPriority;
}

export interface TodoUpdate {
  title: string;
  date: DateKey;
  note: string;
  priority: TodoPriority;
}

export interface EventDraft {
  title: string;
  date: DateKey;
  /** 可选结束日期（含当天）；缺省或等于 date 为单日。 */
  endDate?: DateKey | null;
  allDay: boolean;
  startTime: string | null;
  endTime: string | null;
  location?: string;
  note?: string;
}

/** 购物清单扩展字段；普通生活清单不传时保持原样。 */
export interface ListItemDetails {
  quantity?: number | null;
  unit?: string;
  price?: number | null;
  note?: string;
}

export interface BackupExportResult {
  ok: boolean;
  json?: string;
  bytes?: number;
  imageCount?: number;
  error?: string;
}

export interface BackupImportResult {
  ok: boolean;
  message: string;
}

/** 导入前预览（3.2 文件同步）：只校验不写库，供 UI 对比条数、人工确认后再真正导入。 */
export interface BackupPreview {
  ok: boolean;
  error?: string;
  exportedAt?: string;
  appVersion?: string;
  counts?: {
    moments: number;
    favorites: number;
    wishes: number;
    lists: number;
    todos: number;
    events: number;
    dailyAnswers: number;
    images: number;
  };
}

export interface NetworkRefreshResult {
  ok: boolean;
  count: number;
  message: string;
}

function cleanTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().slice(0, 12);
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      out.push(tag);
    }
  }
  return out.slice(0, 10);
}

function initialState(nowIso: string): LifeState {
  return {
    loaded: false,
    profile: defaultProfile(nowIso),
    moments: [],
    favorites: [],
    wishes: [],
    lists: [],
    listItems: [],
    history: [],
    challenges: [],
    preferences: defaultPreferences(nowIso),
    intents: [],
    dailyMoods: [],
    dailySkips: [],
    todos: [],
    events: [],
    dailyAnswers: [],
    networkItems: [],
    networkStatus: {
      loading: false,
      lastFetchedAt: null,
      lastResult: '尚未刷新',
      lastError: '',
      sourceName: '生活手帐 · 周末刊',
    },
    legacyReport: null,
    legacyBackupAvailable: false,
    storageWarning: '',
  };
}

interface ServiceOptions {
  fetchImpl?: typeof fetch;
  providerFactory?: (url: string) => ContentProvider;
  storageWarning?: string;
}

export class LifestyleService {
  readonly images: ImageManager;
  private db: LifestyleDB;
  private clock: () => Date;
  private fetchImpl?: typeof fetch;
  private providerFactory?: (url: string) => ContentProvider;
  private state: LifeState;
  private listeners = new Set<() => void>();
  private storageWarning: string;

  constructor(db: LifestyleDB, options: ServiceOptions = {}) {
    this.db = db;
    this.images = new ImageManager(db);
    this.clock = () => new Date();
    this.fetchImpl = options.fetchImpl;
    this.providerFactory = options.providerFactory;
    this.storageWarning = options.storageWarning ?? '';
    this.state = { ...initialState(new Date().toISOString()), storageWarning: this.storageWarning };
  }

  getState(): LifeState {
    return this.state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private nowIso(): string {
    return this.clock().toISOString();
  }

  private replaceState(patch: Partial<LifeState>): void {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  private async readUserData() {
    const [
      profileRows,
      moments,
      favorites,
      wishes,
      lists,
      listItems,
      history,
      challenges,
      preferencesRows,
      intents,
      dailyMoods,
      dailySkips,
      todos,
      events,
      dailyAnswers,
    ] = await Promise.all([
        this.db.getAll<UserProfile>('profile'),
        this.db.getAll<LifeMoment>('moments'),
        this.db.getAll<ContentCollection>('favorites'),
        this.db.getAll<Wishlist>('wishes'),
        this.db.getAll<LifestyleList>('lists'),
        this.db.getAll<LifestyleListItem>('listItems'),
        this.db.getAll<BrowseHistory>('history'),
        this.db.getAll<ChallengeProgress>('challengeState'),
        this.db.getAll<AppPreferences>('preferences'),
        this.db.getAll<DailyIntent>('intents'),
        this.db.getAll<DailyMood>('dailyMoods'),
        this.db.getAll<DailySkip>('dailySkips'),
        this.db.getAll<Todo>('todos'),
        this.db.getAll<CalendarEvent>('events'),
      this.db.getAll<DailyAnswer>('dailyAnswers'),
      ]);
    return {
      profileRows,
      moments,
      favorites,
      wishes,
      lists,
      listItems,
      history,
      challenges,
      preferencesRows,
      intents,
      dailyMoods,
      dailySkips,
      todos,
      events,
      dailyAnswers,
    };
  }

  async init(): Promise<void> {
    const now = this.nowIso();
    const data = await this.readUserData();
    let profile = data.profileRows[0];
    if (!profile) {
      profile = defaultProfile(now);
      await this.db.put('profile', profile);
    }
    let preferences = data.preferencesRows[0];
    if (!preferences) {
      preferences = defaultPreferences(now);
      await this.db.put('preferences', preferences);
    } else if (
      !Array.isArray(preferences.holidayRegions) ||
      preferences.holidayRegions.length === 0
    ) {
      // 旧用户没有 holidayRegions 字段：首次补默认值时按设备语言处理；已有字段不覆盖。
      preferences = {
        ...preferences,
        holidayRegions: normalizeHolidayRegions(undefined),
        updatedAt: now,
      };
      await this.db.put('preferences', preferences);
    } else {
      const cleanRegions = sanitizeHolidayRegions(preferences.holidayRegions);
      if (cleanRegions.length !== preferences.holidayRegions.length) {
        preferences = { ...preferences, holidayRegions: cleanRegions, updatedAt: now };
        await this.db.put('preferences', preferences);
      }
    }

    if (preferences.weatherLocation !== undefined) {
      const rawWeather = preferences.weatherLocation;
      const normalizedWeather = normalizeWeatherPlace(rawWeather);
      const sameWeather =
        rawWeather === null
          ? normalizedWeather === null
          : normalizedWeather !== null &&
            rawWeather.cityId === normalizedWeather.cityId &&
            rawWeather.name === normalizedWeather.name &&
            rawWeather.countryCode === normalizedWeather.countryCode &&
            rawWeather.latitude === normalizedWeather.latitude &&
            rawWeather.longitude === normalizedWeather.longitude &&
            rawWeather.timezone === normalizedWeather.timezone;
      if (!sameWeather) {
        preferences = { ...preferences, weatherLocation: normalizedWeather, updatedAt: now };
        await this.db.put('preferences', preferences);
      }
    }

    const cacheRaw = await this.db.getAll<unknown>('contentCache');
    const cacheRecords = normalizeCacheRecords(cacheRaw);
    const networkItems = activeCachedItems(cacheRecords);
    const lastFetchedAt =
      cacheRecords
        .map((r) => r.fetchedAt)
        .sort()
        .pop() ?? null;

    const metaRows = await this.db.getAll<{ key: string; value: unknown }>('meta');
    const metaMap = new Map(metaRows.map((row) => [row.key, row.value]));
    const legacyReport =
      (metaMap.get(LEGACY_RESET_META_KEY) as LegacyResetReport | undefined) ?? null;
    const legacyBackupAvailable = Boolean(metaMap.get('legacyBackup'));
    const lastError =
      typeof metaMap.get('networkLastError') === 'string'
        ? (metaMap.get('networkLastError') as string)
        : '';

    this.state = {
      ...this.state,
      loaded: true,
      profile,
      moments: [...data.moments].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      ),
      favorites: [...data.favorites].sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
      wishes: [...data.wishes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      lists: [...data.lists].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      listItems: [...data.listItems].sort((a, b) => a.order - b.order),
      history: [...data.history].sort((a, b) => b.viewedAt.localeCompare(a.viewedAt)),
      challenges: data.challenges,
      preferences,
      intents: [...data.intents].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      dailyMoods: data.dailyMoods,
      dailySkips: data.dailySkips,
      todos: [...data.todos].sort(compareTodos),
      events: [...data.events].sort(compareEvents),
      dailyAnswers: [...data.dailyAnswers].sort((a, b) => b.date.localeCompare(a.date)),
      networkItems,
      networkStatus: {
        loading: false,
        lastFetchedAt,
        lastResult: networkItems.length ? `已加载 ${networkItems.length} 条缓存内容` : '尚未刷新',
        lastError,
        sourceName: networkItems[0]?.source.name ?? '生活手帐 · 周末刊',
      },
      legacyReport,
      legacyBackupAvailable,
      storageWarning: this.storageWarning,
    };
    // 已有用户的 IndexedDB 主题偏好优先于 theme-boot 的新默认值：同步并回写 localStorage，避免下次启动闪回默认主题。
    this.syncThemeFromPreferences();
    this.emit();
  }

  private async reloadUserData(): Promise<void> {
    const data = await this.readUserData();
    const profile = data.profileRows[0] ?? defaultProfile(this.nowIso());
    const preferences = data.preferencesRows[0] ?? defaultPreferences(this.nowIso());
    this.replaceState({
      profile,
      moments: [...data.moments].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      ),
      favorites: [...data.favorites].sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
      wishes: [...data.wishes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      lists: [...data.lists].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      listItems: [...data.listItems].sort((a, b) => a.order - b.order),
      history: [...data.history].sort((a, b) => b.viewedAt.localeCompare(a.viewedAt)),
      challenges: data.challenges,
      preferences,
      intents: [...data.intents].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      dailyMoods: data.dailyMoods,
      dailySkips: data.dailySkips,
      todos: [...data.todos].sort(compareTodos),
      events: [...data.events].sort(compareEvents),
      dailyAnswers: [...data.dailyAnswers].sort((a, b) => b.date.localeCompare(a.date)),
    });
  }

  contentPool(): LifestyleContent[] {
    return mergeContentPool(BUILTIN_CONTENT, this.state.networkItems);
  }

  // —— 个人资料 ——
  async updateProfile(
    patch: Partial<Pick<UserProfile, 'nickname' | 'bio' | 'interests'>>,
  ): Promise<void> {
    const next: UserProfile = {
      ...this.state.profile,
      ...patch,
      nickname:
        patch.nickname !== undefined
          ? patch.nickname.trim().slice(0, 24)
          : this.state.profile.nickname,
      bio: patch.bio !== undefined ? patch.bio.trim().slice(0, 120) : this.state.profile.bio,
      updatedAt: this.nowIso(),
    };
    await this.db.put('profile', next);
    this.replaceState({ profile: next });
  }

  async setAvatar(file: File | null): Promise<void> {
    const oldId = this.state.profile.avatarImageId;
    let newId: string | null = null;
    if (file) newId = await this.images.saveFile(file);
    const next: UserProfile = {
      ...this.state.profile,
      avatarImageId: newId,
      updatedAt: this.nowIso(),
    };
    try {
      await this.db.put('profile', next);
    } catch (error) {
      if (newId) await this.images.delete(newId);
      throw error;
    }
    this.replaceState({ profile: next });
    if (oldId && oldId !== newId) await this.gcImages([oldId]);
  }

  // —— 生活片段 ——
  private async gcImages(candidateIds: string[]): Promise<void> {
    if (!candidateIds.length) return;
    const keep = new Set<string>();
    if (this.state.profile.avatarImageId) keep.add(this.state.profile.avatarImageId);
    for (const moment of this.state.moments) for (const id of moment.imageIds) keep.add(id);
    for (const wish of this.state.wishes) if (wish.imageId) keep.add(wish.imageId);
    for (const id of candidateIds) {
      if (!keep.has(id)) await this.images.delete(id);
    }
  }

  private validateImages(files: File[]): void {
    for (const file of files) {
      const error = validateImageFile(file);
      if (error) throw new Error(error);
    }
  }

  async addMoment(draft: MomentDraft): Promise<LifeMoment> {
    const text = draft.text.trim();
    if (!text && draft.files.length === 0) throw new Error('写一句话或添加一张图片再保存');
    if (draft.files.length > MAX_IMAGE_FILES)
      throw new Error(`生活片段最多添加 ${MAX_IMAGE_FILES} 张图片`);
    this.validateImages(draft.files);
    const date = isValidDateKey(draft.date) ? draft.date : todayKey();
    const imageIds: string[] = [];
    try {
      for (const file of draft.files) imageIds.push(await this.images.saveFile(file));
      const now = this.nowIso();
      const moment: LifeMoment = {
        id: newId('mo'),
        text,
        imageIds,
        mood: draft.mood,
        tags: cleanTags(draft.tags),
        date,
        createdAt: now,
        updatedAt: now,
      };
      await this.db.put('moments', moment);
      this.replaceState({
        moments: [moment, ...this.state.moments].sort(
          (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
        ),
      });
      return moment;
    } catch (error) {
      for (const id of imageIds) await this.images.delete(id);
      throw error;
    }
  }

  async updateMoment(id: string, update: MomentUpdate): Promise<void> {
    const current = this.state.moments.find((m) => m.id === id);
    if (!current) throw new Error('这条生活片段已经不存在了');
    const keep = update.keepImageIds.filter((imgId) => current.imageIds.includes(imgId));
    const text = update.text.trim();
    if (!text && keep.length === 0 && update.newFiles.length === 0) {
      throw new Error('写一句话或保留一张图片再保存');
    }
    if (keep.length + update.newFiles.length > MAX_IMAGE_FILES) {
      throw new Error(`生活片段最多添加 ${MAX_IMAGE_FILES} 张图片`);
    }
    this.validateImages(update.newFiles);
    const newIds: string[] = [];
    try {
      for (const file of update.newFiles) newIds.push(await this.images.saveFile(file));
      const next: LifeMoment = {
        ...current,
        text,
        imageIds: [...keep, ...newIds],
        mood: update.mood,
        tags: cleanTags(update.tags),
        date: isValidDateKey(update.date) ? update.date : current.date,
        updatedAt: this.nowIso(),
      };
      await this.db.put('moments', next);
      const removed = current.imageIds.filter((imgId) => !next.imageIds.includes(imgId));
      this.replaceState({
        moments: this.state.moments
          .map((m) => (m.id === id ? next : m))
          .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      });
      await this.gcImages(removed);
    } catch (error) {
      for (const imgId of newIds) await this.images.delete(imgId);
      throw error;
    }
  }

  async deleteMoment(id: string): Promise<void> {
    const current = this.state.moments.find((m) => m.id === id);
    if (!current) return;
    await this.db.delete('moments', id);
    this.replaceState({ moments: this.state.moments.filter((m) => m.id !== id) });
    await this.gcImages(current.imageIds);
  }

  // —— 今天想做的事 & 今日心情 ——
  async addIntent(text: string, date: DateKey = todayKey()): Promise<void> {
    const clean = text.trim();
    if (!clean) throw new Error('写下今天想做的一件小事');
    const intent: DailyIntent = {
      id: newId('in'),
      date: isValidDateKey(date) ? date : todayKey(),
      text: clean.slice(0, 80),
      done: false,
      createdAt: this.nowIso(),
    };
    await this.db.put('intents', intent);
    this.replaceState({ intents: [intent, ...this.state.intents] });
  }

  async toggleIntent(id: string): Promise<void> {
    const current = this.state.intents.find((i) => i.id === id);
    if (!current) return;
    const next = { ...current, done: !current.done };
    await this.db.put('intents', next);
    this.replaceState({ intents: this.state.intents.map((i) => (i.id === id ? next : i)) });
  }

  async deleteIntent(id: string): Promise<void> {
    await this.db.delete('intents', id);
    this.replaceState({ intents: this.state.intents.filter((i) => i.id !== id) });
  }

  async setDailyMood(date: DateKey, mood: MoodId | null): Promise<void> {
    if (!isValidDateKey(date)) return;
    if (mood === null) {
      await this.db.delete('dailyMoods', date);
      this.replaceState({ dailyMoods: this.state.dailyMoods.filter((m) => m.date !== date) });
      return;
    }
    const record: DailyMood = { date, mood, updatedAt: this.nowIso() };
    await this.db.put('dailyMoods', record);
    this.replaceState({
      dailyMoods: [...this.state.dailyMoods.filter((m) => m.date !== date), record],
    });
  }

  // —— 每日一问（3.2）：一天一条，id=日期键；空答案等于删除当天记录 ——
  async answerDailyQuestion(answer: string, date: DateKey = todayKey()): Promise<void> {
    if (!isValidDateKey(date)) throw new Error('日期格式不正确');
    const clean = answer.trim().slice(0, 300);
    if (!clean) {
      await this.db.delete('dailyAnswers', date);
      this.replaceState({ dailyAnswers: this.state.dailyAnswers.filter((a) => a.date !== date) });
      return;
    }
    const question = dailyQuestionForDate(date);
    const existing = this.state.dailyAnswers.find((a) => a.date === date);
    const now = this.nowIso();
    const record: DailyAnswer = {
      id: date,
      date,
      questionId: existing?.questionId ?? question.id,
      questionText: existing?.questionText ?? question.text,
      answer: clean,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.db.put('dailyAnswers', record);
    this.replaceState({
      dailyAnswers: [record, ...this.state.dailyAnswers.filter((a) => a.date !== date)].sort(
        (a, b) => b.date.localeCompare(a.date),
      ),
    });
  }

  // —— 收藏 ——
  isFavorited(sourceType: FavoriteSourceType, sourceId: string): boolean {
    return this.state.favorites.some((f) => f.id === `${sourceType}:${sourceId}`);
  }

  private async saveFavorite(record: ContentCollection): Promise<boolean> {
    const existing = this.state.favorites.find((f) => f.id === record.id);
    if (existing) {
      await this.db.delete('favorites', record.id);
      this.replaceState({ favorites: this.state.favorites.filter((f) => f.id !== record.id) });
      return false;
    }
    await this.db.put('favorites', record);
    this.replaceState({ favorites: [record, ...this.state.favorites] });
    return true;
  }

  async toggleContentFavorite(content: LifestyleContent): Promise<boolean> {
    const snapshot: FavoriteSnapshot = {
      title: content.title,
      summary: content.summary,
      body: content.body,
      category: content.category,
      cover: content.cover,
      tags: content.tags,
      sourceName: content.source.name,
      sourceUrl: content.source.url,
      updatedAt: content.source.updatedAt,
    };
    return this.saveFavorite({
      id: `content:${content.id}`,
      sourceType: 'content',
      sourceId: content.id,
      savedAt: this.nowIso(),
      snapshot,
    });
  }

  async toggleThemeFavorite(theme: WeeklyTheme): Promise<boolean> {
    return this.saveFavorite({
      id: `theme:${theme.id}`,
      sourceType: 'theme',
      sourceId: theme.id,
      savedAt: this.nowIso(),
      snapshot: {
        title: theme.title,
        summary: theme.description,
        body: theme.description,
        category: theme.category,
        cover: theme.cover,
        tags: theme.tags,
        sourceName: theme.source.name,
        sourceUrl: theme.source.url,
        updatedAt: theme.source.updatedAt,
      },
    });
  }

  async toggleAdviceFavorite(advice: LifeAdvice): Promise<boolean> {
    return this.saveFavorite({
      id: `advice:${advice.id}`,
      sourceType: 'advice',
      sourceId: advice.id,
      savedAt: this.nowIso(),
      snapshot: {
        title: advice.title,
        summary: advice.text,
        body: advice.text,
        category: advice.category,
        tags: ['每日建议'],
        sourceName: '生活手帐编辑部',
      },
    });
  }

  async removeFavorite(id: string): Promise<void> {
    await this.db.delete('favorites', id);
    this.replaceState({ favorites: this.state.favorites.filter((f) => f.id !== id) });
  }

  // —— 浏览记录 ——
  async markViewed(contentId: string): Promise<void> {
    const viewedAt = this.nowIso();
    const record: BrowseHistory = { contentId, viewedAt };
    await this.db.put('history', record);
    const merged = [record, ...this.state.history.filter((h) => h.contentId !== contentId)];
    const keep = merged.slice(0, 80);
    const trimmed = merged.slice(80);
    for (const old of trimmed) await this.db.delete('history', old.contentId);
    this.replaceState({ history: keep });
  }

  async clearHistory(): Promise<void> {
    await this.db.clear('history');
    this.replaceState({ history: [] });
  }

  // —— 心愿清单 ——
  async addWish(draft: WishDraft): Promise<Wishlist> {
    const title = draft.title.trim();
    if (!title) throw new Error('给心愿写一个名字');
    if (draft.targetDate && !isValidDateKey(draft.targetDate))
      throw new Error('目标日期格式不正确');
    let imageId: string | null = null;
    if (draft.imageFile) {
      const error = validateImageFile(draft.imageFile);
      if (error) throw new Error(error);
      imageId = await this.images.saveFile(draft.imageFile);
    }
    const now = this.nowIso();
    const wish: Wishlist = {
      id: newId('wi'),
      title: title.slice(0, 60),
      category: draft.category,
      imageId,
      note: draft.note.trim().slice(0, 300),
      targetDate: draft.targetDate || null,
      done: false,
      completedAt: null,
      linkedFavoriteId: draft.linkedFavoriteId ?? null,
      customCategory:
        draft.category === 'other'
          ? (draft.customCategory ?? '').trim().slice(0, 20) || null
          : null,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await this.db.put('wishes', wish);
    } catch (error) {
      if (imageId) await this.images.delete(imageId);
      throw error;
    }
    this.replaceState({ wishes: [wish, ...this.state.wishes] });
    return wish;
  }

  async updateWish(id: string, patch: WishUpdate): Promise<void> {
    const current = this.state.wishes.find((w) => w.id === id);
    if (!current) throw new Error('这个心愿已经不存在了');
    const title = patch.title.trim();
    if (!title) throw new Error('给心愿写一个名字');
    let imageId = patch.removeImage ? null : current.imageId;
    let newImageId: string | null = null;
    if (patch.imageFile) {
      const error = validateImageFile(patch.imageFile);
      if (error) throw new Error(error);
      newImageId = await this.images.saveFile(patch.imageFile);
      imageId = newImageId;
    }
    const next: Wishlist = {
      ...current,
      title: title.slice(0, 60),
      category: patch.category,
      imageId,
      note: patch.note.trim().slice(0, 300),
      targetDate: patch.targetDate || null,
      customCategory:
        patch.category === 'other'
          ? (patch.customCategory ?? '').trim().slice(0, 20) || null
          : null,
      updatedAt: this.nowIso(),
    };
    try {
      await this.db.put('wishes', next);
    } catch (error) {
      if (newImageId) await this.images.delete(newImageId);
      throw error;
    }
    const removedOld = current.imageId && current.imageId !== imageId ? [current.imageId] : [];
    this.replaceState({ wishes: this.state.wishes.map((w) => (w.id === id ? next : w)) });
    await this.gcImages(removedOld);
  }

  async toggleWish(id: string): Promise<void> {
    const current = this.state.wishes.find((w) => w.id === id);
    if (!current) return;
    const now = this.nowIso();
    const next: Wishlist = current.done
      ? { ...current, done: false, completedAt: null, updatedAt: now }
      : { ...current, done: true, completedAt: now, updatedAt: now };
    await this.db.put('wishes', next);
    this.replaceState({ wishes: this.state.wishes.map((w) => (w.id === id ? next : w)) });
  }

  async deleteWish(id: string): Promise<void> {
    const current = this.state.wishes.find((w) => w.id === id);
    if (!current) return;
    await this.db.delete('wishes', id);
    this.replaceState({ wishes: this.state.wishes.filter((w) => w.id !== id) });
    if (current.imageId) await this.gcImages([current.imageId]);
  }

  // —— 待办（3.0.6 首页工作台） ——
  private nextTodoOrder(date: DateKey): number {
    const sameDay = this.state.todos.filter((t) => t.date === date);
    return sameDay.length ? Math.max(...sameDay.map((t) => t.order)) + 1 : 0;
  }

  async addTodo(draft: TodoDraft): Promise<Todo> {
    const title = draft.title.trim();
    if (!title) throw new Error('写下待办标题');
    const date = draft.date && isValidDateKey(draft.date) ? draft.date : todayKey();
    const now = this.nowIso();
    const todo: Todo = {
      id: newId('td'),
      title: title.slice(0, 80),
      date,
      note: (draft.note ?? '').trim().slice(0, 300),
      priority: draft.priority ?? 'normal',
      done: false,
      completedAt: null,
      order: this.nextTodoOrder(date),
      createdAt: now,
      updatedAt: now,
    };
    await this.db.put('todos', todo);
    this.replaceState({ todos: [...this.state.todos, todo].sort(compareTodos) });
    return todo;
  }

  async updateTodo(id: string, patch: TodoUpdate): Promise<void> {
    const current = this.state.todos.find((t) => t.id === id);
    if (!current) throw new Error('这个待办已经不存在了');
    const title = patch.title.trim();
    if (!title) throw new Error('写下待办标题');
    if (!isValidDateKey(patch.date)) throw new Error('待办日期格式不正确');
    const dateChanged = patch.date !== current.date;
    const next: Todo = {
      ...current,
      title: title.slice(0, 80),
      date: patch.date,
      note: (patch.note ?? '').trim().slice(0, 300),
      priority: patch.priority,
      order: dateChanged ? this.nextTodoOrder(patch.date) : current.order,
      updatedAt: this.nowIso(),
    };
    await this.db.put('todos', next);
    this.replaceState({
      todos: this.state.todos.map((t) => (t.id === id ? next : t)).sort(compareTodos),
    });
  }

  async toggleTodo(id: string): Promise<void> {
    const current = this.state.todos.find((t) => t.id === id);
    if (!current) return;
    const now = this.nowIso();
    const next: Todo = current.done
      ? { ...current, done: false, completedAt: null, updatedAt: now }
      : { ...current, done: true, completedAt: now, updatedAt: now };
    await this.db.put('todos', next);
    this.replaceState({
      todos: this.state.todos.map((t) => (t.id === id ? next : t)).sort(compareTodos),
    });
  }

  async deleteTodo(id: string): Promise<void> {
    const current = this.state.todos.find((t) => t.id === id);
    if (!current) return;
    await this.db.delete('todos', id);
    const remaining = this.state.todos.filter((t) => t.date === current.date && t.id !== id);
    const sorted = [...remaining].sort(compareTodos);
    const updated: Todo[] = [];
    for (let i = 0; i < sorted.length; i += 1) {
      if (sorted[i].order !== i) updated.push({ ...sorted[i], order: i });
    }
    for (const item of updated) await this.db.put('todos', item);
    this.replaceState({
      todos: [
        ...this.state.todos.filter((t) => t.date !== current.date),
        ...sorted.map((t, i) => ({ ...t, order: i })),
      ].sort(compareTodos),
    });
  }

  /** 在同一天、同一完成状态的分组里上移/下移一项。 */
  async moveTodo(id: string, direction: -1 | 1): Promise<void> {
    const current = this.state.todos.find((t) => t.id === id);
    if (!current) return;
    const group = this.state.todos
      .filter((t) => t.date === current.date && t.done === current.done)
      .sort(compareTodos);
    const index = group.findIndex((t) => t.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= group.length) return;
    const a = group[index];
    const b = group[target];
    const now = this.nowIso();
    const nextA: Todo = { ...a, order: b.order === a.order ? target : b.order, updatedAt: now };
    const nextB: Todo = { ...b, order: b.order === a.order ? index : a.order, updatedAt: now };
    await this.db.put('todos', nextA);
    await this.db.put('todos', nextB);
    this.replaceState({
      todos: this.state.todos
        .map((t) => (t.id === nextA.id ? nextA : t.id === nextB.id ? nextB : t))
        .sort(compareTodos),
    });
  }

  // —— 日程（与待办独立的数据类型；一条记录支持 date..endDate 跨天） ——
  private normalizeEventDraft(draft: EventDraft) {
    const title = draft.title.trim();
    if (!title) throw new Error('写下日程标题');
    if (!isValidDateKey(draft.date)) throw new Error('日程必须有明确日期');
    const rawEndDate = draft.endDate ?? null;
    if (rawEndDate !== null && rawEndDate !== '' && !isValidDateKey(rawEndDate)) {
      throw new Error('结束日期格式不正确');
    }
    const endDate = rawEndDate && rawEndDate !== '' ? rawEndDate : draft.date;
    if (endDate < draft.date) throw new Error('结束日期不能早于开始日期');

    let startTime: string | null = null;
    let endTime: string | null = null;
    if (!draft.allDay) {
      if (!isValidTime(draft.startTime)) throw new Error('非全天日程请填写开始时间');
      const rawEndTime = draft.endTime ?? null;
      if (rawEndTime !== null && rawEndTime !== '' && !isValidTime(rawEndTime)) {
        throw new Error('结束时间格式不正确');
      }
      const end = rawEndTime && rawEndTime !== '' ? rawEndTime : null;
      if (endDate > draft.date && !end) {
        throw new Error('跨天日程请填写结束时间');
      }
      if (end && compareEventDateTime(endDate, end, draft.date, draft.startTime) <= 0) {
        throw new Error('结束时间要晚于开始时间');
      }
      startTime = draft.startTime;
      endTime = end;
    }
    return {
      title: title.slice(0, 100),
      date: draft.date,
      ...(endDate > draft.date ? { endDate } : {}),
      allDay: Boolean(draft.allDay),
      startTime,
      endTime,
      location: (draft.location ?? '').trim().slice(0, 80),
      note: (draft.note ?? '').trim().slice(0, 500),
    };
  }

  async addEvent(draft: EventDraft): Promise<CalendarEvent> {
    const clean = this.normalizeEventDraft(draft);
    const now = this.nowIso();
    const event: CalendarEvent = {
      id: newId('ev'),
      ...clean,
      createdAt: now,
      updatedAt: now,
    };
    await this.db.put('events', event);
    this.replaceState({ events: [...this.state.events, event].sort(compareEvents) });
    return event;
  }

  async updateEvent(id: string, draft: EventDraft): Promise<void> {
    const current = this.state.events.find((e) => e.id === id);
    if (!current) throw new Error('这个日程已经不存在了');
    const clean = this.normalizeEventDraft(draft);
    // 显式重建记录：改回单日时不能从 current 残留旧的 endDate。
    const next: CalendarEvent = {
      id: current.id,
      ...clean,
      createdAt: current.createdAt,
      updatedAt: this.nowIso(),
    };
    await this.db.put('events', next);
    this.replaceState({
      events: this.state.events.map((e) => (e.id === id ? next : e)).sort(compareEvents),
    });
  }

  /** 只删除日程本身，不会触碰任何待办。 */
  async deleteEvent(id: string): Promise<void> {
    const current = this.state.events.find((e) => e.id === id);
    if (!current) return;
    await this.db.delete('events', id);
    this.replaceState({ events: this.state.events.filter((e) => e.id !== id) });
  }

  // —— 生活清单 ——
  private nextOrder(listId: string): number {
    const items = this.state.listItems.filter((i) => i.listId === listId);
    return items.length ? Math.max(...items.map((i) => i.order)) + 1 : 0;
  }

  async addList(
    name: string,
    category: ListCategory,
    initialItems: string[] = [],
  ): Promise<LifestyleList> {
    const clean = name.trim();
    if (!clean) throw new Error('给清单起个名字');
    const now = this.nowIso();
    const list: LifestyleList = {
      id: newId('li'),
      name: clean.slice(0, 50),
      category,
      createdAt: now,
      updatedAt: now,
    };
    await this.db.put('lists', list);
    const createdItems: LifestyleListItem[] = [];
    for (let i = 0; i < initialItems.length; i += 1) {
      const text = initialItems[i].trim();
      if (!text) continue;
      const entry: LifestyleListItem = {
        id: newId('it'),
        listId: list.id,
        text: text.slice(0, 120),
        done: false,
        order: i,
        createdAt: now,
        updatedAt: now,
      };
      await this.db.put('listItems', entry);
      createdItems.push(entry);
    }
    this.replaceState({
      lists: [list, ...this.state.lists],
      listItems: [...this.state.listItems, ...createdItems],
    });
    return list;
  }

  async updateList(id: string, patch: { name: string; category: ListCategory }): Promise<void> {
    const current = this.state.lists.find((l) => l.id === id);
    if (!current) throw new Error('这个清单已经不存在了');
    const name = patch.name.trim();
    if (!name) throw new Error('给清单起个名字');
    const next: LifestyleList = {
      ...current,
      name: name.slice(0, 50),
      category: patch.category,
      updatedAt: this.nowIso(),
    };
    await this.db.put('lists', next);
    this.replaceState({ lists: this.state.lists.map((l) => (l.id === id ? next : l)) });
  }

  async deleteList(id: string): Promise<void> {
    const items = this.state.listItems.filter((i) => i.listId === id);
    await this.db.delete('lists', id);
    for (const item of items) await this.db.delete('listItems', item.id);
    this.replaceState({
      lists: this.state.lists.filter((l) => l.id !== id),
      listItems: this.state.listItems.filter((i) => i.listId !== id),
    });
  }

  private async touchList(listId: string): Promise<void> {
    const list = this.state.lists.find((l) => l.id === listId);
    if (!list) return;
    const next = { ...list, updatedAt: this.nowIso() };
    await this.db.put('lists', next);
    this.replaceState({ lists: this.state.lists.map((l) => (l.id === listId ? next : l)) });
  }

  private cleanDetails(
    details: ListItemDetails,
  ): Pick<LifestyleListItem, 'quantity' | 'unit' | 'price' | 'note'> {
    const out: Pick<LifestyleListItem, 'quantity' | 'unit' | 'price' | 'note'> = {};
    if (details.quantity !== undefined && details.quantity !== null) {
      if (!Number.isFinite(details.quantity) || details.quantity <= 0)
        throw new Error('数量要大于 0');
      out.quantity = Math.round(details.quantity * 100) / 100;
    }
    if (details.price !== undefined && details.price !== null) {
      if (!Number.isFinite(details.price) || details.price < 0) throw new Error('价格不能小于 0');
      out.price = Math.round(details.price * 100) / 100;
    } else if (details.price === null) {
      out.price = null;
    }
    if (details.unit !== undefined) out.unit = details.unit.trim().slice(0, 10);
    if (details.note !== undefined) out.note = details.note.trim().slice(0, 120);
    return out;
  }

  async addListItem(listId: string, text: string, details?: ListItemDetails): Promise<void> {
    const clean = text.trim();
    if (!clean) throw new Error('写下要加入清单的事项');
    if (!this.state.lists.some((l) => l.id === listId)) throw new Error('这个清单已经不存在了');
    const now = this.nowIso();
    const item: LifestyleListItem = {
      id: newId('it'),
      listId,
      text: clean.slice(0, 120),
      done: false,
      order: this.nextOrder(listId),
      ...(details ? this.cleanDetails(details) : {}),
      createdAt: now,
      updatedAt: now,
    };
    await this.db.put('listItems', item);
    this.replaceState({ listItems: [...this.state.listItems, item] });
    await this.touchList(listId);
  }

  async updateListItemDetails(id: string, details: ListItemDetails): Promise<void> {
    const current = this.state.listItems.find((i) => i.id === id);
    if (!current) throw new Error('这个事项已经不存在了');
    const next: LifestyleListItem = {
      ...current,
      ...this.cleanDetails(details),
      updatedAt: this.nowIso(),
    };
    await this.db.put('listItems', next);
    this.replaceState({ listItems: this.state.listItems.map((i) => (i.id === id ? next : i)) });
    await this.touchList(current.listId);
  }

  async updateListItem(id: string, text: string, details?: ListItemDetails): Promise<void> {
    const current = this.state.listItems.find((i) => i.id === id);
    if (!current) return;
    const clean = text.trim();
    if (!clean) throw new Error('清单事项不能为空');
    const next: LifestyleListItem = {
      ...current,
      text: clean.slice(0, 120),
      ...(details ? this.cleanDetails(details) : {}),
      updatedAt: this.nowIso(),
    };
    await this.db.put('listItems', next);
    this.replaceState({ listItems: this.state.listItems.map((i) => (i.id === id ? next : i)) });
    await this.touchList(current.listId);
  }

  async toggleListItem(id: string): Promise<void> {
    const current = this.state.listItems.find((i) => i.id === id);
    if (!current) return;
    const next = { ...current, done: !current.done, updatedAt: this.nowIso() };
    await this.db.put('listItems', next);
    this.replaceState({ listItems: this.state.listItems.map((i) => (i.id === id ? next : i)) });
    await this.touchList(current.listId);
  }

  async deleteListItem(id: string): Promise<void> {
    const current = this.state.listItems.find((i) => i.id === id);
    if (!current) return;
    await this.db.delete('listItems', id);
    const remaining = this.state.listItems.filter(
      (i) => i.listId === current.listId && i.id !== id,
    );
    const sorted = [...remaining].sort((a, b) => a.order - b.order);
    const updated: LifestyleListItem[] = sorted.map((item, index) => ({ ...item, order: index }));
    for (const item of updated) {
      if (item.order !== this.state.listItems.find((i) => i.id === item.id)?.order) {
        await this.db.put('listItems', item);
      }
    }
    this.replaceState({
      listItems: [...this.state.listItems.filter((i) => i.listId !== current.listId), ...updated],
    });
    await this.touchList(current.listId);
  }

  async moveListItem(listId: string, id: string, direction: -1 | 1): Promise<void> {
    const items = this.state.listItems
      .filter((i) => i.listId === listId)
      .sort((a, b) => a.order - b.order);
    const index = items.findIndex((i) => i.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= items.length) return;
    const swapped = [...items];
    [swapped[index], swapped[target]] = [swapped[target], swapped[index]];
    const updated = swapped.map((item, order) => ({ ...item, order, updatedAt: this.nowIso() }));
    for (const item of updated) await this.db.put('listItems', item);
    const others = this.state.listItems.filter((i) => i.listId !== listId);
    this.replaceState({ listItems: [...others, ...updated] });
    await this.touchList(listId);
  }

  // —— 生活挑战（自愿参加，不设连续打卡） ——
  getChallengeState(challengeId: string): ChallengeProgress | undefined {
    return this.state.challenges.find((c) => c.challengeId === challengeId);
  }

  async toggleJoinChallenge(challengeId: string): Promise<void> {
    const current = this.getChallengeState(challengeId);
    const now = this.nowIso();
    const next: ChallengeProgress = current
      ? { ...current, joined: !current.joined, joinedAt: current.joined ? null : now }
      : { challengeId, joined: true, joinedAt: now, completions: [] };
    await this.db.put('challengeState', next);
    this.replaceState({
      challenges: [...this.state.challenges.filter((c) => c.challengeId !== challengeId), next],
    });
  }

  async toggleChallengeDone(challengeId: string, date: DateKey = todayKey()): Promise<void> {
    if (!isValidDateKey(date)) return;
    const current = this.getChallengeState(challengeId) ?? {
      challengeId,
      joined: true,
      joinedAt: this.nowIso(),
      completions: [],
    };
    const exists = current.completions.includes(date);
    const next: ChallengeProgress = {
      ...current,
      joined: true,
      joinedAt: current.joinedAt ?? this.nowIso(),
      completions: exists
        ? current.completions.filter((d) => d !== date)
        : [...current.completions, date].sort(),
    };
    await this.db.put('challengeState', next);
    this.replaceState({
      challenges: [...this.state.challenges.filter((c) => c.challengeId !== challengeId), next],
    });
  }

  // —— 设置 ——
  async updatePreferences(patch: Partial<Omit<AppPreferences, 'id' | 'updatedAt'>>): Promise<void> {
    if (patch.holidayRegions !== undefined) {
      const regions = sanitizeHolidayRegions(patch.holidayRegions);
      if (regions.length === 0) throw new Error('至少保留一个节日日历地区');
      patch = { ...patch, holidayRegions: regions };
    }
    if (patch.weatherLocation !== undefined) {
      if (patch.weatherLocation === null) {
        patch = { ...patch, weatherLocation: null };
      } else {
        const normalized = normalizeWeatherPlace(patch.weatherLocation);
        if (!normalized) throw new Error('天气城市设置不正确');
        patch = { ...patch, weatherLocation: normalized };
      }
    }
    const next: AppPreferences = { ...this.state.preferences, ...patch, updatedAt: this.nowIso() };
    await this.db.put('preferences', next);
    if (typeof document !== 'undefined') {
      if (patch.themePreset) setThemePreset(next.themePreset);
      if (patch.theme) setThemeMode(next.theme);
    }
    this.replaceState({ preferences: next });
  }

  // —— 天气缓存（meta，不进入用户备份） ——
  async readWeatherCache(): Promise<WeatherSnapshot | null> {
    try {
      const row = await this.db.get<{ key: string; value: unknown }>(
        'meta',
        WEATHER_CACHE_META_KEY,
      );
      return parseWeatherSnapshot(row?.value);
    } catch {
      return null;
    }
  }

  async saveWeatherCache(snapshot: WeatherSnapshot): Promise<void> {
    if (!parseWeatherSnapshot(snapshot)) throw new Error('天气缓存数据无效');
    await this.db.put('meta', { key: WEATHER_CACHE_META_KEY, value: snapshot });
  }

  async clearWeatherCache(): Promise<void> {
    await this.db.delete('meta', WEATHER_CACHE_META_KEY);
  }

  // —— 网络内容 ——
  async refreshNetwork(): Promise<NetworkRefreshResult> {
    if (!this.state.preferences.networkEnabled) {
      return { ok: false, count: 0, message: '已关闭联网更新，继续使用内置内容。' };
    }
    this.replaceState({ networkStatus: { ...this.state.networkStatus, loading: true } });
    const url = this.state.preferences.feedUrl || defaultFeedUrl();
    const provider = this.providerFactory
      ? this.providerFactory(url)
      : new JsonFeedProvider(url, this.fetchImpl);
    try {
      const items = await fetchWithTimeoutRetry(provider, { timeoutMs: 6000, retries: 1 });
      const nowMs = this.clock().getTime();
      const records = buildCacheRecords(items, nowMs);
      const existing = await this.db.getAll<ContentCacheRecord>('contentCache');
      const newIds = new Set(records.map((r) => r.id));
      for (const old of existing) {
        if (!newIds.has(old.id)) await this.db.delete('contentCache', old.id);
      }
      for (const rec of records) await this.db.put('contentCache', rec);
      const active = activeCachedItems(records, nowMs);
      const fetchedAt = new Date(nowMs).toISOString();
      await this.db.put('meta', { key: 'networkLastError', value: '' });
      const message = active.length
        ? `已更新 ${active.length} 条网络灵感`
        : '内容源暂时没有可用条目，继续使用内置内容';
      this.replaceState({
        networkItems: active,
        networkStatus: {
          loading: false,
          lastFetchedAt: fetchedAt,
          lastResult: message,
          lastError: '',
          sourceName: active[0]?.source.name ?? provider.name,
        },
      });
      return { ok: true, count: active.length, message };
    } catch (error) {
      const message = error instanceof Error ? error.message : '网络内容加载失败';
      const friendly = /abort|timeout|超时/i.test(message)
        ? '网络内容请求超时，已保留本地内容'
        : `暂时连不上内容源，继续使用本地内容（${message}）`;
      await this.db.put('meta', { key: 'networkLastError', value: friendly });
      const stillActive = activeCachedItems(
        await this.db.getAll<ContentCacheRecord>('contentCache'),
        this.clock().getTime(),
      );
      this.replaceState({
        networkItems: stillActive,
        networkStatus: {
          ...this.state.networkStatus,
          loading: false,
          lastError: friendly,
          lastResult: stillActive.length
            ? `使用 ${stillActive.length} 条缓存内容`
            : '继续使用内置精选内容',
        },
      });
      return { ok: false, count: stillActive.length, message: friendly };
    }
  }

  // —— 每日跳过 ——
  async addDailySkip(date: DateKey, kind: DailySkip['kind'], id: string): Promise<void> {
    const key = `${date}:${kind}`;
    const existing = this.state.dailySkips.find((s) => s.id === key);
    const skippedIds = existing ? [...new Set([...existing.skippedIds, id])] : [id];
    const record: DailySkip = { id: key, date, kind, skippedIds };
    await this.db.put('dailySkips', record);
    this.replaceState({
      dailySkips: [...this.state.dailySkips.filter((s) => s.id !== key), record],
    });
  }

  getSkipIds(date: DateKey, kind: DailySkip['kind']): string[] {
    return this.state.dailySkips.find((s) => s.date === date && s.kind === kind)?.skippedIds ?? [];
  }

  // —— 备份与恢复 ——
  private referencedImageIds(): string[] {
    const ids = new Set<string>();
    if (this.state.profile.avatarImageId) ids.add(this.state.profile.avatarImageId);
    for (const m of this.state.moments) for (const id of m.imageIds) ids.add(id);
    for (const w of this.state.wishes) if (w.imageId) ids.add(w.imageId);
    return [...ids];
  }

  async exportBackup(): Promise<BackupExportResult> {
    try {
      const images: BackupData['images'] = [];
      for (const id of this.referencedImageIds()) {
        const record = await this.images.getRecord(id);
        if (!record) throw new Error(`图片 ${id} 缺失，无法生成完整备份`);
        images.push({
          id: record.id,
          mime: record.mime,
          dataBase64: await blobToBase64(record.blob),
        });
      }
      const data: BackupData = {
        profile: this.state.profile,
        moments: this.state.moments,
        favorites: this.state.favorites,
        wishes: this.state.wishes,
        lists: this.state.lists,
        listItems: this.state.listItems,
        history: this.state.history,
        challengeState: this.state.challenges,
        preferences: this.state.preferences,
        intents: this.state.intents,
        dailyMoods: this.state.dailyMoods,
        dailySkips: this.state.dailySkips,
        todos: this.state.todos,
        events: this.state.events,
        dailyAnswers: this.state.dailyAnswers,
        images,
      };
      const file: BackupFile = {
        kind: BACKUP_KIND,
        schemaVersion: BACKUP_SCHEMA_VERSION,
        appVersion: APP_VERSION,
        exportedAt: this.nowIso(),
        data,
      };
      const json = JSON.stringify(file);
      const bytes = backupByteLength(json);
      if (bytes > MAX_BACKUP_BYTES) {
        return {
          ok: false,
          error: `备份约 ${(bytes / 1024 / 1024).toFixed(1)} MB，超过 64 MB 上限；请先删除部分大图或片段再导出。`,
        };
      }
      return { ok: true, json, bytes, imageCount: images.length };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : '导出失败' };
    }
  }

  private async captureRawSnapshot(): Promise<Partial<Record<StoreName, unknown[]>>> {
    const snapshot: Partial<Record<StoreName, unknown[]>> = {};
    for (const store of USER_STORES) {
      snapshot[store] = await this.db.getAll<unknown>(store);
    }
    return snapshot;
  }

  private async restoreRawSnapshot(snapshot: Partial<Record<StoreName, unknown[]>>): Promise<void> {
    for (const store of USER_STORES) {
      await this.db.clear(store);
      for (const row of snapshot[store] ?? []) await this.db.put(store, row);
    }
  }

  private async applyBackupToDb(backup: BackupFile): Promise<void> {
    const d = backup.data;
    for (const store of USER_STORES) await this.db.clear(store);
    await this.db.put('profile', d.profile);
    for (const row of d.moments) await this.db.put('moments', row);
    for (const row of d.favorites) await this.db.put('favorites', row);
    for (const row of d.wishes) await this.db.put('wishes', row);
    for (const row of d.lists) await this.db.put('lists', row);
    for (const row of d.listItems) await this.db.put('listItems', row);
    for (const row of d.history) await this.db.put('history', row);
    for (const row of d.challengeState) await this.db.put('challengeState', row);
    await this.db.put('preferences', d.preferences);
    for (const row of d.intents) await this.db.put('intents', row);
    for (const row of d.dailyMoods) await this.db.put('dailyMoods', row);
    for (const row of d.dailySkips) await this.db.put('dailySkips', row);
    for (const row of d.todos ?? []) await this.db.put('todos', row);
    for (const row of d.events ?? []) await this.db.put('events', row);
    for (const row of d.dailyAnswers ?? []) await this.db.put('dailyAnswers', row);
    for (const img of d.images) {
      const record: StoredImage = {
        id: img.id,
        blob: base64ToBlob(img.dataBase64, img.mime),
        mime: img.mime,
      };
      await this.db.put('images', record);
    }
  }

  /** 只校验并汇总备份内容，不写库；UI 确认后才调用 importBackup（沿用其校验与失败回滚）。 */
  previewBackup(json: string): BackupPreview {
    if (backupByteLength(json) > MAX_BACKUP_BYTES) {
      return { ok: false, error: '备份文件超过 64 MB，无法导入。' };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      return { ok: false, error: '备份文件不是有效 JSON。' };
    }
    const validation = validateBackupFile(parsed);
    if (!validation.ok) return { ok: false, error: validation.error };
    const backup = validation.backup;
    return {
      ok: true,
      exportedAt: backup.exportedAt,
      appVersion: backup.appVersion,
      counts: {
        moments: backup.data.moments.length,
        favorites: backup.data.favorites.length,
        wishes: backup.data.wishes.length,
        lists: backup.data.lists.length,
        todos: backup.data.todos?.length ?? 0,
        events: backup.data.events?.length ?? 0,
        dailyAnswers: backup.data.dailyAnswers?.length ?? 0,
        images: backup.data.images.length,
      },
    };
  }

  async importBackup(json: string): Promise<BackupImportResult> {
    try {
      if (backupByteLength(json) > MAX_BACKUP_BYTES) {
        return { ok: false, message: '备份文件超过 64 MB，无法导入。' };
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(json);
      } catch {
        return { ok: false, message: '备份文件不是有效 JSON。' };
      }
      const validation = validateBackupFile(parsed);
      if (!validation.ok) return { ok: false, message: validation.error };
      const backup = validation.backup;
      const protection = await this.captureRawSnapshot();
      try {
        await this.applyBackupToDb(backup);
        this.images.releaseAll();
        await this.reloadUserData();
        if (typeof document !== 'undefined') {
          setThemePreset(backup.data.preferences.themePreset);
          setThemeMode(backup.data.preferences.theme);
        }
        return {
          ok: true,
          message: `已恢复：${backup.data.moments.length} 条生活片段、${backup.data.favorites.length} 条收藏、${backup.data.wishes.length} 个心愿、${backup.data.lists.length} 个清单、${backup.data.todos?.length ?? 0} 条待办、${backup.data.events?.length ?? 0} 条日程、${backup.data.dailyAnswers?.length ?? 0} 条每日一问、${backup.data.images.length} 张图片。`,
        };
      } catch (error) {
        try {
          await this.restoreRawSnapshot(protection);
          this.images.releaseAll();
          await this.reloadUserData();
        } catch {
          return {
            ok: false,
            message: '导入失败，且自动回滚未完成；请保留当前页面并导出备份后重试。',
          };
        }
        return {
          ok: false,
          message: `导入失败，已回滚到导入前的数据：${error instanceof Error ? error.message : String(error)}`,
        };
      }
    } catch (error) {
      return {
        ok: false,
        message: `导入失败：${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  async getLegacyBackup(): Promise<StoredLegacyBackup | null> {
    return loadStoredLegacyBackup(this.db);
  }

  /** 主题初始化后，如果设置存在过则同步一次（主要在导入后调用）。 */
  syncThemeFromPreferences(): void {
    if (typeof document === 'undefined') return;
    setThemePreset(this.state.preferences.themePreset);
    setThemeMode(this.state.preferences.theme);
  }
}
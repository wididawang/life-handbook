// Life Handbook 3.0 数据模型：生活方式内容 + 私人生活空间。
// 日期统一用本地日历键 YYYY-MM-DD；时间戳统一用 UTC ISO 字符串。

export type DateKey = string;
export type Instant = string;

export type CategoryId = 'style' | 'food' | 'city' | 'home' | 'growth' | 'emotion';

export type MoodId = 'happy' | 'calm' | 'full' | 'tired' | 'low' | 'anxious';

export type WishCategory =
  | 'place'
  | 'food'
  | 'shopping'
  | 'movie'
  | 'book'
  | 'hobby'
  | 'experience'
  | 'other';

export type ListCategory =
  | 'weekend'
  | 'travel'
  | 'shopping'
  | 'moving'
  | 'room'
  | 'birthday'
  | 'custom';

export type ThemeMode = 'auto' | 'light' | 'dark';
export type ThemePreset = 'aurora' | 'nebula' | 'daylight';

export interface UserProfile {
  id: 'me';
  nickname: string;
  bio: string;
  avatarImageId: string | null;
  /** 感兴趣的生活分类，用于首页和灵感推荐。 */
  interests: CategoryId[];
  updatedAt: Instant;
}

export interface ContentSource {
  kind: 'builtin' | 'network';
  name: string;
  url?: string;
  publishedAt?: Instant;
  updatedAt: Instant;
  fetchedAt?: Instant;
}

export interface LifestyleContent {
  id: string;
  category: CategoryId;
  title: string;
  summary: string;
  body: string;
  cover: string;
  tags: string[];
  source: ContentSource;
  status: 'published' | 'hidden';
  dailySuitable: boolean;
  recommendedDate?: DateKey;
}

export interface FavoriteSnapshot {
  title: string;
  summary: string;
  body: string;
  category?: CategoryId;
  cover?: string;
  tags: string[];
  sourceName: string;
  sourceUrl?: string;
  updatedAt?: Instant;
}

export type FavoriteSourceType = 'content' | 'theme' | 'advice';

export interface ContentCollection {
  id: string;
  sourceType: FavoriteSourceType;
  sourceId: string;
  savedAt: Instant;
  snapshot: FavoriteSnapshot;
}

export interface LifeMoment {
  id: string;
  text: string;
  imageIds: string[];
  mood: MoodId | null;
  tags: string[];
  date: DateKey;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface Wishlist {
  id: string;
  title: string;
  category: WishCategory;
  imageId: string | null;
  note: string;
  targetDate: DateKey | null;
  done: boolean;
  completedAt: Instant | null;
  linkedFavoriteId: string | null;
  /** 「其他心愿」时可填写的自定义分类名称。 */
  customCategory?: string | null;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface LifestyleList {
  id: string;
  name: string;
  category: ListCategory;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface LifestyleListItem {
  id: string;
  listId: string;
  /** 普通生活清单里是事项文字；购物清单里是商品名称。 */
  text: string;
  done: boolean;
  order: number;
  /** 以下为购物清单扩展字段（旧数据缺省时按 数量 1、无单位/价格/备注 处理）。 */
  quantity?: number;
  unit?: string;
  price?: number | null;
  note?: string;
  createdAt: Instant;
  updatedAt: Instant;
}

/** 待办优先级：首页只做轻量标记，不做复杂任务管理。 */
export type TodoPriority = 'low' | 'normal' | 'high';

/** 待办：有明确归属日期（默认今天），可以没有具体时间。 */
export interface Todo {
  id: string;
  title: string;
  date: DateKey;
  note: string;
  priority: TodoPriority;
  done: boolean;
  completedAt: Instant | null;
  order: number;
  createdAt: Instant;
  updatedAt: Instant;
}

/** 日程：与待办相互独立的数据类型，必须有明确日期；全天日程没有起止时间。 */
export interface CalendarEvent {
  id: string;
  title: string;
  date: DateKey;
  allDay: boolean;
  /** 本地时间 HH:mm；全天日程为 null。 */
  startTime: string | null;
  /** 可选，本地时间 HH:mm；全天日程为 null。 */
  endTime: string | null;
  location: string;
  note: string;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface BrowseHistory {
  contentId: string;
  viewedAt: Instant;
}

export interface WeeklyTheme {
  id: string;
  title: string;
  description: string;
  category: CategoryId;
  cover: string;
  tags: string[];
  relatedContentIds: string[];
  source: ContentSource;
}

export interface LifestyleChallenge {
  id: string;
  title: string;
  description: string;
  category: CategoryId;
  durationLabel: string;
}

export interface ChallengeProgress {
  challengeId: string;
  joined: boolean;
  joinedAt: Instant | null;
  completions: DateKey[];
}

export interface AppPreferences {
  id: 'app';
  theme: ThemeMode;
  themePreset: ThemePreset;
  notifyDaily: boolean;
  displayDensity: 'comfy' | 'compact';
  networkEnabled: boolean;
  feedUrl: string;
  updatedAt: Instant;
}

export interface ContentCacheRecord {
  id: string;
  item: LifestyleContent;
  fetchedAt: Instant;
  expiresAt: Instant;
}

export interface DailyIntent {
  id: string;
  date: DateKey;
  text: string;
  done: boolean;
  createdAt: Instant;
}

export interface DailyMood {
  date: DateKey;
  mood: MoodId;
  updatedAt: Instant;
}

export interface DailySkip {
  id: string; // `${date}:${kind}`
  date: DateKey;
  kind: 'content' | 'advice' | 'theme';
  skippedIds: string[];
}

export interface LegacyResetReport {
  at: Instant;
  hadLegacy: boolean;
  backedUpKeys: number;
  backedUpPhotos: number;
  backedUpNativeFiles: number;
  backupChecksum: string;
  cleanupDone: boolean;
  message: string;
}

export interface BackupImage {
  id: string;
  mime: string;
  dataBase64: string;
}

export interface BackupData {
  profile: UserProfile;
  moments: LifeMoment[];
  favorites: ContentCollection[];
  wishes: Wishlist[];
  lists: LifestyleList[];
  listItems: LifestyleListItem[];
  history: BrowseHistory[];
  challengeState: ChallengeProgress[];
  preferences: AppPreferences;
  intents: DailyIntent[];
  dailyMoods: DailyMood[];
  dailySkips: DailySkip[];
  /** 3.0.6 新增；旧备份缺失时导入按空数组处理。 */
  todos?: Todo[];
  events?: CalendarEvent[];
  images: BackupImage[];
}

export interface BackupFile {
  kind: 'life-handbook-backup';
  schemaVersion: 3;
  appVersion: string;
  exportedAt: Instant;
  data: BackupData;
}

export const CATEGORY_IDS: CategoryId[] = ['style', 'food', 'city', 'home', 'growth', 'emotion'];

export const MOOD_IDS: MoodId[] = ['happy', 'calm', 'full', 'tired', 'low', 'anxious'];

export const WISH_CATEGORIES: { id: WishCategory; label: string }[] = [
  { id: 'place', label: '想去的城市' },
  { id: 'food', label: '想去的餐厅' },
  { id: 'shopping', label: '想买的东西' },
  { id: 'movie', label: '想看的电影' },
  { id: 'book', label: '想读的书' },
  { id: 'hobby', label: '想尝试的兴趣' },
  { id: 'experience', label: '想完成的体验' },
  { id: 'other', label: '其他心愿' },
];

export const LIST_CATEGORIES: { id: ListCategory; label: string }[] = [
  { id: 'weekend', label: '周末计划' },
  { id: 'travel', label: '旅行准备' },
  { id: 'shopping', label: '购物清单' },
  { id: 'moving', label: '搬家清单' },
  { id: 'room', label: '房间整理' },
  { id: 'birthday', label: '生日准备' },
  { id: 'custom', label: '自定义清单' },
];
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
  text: string;
  done: boolean;
  order: number;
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
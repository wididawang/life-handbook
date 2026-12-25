import { createContext, useContext, useEffect, useState } from 'react';
import type { ToastAction } from '../../ui/Toast';
import type { LifestyleService, LifeState } from '../../core/v3/lifestyle';
import type { WeatherState } from '../../core/weather/types';
import type {
  CalendarEvent,
  FavoriteSnapshot,
  LifeMoment,
  LifestyleContent,
  Todo,
  WishCategory,
  Wishlist,
} from '../../core/v3/types';

export type MainTab = 'today' | 'inspire' | 'life' | 'me';
export type LifeSection = 'moments' | 'favorites' | 'wishes' | 'lists' | 'footprints';
export type InspireMode = 'discover' | 'recent';
export type TodoListFilter = 'today' | 'overdue' | 'all' | 'done';

export interface ShoppingOpenOptions {
  listId?: string;
  editItemId?: string;
  createNew?: boolean;
}

export interface ContentOpenPayload {
  content: LifestyleContent | null;
  snapshot?: FavoriteSnapshot;
  favoriteId?: string;
}

export interface WishPreset {
  title?: string;
  category?: WishCategory;
  note?: string;
  linkedFavoriteId?: string | null;
}

export interface ListPickerSeed {
  title: string;
  summary?: string;
  category?: string;
}

export interface LifeAppContextValue {
  service: LifestyleService;
  state: LifeState;
  toast: (text: string, action?: ToastAction) => void;
  setTab: (tab: MainTab) => void;
  goLife: (section: LifeSection) => void;
  goInspire: (mode: InspireMode) => void;
  openMoment: (moment?: LifeMoment) => void;
  openWish: (wish?: Wishlist, preset?: WishPreset) => void;
  openContent: (payload: ContentOpenPayload) => void;
  openQuick: () => void;
  openListPicker: (seed: ListPickerSeed) => void;
  openBootSettings: () => void;
  openTodo: (todo?: Todo, presetDate?: string) => void;
  openTodoList: (filter?: TodoListFilter) => void;
  openEvent: (event?: CalendarEvent, presetDate?: string) => void;
  openCalendar: (date?: string) => void;
  openShopping: (options?: ShoppingOpenOptions) => void;
  openMomentDetail: (moment: LifeMoment) => void;
  refreshNetwork: () => Promise<void>;
  weather: WeatherState;
  refreshWeather: () => Promise<void>;
  online: boolean;
  lifeSection: LifeSection;
  setLifeSection: (section: LifeSection) => void;
  inspireMode: InspireMode;
  setInspireMode: (mode: InspireMode) => void;
}

export const LifeAppContext = createContext<LifeAppContextValue | null>(null);

export function useLifeApp(): LifeAppContextValue {
  const ctx = useContext(LifeAppContext);
  if (!ctx) throw new Error('LifeAppContext 未初始化');
  return ctx;
}

/** 把受管图片 id 解析成可显示的 object URL。 */
export function useStoredImage(id: string | null | undefined): string | null {
  const { service, state } = useLifeApp();
  const [url, setUrl] = useState<string | null>(() => (id ? service.images.getCachedUrl(id) : null));

  useEffect(() => {
    let alive = true;
    if (!id) {
      setUrl(null);
      return;
    }
    const cached = service.images.getCachedUrl(id);
    if (cached) {
      setUrl(cached);
      return;
    }
    void service.images.getUrl(id).then((next) => {
      if (alive) setUrl(next);
    });
    return () => {
      alive = false;
    };
    // state.loaded / state.moments 变化后重新尝试，避免导入后图片不刷新。
  }, [service, id, state.loaded]);

  return url;
}
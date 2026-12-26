import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import ErrorBoundary from './ErrorBoundary';
import InstallPrompt from './InstallPrompt';
import { BootSplash } from './BootSplash';
import { BootSettings } from './BootSettings';
import { applyUpdate, subscribeUpdate } from '../core/update';
import { WEEKDAY_LABELS } from '../core/time';
import { WeatherController, type WeatherCacheStore } from '../core/weather/controller';
import { OpenMeteoProvider } from '../core/weather/openMeteo';
import { WEATHER_CACHE_TTL_MS, type WeatherState } from '../core/weather/types';
import type { LifestyleService, LifeState } from '../core/v3/lifestyle';
import type {
  CalendarEvent,
  FavoriteSnapshot,
  LifeMoment,
  LifestyleContent,
  Todo,
  Wishlist,
} from '../core/v3/types';
import { Toast, type ToastAction, type ToastItem } from '../ui/Toast';
import { LifeIcon, InspireIcon, MeIcon, TodayIcon } from '../ui/life-icons';
import { Wordmark } from '../ui/scrapbook-brand';
import { StickerPal } from '../ui/sticker-pal';
import {
  LifeAppContext,
  type ContentOpenPayload,
  type InspireMode,
  type LifeAppContextValue,
  type LifeSection,
  type ListPickerSeed,
  type MainTab,
  type ShoppingOpenOptions,
  type TodoListFilter,
  type WishPreset,
} from '../features/v3/app-context';
import { TodayPage } from '../features/v3/TodayPage';
import { InspirePage } from '../features/v3/InspirePage';
import { LifePage } from '../features/v3/LifePage';
import { MePage } from '../features/v3/MePage';
import {
  ContentDetail,
  ListPickerModal,
  MomentEditor,
  QuickAddSheet,
  WishEditor,
} from '../features/v3/editors';
import { CalendarModal } from '../features/v3/CalendarModal';
import {
  EventEditor,
  MomentDetailModal,
  ShoppingModal,
  TodoEditor,
  TodoListModal,
} from '../features/v3/HomeEditors';

const TABS: { id: MainTab; label: string; icon: () => ReactNode }[] = [
  { id: 'today', label: '今天', icon: TodayIcon },
  { id: 'inspire', label: '灵感', icon: InspireIcon },
  { id: 'life', label: '生活', icon: LifeIcon },
  { id: 'me', label: '我的', icon: MeIcon },
];

type Overlay =
  | { kind: 'moment'; moment?: LifeMoment }
  | { kind: 'wish'; wish?: Wishlist; preset?: WishPreset }
  | {
      kind: 'content';
      content: LifestyleContent | null;
      snapshot?: FavoriteSnapshot;
      favoriteId?: string;
    }
  | { kind: 'listPicker'; seed: ListPickerSeed }
  | { kind: 'quick' }
  | { kind: 'bootSettings' }
  | { kind: 'todo'; todo?: Todo; date?: string }
  | { kind: 'todoList'; filter: TodoListFilter }
  | { kind: 'event'; event?: CalendarEvent; date?: string }
  | { kind: 'calendar'; date?: string }
  | { kind: 'shopping'; listId?: string; editItemId?: string; createNew?: boolean }
  | { kind: 'momentDetail'; moment: LifeMoment }
  | null;

const isAutomation = (): boolean =>
  typeof navigator !== 'undefined' && Boolean(navigator.webdriver);

/** 启动动画每次打开都播（不再因为系统「减少动效」跳过，避免 iPhone 上完全不显示）；自动化浏览器仍直接跳过。 */
const shouldShowSplash = (): boolean => !isAutomation();

function initialRoute(): { tab: MainTab; section: LifeSection; mode: InspireMode } {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawTab = params.get('tab');
    const rawSection = params.get('section');
    const rawMode = params.get('mode');
    const tab: MainTab =
      rawTab === 'inspire' || rawTab === 'life' || rawTab === 'me' || rawTab === 'today'
        ? rawTab
        : 'today';
    const section: LifeSection =
      rawSection === 'favorites' ||
      rawSection === 'wishes' ||
      rawSection === 'lists' ||
      rawSection === 'footprints' ||
      rawSection === 'moments'
        ? rawSection
        : 'moments';
    return { tab, section, mode: rawMode === 'recent' ? 'recent' : 'discover' };
  } catch {
    return { tab: 'today', section: 'moments', mode: 'discover' };
  }
}

export default function LifeApp({ service }: { service: LifestyleService }) {
  const [life, setLife] = useState<LifeState>(() => service.getState());
  const routeRef = useRef(initialRoute());
  const [tab, setTabState] = useState<MainTab>(routeRef.current.tab);
  const [lifeSection, setLifeSection] = useState<LifeSection>(routeRef.current.section);
  const [inspireMode, setInspireMode] = useState<InspireMode>(routeRef.current.mode);
  const [splashOpen, setSplashOpen] = useState(shouldShowSplash);
  const [splashKey, setSplashKey] = useState(0);
  const [updateReady, setUpdateReady] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [chunkError, setChunkError] = useState('');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(0);
  const toastTimers = useRef<number[]>([]);
  const pageRef = useRef<HTMLDivElement>(null);
  const autoNetworkTried = useRef(false);
  const weatherControllerRef = useRef<WeatherController | null>(null);
  if (!weatherControllerRef.current) {
    const weatherCache: WeatherCacheStore = {
      load: () => service.readWeatherCache(),
      save: (snapshot) => service.saveWeatherCache(snapshot),
    };
    weatherControllerRef.current = new WeatherController(
      new OpenMeteoProvider(),
      () => Date.now(),
      WEATHER_CACHE_TTL_MS,
      weatherCache,
    );
  }
  const weatherController = weatherControllerRef.current;
  const [weather, setWeather] = useState<WeatherState>(() => weatherController.getState());

  useEffect(() => {
    return service.subscribe(() => setLife(service.getState()));
  }, [service]);

  useEffect(() => weatherController.subscribe(setWeather), [weatherController]);

  useEffect(() => {
    void weatherController
      .selectPlace(life.preferences.weatherLocation ?? null)
      .catch(() => undefined);
  }, [weatherController, life.preferences.weatherLocation]);

  useEffect(() => () => weatherController.cancel(), [weatherController]);

  // 3.2：页面重新进入 / 窗口聚焦 / 网络恢复时自动刷新天气（30 分钟缓存内不重复请求）。
  useEffect(() => {
    const maybeRefresh = (): void => {
      if (document.visibilityState === 'hidden') return;
      void weatherController.refreshIfStale().catch(() => undefined);
    };
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') maybeRefresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', maybeRefresh);
    window.addEventListener('online', maybeRefresh);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', maybeRefresh);
      window.removeEventListener('online', maybeRefresh);
    };
  }, [weatherController]);

  useEffect(() => {
    document.getElementById('boot')?.remove();
    // 3.0 路由参数读完后擦掉地址栏，保持页面地址干净。
    const url = new URL(window.location.href);
    if (['tab', 'section', 'mode', 'action'].some((key) => url.searchParams.has(key))) {
      for (const key of ['tab', 'section', 'mode', 'action']) url.searchParams.delete(key);
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  // 打开应用后如果网络内容缓存为空或已超过 12 小时，后台刷新一次；失败不影响内置内容。
  useEffect(() => {
    if (autoNetworkTried.current || !life.loaded || !life.preferences.networkEnabled || !online)
      return;
    const last = life.networkStatus.lastFetchedAt;
    const stale = !last || Date.now() - new Date(last).getTime() > 12 * 60 * 60 * 1000;
    if (!stale) return;
    autoNetworkTried.current = true;
    void service.refreshNetwork().catch(() => undefined);
  }, [
    life.loaded,
    life.preferences.networkEnabled,
    life.networkStatus.lastFetchedAt,
    online,
    service,
  ]);

  useEffect(() => subscribeUpdate(setUpdateReady), []);

  // 设置页点「保存并预览」时，和旧版一样重播一次启动动画。
  useEffect(() => {
    const replay = (): void => {
      setSplashKey((key) => key + 1);
      setSplashOpen(true);
    };
    window.addEventListener('lh-boot-preview', replay);
    return () => window.removeEventListener('lh-boot-preview', replay);
  }, []);

  useEffect(() => {
    const up = (): void => setOnline(true);
    const down = (): void => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  useEffect(() => {
    const onChunk = (event: Event): void => {
      const detail = (event as CustomEvent<string>).detail;
      setChunkError(
        detail === 'offline'
          ? '这一页的资源还没缓存，连上网后再打开。'
          : '这一页没加载出来，刷新一次试试；数据还在。',
      );
    };
    window.addEventListener('lc-chunk-error', onChunk);
    return () => window.removeEventListener('lc-chunk-error', onChunk);
  }, []);

  // 内容详情里的相关推荐点击后，在同一弹层里切换内容。
  useEffect(() => {
    const onOpen = (event: Event): void => {
      const id = (event as CustomEvent<string>).detail;
      const found = service.contentPool().find((item) => item.id === id);
      if (found) setOverlay({ kind: 'content', content: found });
    };
    window.addEventListener('v3-open-content', onOpen);
    return () => window.removeEventListener('v3-open-content', onOpen);
  }, [service]);

  useEffect(
    () => () => {
      for (const timer of toastTimers.current) window.clearTimeout(timer);
    },
    [],
  );

  const toast = useCallback((text: string, action?: ToastAction) => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((prev) => [...prev.slice(-1), { id, text, action: action ?? null }]);
    const timer = window.setTimeout(
      () => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
      },
      action ? 6500 : 4200,
    );
    toastTimers.current.push(timer);
  }, []);

  const setTab = useCallback((next: MainTab) => {
    setTabState(next);
    window.scrollTo({ top: 0 });
    window.setTimeout(() => pageRef.current?.focus({ preventScroll: true }), 0);
  }, []);

  const goLife = useCallback(
    (section: LifeSection) => {
      setLifeSection(section);
      setTab('life');
    },
    [setTab],
  );

  const goInspire = useCallback(
    (mode: InspireMode) => {
      setInspireMode(mode);
      setTab('inspire');
    },
    [setTab],
  );

  const openMoment = useCallback(
    (moment?: LifeMoment) => setOverlay({ kind: 'moment', moment }),
    [],
  );
  const openWish = useCallback(
    (wish?: Wishlist, preset?: WishPreset) => setOverlay({ kind: 'wish', wish, preset }),
    [],
  );
  const openContent = useCallback(
    (payload: ContentOpenPayload) => setOverlay({ kind: 'content', ...payload }),
    [],
  );
  const openQuick = useCallback(() => setOverlay({ kind: 'quick' }), []);
  const openListPicker = useCallback(
    (seed: ListPickerSeed) => setOverlay({ kind: 'listPicker', seed }),
    [],
  );
  const openBootSettings = useCallback(() => setOverlay({ kind: 'bootSettings' }), []);
  const openTodo = useCallback(
    (todo?: Todo, presetDate?: string) => setOverlay({ kind: 'todo', todo, date: presetDate }),
    [],
  );
  const openTodoList = useCallback(
    (filter: TodoListFilter = 'today') => setOverlay({ kind: 'todoList', filter }),
    [],
  );
  const openEvent = useCallback(
    (event?: CalendarEvent, presetDate?: string) =>
      setOverlay({ kind: 'event', event, date: presetDate }),
    [],
  );
  const openCalendar = useCallback((date?: string) => setOverlay({ kind: 'calendar', date }), []);
  const openShopping = useCallback(
    (options?: ShoppingOpenOptions) => setOverlay({ kind: 'shopping', ...(options ?? {}) }),
    [],
  );
  const openMomentDetail = useCallback(
    (moment: LifeMoment) => setOverlay({ kind: 'momentDetail', moment }),
    [],
  );

  const refreshNetwork = useCallback(async () => {
    const result = await service.refreshNetwork();
    toast(result.message);
  }, [service, toast]);

  const refreshWeather = useCallback(async () => {
    await weatherController.refresh();
  }, [weatherController]);

  const closeOverlay = useCallback(() => setOverlay(null), []);

  const ctx = useMemo<LifeAppContextValue>(
    () => ({
      service,
      state: life,
      toast,
      setTab,
      goLife,
      goInspire,
      openMoment,
      openWish,
      openContent,
      openQuick,
      openListPicker,
      openBootSettings,
      openTodo,
      openTodoList,
      openEvent,
      openCalendar,
      openShopping,
      openMomentDetail,
      refreshNetwork,
      weather,
      refreshWeather,
      online,
      lifeSection,
      setLifeSection,
      inspireMode,
      setInspireMode,
    }),
    [
      service,
      life,
      toast,
      setTab,
      goLife,
      goInspire,
      openMoment,
      openWish,
      openContent,
      openQuick,
      openListPicker,
      openBootSettings,
      openTodo,
      openTodoList,
      openEvent,
      openCalendar,
      openShopping,
      openMomentDetail,
      refreshNetwork,
      weather,
      refreshWeather,
      online,
      lifeSection,
      inspireMode,
    ],
  );

  const now = new Date();
  const dayLabel = `${now.getMonth() + 1}月${now.getDate()}日 · ${WEEKDAY_LABELS[now.getDay()]}`;
  const legacyFailed =
    life.legacyReport?.hadLegacy === true && life.legacyReport.backupChecksum === '';

  return (
    <LifeAppContext.Provider value={ctx}>
      <main className="app v3-app" data-tab={tab} data-density={life.preferences.displayDensity}>
        {splashOpen && <BootSplash key={splashKey} onDone={() => setSplashOpen(false)} />}
        {tab !== 'today' && (
          <header className="topbar">
            <div className="brand">
              <div className="brand-text">
                <span className="brand-en">LIFE HANDBOOK</span>
                <Wordmark />
              </div>
              <StickerPal />
            </div>
            <div className="topbar-meta">
              <span>{dayLabel}</span>
              <span className="topbar-dot" aria-hidden="true" />
            </div>
          </header>
        )}

        {updateReady && (
          <div className="banner banner-info banner-update" role="status" aria-live="polite">
            <span>有新版本了，刷新后就是最新的。</span>
            <button type="button" className="btn btn-sm" onClick={applyUpdate}>
              刷新
            </button>
          </div>
        )}
        {!online && (
          <div className="banner banner-warn" role="status" aria-live="polite">
            离线了，本地记录照常保存；联网后再刷新灵感内容。
          </div>
        )}
        {life.storageWarning && (
          <div className="banner banner-warn" role="status">
            {life.storageWarning}
          </div>
        )}
        {legacyFailed && life.legacyReport && (
          <div className="banner banner-warn" role="status">
            {life.legacyReport.message}
          </div>
        )}
        {chunkError && (
          <div className="banner banner-warn banner-update" role="status" aria-live="polite">
            <span>{chunkError}</span>
            <button type="button" className="btn btn-sm" onClick={() => window.location.reload()}>
              刷新
            </button>
          </div>
        )}

        <div className="page-anchor" ref={pageRef} tabIndex={-1} aria-label="页面内容">
          <ErrorBoundary key={tab}>
            {tab === 'today' && <TodayPage />}
            {tab === 'inspire' && <InspirePage />}
            {tab === 'life' && <LifePage />}
            {tab === 'me' && <MePage />}
          </ErrorBoundary>
        </div>

        <nav className="tabs" aria-label="页面切换">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`tab${active ? ' on' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
              >
                <Icon />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <button type="button" className="v3-fab" aria-label="打开快捷记录" onClick={openQuick}>
          <span aria-hidden="true">＋</span>
          <small>记录</small>
        </button>

        <Toast items={toasts} />
        <InstallPrompt />

        {overlay?.kind === 'moment' && (
          <MomentEditor moment={overlay.moment} onClose={closeOverlay} />
        )}
        {overlay?.kind === 'wish' && (
          <WishEditor wish={overlay.wish} preset={overlay.preset} onClose={closeOverlay} />
        )}
        {overlay?.kind === 'content' && (
          <ContentDetail
            content={overlay.content}
            snapshot={overlay.snapshot}
            favoriteId={overlay.favoriteId}
            onClose={closeOverlay}
          />
        )}
        {overlay?.kind === 'listPicker' && (
          <ListPickerModal seed={overlay.seed} onClose={closeOverlay} />
        )}
        {overlay?.kind === 'quick' && <QuickAddSheet onClose={closeOverlay} />}
        {overlay?.kind === 'bootSettings' && <BootSettings onClose={closeOverlay} />}
        {overlay?.kind === 'todo' && (
          <TodoEditor todo={overlay.todo} presetDate={overlay.date} onClose={closeOverlay} />
        )}
        {overlay?.kind === 'todoList' && (
          <TodoListModal initialFilter={overlay.filter} onClose={closeOverlay} />
        )}
        {overlay?.kind === 'event' && (
          <EventEditor event={overlay.event} presetDate={overlay.date} onClose={closeOverlay} />
        )}
        {overlay?.kind === 'calendar' && (
          <CalendarModal initialDate={overlay.date} onClose={closeOverlay} />
        )}
        {overlay?.kind === 'shopping' && (
          <ShoppingModal
            initialListId={overlay.listId}
            editItemId={overlay.editItemId}
            createNew={overlay.createNew}
            onClose={closeOverlay}
          />
        )}
        {overlay?.kind === 'momentDetail' && (
          <MomentDetailModal moment={overlay.moment} onClose={closeOverlay} />
        )}
      </main>
    </LifeAppContext.Provider>
  );
}
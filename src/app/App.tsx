import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import type { TouchEvent } from 'react';
import ErrorBoundary from './ErrorBoundary';
import InstallPrompt from './InstallPrompt';
import IntroScreen from './IntroScreen';
import { markIntroSeen, readIntroSeen, shouldShowIntro } from './intro';
import BuildPlan from '../features/onboard/BuildPlan';
import DailyPlanSheet from '../features/plan/DailyPlanSheet';
import HandleTips from '../features/onboard/HandleTips';
import { markBuilt, markTipsSeen, onTipsAgain, shouldBuild, tipsSeen } from '../features/onboard/flag';
import { planMadeToday, yesterdayMade } from '../core/yesterday';
import { useLifeState } from '../core/store';
import { IS_NATIVE, takeBootWarnings } from '../core/native';
import { downloadText } from '../core/download';
import { exportBackup, markBackupDone } from '../core/storage';
import { todayKey, WEEKDAY_LABELS } from '../core/time';
import { useAutoDone } from '../core/useAutoDone';
import { startReminderLoop } from '../core/remind';
import { applyUpdate, subscribeUpdate } from '../core/update';
import { blocksSwipe, stepTab, swipeDir, type SwipeDir } from '../ui/swipe';
import { pickTab } from './tablink';
import QuickCapture from '../features/quick/QuickCapture';
import './lifeos.css';

const TodayPage = lazy(() => import('../features/today/TodayPage'));
const PlanPage = lazy(() => import('../features/plan/PlanHub'));
const NotesPage = lazy(() => import('../features/notes/NotesPage'));
const DietPage = lazy(() => import('../features/diet/DietPage'));
const ReviewPage = lazy(() => import('../features/review/ReviewHub'));
const MorePage = lazy(() => import('../features/more/MorePage'));

type Tab = 'today' | 'plan' | 'note' | 'diet' | 'review' | 'more';

const ico = {
  className: 'tab-ico',
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  {
    id: 'today',
    label: '今天',
    icon: (
      <svg {...ico}>
        <rect x="4.5" y="5.5" width="15" height="14" rx="3" />
        <path d="M8 3.5v4M16 3.5v4M4.5 10h15M9 14.5l2 2 4-4" />
      </svg>
    ),
  },
  {
    id: 'plan',
    label: '计划',
    icon: (
      <svg {...ico}>
        <path d="M8.5 7h11M8.5 12h11M8.5 17h7" />
        <path d="M4.5 7h.01M4.5 12h.01M4.5 17h.01" />
      </svg>
    ),
  },
  {
    id: 'note',
    label: '记录',
    icon: (
      <svg {...ico}>
        <path d="M6 4.5h12v15H6z" />
        <path d="M9 9h6M9 13h4" />
      </svg>
    ),
  },
  {
    id: 'review',
    label: '复盘',
    icon: (
      <svg {...ico}>
        <path d="M4.5 19h15" />
        <path d="M7.5 15.5v-4M12 15.5v-8M16.5 15.5v-6" />
      </svg>
    ),
  },
  {
    id: 'more',
    label: '更多',
    icon: (
      <svg {...ico}>
        <circle cx="6.5" cy="6.5" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="12" cy="6.5" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="17.5" cy="6.5" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="6.5" cy="12" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="17.5" cy="12" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="6.5" cy="17.5" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="12" cy="17.5" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="17.5" cy="17.5" r="1.3" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
];

const TAB_IDS = TABS.map((item) => item.id);
/** 饮食降级成可选模块后不再占底部页签，但直达链接和模块入口仍可打开。 */
const ALL_TAB_IDS: Tab[] = [...TAB_IDS, 'diet'];

/** 关了动效就只换内容。 */
const reduceMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** 支持 ?tab=plan 直达某一页，认不出就落到今天。 */
function initialTab(): Tab {
  const picked = pickTab(window.location.search, window.location.hash, ALL_TAB_IDS);
  return (picked as Tab | null) ?? 'today';
}

export default function App() {
  const store = useLifeState();
  // 自动补勾挂在应用层，停在哪页都照样记。
  useAutoDone(store);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [introOpen, setIntroOpen] = useState(() => shouldShowIntro(readIntroSeen()));
  const [buildOpen, setBuildOpen] = useState(() => !shouldShowIntro(readIntroSeen()) && shouldBuild());
  /** 今天没确认过表，就弹一次。 */
  const [daily, setDaily] = useState<{ blocks: number } | null>(null);
  const askedDaily = useRef(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const { warnings, saveFailed, nativeError, loaded, state, retrySave, sizeWarning } = store;
  const [bootWarnings] = useState(() => takeBootWarnings());
  const [chunkError, setChunkError] = useState('');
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
  const pageRef = useRef<HTMLDivElement>(null);
  // 没数据也没开始记时才提示。
  const blank = !loaded && Object.keys(state.days).length === 0;

  // 定时器只挂一次，用 ref 读最新状态。
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => subscribeUpdate(setUpdateReady), []);

  // 落到指定页后把地址擦干净。
  useEffect(() => {
    const url = new URL(window.location.href);
    let dirty = false;
    if (url.searchParams.has('tab')) {
      url.searchParams.delete('tab');
      dirty = true;
    }
    const hash = url.hash.replace(/^#/, '');
    if (hash && (ALL_TAB_IDS as readonly string[]).includes(hash)) {
      url.hash = '';
      dirty = true;
    }
    if (dirty) window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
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

  useEffect(() => startReminderLoop(() => stateRef.current), []);

  // 子模块里需要切页（例如从饮食页去模块中心）时发个通知，外面统一接。
  useEffect(() => {
    const onOpenTab = (event: Event): void => {
      const next = (event as CustomEvent<string>).detail;
      if ((ALL_TAB_IDS as readonly string[]).includes(next)) {
        setTab(next as Tab);
        window.scrollTo({ top: 0 });
      }
    };
    window.addEventListener('lc-open-tab', onOpenTab);
    return () => window.removeEventListener('lc-open-tab', onOpenTab);
  }, []);

  // 开场、建表都过去了，再问今天的表；当天确认过就不问。
  useEffect(() => {
    if (askedDaily.current || introOpen || buildOpen) return;
    askedDaily.current = true;
    if (planMadeToday()) return;
    setDaily({ blocks: yesterdayMade()?.blocks ?? 0 });
  }, [introOpen, buildOpen]);

  // 更多页可以重看上手。
  useEffect(() => onTipsAgain(() => setTipsOpen(true)), []);

  useEffect(() => {
    // 开机封面只撑第一帧，挂载后撤掉。
    document.getElementById('boot')?.remove();
  }, []);

  // 换页回到页首。
  // 点当前页不动。
  const slideRef = useRef<Animation | null>(null);

  const goTab = (next: Tab, dir?: SwipeDir): void => {
    if (next === tab) return;
    setTab(next);
    window.scrollTo({ top: 0 });
    // 换页后把焦点移到页面。
    // preventScroll：别再拽视口。
    window.setTimeout(() => pageRef.current?.focus({ preventScroll: true }), 0);
    // 滑动切页给一点位移，点标签不滑。
    const el = pageRef.current;
    if (dir && el && !reduceMotion() && typeof el.animate === 'function') {
      // 连滑两下先收上一段动画。
      slideRef.current?.cancel();
      slideRef.current = el.animate(
        [
          { transform: `translateX(${dir === 'next' ? 26 : -26}px)`, opacity: 0.6 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 190, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)' },
      );
    }
  };

  // 左右滑切页。今天页的滑动归卡片。
  const touchStart = useRef<{ x: number; y: number; at: number } | null>(null);

  const swipeTo = (dir: SwipeDir): void => {
    const next = stepTab(TAB_IDS, tab, dir);
    if (next) goTab(next, dir);
  };

  const onTouchStart = (event: TouchEvent<HTMLDivElement>): void => {
    touchStart.current = null;
    if (tab === 'today' || tab === 'diet' || event.touches.length !== 1) return;
    if (blocksSwipe(event.target as Element | null, pageRef.current)) return;
    const point = event.touches[0];
    touchStart.current = { x: point.clientX, y: point.clientY, at: Date.now() };
  };

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>): void => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const point = event.changedTouches[0];
    const dir = swipeDir(point.clientX - start.x, point.clientY - start.y, Date.now() - start.at);
    if (dir) swipeTo(dir);
  };

  const closeIntro = () => {
    setIntroOpen(false);
    markIntroSeen();
    // 开场之后问一次排表。
    if (shouldBuild()) setBuildOpen(true);
  };

  /** 排完表给一次上手说明，看过不再给。 */
  const showTips = (): void => {
    if (!tipsSeen()) setTipsOpen(true);
  };

  const now = new Date();
  const dayLabel = `${now.getMonth() + 1}月${now.getDate()}日 · ${WEEKDAY_LABELS[now.getDay()]}`;

  return (
    <main className="app" data-tab={tab}>
      {introOpen && <IntroScreen onDone={closeIntro} />}
      {buildOpen && !introOpen && (
        <BuildPlan
          store={store}
          onDone={() => {
            markBuilt();
            setBuildOpen(false);
            showTips();
          }}
        />
      )}
      {daily && !introOpen && !buildOpen && !tipsOpen && (
        <DailyPlanSheet
          day={dayLabel}
          blocks={daily.blocks}
          onKeep={() => {
            setDaily(null);
            showTips();
          }}
          onTweak={() => {
            setDaily(null);
            goTab('plan');
          }}
          onRebuild={() => {
            setDaily(null);
            setBuildOpen(true);
          }}
          onClose={() => setDaily(null)}
        />
      )}
      {tipsOpen && !introOpen && !buildOpen && !daily && (
        <HandleTips
          onDone={() => {
            markTipsSeen();
            setTipsOpen(false);
          }}
        />
      )}
      <header className="topbar">
        <div className="brand">
          <div className="brand-text">
            <span className="brand-en">AURORA · LIFE OS</span>
            <span className="brand-cn">生活手帐</span>
          </div>
        </div>
        <div className="topbar-meta">
          <span>{dayLabel}</span>
          <span className="topbar-dot" aria-hidden="true" />
        </div>
      </header>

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
          离线了，改动先存本机。
        </div>
      )}

      {blank && (
        <div className="banner banner-info">
          还没有记录，从今天第一块开始。
        </div>
      )}
      {[...bootWarnings, ...warnings].map((warning, i) => (
        <div key={`${i}-${warning}`} className="banner banner-warn">
          {warning}
        </div>
      ))}
      {chunkError && (
        <div className="banner banner-warn banner-update" role="status" aria-live="polite">
          <span>{chunkError}</span>
          <button type="button" className="btn btn-sm" onClick={() => window.location.reload()}>
            刷新
          </button>
        </div>
      )}
      {IS_NATIVE && nativeError && (
        <div className="banner banner-warn banner-update" role="status" aria-live="polite">
          <span>手机里的备份还没写成功，记录先存在浏览器里。</span>
          <button type="button" className="btn btn-sm" onClick={retrySave}>
            重试保存
          </button>
        </div>
      )}
      {sizeWarning && !saveFailed && (
        <div className="banner banner-warn banner-update" role="status" aria-live="polite">
          <span>{sizeWarning}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              downloadText(
                `生活手帐备份-${todayKey()}.json`,
                exportBackup(state),
                'application/json',
              );
              markBackupDone();
            }}
          >
            导出备份
          </button>
        </div>
      )}
      {saveFailed && (
        <div className="banner banner-warn banner-update">
          <span>保存失败，存储可能满了。</span>
          <button type="button" className="btn btn-sm" onClick={retrySave}>
            重试保存
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              downloadText(
                `生活手帐备份-${todayKey()}.json`,
                exportBackup(state),
                'application/json',
              );
              markBackupDone();
            }}
          >
            先导出备份
          </button>
        </div>
      )}

      {store.conflict && (
        <div className="banner banner-warn banner-update" role="status" aria-live="polite">
          <span>另一个标签有更新，你的修改还保留着。</span>
          <button type="button" className="btn btn-sm" onClick={store.useRemote}>
            采用另一个
          </button>
          <button type="button" className="btn btn-sm" onClick={store.keepLocal}>
            保留我的
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              downloadText(
                `另一个标签的备份-${todayKey()}.json`,
                store.conflict?.remoteRaw ?? '',
                'application/json',
              )
            }
          >
            导出另一个
          </button>
        </div>
      )}

      {/* 用 tab 当 key：换一页就换一个新的兜底实例，坏掉的那页的报错状态不会跟着走。 */}
      <div
        className="page-anchor"
        ref={pageRef}
        tabIndex={-1}
        aria-label="页面内容"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => {
          touchStart.current = null;
        }}
      >
        <ErrorBoundary key={tab}>
          <Suspense fallback={<div className="page-loading">正在翻开这一页…</div>}>
            {tab === 'today' && (
              <TodayPage
                store={store}
                onGoPlan={() => goTab('plan')}
                onGoTab={(next) => goTab(next)}
                onSwipePage={swipeTo}
              />
            )}
            {tab === 'plan' && <PlanPage store={store} />}
            {tab === 'note' && <NotesPage store={store} />}
            {tab === 'diet' && <DietPage store={store} />}
            {tab === 'review' && <ReviewPage store={store} />}
            {tab === 'more' && <MorePage store={store} />}
          </Suspense>
        </ErrorBoundary>
      </div>

      {/* 五个核心入口放在屏幕底部，拇指够得着；其余模块按需开启。 */}
      <nav className="tabs" aria-label="页面切换">
        {TABS.map((item) => {
          const active = tab === item.id || (tab === 'diet' && item.id === 'more');
          return (
            <button
              key={item.id}
              type="button"
              className={`tab${active ? ' on' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => goTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <QuickCapture store={store} />
      <InstallPrompt />
    </main>
  );
}

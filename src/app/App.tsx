import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { TouchEvent } from 'react';
import ErrorBoundary from './ErrorBoundary';
import InstallPrompt from './InstallPrompt';
import IntroScreen from './IntroScreen';
import { markIntroSeen, readIntroSeen, shouldShowIntro } from './intro';
import BuildPlan from '../features/onboard/BuildPlan';
import YesterdaySheet from '../features/plan/YesterdaySheet';
import { markBuilt, shouldBuild } from '../features/onboard/flag';
import { yesterdayMade } from '../core/yesterday';
import { useLifeState } from '../core/store';
import { downloadText } from '../core/download';
import { exportBackup, markBackupDone } from '../core/storage';
import { todayKey } from '../core/time';
import { useAutoDone } from '../core/useAutoDone';
import { startReminderLoop } from '../core/remind';
import { applyUpdate, subscribeUpdate } from '../core/update';
import { blocksSwipe, stepTab, swipeDir, type SwipeDir } from '../ui/swipe';
import { pickTab } from './tablink';

const TodayPage = lazy(() => import('../features/today/TodayPage'));
const PlanPage = lazy(() => import('../features/plan/PlanPage'));
const NotesPage = lazy(() => import('../features/notes/NotesPage'));
const DietPage = lazy(() => import('../features/diet/DietPage'));
const ReviewPage = lazy(() => import('../features/review/ReviewPage'));
const MorePage = lazy(() => import('../features/more/MorePage'));

type Tab = 'today' | 'plan' | 'note' | 'diet' | 'review' | 'more';

const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: '今天' },
  { id: 'plan', label: '计划' },
  { id: 'note', label: '记录' },
  { id: 'diet', label: '饮食' },
  { id: 'review', label: '复盘' },
  { id: 'more', label: '更多' },
];

const TAB_IDS = TABS.map((item) => item.id);

/** 系统里关了动效就不做位移，只换内容。 */
const reduceMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** `?tab=plan` / `#plan` 直接落到某一页：桌面收藏和系统快捷方式用得上，认不出来就从「今天」进。 */
function initialTab(): Tab {
  const picked = pickTab(window.location.search, window.location.hash, TAB_IDS);
  return (picked as Tab | null) ?? 'today';
}

export default function App() {
  const store = useLifeState();
  // 自动补勾挂在应用层：不只「今天」页开着时才跑，在计划/饮食页停着也能到点记上。
  useAutoDone(store);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [introOpen, setIntroOpen] = useState(() => shouldShowIntro(readIntroSeen()));
  const [buildOpen, setBuildOpen] = useState(() => !shouldShowIntro(readIntroSeen()) && shouldBuild());
  /** 昨天确认过表的话，今天头一次打开问一句要不要接着用。 */
  const [yday, setYday] = useState<{ blocks: number } | null>(null);
  const askedYday = useRef(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const { warnings, saveFailed, loaded, state, retrySave } = store;
  const pageRef = useRef<HTMLDivElement>(null);
  // 只在「本来就没数据、也还没开始记」时提示，打上第一张卡就收起来。
  const blank = !loaded && Object.keys(state.days).length === 0;

  // 到点提醒要读最新状态，但定时器只该挂一次，所以拿一个 ref 兜住。
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => subscribeUpdate(setUpdateReady), []);

  // 落到指定页之后就把地址擦干净：刷新和分享都不会带着一条指向别页的地址。
  useEffect(() => {
    const url = new URL(window.location.href);
    let dirty = false;
    if (url.searchParams.has('tab')) {
      url.searchParams.delete('tab');
      dirty = true;
    }
    const hash = url.hash.replace(/^#/, '');
    if (hash && (TAB_IDS as readonly string[]).includes(hash)) {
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

  // 开场和建表都过去了，才轮到「昨天的表」；一天只问一次。
  useEffect(() => {
    if (askedYday.current || introOpen || buildOpen) return;
    const made = yesterdayMade();
    if (!made) return;
    askedYday.current = true;
    setYday({ blocks: made.blocks });
  }, [introOpen, buildOpen]);

  useEffect(() => {
    // 静态开机封面只负责撑住第一帧，React 一挂载就撤，和开场弹层无关。
    document.getElementById('boot')?.remove();
  }, []);

  // 换页时回到页首：在「计划」翻到底再点「今天」，不该还停在半截。
  // 点当前这一页不动，免得手滑把正在看的位置弄丢。
  const slideRef = useRef<Animation | null>(null);

  const goTab = (next: Tab, dir?: SwipeDir): void => {
    if (next === tab) return;
    setTab(next);
    window.scrollTo({ top: 0 });
    // 换页后把焦点搬过去：键盘和读屏用户不会还停在旧的标签上。
    // preventScroll：换页已经回到页首了，别让聚焦再把视口拽走。
    window.setTimeout(() => pageRef.current?.focus({ preventScroll: true }), 0);
    // 滑动切页给一点点位移，方向对得上手指；点标签不滑，免得每次点都晃。
    const el = pageRef.current;
    if (dir && el && !reduceMotion() && typeof el.animate === 'function') {
      // 连滑两下时把上一段动画收掉，不然两段位移会叠在一起。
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

  // 左右滑切页：今天页的左右滑是翻纸卡，交给卡片自己判断；其余页面在这里接。
  const touchStart = useRef<{ x: number; y: number; at: number } | null>(null);

  const swipeTo = (dir: SwipeDir): void => {
    const next = stepTab(TAB_IDS, tab, dir);
    if (next) goTab(next, dir);
  };

  const onTouchStart = (event: TouchEvent<HTMLDivElement>): void => {
    touchStart.current = null;
    if (tab === 'today' || event.touches.length !== 1) return;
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
    // 开场之后立刻问「要不要排一张自己的表」，看过就不再问。
    if (shouldBuild()) setBuildOpen(true);
  };

  return (
    <main className="app">
      {introOpen && <IntroScreen onDone={closeIntro} />}
      {buildOpen && !introOpen && (
        <BuildPlan
          store={store}
          onDone={() => {
            markBuilt();
            setBuildOpen(false);
          }}
        />
      )}
      {yday && !introOpen && !buildOpen && (
        <YesterdaySheet
          blocks={yday.blocks}
          onKeep={() => setYday(null)}
          onTweak={() => {
            setYday(null);
            goTab('plan');
          }}
          onRebuild={() => {
            setYday(null);
            setBuildOpen(true);
          }}
        />
      )}
      <header className="topbar">
        <div className="brand">
          <span className="brand-en">LIFE LOG</span>
          <span className="brand-cn">生活手帐</span>
        </div>
        <nav className="tabs">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`tab${tab === item.id ? ' on' : ''}`}
              aria-current={tab === item.id ? 'page' : undefined}
              onClick={() => goTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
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
          当前离线，改动会先存在本机，联网后照常保存。
        </div>
      )}

      {blank && (
        <div className="banner banner-info">
          还没有本地数据，从今天的第一块开始记录吧。
        </div>
      )}
      {warnings.map((warning, i) => (
        <div key={`${i}-${warning}`} className="banner banner-warn">
          {warning}
        </div>
      ))}
      {saveFailed && (
        <div className="banner banner-warn banner-update">
          <span>保存失败，可能是浏览器存储空间满了。</span>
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
              <TodayPage store={store} onGoPlan={() => goTab('plan')} onSwipePage={swipeTo} />
            )}
            {tab === 'plan' && <PlanPage store={store} />}
            {tab === 'note' && <NotesPage store={store} />}
            {tab === 'diet' && <DietPage store={store} />}
            {tab === 'review' && <ReviewPage store={store} />}
            {tab === 'more' && <MorePage store={store} />}
          </Suspense>
        </ErrorBoundary>
      </div>
      <InstallPrompt />
    </main>
  );
}

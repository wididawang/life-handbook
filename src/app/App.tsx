import { Suspense, lazy, useEffect, useState } from 'react';
import ErrorBoundary from './ErrorBoundary';
import InstallPrompt from './InstallPrompt';
import IntroScreen from './IntroScreen';
import { markIntroSeen, readIntroSeen, shouldShowIntro } from './intro';
import { useLifeState } from '../core/store';
import { useAutoDone } from '../core/useAutoDone';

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

/** 开发时可以用 `?tab=plan` 直接落到某一页，方便逐页核对样式；正式构建一律从「今天」进。 */
function initialTab(): Tab {
  if (!import.meta.env.DEV) return 'today';
  const wanted = new URLSearchParams(window.location.search).get('tab');
  return TABS.some((item) => item.id === wanted) ? (wanted as Tab) : 'today';
}

export default function App() {
  const store = useLifeState();
  // 自动补勾挂在应用层：不只「今天」页开着时才跑，在计划/饮食页停着也能到点记上。
  useAutoDone(store);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [introOpen, setIntroOpen] = useState(() => shouldShowIntro(readIntroSeen()));
  const { warnings, saveFailed, loaded, state } = store;
  // 只在「本来就没数据、也还没开始记」时提示，打上第一张卡就收起来。
  const blank = !loaded && Object.keys(state.days).length === 0;

  useEffect(() => {
    // 静态开机封面只负责撑住第一帧，React 一挂载就撤，和开场弹层无关。
    document.getElementById('boot')?.remove();
  }, []);

  // 换页时回到页首：在「计划」翻到底再点「今天」，不该还停在半截。
  // 点当前这一页不动，免得手滑把正在看的位置弄丢。
  const goTab = (next: Tab): void => {
    if (next === tab) return;
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  const closeIntro = () => {
    setIntroOpen(false);
    markIntroSeen();
  };

  return (
    <main className="app">
      {introOpen && <IntroScreen onDone={closeIntro} />}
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
        <div className="banner banner-warn">
          保存失败，可能是浏览器存储空间满了。请尽快备份数据。
        </div>
      )}

      {/* 用 tab 当 key：换一页就换一个新的兜底实例，坏掉的那页的报错状态不会跟着走。 */}
      <ErrorBoundary key={tab}>
        <Suspense fallback={<div className="page-loading">正在翻开这一页…</div>}>
          {tab === 'today' && <TodayPage store={store} />}
          {tab === 'plan' && <PlanPage store={store} />}
          {tab === 'note' && <NotesPage store={store} />}
          {tab === 'diet' && <DietPage store={store} />}
          {tab === 'review' && <ReviewPage store={store} />}
          {tab === 'more' && <MorePage store={store} />}
        </Suspense>
      </ErrorBoundary>
      <InstallPrompt />
    </main>
  );
}

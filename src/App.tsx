import { useEffect, useState } from 'react';
import DietPage from './pages/DietPage';
import NotesPage from './pages/NotesPage';
import PlanPage from './pages/PlanPage';
import MorePage from './pages/MorePage';
import ReviewPage from './pages/ReviewPage';
import TodayPage from './pages/TodayPage';
import InstallPrompt from './components/InstallPrompt';
import IntroScreen from './components/IntroScreen';
import { markIntroSeen, shouldShowIntro } from './lib/intro';
import { lockViewportZoom } from './lib/mobile';
import { useLifeState } from './lib/useLifeState';

type Tab = 'today' | 'plan' | 'note' | 'diet' | 'review' | 'more';

const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: '今天' },
  { id: 'plan', label: '计划' },
  { id: 'note', label: '记录' },
  { id: 'diet', label: '饮食' },
  { id: 'review', label: '复盘' },
  { id: 'more', label: '更多' },
];

export default function App() {
  const store = useLifeState();
  const [tab, setTab] = useState<Tab>('today');
  const [introOpen, setIntroOpen] = useState(shouldShowIntro);
  const { warnings, saveFailed, loaded } = store;

  useEffect(() => lockViewportZoom(), []);

  const closeIntro = () => {
    markIntroSeen();
    setIntroOpen(false);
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
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {!loaded && (
        <div className="banner banner-info">
          还没有本地数据，从今天的第一块开始记录吧。
        </div>
      )}
      {warnings.map((warning) => (
        <div key={warning} className="banner banner-warn">
          {warning}
        </div>
      ))}
      {saveFailed && (
        <div className="banner banner-warn">
          保存失败，可能是浏览器存储空间满了。请尽快备份数据。
        </div>
      )}

      {tab === 'today' && <TodayPage store={store} />}
      {tab === 'plan' && <PlanPage store={store} />}
      {tab === 'note' && <NotesPage store={store} />}
      {tab === 'diet' && <DietPage store={store} />}
      {tab === 'review' && <ReviewPage store={store} />}
      {tab === 'more' && <MorePage store={store} />}
      {!introOpen && <InstallPrompt />}
    </main>
  );
}

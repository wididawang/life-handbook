import { useState } from 'react';
import type { LifeStore } from '../../core/store';
import InsightPanel from './InsightPanel';
import ReviewPage from './ReviewPage';

type Mode = 'week' | 'day' | 'trend';

const TABS: { id: Mode; label: string }[] = [
  { id: 'week', label: '周复盘' },
  { id: 'day', label: '日回顾' },
  { id: 'trend', label: '趋势与阶段回顾' },
];

export default function ReviewHub({ store }: { store: LifeStore }) {
  const [mode, setMode] = useState<Mode>('week');
  return (
    <>
      <nav className="os-tabs" aria-label="复盘分区">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={mode === t.id ? 'on' : ''}
            aria-current={mode === t.id ? 'true' : undefined}
            onClick={() => setMode(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {mode === 'week' ? <ReviewPage store={store} /> : <InsightPanel store={store} mode={mode} />}
    </>
  );
}
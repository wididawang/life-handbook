import { useState } from 'react';
import type { LifeStore } from '../../core/store';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import AiPlanner from '../plan/AiPlanner';
import InsightPanel from './InsightPanel';
import ReportPanel from './ReportPanel';
import ReviewPage from './ReviewPage';

type Mode = 'week' | 'day' | 'report' | 'trend';

const TABS: { id: Mode; label: string }[] = [
  { id: 'week', label: '周复盘' },
  { id: 'day', label: '日回顾' },
  { id: 'report', label: '周报月报' },
  { id: 'trend', label: '趋势与阶段回顾' },
];

export default function ReviewHub({ store }: { store: LifeStore }) {
  const [mode, setMode] = useState<Mode>('week');
  const { items: notices, say: setNotice } = useFlash(5000);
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
      {mode === 'week' ? (
        <>
          <ReviewPage store={store} />
          <AiPlanner store={store} onNotice={setNotice} />
        </>
      ) : mode === 'report' ? (
        <ReportPanel store={store} />
      ) : (
        <InsightPanel store={store} mode={mode} />
      )}
      <Toast items={notices} />
    </>
  );
}

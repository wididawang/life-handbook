// 「应用通知」预览弹窗：长什么样、权限够不够、点一下能不能真的响。
//
// 以前只有开关，用户点了「到点提醒我」也不知道通知长啥样、更不知道是不是被系统掐了；
// 这里把通知样子和三项状态摆在一起，差哪一项就给一个直接跳过去的按钮。

import { useEffect, useRef, useState } from 'react';
import { IS_NATIVE } from '../core/native';
import {
  openReminderSettings,
  reminderStatus,
  testReminder,
  type ReminderStatus,
} from '../core/remind';
import './notifyPreview.css';

interface Props {
  onClose: () => void;
}

const timeText = (ms: number): string => {
  if (!ms) return '—';
  const at = new Date(ms);
  const hh = String(at.getHours()).padStart(2, '0');
  const mm = String(at.getMinutes()).padStart(2, '0');
  const sameDay = at.toDateString() === new Date().toDateString();
  const date = sameDay ? '' : `${at.getMonth() + 1}-${at.getDate()} `;
  return `${date}${hh}:${mm}`;
};

export default function NotifyPreview({ onClose }: Props) {
  const [status, setStatus] = useState<ReminderStatus | null>(null);
  const [left, setLeft] = useState(0);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 打开时把焦点收进弹层；Esc 关、Tab 只在弹层里循环；关掉后焦点还给原来的按钮。
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const sheet = sheetRef.current;
    const first = sheet?.querySelector<HTMLElement>('button, [href], input, select, textarea');
    first?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const nodes = sheet?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!nodes || nodes.length === 0) return;
      const list = Array.from(nodes);
      const firstNode = list[0];
      const lastNode = list[list.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === firstNode || !sheet?.contains(active))) {
        event.preventDefault();
        lastNode.focus();
      } else if (!event.shiftKey && active === lastNode) {
        event.preventDefault();
        firstNode.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  const load = (): void => {
    void reminderStatus().then(setStatus);
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);

  const runTest = async (): Promise<void> => {
    const delay = 10;
    const at = await testReminder(delay);
    if (at) setLeft(delay);
  };

  const ok = status?.granted;
  const loud = (status?.channel ?? 0) >= 4 && status?.sound;
  const exact = status?.exact;

  return (
    <div
      className="np-mask"
      role="dialog"
      aria-modal="true"
      aria-label="应用通知预览"
      onClick={onClose}
    >
      <div className="np-sheet" ref={sheetRef} onClick={(e) => e.stopPropagation()}>
        <p className="np-kicker">到点提醒 · 应用通知</p>
        <div className="np-phone" aria-hidden="true">
          <div className="np-notice">
            <span className="np-icon">手</span>
            <div className="np-text">
              <p className="np-app">生活手帐 · 现在</p>
              <p className="np-title">该做：通勤回家</p>
              <p className="np-body">17:30–18:00 · 最低：安全驾驶</p>
            </div>
          </div>
        </div>

        {IS_NATIVE ? (
          <div className="np-rows">
            <div className={`np-row${ok ? ' ok' : ' bad'}`}>
              <span className="np-dot" aria-hidden="true" />
              <span className="np-label">通知权限</span>
              <span className="np-value">{ok ? '已允许' : '未允许'}</span>
              {!ok && (
                <button
                  type="button"
                  className="np-fix"
                  onClick={() => openReminderSettings('notifications')}
                >
                  去开启
                </button>
              )}
            </div>
            <div className={`np-row${loud ? ' ok' : ' bad'}`}>
              <span className="np-dot" aria-hidden="true" />
              <span className="np-label">通知响铃等级</span>
              <span className="np-value">{loud ? '闹钟级（含免打扰）' : '普通，可能被静音'}</span>
            </div>
            <div className={`np-row${exact ? ' ok' : ' warn'}`}>
              <span className="np-dot" aria-hidden="true" />
              <span className="np-label">精确闹钟</span>
              <span className="np-value">{exact ? '已授权' : '未授权，可能晚几分钟'}</span>
              {!exact && (
                <button
                  type="button"
                  className="np-fix"
                  onClick={() => openReminderSettings('exact')}
                >
                  去开启
                </button>
              )}
            </div>
            <div className="np-row">
              <span className="np-dot" aria-hidden="true" />
              <span className="np-label">已排提醒</span>
              <span className="np-value">
                {status ? `${status.count} 条 · 最近 ${timeText(status.nextAt)}` : '读取中…'}
              </span>
            </div>
          </div>
        ) : (
          <p className="np-note">
            网页版只在页面开着时弹通知，关掉就没有了；装成 App 才会排进系统闹钟。
          </p>
        )}

        <div className="np-actions">
          <button type="button" className="btn btn-primary" onClick={() => void runTest()}>
            {left > 0 ? `${left} 秒后响` : '10 秒后测一次'}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
        </div>
        <p className="np-note">
          {left > 0
            ? '等着就行：真响说明权限、通道、音量整条路都是通的。'
            : '测一次会立刻排一条：听到铃声、看到弹窗，才算真的能提醒到你。'}
        </p>
      </div>
    </div>
  );
}

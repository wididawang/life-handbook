import { useEffect, useRef, useState } from 'react';
import './install.css';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const ASKED_KEY = 'lc_install_asked_v1';
const DISMISS_DAYS = 14;

/**
 * Chrome 往往在页面加载后不久就抛出 beforeinstallprompt，那一刻 React 可能还没挂载。
 * 所以模块一被 import 就先接住事件，组件挂载后再来取，免得整个提示永远不出现。
 */
let earlyEvent: InstallEvent | null = null;
const waiting = new Set<(event: InstallEvent) => void>();

function catchInstall(event: Event): void {
  event.preventDefault();
  earlyEvent = event as InstallEvent;
  for (const fn of waiting) fn(earlyEvent);
  waiting.clear();
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', catchInstall);
}

/** 订阅安装事件，收到过就立刻回调。 */
function onInstallReady(fn: (event: InstallEvent) => void): () => void {
  if (earlyEvent) {
    fn(earlyEvent);
    return () => undefined;
  }
  waiting.add(fn);
  return () => {
    waiting.delete(fn);
  };
}

function readAsked(): number {
  try {
    return Number(window.localStorage.getItem(ASKED_KEY) ?? 0);
  } catch {
    return 0;
  }
}

function markAsked(): void {
  try {
    window.localStorage.setItem(ASKED_KEY, String(Date.now()));
  } catch {
    // 存不下下次再问。
  }
}

function askedRecently(): boolean {
  const asked = readAsked();
  return Boolean(asked) && Date.now() - asked < DISMISS_DAYS * 24 * 60 * 60 * 1000;
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function platform(): 'ios' | 'android' | 'desktop' {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return 'desktop';
}

/** iOS 只有 Safari 能加到主屏幕。 */
function isIosSafari(): boolean {
  return platform() === 'ios' && !/CriOS|FxiOS|EdgiOS|OPiOS|mercury/i.test(navigator.userAgent);
}

/**
 * 安装引导：安卓/桌面只在浏览器给出 beforeinstallprompt 时弹，
 * iOS 只在 Safari 里给「分享 → 添加到主屏幕」的分步指引。
 */
export function InstallPrompt() {
  const [open, setOpen] = useState(false);
  const [sysEvent, setSysEvent] = useState<InstallEvent | null>(null);
  const [failed, setFailed] = useState(false);
  const [kind] = useState(platform);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isStandalone()) return;

    const suppressed = askedRecently();
    const offInstall = onInstallReady((event) => {
      setSysEvent(event);
      // 说过以后再说，两周内不打扰。
      if (!suppressed) setOpen(true);
    });

    // iOS 没有安装事件，给分步说明。
    const iosTimer = isIosSafari() && !suppressed ? window.setTimeout(() => setOpen(true), 1200) : 0;

    return () => {
      offInstall();
      if (iosTimer) window.clearTimeout(iosTimer);
    };
  }, []);

  const close = () => {
    markAsked();
    setOpen(false);
  };

  // Esc 关闭，焦点进出都接上。
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      const first = cardRef.current?.querySelector<HTMLElement>('button.btn-primary');
      first?.focus();
    }, 0);
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
      back?.focus?.();
    };
    // close 不进依赖。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const install = async (): Promise<void> => {
    if (!sysEvent) {
      close();
      return;
    }
    try {
      await sysEvent.prompt();
      await sysEvent.userChoice;
    } catch {
      // reject 要吃掉。
      setFailed(true);
      return;
    }
    markAsked();
    setOpen(false);
  };

  return (
    <div className="install-mask" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <div className="install-card" ref={cardRef}>
        <div className="install-icon" aria-hidden="true">
          📲
        </div>
        <h2 id="install-title">{kind === 'desktop' ? '装到桌面？' : '装到手机主屏？'}</h2>
        <p className="install-sub">
          装好后像 App 一样打开，离线也能打卡，数据只在本机。
        </p>

        {kind === 'ios' ? (
          <ol className="install-steps">
            <li>
              用 <strong>Safari</strong> 打开这一页
            </li>
            <li>
              点底部 <strong>分享</strong> 按钮，选 <strong>「添加到主屏幕」</strong>
            </li>
            <li>
              点右上角 <strong>「添加」</strong> 就行
            </li>
          </ol>
        ) : (
          <p className="install-sub install-android">
            点下面的按钮；没弹窗就用浏览器菜单里的「安装应用」。
          </p>
        )}

        {failed && (
          <p className="install-sub install-android">没弹窗的话，用浏览器菜单里的「安装应用」。</p>
        )}

        <div className="install-actions">
          {sysEvent && (
            <button type="button" className="btn btn-primary" onClick={() => void install()}>
              现在安装
            </button>
          )}
          <button type="button" className={sysEvent ? 'btn' : 'btn btn-primary'} onClick={close}>
            {sysEvent ? '以后再说' : '知道了'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default InstallPrompt;

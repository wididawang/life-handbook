import { useEffect, useState } from 'react';
import './install.css';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const ASKED_KEY = 'lc_install_asked_v1';
const DISMISS_DAYS = 14;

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
    // 存不下就下次再问，不阻断使用。
  }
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

/** iOS 只有 Safari 的「添加到主屏幕」是真正可用的安装路径。 */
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
  const [kind] = useState(platform);

  useEffect(() => {
    if (isStandalone()) return;
    const asked = readAsked();
    if (asked && Date.now() - asked < DISMISS_DAYS * 24 * 60 * 60 * 1000) return;

    const handler = (event: Event): void => {
      event.preventDefault();
      setSysEvent(event as InstallEvent);
      setOpen(true);
    };
    window.addEventListener('beforeinstallprompt', handler);

    // iOS 不触发安装事件，给 Safari 用户单独的分步说明。
    const iosTimer = isIosSafari() ? window.setTimeout(() => setOpen(true), 1200) : 0;

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      if (iosTimer) window.clearTimeout(iosTimer);
    };
  }, []);

  if (!open) return null;

  const install = async (): Promise<void> => {
    if (!sysEvent) {
      markAsked();
      setOpen(false);
      return;
    }
    await sysEvent.prompt();
    await sysEvent.userChoice;
    markAsked();
    setOpen(false);
  };

  const later = (): void => {
    markAsked();
    setOpen(false);
  };

  return (
    <div className="install-mask" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <div className="install-card">
        <div className="install-cat" aria-hidden="true">
          🐱
        </div>
        <h2 id="install-title">{kind === 'desktop' ? '装到桌面？' : '装到手机主屏？'}</h2>
        <p className="install-sub">
          装好后像 App 一样打开，没网也能打卡，数据还是只存在你自己的设备里。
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
            点下面的按钮安装；如果没有弹出系统窗口，用浏览器菜单里的「安装应用 / 添加到主屏幕」。
          </p>
        )}

        <div className="install-actions">
          {sysEvent && (
            <button type="button" className="btn btn-primary" onClick={() => void install()}>
              现在安装
            </button>
          )}
          <button type="button" className={sysEvent ? 'btn' : 'btn btn-primary'} onClick={later}>
            {sysEvent ? '以后再说' : '知道了'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default InstallPrompt;

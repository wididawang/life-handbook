import { useEffect, useState } from 'react';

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

/** 第一次打开时问一次：要不要装到主屏。 */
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
    };
    window.addEventListener('beforeinstallprompt', handler);
    setOpen(true);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
    };
  }, []);

  if (!open) return null;

  const install = async (): Promise<void> => {
    if (sysEvent) {
      await sysEvent.prompt();
      const choice = await sysEvent.userChoice;
      if (choice.outcome === 'accepted') {
        markAsked();
        setOpen(false);
        return;
      }
    }
    // 系统没给安装入口（iOS 或桌面浏览器），保留说明让用户手动操作。
    setOpen(false);
    markAsked();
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
        <h2 id="install-title">装到手机主屏？</h2>
        <p className="install-sub">
          装好后像 App 一样打开，没网也能打卡，数据还是只存在你自己的手机里。
        </p>

        {kind === 'ios' ? (
          <ol className="install-steps">
            <li>
              点浏览器底部 <strong>分享</strong> 按钮
            </li>
            <li>
              选择 <strong>「添加到主屏幕」</strong>
            </li>
            <li>
              点右上角 <strong>「添加」</strong> 就行
            </li>
          </ol>
        ) : kind === 'android' ? (
          <p className="install-sub install-android">
            点下面的按钮安装；如果没有弹出系统窗口，用浏览器菜单里的「安装应用 / 添加到主屏幕」。
          </p>
        ) : (
          <p className="install-sub install-android">
            在电脑浏览器里可以点地址栏右侧的安装图标；手机上打开效果最好。
          </p>
        )}

        <div className="install-actions">
          <button type="button" className="btn btn-primary" onClick={() => void install()}>
            {sysEvent ? '现在安装' : '知道了'}
          </button>
          <button type="button" className="btn" onClick={later}>
            以后再说
          </button>
        </div>
      </div>
    </div>
  );
}

export default InstallPrompt;

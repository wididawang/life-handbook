import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { checkAppUpdate, downloadAndInstall, resumePendingInstall } from './core/appUpdate';
import {
  failUpdate,
  hideUpdateProgress,
  setUpdateProgress,
  setUpdateStage,
  showUpdateProgress,
} from './ui/updateOverlay';
import { flushMirror, initNativeShell, IS_NATIVE, restoreFromDisk } from './core/native';
import { refreshKnowledge } from './features/plan/knowledge';
import { refreshHealthKb } from './features/diet/healthKb';
import { APP_VERSION } from './core/version';
import { initServiceWorker } from './core/update';
import { initTheme } from './core/theme';
import './app/base.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

/** 封面小字报当前步骤，卡住时截图能看。 */
function setBootLine(text: string): void {
  const line = document.querySelector('#boot .boot-line');
  if (line) line.textContent = text;
}

async function boot(): Promise<void> {
  // 装成 App 后数据可能只在私有目录。
  // 先补回本地再挂载。
  // 读盘最多等 2 秒。
  if (IS_NATIVE) {
    setBootLine('正在读本机记录…');
    try {
      await Promise.race([
        restoreFromDisk(),
        new Promise<void>((done) => window.setTimeout(done, 2000)),
      ]);
    } catch (error) {
      console.error('restoreFromDisk failed', error);
    }
  }
  setBootLine('正在准备界面…');

  initTheme();

  try {
    createRoot(root as HTMLElement).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (error) {
    // 渲染出错也要给句话。
    console.error(error);
    setBootLine(`打开失败：${error instanceof Error ? error.message : String(error)}`);
  }

  // 界面画出来就撤封面，不靠 effect。
  // 免得 effect 出错时一直停在封面。
  window.requestAnimationFrame(() => {
    if (root && root.innerHTML.length > 0) document.getElementById('boot')?.remove();
  });

  initNativeShell();

  // 开机顺手查知识包，先用内置版。
  // 失败静默，不挡操作。
  window.setTimeout(() => {
    void refreshKnowledge();
    void refreshHealthKb();
  }, 1200);

  if (IS_NATIVE) {
    // 稍后问一次要不要换新版。
    // 说明只换程序、记录不动。
    window.setTimeout(() => void promptUpdate(), 2600);
  }
}

/** 有新版本就问一句，同意再下。 */
async function promptUpdate(): Promise<void> {
  const info = await checkAppUpdate();
  if (!info) return;

  const go = window.confirm(
    `有新版本 ${info.version}（当前 ${APP_VERSION}）\n\n${
      info.notes ? `${info.notes}\n\n` : ''
    }现在更新？只会替换程序，你的记录一条都不会动。`,
  );
  if (!go) return;

  // 下载前先把数据写盘。
  flushMirror();

  showUpdateProgress(info.version);
  const result = await downloadAndInstall(info, (percent, stage, speed) => {
    setUpdateProgress(percent, speed, info.size);
    if (stage === 'checking') setUpdateStage('下载完成', '正在校验安装包…');
    if (stage === 'verifying') setUpdateStage('正在打开安装界面…', '点「安装」就完成更新');
  });

  if (result.status === 'installed') {
    // 安装界面已挡住，浮层撤掉。
    hideUpdateProgress();
  } else if (result.status === 'pending') {
    // 后台下完，回前台再拉起安装器。
    setUpdateStage('下载完成，回到页面后自动打开安装界面');
  } else if (result.status === 'blocked') {
    hideUpdateProgress();
    window.alert('系统还没允许安装。去设置里打开「允许安装未知应用」，再回「更多」页点一次检查更新。');
  } else {
    failUpdate(`下载没成功（${result.message ?? '未知原因'}），旧版本照常能用`);
  }
}

// 回前台接着装下完的包。
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  void (async () => {
    const resumed = await resumePendingInstall();
    if (resumed && (resumed.status === 'installed' || resumed.status === 'blocked')) {
      hideUpdateProgress();
    }
  })();
});
// 启动出错把原因写在封面上。
void boot().catch((error: unknown) => {
  console.error('boot failed', error);
  setBootLine(`打开失败：${error instanceof Error ? error.message : String(error)}`);
});

// 分包或缓存坏了时 JS 走不到这里。
// 给封面一个能点的重试。
window.setTimeout(() => {
  const boot = document.getElementById('boot');
  if (!boot) return; // React 已经挂上并把它撤掉了

  const line = boot.querySelector('.boot-line');
  if (line) line.textContent = '打开得有点慢，点一下重试';
  boot.style.cursor = 'pointer';
  boot.removeAttribute('aria-hidden');
  boot.setAttribute('role', 'button');
  boot.tabIndex = 0;

  const retry = (): void => window.location.reload();
  boot.addEventListener('click', retry);
  boot.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      retry();
    }
  });
}, 4000);

// 注册离线缓存，顺便查新版。
// App 内不启用。
if (!IS_NATIVE) initServiceWorker();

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

/** 开机封面那行小字，兼作启动阶段提示：卡在哪一步，截图就能看出来。 */
function setBootLine(text: string): void {
  const line = document.querySelector('#boot .boot-line');
  if (line) line.textContent = text;
}

async function boot(): Promise<void> {
  // 装成 App 之后，数据可能只在私有目录里（localStorage 被系统回收过），
  // 先把它补回本地再挂载，界面侧读到的就是完整数据。
  // 读盘只是补数据，不该挡住开机：超过 2 秒就不再等它。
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
    // 渲染直接抛错时至少别让页面停在开机画面上什么都不说。
    console.error(error);
    setBootLine(`打开失败：${error instanceof Error ? error.message : String(error)}`);
  }

  // 界面已经画出来了就撤掉开机封面；不靠 App 里的 effect 兜底去撤，
  // 免得某段 effect 抛错时用户一直停在这张封面上，看着像打不开。
  window.requestAnimationFrame(() => {
    if (root && root.innerHTML.length > 0) document.getElementById('boot')?.remove();
  });

  initNativeShell();

  // 打开 App 就顺手查一次知识包：首屏先给内置版，等一两秒再把新版换上去。
  // 失败只剩一句「没连上」，用户感知不到，也不会挡住任何操作。
  window.setTimeout(() => {
    void refreshKnowledge();
    void refreshHealthKb();
  }, 1200);

  if (IS_NATIVE) {
    // 再往后一点问一次要不要换新版：整包更新要点系统安装界面，
    // 所以先给用户看清楚「只换程序、记录不动」，不同意就什么都不发生。
    window.setTimeout(() => void promptUpdate(), 2600);
  }
}

/** 查线上有没有新版本，有就问一句，用户同意才下载。 */
async function promptUpdate(): Promise<void> {
  const info = await checkAppUpdate();
  if (!info) return;

  const go = window.confirm(
    `有新版本 ${info.version}（当前 ${APP_VERSION}）\n\n${
      info.notes ? `${info.notes}\n\n` : ''
    }现在更新？只会替换程序，你的记录一条都不会动。`,
  );
  if (!go) return;

  // 下载和安装期间 App 可能被系统杀掉，先把数据落到磁盘，别赌。
  flushMirror();

  showUpdateProgress(info.version);
  const result = await downloadAndInstall(info, (percent, stage, speed) => {
    setUpdateProgress(percent, speed, info.size);
    if (stage === 'checking') setUpdateStage('下载完成', '正在校验安装包…');
    if (stage === 'verifying') setUpdateStage('正在打开安装界面…', '点「安装」就完成更新');
  });

  if (result.status === 'installed') {
    // 安装界面已经把 App 挡住，浮层留着没意义，等用户装完重开就是新版。
    hideUpdateProgress();
  } else if (result.status === 'pending') {
    // 后台下完了，这会儿人不在 App 里，回前台再拉起安装器
    setUpdateStage('下载完成，回到页面后自动打开安装界面');
  } else if (result.status === 'blocked') {
    hideUpdateProgress();
    window.alert('系统还没允许安装。去设置里打开「允许安装未知应用」，再回「更多」页点一次检查更新。');
  } else {
    failUpdate(`下载没成功（${result.message ?? '未知原因'}），旧版本照常能用`);
  }
}

// 切回前台时看看有没有在后台下完的包，有就直接接着装，不用用户再点一次。
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  void (async () => {
    const resumed = await resumePendingInstall();
    if (resumed && (resumed.status === 'installed' || resumed.status === 'blocked')) {
      hideUpdateProgress();
    }
  })();
});
// 启动链任何一环抛错，都把原因留在封面上，别停在一句「打开得有点慢」。
void boot().catch((error: unknown) => {
  console.error('boot failed', error);
  setBootLine(`打开失败：${error instanceof Error ? error.message : String(error)}`);
});

// 分包加载失败、离线缓存缺文件、旧缓存版本对不上时，JS 不会走到这里，
// #boot 就会一直停在「正在打开今天…」。给它一个能点的退路。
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

// 注册离线缓存，并盯着线上入口文件有没有换新版（「更多」页也能手动查）。
// App 内不需要：资源就在本地，版本由商店管，SW 在 capacitor:// 下还会捣乱。
if (!IS_NATIVE) initServiceWorker();

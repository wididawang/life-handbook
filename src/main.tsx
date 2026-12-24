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
import {
  corruptSnapshot,
  flushMirror,
  initNativeShell,
  IS_NATIVE,
  restoreFromDisk,
  restoreOsFromDisk,
} from './core/native';
import { decideChunkRecovery } from './core/chunkRecovery';
import { checkWebStateHealth, importBackup, safeStorage, saveState } from './core/storage';
import { commitImport } from './core/importTransaction';
import { loadLifeOs } from './core/lifeos';
import { saveLifeOsPersisted } from './core/lifeosPersist';
import { applyPreferences } from './core/preferences';
import { readPhoto, removePhotoFile, savePhoto } from './core/photos';
import { emptyState, normalizeState } from './core/schema';
import { STORAGE_KEYS, type LifeState } from './core/types';
import { downloadText } from './core/download';
import { todayKey } from './core/time';
import { refreshKnowledge } from './features/plan/knowledge';
import { refreshHealthKb } from './features/diet/healthKb';
import { APP_VERSION } from './core/version';
import { initServiceWorker } from './core/update';
import { initTheme } from './core/theme';
import './app/base.css';
import './app/tech-theme.css';
import './app/future.css';
import './app/simple.css';
import './app/content.css';
import './app/scrapbook.css';
import './app/playa.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
const rootEl = root as HTMLElement;

/** 封面小字报当前步骤，卡住时截图能看。 */
function setBootLine(text: string): void {
  const line = document.querySelector('#boot .boot-line');
  if (line) line.textContent = text;
}

/** 把落盘原始字符串解析成状态；解析不了返回空状态（回滚仍优先用原始字符串）。 */
function stateFromRaw(raw: string | null): LifeState {
  if (!raw) return emptyState();
  try {
    return normalizeState(JSON.parse(raw)).state;
  } catch {
    return emptyState();
  }
}

/** 两边数据都坏了：不挂正常界面，先停在这里等用户重试或导入备份，避免空数据盖掉原记录。 */
function showRecovery(message: string): void {
  document.getElementById('boot')?.remove();
  rootEl.innerHTML = '';
  const wrap = document.createElement('section');
  wrap.className = 'recovery';
  wrap.setAttribute('role', 'alert');

  const title = document.createElement('h1');
  title.textContent = '记录暂时打不开';
  const text = document.createElement('p');
  text.textContent = message;
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = '原数据没有被覆盖。可以先导出损坏数据留底，或选一份备份文件导进来。';

  const actions = document.createElement('div');
  actions.className = 'recovery-actions';

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn btn-primary';
  retry.textContent = '再试一次';
  retry.onclick = () => window.location.reload();
  actions.append(retry);

  const backupBtn = document.createElement('button');
  backupBtn.type = 'button';
  backupBtn.className = 'btn';
  backupBtn.textContent = '导出损坏数据';
  backupBtn.onclick = () => {
    const snapshot = corruptSnapshot();
    if (!snapshot) {
      window.alert('没有找到可导出的损坏数据。');
      return;
    }
    downloadText(`生活手帐-损坏数据-${todayKey()}.json`, snapshot, 'application/json');
  };
  actions.append(backupBtn);

  const label = document.createElement('label');
  label.className = 'btn';
  label.textContent = '导入备份文件';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.hidden = true;
  input.onchange = () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void (async () => {
      try {
        if (file.size > 64 * 1024 * 1024) {
          window.alert('文件超过 64 MB，多半不是备份。');
          return;
        }
        const originalRaw = safeStorage()?.getItem(STORAGE_KEYS.life) ?? null;
        const result = importBackup(await file.text());
        if (!result.ok) {
          window.alert(`这份备份导不进来：${result.error}`);
          return;
        }
        const commit = await commitImport(result, {
          beforeState: stateFromRaw(originalRaw),
          beforeRaw: originalRaw,
          savePersistedRaw: (raw) => {
            try {
              const store = safeStorage();
              if (!store) return false;
              store.setItem(STORAGE_KEYS.life, raw);
              return true;
            } catch {
              return false;
            }
          },
          saveState: (next) => saveState(next),
          readPersistedState: () => safeStorage()?.getItem(STORAGE_KEYS.life) ?? null,
          readPhoto,
          savePhoto,
          removePhotoFile,
          saveLifeOs: (nextOs) => saveLifeOsPersisted(nextOs),
          readLifeOs: loadLifeOs,
          applyPreferences: (prefs) => applyPreferences(prefs),
        });
        if (!commit.ok) {
          if (originalRaw) {
            try {
              downloadText(`生活手帐-导入前原始数据-${todayKey()}.json`, originalRaw, 'application/json');
            } catch {
              // 导出失败不影响错误提示。
            }
          }
          window.alert(
            `这份备份没导进去：${commit.error}` +
              (originalRaw ? '\n\n已导出导入前的原始数据留底。' : ''),
          );
          return;
        }
        window.location.reload();
      } catch (error) {
        window.alert(`导入失败：${error instanceof Error ? error.message : String(error)}`);
      }
    })();
  };
  label.append(input);
  actions.append(label);

  wrap.append(title, text, hint, actions);
  rootEl.append(wrap);
}

async function boot(): Promise<void> {
  // 装成 App 后数据可能在私有目录。必须先完成校验再挂载，不能超时就用空数据启动。
  if (IS_NATIVE) {
    setBootLine('正在校验本机记录…');
    let decision: Awaited<ReturnType<typeof restoreFromDisk>>;
    try {
      decision = await restoreFromDisk();
    } catch (error) {
      console.error('restoreFromDisk failed', error);
      showRecovery('读取本机记录时出错了，原数据没有被覆盖。');
      return;
    }
    if (decision.status === 'failed') {
      showRecovery(decision.error ?? '本机和浏览器里的数据都读不出来。');
      return;
    }
    let osDecision: Awaited<ReturnType<typeof restoreOsFromDisk>>;
    try {
      osDecision = await restoreOsFromDisk();
    } catch (error) {
      console.error('restoreOsFromDisk failed', error);
      showRecovery('读取生活模块数据时出错了，原数据没有被覆盖。');
      return;
    }
    if (osDecision.status === 'failed') {
      showRecovery(osDecision.error ?? '本机和浏览器里的生活模块数据都读不出来。');
      return;
    }
  } else {
    // Web 端 localStorage 损坏也要停下并保留快照，不能拿空数据接着跑把原记录盖掉。
    const health = checkWebStateHealth();
    if (!health.ok) {
      showRecovery('浏览器里的记录损坏了，原数据没有被覆盖。');
      return;
    }
  }
  setBootLine('正在准备界面…');

  initTheme();

  try {
    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (error) {
    console.error(error);
    setBootLine(`打开失败：${error instanceof Error ? error.message : String(error)}`);
  }

  window.requestAnimationFrame(() => {
    if (rootEl && rootEl.innerHTML.length > 0) document.getElementById('boot')?.remove();
  });

  initNativeShell();

  window.setTimeout(() => {
    void refreshKnowledge();
    void refreshHealthKb();
  }, 1200);

  if (IS_NATIVE) {
    window.setTimeout(() => void promptUpdate(), 2600);
  }
}

/** 有新版本就问一句，同意再下；下载前必须等本机数据写完。 */
async function promptUpdate(): Promise<void> {
  const info = await checkAppUpdate();
  if (!info) return;

  const go = window.confirm(
    `有新版本 ${info.version}（当前 ${APP_VERSION}）\n\n${
      info.notes ? `${info.notes}\n\n` : ''
    }现在更新？只会替换程序，你的记录一条都不会动。`,
  );
  if (!go) return;

  const flushed = await flushMirror();
  if (!flushed.ok) {
    window.alert('本机记录还没写进手机存储，这次先不更新，免得丢数据。稍后再试一次。');
    return;
  }

  showUpdateProgress(info.version);
  const result = await downloadAndInstall(info, (percent, stage, speed) => {
    setUpdateProgress(percent, speed, info.size);
    if (stage === 'checking') setUpdateStage('下载完成', '正在校验安装包…');
    if (stage === 'verifying') setUpdateStage('正在打开安装界面…', '点「安装」就完成更新');
  });

  if (result.status === 'installed') {
    hideUpdateProgress();
  } else if (result.status === 'pending') {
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

// 分包加载失败：在线只刷新一次，离线或同一版本反复失败就提示，不破坏已有数据。
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const KEY = 'lc_chunk_reload_v1';
  let last: string | null;
  try {
    last = window.sessionStorage.getItem(KEY);
  } catch {
    last = null;
  }
  const action = decideChunkRecovery(navigator.onLine, APP_VERSION, last);
  if (action === 'reload') {
    try {
      window.sessionStorage.setItem(KEY, APP_VERSION);
    } catch {
      // 存不下就只刷这一次。
    }
    window.location.reload();
    return;
  }
  window.dispatchEvent(new CustomEvent('lc-chunk-error', { detail: action }));
});

void boot().catch((error: unknown) => {
  console.error('boot failed', error);
  if (IS_NATIVE) showRecovery('启动时出错了，原数据没有被覆盖。');
  else setBootLine(`打开失败：${error instanceof Error ? error.message : String(error)}`);
});

window.setTimeout(() => {
  const bootEl = document.getElementById('boot');
  if (!bootEl) return;

  const line = bootEl.querySelector('.boot-line');
  if (line) line.textContent = '打开得有点慢，点一下重试';
  bootEl.style.cursor = 'pointer';
  bootEl.removeAttribute('aria-hidden');
  bootEl.setAttribute('role', 'button');
  bootEl.tabIndex = 0;

  const retry = (): void => window.location.reload();
  bootEl.addEventListener('click', retry);
  bootEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      retry();
    }
  });
}, 4000);

if (!IS_NATIVE) initServiceWorker();
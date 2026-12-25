import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import LifeApp from './app/LifeApp';
import { IndexedLifestyleDB, MemoryLifestyleDB, type LifestyleDB } from './core/v3/db';
import { LifestyleService } from './core/v3/lifestyle';
import {
  cleanupLegacyPhotosInBrowser,
  readLegacyPhotosFromBrowser,
  runLegacyReset,
} from './core/v3/legacy';
import { cleanupNativeLegacyFiles, readNativeLegacyFiles } from './core/v3/legacyNative';
import { initTheme } from './core/theme';
import { initServiceWorker } from './core/update';
import { decideChunkRecovery } from './core/chunkRecovery';
import { APP_VERSION } from './core/version';
import './app/base.css';
import './app/tech-theme.css';
import './app/scrapbook.css';
import './app/playa.css';
import './app/business-theme.css';
import './app/v3.css';
import './app/dashboard.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
const rootEl = root as HTMLElement;

function setBootLine(text: string): void {
  const line = document.querySelector('#boot .boot-line');
  if (line) line.textContent = text;
}

function showFatal(message: string): void {
  document.getElementById('boot')?.remove();
  rootEl.innerHTML = '';
  const wrap = document.createElement('section');
  wrap.className = 'recovery';
  wrap.setAttribute('role', 'alert');
  const title = document.createElement('h1');
  title.textContent = '生活空间暂时打不开';
  const text = document.createElement('p');
  text.textContent = message;
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = '你的旧数据没有被覆盖。可以刷新再试，或稍后重新打开应用。';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn btn-primary';
  retry.textContent = '重新打开';
  retry.onclick = () => window.location.reload();
  wrap.append(title, text, hint, retry);
  rootEl.append(wrap);
}

function localStorageOrNull(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function openDatabase(): Promise<{ db: LifestyleDB; persistent: boolean; warning: string }> {
  try {
    const idb = new IndexedLifestyleDB();
    // 触发一次真实打开，确认浏览器允许使用 IndexedDB。
    await idb.getAll('preferences');
    return { db: idb, persistent: true, warning: '' };
  } catch (error) {
    console.warn('IndexedDB 不可用，本次使用内存存储', error);
    return {
      db: new MemoryLifestyleDB(),
      persistent: false,
      warning: '本地数据库暂时不可用，本次记录只保存在内存中；关闭页面前请先导出备份。',
    };
  }
}

async function boot(): Promise<void> {
  initTheme();
  setBootLine('正在检查旧版数据…');
  const opened = await openDatabase();

  // 只有持久化数据库可用时才做旧数据归档与清理，避免把备份只写进内存后误删旧数据。
  if (opened.persistent) {
    try {
      await runLegacyReset({
        db: opened.db,
        storage: localStorageOrNull(),
        readLegacyPhotos: readLegacyPhotosFromBrowser,
        cleanupLegacyPhotos: cleanupLegacyPhotosInBrowser,
        readNativeFiles: readNativeLegacyFiles,
        cleanupNativeFiles: cleanupNativeLegacyFiles,
      });
    } catch (error) {
      console.error('legacy reset failed', error);
      // runLegacyReset 内部已保留旧数据；这里不阻断 3.0 启动。
    }
  }

  setBootLine('正在准备你的生活空间…');
  const service = new LifestyleService(opened.db, { storageWarning: opened.warning });
  try {
    await service.init();
  } catch (error) {
    console.error('service init failed', error);
    showFatal(error instanceof Error ? error.message : '读取本地数据失败');
    return;
  }

  setBootLine('正在翻开今天…');
  try {
    createRoot(rootEl).render(
      <StrictMode>
        <LifeApp service={service} />
      </StrictMode>,
    );
  } catch (error) {
    showFatal(error instanceof Error ? error.message : '界面初始化失败');
    return;
  }

  window.requestAnimationFrame(() => {
    if (rootEl.innerHTML.length > 0) document.getElementById('boot')?.remove();
  });
  initServiceWorker();
}

// 分包加载失败：在线只刷新一次，离线或同一版本反复失败就给出提示。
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
  showFatal(error instanceof Error ? error.message : '启动时出错了');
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
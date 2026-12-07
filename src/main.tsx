import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { initNativeShell, IS_NATIVE, restoreFromDisk } from './core/native';
import { refreshKnowledge } from './features/plan/knowledge';
import { initServiceWorker } from './core/update';
import { initTheme } from './core/theme';
import './app/base.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

async function boot(): Promise<void> {
  // 装成 App 之后，数据可能只在私有目录里（localStorage 被系统回收过），
  // 先把它补回本地再挂载，界面侧读到的就是完整数据。
  if (IS_NATIVE) await restoreFromDisk();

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
  }

  initNativeShell();

  // 打开 App 就顺手查一次知识包：首屏先给内置版，等一两秒再把新版换上去。
  // 失败只剩一句「没连上」，用户感知不到，也不会挡住任何操作。
  if (IS_NATIVE) {
    window.setTimeout(() => {
      void refreshKnowledge();
    }, 1200);
  }
}

void boot();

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

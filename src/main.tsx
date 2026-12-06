import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import './app/base.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

try {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
} catch (error) {
  // 渲染直接抛错时至少别让页面停在开机画面上什么都不说。
  console.error(error);
}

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

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    navigator.serviceWorker.register(swUrl).catch(() => {
      // Offline support is a bonus; the app still works without it.
    });
  });
}

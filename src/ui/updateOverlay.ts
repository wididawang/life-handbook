/**
 * 下载新版本时的进度浮层。
 *
 * 用纯 DOM 而不是 Preact 组件：它由 main.tsx 在 App 之外触发，
 * 拿不到 App 的 state，而这件事也不需要进状态树。
 */

let root: HTMLElement | null = null;
let titleEl: HTMLElement | null = null;
let subEl: HTMLElement | null = null;
let barFill: HTMLElement | null = null;
let numEl: HTMLElement | null = null;
let tipEl: HTMLElement | null = null;

function formatSize(bytes: number): string {
  if (!bytes || bytes < 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatSpeed(bytesPerSecond: number): string {
  if (!bytesPerSecond || bytesPerSecond <= 0) return '';
  const kb = bytesPerSecond / 1024;
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB/s`;
  return `${Math.round(kb)} KB/s`;
}

export function showUpdateProgress(version: string): void {
  if (root) return;
  root = document.createElement('div');
  root.className = 'upd-overlay';
  root.setAttribute('role', 'progressbar');
  root.setAttribute('aria-label', '下载新版本');
  // 全局猫咪靠这个属性知道「有弹层盖着」，会先收起来不跟弹层抢点击。
  root.setAttribute('data-cat-cover', '');

  const card = document.createElement('div');
  card.className = 'upd-card';

  const head = document.createElement('div');
  head.className = 'upd-head';
  const badge = document.createElement('span');
  badge.className = 'upd-badge';
  badge.textContent = '↓';

  const text = document.createElement('div');
  text.className = 'upd-text';
  titleEl = document.createElement('div');
  titleEl.className = 'upd-title';
  titleEl.textContent = `正在下载 ${version}`;
  subEl = document.createElement('div');
  subEl.className = 'upd-sub';
  subEl.textContent = '准备中…';
  text.append(titleEl, subEl);
  head.append(badge, text);

  const bar = document.createElement('div');
  bar.className = 'upd-bar';
  barFill = document.createElement('span');
  bar.appendChild(barFill);

  const foot = document.createElement('div');
  foot.className = 'upd-foot';
  numEl = document.createElement('div');
  numEl.className = 'upd-num';
  numEl.textContent = '0%';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'upd-close';
  close.textContent = '收起';
  foot.append(numEl, close);

  tipEl = document.createElement('p');
  tipEl.className = 'upd-tip';
  tipEl.textContent = '可以切到别的应用，下载会在后台继续，下完回来自动接着装。';

  card.append(head, bar, foot, tipEl);
  root.appendChild(card);
  document.body.appendChild(root);

  close.addEventListener('click', () => hideUpdateProgress());
}

export function setUpdateProgress(percent: number, speed = 0, total = 0): void {
  if (!barFill) return;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  barFill.style.width = `${clamped}%`;
  if (numEl) numEl.textContent = `${clamped}%`;
  if (subEl) {
    const parts = [formatSize(total), formatSpeed(speed)].filter(Boolean);
    subEl.textContent = parts.join(' · ') || '正在连接…';
  }
}

/** 下载完了但还没装：告诉用户现在在干什么，别让它停在 100% 一动不动。 */
export function setUpdateStage(text: string, detail = '下载完成'): void {
  if (titleEl) titleEl.textContent = text;
  if (subEl) subEl.textContent = detail;
  if (barFill) barFill.style.width = '100%';
  if (numEl) numEl.textContent = '100%';
  if (tipEl) tipEl.textContent = '接下来会弹出系统安装界面，点「安装」就完成更新。';
}

export function failUpdate(message: string): void {
  if (!root) return;
  if (titleEl) titleEl.textContent = '这次没下成';
  if (subEl) subEl.textContent = message;
  if (barFill) {
    barFill.style.width = '100%';
    barFill.parentElement?.classList.add('is-error');
  }
  if (numEl) numEl.textContent = '';
  if (tipEl) tipEl.textContent = '旧版本照常能用，晚点再点一次检查更新。';
}

export function hideUpdateProgress(): void {
  root?.remove();
  root = null;
  titleEl = null;
  subEl = null;
  barFill = null;
  numEl = null;
  tipEl = null;
}

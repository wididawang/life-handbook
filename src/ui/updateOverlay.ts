/**
 * 下载新版本时的进度浮层。
 *
 * 用纯 DOM 而不是 Preact 组件：它由 main.tsx 在 App 之外触发，
 * 拿不到 App 的 state，而这件事也不需要进状态树。
 */

let root: HTMLElement | null = null;
let titleEl: HTMLElement | null = null;
let barEl: HTMLElement | null = null;
let numEl: HTMLElement | null = null;

export function showUpdateProgress(version: string): void {
  if (root) return;
  root = document.createElement('div');
  root.className = 'upd-overlay';
  root.setAttribute('role', 'progressbar');
  root.setAttribute('aria-label', '下载新版本');

  const card = document.createElement('div');
  card.className = 'upd-card';

  titleEl = document.createElement('div');
  titleEl.className = 'upd-title';
  titleEl.textContent = `正在下载新版本 ${version}`;

  barEl = document.createElement('div');
  barEl.className = 'upd-bar';
  const fill = document.createElement('span');
  barEl.appendChild(fill);

  numEl = document.createElement('div');
  numEl.className = 'upd-num';
  numEl.textContent = '0%';

  card.append(titleEl, barEl, numEl);
  root.appendChild(card);
  document.body.appendChild(root);

  root.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).classList.contains('upd-close')) hideUpdateProgress();
  });
}

export function setUpdateProgress(percent: number): void {
  if (!barEl || !numEl) return;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  (barEl.firstElementChild as HTMLElement).style.width = `${clamped}%`;
  numEl.textContent = `${clamped}%`;
}

/** 下载完了但还没装：告诉用户现在在干什么，别让它停在 100% 一动不动。 */
export function setUpdateStage(text: string): void {
  if (titleEl) titleEl.textContent = text;
  if (numEl) numEl.textContent = '';
  if (barEl) (barEl.firstElementChild as HTMLElement).style.width = '100%';
}

export function failUpdate(message: string): void {
  if (!root) return;
  if (titleEl) titleEl.textContent = message;
  if (barEl) {
    barEl.classList.add('is-error');
    (barEl.firstElementChild as HTMLElement).style.width = '100%';
  }
  if (numEl) {
    numEl.textContent = '';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'upd-close';
    close.textContent = '知道了';
    numEl.appendChild(close);
  }
}

export function hideUpdateProgress(): void {
  root?.remove();
  root = null;
  titleEl = null;
  barEl = null;
  numEl = null;
}

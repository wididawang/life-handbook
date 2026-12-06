// Small browser helpers for saving text files (backup JSON, CSV export).

export function downloadText(fileName: string, text: string, mime = 'text/plain', bom = false): void {
  if (typeof document === 'undefined') return;
  const parts = bom ? ['\ufeff', text] : [text];
  const blob = new Blob(parts, { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari 里同步 revoke 会把刚点的下载直接掐掉，等一格再回收。
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Small browser helpers for saving text files (backup JSON, CSV export).

export function downloadText(fileName: string, text: string, mime = 'text/plain', bom = false): void {
  if (typeof document === 'undefined') return;
  const parts = bom ? ['\ufeff', text] : [text];
  const blob = new Blob(parts, { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// 存文本文件用的小工具（备份 JSON、导出 CSV）。
import { Capacitor, registerPlugin } from '@capacitor/core';

interface FileExportPlugin {
  saveText(options: {
    fileName: string;
    text: string;
    mime: string;
  }): Promise<{ name: string; path: string }>;
}

const FileExport = registerPlugin<FileExportPlugin>('FileExport');

export function downloadText(
  fileName: string,
  text: string,
  mime = 'text/plain',
  bom = false,
): void {
  if (typeof document === 'undefined') return;
  const payload = bom ? `\ufeff${text}` : text;

  // App 里的 WebView 不处理 <a download>，交给原生写到系统下载目录。
  if (Capacitor.isNativePlatform()) {
    void FileExport.saveText({ fileName, text: payload, mime }).catch(() => {
      // 存不下时别炸界面，导出类操作可以再点一次。
    });
    return;
  }

  const blob = new Blob([payload], { type: `${mime};charset=utf-8` });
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

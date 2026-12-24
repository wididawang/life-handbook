// Android 旧版原生镜像文件（life-handbook.json / life-handbook-os.json）的归档读取与清理。
// 浏览器环境直接跳过；原生读取失败会抛出，避免在没备份成功时清理旧文件。

const LEGACY_NATIVE_FILES = ['life-handbook.json', 'life-handbook-os.json'];

export async function readNativeLegacyFiles(): Promise<Record<string, string>> {
  const { Capacitor } = await import('@capacitor/core');
  if (!Capacitor.isNativePlatform()) return {};
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
  const out: Record<string, string> = {};
  for (const name of LEGACY_NATIVE_FILES) {
    try {
      const result = await Filesystem.readFile({
        path: name,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      if (typeof result.data === 'string' && result.data.length > 0) out[name] = result.data;
    } catch (error) {
      const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
      if (/not\s*exist|no such file|ENOENT|不存在/i.test(text)) continue;
      throw new Error(`旧版本机镜像读取失败：${text}`, { cause: error });
    }
  }
  return out;
}

export async function cleanupNativeLegacyFiles(): Promise<void> {
  const { Capacitor } = await import('@capacitor/core');
  if (!Capacitor.isNativePlatform()) return;
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  for (const name of LEGACY_NATIVE_FILES) {
    try {
      await Filesystem.deleteFile({ path: name, directory: Directory.Data });
    } catch (error) {
      const text = error instanceof Error ? `${error.message}` : String(error);
      if (/not\s*exist|no such file|ENOENT|不存在/i.test(text)) continue;
      // 已经完整备份；清理失败留给报告提示，不阻断 3.0 启动。
    }
  }
}